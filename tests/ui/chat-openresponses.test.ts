import { describe, expect, it, vi } from 'vitest'
import { ChatAction, type ChatCapability } from '../../src/chat/entry'
import { readChatStream } from '../../src/chat/stream'
import { delta, done, envelope, error, event, headers, incomplete, item, start, tail, textDone } from './chat-stream-fixture'

const encoder = new TextEncoder()
const answer = start + delta('answer') + tail('answer')
function fragmented(value: string) {
  const bytes = encoder.encode(value.replaceAll('\n', '\r\n'))
  let i = 0
  return new Response(new ReadableStream<Uint8Array>({
    pull(controller) {
      if (i < bytes.length) controller.enqueue(bytes.subarray(i, ++i))
      else controller.close()
    },
  }), { headers })
}

// Only this synthetic caller supplies admission. The stream cannot authorize
// an account, certify a charge or commit messages directly.
function fixture(...responses: Response[]) {
  const grant = new AbortController()
  const dispatch = vi.fn<ChatCapability['dispatch']>((_, observer, signal) => {
    observer.dispatched()
    observer.accepted()
    return readChatStream(responses.shift()!, observer, signal)
  })
  const action = new ChatAction({
    owner: { kind: 'account', key: 'fixture' }, accountRevision: 1, signal: grant.signal, dispatch,
  }, () => {})
  action.open()
  return { action, grant, dispatch }
}

describe('OpenResponses ordinary text stream (local synthetic fixtures)', () => {
  it('commits only complete pairs, with exact context across fragmented CRLF and UTF-8', async () => {
    const first = fragmented(start + delta('source ') + delta('來源') + tail('source 來源'))
    const { action, dispatch } = fixture(first, fragmented(start + delta('字幕') + tail('字幕')))
    await action.send('source question')
    expect(first.body!.locked).toBe(false)
    await action.send('plugin question')
    expect(dispatch.mock.calls[1][0].context.map(m => [m.role, m.text])).toEqual([
      ['user', 'source question'], ['assistant', 'source 來源'], ['user', 'plugin question'],
    ])
    expect(action.messages.map(m => m.text)).toEqual(['source question', 'source 來源', 'plugin question', '字幕'])
    expect(new Set(action.messages.map(m => m.id)).size).toBe(4)
  })

  it.each([
    ['missing terminal', start + delta('answer') + textDone('answer') + done],
    ['mismatch', answer.replace(textDone('answer'), textDone('other'))],
    ['wrong final text', answer.replace(event('completed', envelope('completed', [item('answer')])),
      event('completed', envelope('completed', [item('wrong')])))],
    ['mixed terminal', answer.replace(done, event('failed', envelope('failed', [], error)) + done)],
    ['repeated terminal', answer.replace(done, event('completed', envelope('completed', [item('answer')])) + done)],
    ['missing end marker', answer.replace(done, '')],
    ['partial tail', answer + 'data:'],
    ['repeated marker', answer + done],
    ['after text done', answer.replace(textDone('answer'), textDone('answer') + delta('late'))],
    ['bad delta', start + delta(42) + tail('answer')],
    ['wrong response', answer.replace('"id":"resp"', '"id":"other"')],
    ['other item', answer.replace('"item_id":"msg"', '"item_id":"other"')],
    ['other content', answer.replace('"content_index":0', '"content_index":1')],
    ['unexpected output', answer.replace('"output_index":0', '"output_index":1')],
    ['wrong event name', answer.replace('event: response.created', 'event: response.failed')],
    ['wrong phase', answer.replace('final_answer', 'commentary')],
    ['mixed output', answer.replace('"output":[{', '"output":[{"type":"function_call"},{')],
    ['failed without evidence', start + event('failed', envelope('failed')) + done],
    ['bad direct failure code', start + delta('a') +
      event('failed', envelope('failed', [item('a', 'incomplete')], error)) + done],
    ['bad lifecycle failure code', start + delta('a') + tail('a', 'failed').replace('server_error', 'incomplete_turn')],
    ['blank', start + delta(' ') + tail(' ')],
    ['bad json', 'event: response.created\ndata: {\n\n' + answer],
  ])('does not save or replay %s', async (_, stream) => {
    const { action, dispatch } = fixture(new Response(stream, { headers }), fragmented(answer))
    await action.send('old')
    expect(action.busy).toBe(false)
    expect(action.messages).toEqual([])
    expect(action.notice).toBe('unknown')
    expect(dispatch).toHaveBeenCalledOnce()
    await action.send('fresh')
    expect(dispatch.mock.calls[1][0].context.map(m => m.text)).toEqual(['fresh'])
    expect(action.messages.map(m => m.text)).toEqual(['fresh', 'answer'])
  })

  it.each([
    event('failed', envelope('failed', [], error)) + done,
    event('failed', envelope('failed', [item('a', 'incomplete')], incomplete)) + done,
    tail('a', 'failed'), tail('a', 'incomplete'),
  ])('keeps authoritative failure #%# separate from malformed transport', async ending => {
    const { action } = fixture(new Response(start + delta('a') + ending, { headers }))
    await action.send('question')
    expect(action.messages).toEqual([])
    expect(action.notice).toBe('incomplete')
  })

  it.each(['close', 'bad tail', 'read error', 'abort'] as const)('waits beyond [DONE] for %s', async scenario => {
    let controller!: ReadableStreamDefaultController<Uint8Array>
    const cancel = vi.fn()
    const response = new Response(new ReadableStream<Uint8Array>({
      start(stream) { controller = stream; stream.enqueue(encoder.encode(answer)) },
      cancel,
    }), { headers })
    const { action, grant, dispatch } = fixture(response)
    const pending = action.send('question')
    await vi.waitFor(() => expect(action.messages.at(-1)?.partial).toBe(true))
    expect(action.busy).toBe(true)
    if (scenario === 'close') controller.close()
    if (scenario === 'read error') controller.error(Error('synthetic loss'))
    if (scenario === 'bad tail') controller.enqueue(encoder.encode('data: invalid\n\n'))
    if (scenario === 'abort') grant.abort()
    await pending
    expect(action.busy).toBe(false)
    expect(dispatch).toHaveBeenCalledOnce()
    expect(action.messages.map(m => m.text)).toEqual(scenario === 'close' ? ['question', 'answer'] : [])
    if (scenario === 'abort' || scenario === 'bad tail') expect(cancel).toHaveBeenCalledOnce()
    expect(response.body!.locked).toBe(false)
  })

  it.each([
    new Response(answer, { status: 403, headers }),
    new Response(answer),
    new Response(Uint8Array.of(0xff, 10, 10), { headers }),
    new Response(answer.replace('data: {', 'data: ' + ' '.repeat(512 * 1024) + '{'), { headers }),
    new Response(start + delta('a'.repeat(256 * 1024)) + delta('猫') + tail('a'.repeat(256 * 1024) + '猫'), { headers }),
    new Response((': keepalive\n\n').repeat(180000) + answer, { headers }),
  ])('rejects invalid or over-budget input #%#', async response => {
    const result = await readChatStream(response, { append: () => true }, new AbortController().signal)
    expect(result.kind).toBe('unknown')
    expect(response.body!.locked).toBe(false)
  })

  it('cancels on withdrawn publication even if the transport rejects cleanup', async () => {
    const cancel = vi.fn(async () => { throw Error('cancel failed') })
    const response = new Response(new ReadableStream<Uint8Array>({
      start(controller) { controller.enqueue(encoder.encode(answer)) },
      cancel,
    }), { headers })
    const result = await readChatStream(response, { append: () => false }, new AbortController().signal)
    expect(result.kind).toBe('unknown')
    expect(cancel).toHaveBeenCalledOnce()
    expect(response.body!.locked).toBe(false)
  })

  it('cancels an unfinished read on a grant change and rejects the partial exchange', async () => {
    const cancel = vi.fn(() => new Promise<void>(() => {}))
    const response = new Response(new ReadableStream<Uint8Array>({
      start(controller) { controller.enqueue(encoder.encode(start + delta('private'))) },
      cancel,
    }), { headers })
    const { action, grant, dispatch } = fixture(response)
    const pending = action.send('old')
    await vi.waitFor(() => expect(action.messages.at(-1)?.text).toBe('private'))
    grant.abort()
    await pending
    expect(cancel).toHaveBeenCalledOnce()
    expect(response.body!.locked).toBe(false)
    expect(action.messages).toEqual([])
    await action.send('retired')
    expect(dispatch).toHaveBeenCalledOnce()
  })
})
