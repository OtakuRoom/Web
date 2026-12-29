import { describe, expect, it } from 'vitest'
import { ChatSession } from '../../src/chat/session'

type Turn = NonNullable<ReturnType<ChatSession['send']>>
type Event = { type: string; delta?: string; text?: string; response?: {
  status?: string; output?: { content?: { type: string; text?: string }[] }[]
} }

// Test-only acceptance bridge for the verified native OpenResponses stream.
// It does not define a production endpoint, authentication or charge contract.
async function acceptFixture(turn: Turn, response: Response) {
  if (!response.ok || !response.body) return turn.fail() && false
  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  const cancel = () => { void reader.cancel().catch(() => {}) }
  turn.signal.addEventListener('abort', cancel, { once: true })
  if (turn.signal.aborted) cancel()
  let buffer = ''
  let text = ''
  let done = false
  let completed = false
  try {
    for (;;) {
      const chunk = await reader.read()
      if (turn.signal.aborted) return false
      buffer += decoder.decode(chunk.value, { stream: !chunk.done })
      for (;;) {
        const boundary = /\r?\n\r?\n/.exec(buffer)
        if (!boundary) break
        const frame = buffer.slice(0, boundary.index)
        buffer = buffer.slice(boundary.index + boundary[0].length)
        const data = frame.split(/\r?\n/).filter(line => line.startsWith('data:'))
          .map(line => line.slice(5).replace(/^ /, '')).join('\n')
        if (!data) continue
        const event = JSON.parse(data) as Event
        if (completed) throw new Error('Unexpected event after completion')
        if (event.type === 'response.output_text.delta') {
          if (done || typeof event.delta !== 'string') throw new Error('Invalid text delta')
          if (!turn.append(event.delta)) return false
          text += event.delta
        } else if (event.type === 'response.output_text.done') {
          if (done || event.text !== text) throw new Error('Inconsistent text completion')
          done = true
        } else if (event.type === 'response.completed') {
          const terminal = event.response?.output?.flatMap(item => item.content ?? [])
            .filter(item => item.type === 'output_text').map(item => item.text ?? '').join('')
          if (!done || event.response?.status !== 'completed' || terminal !== text) {
            throw new Error('Inconsistent response completion')
          }
          completed = true
        } else if (['response.failed', 'response.incomplete', 'error'].includes(event.type)) {
          throw new Error('Unsuccessful response')
        }
      }
      if (chunk.done) break
    }
    if (!completed || buffer.trim()) throw new Error('Incomplete stream')
    return turn.complete()
  } catch {
    turn.fail()
    return false
  } finally {
    turn.signal.removeEventListener('abort', cancel)
    await reader.cancel().catch(() => {})
    reader.releaseLock()
  }
}

const encode = (event: Event) => new TextEncoder().encode(
  'event: ' + event.type + '\r\ndata: ' + JSON.stringify(event) + '\r\n\r\n',
)
function events(...parts: string[]): Event[] {
  const text = parts.join('')
  return [
    { type: 'response.created' },
    ...parts.map(delta => ({ type: 'response.output_text.delta', delta })),
    { type: 'response.output_text.done', text },
    { type: 'response.completed', response: { status: 'completed', output: [{ content: [{ type: 'output_text', text }] }] } },
  ]
}
function responseOf(frames: Event[]) {
  const chunks = frames.flatMap(event => Array.from(encode(event), byte => Uint8Array.of(byte)))
  return new Response(new ReadableStream<Uint8Array>({
    pull(controller) {
      const next = chunks.shift()
      if (next) controller.enqueue(next)
      else controller.close()
    },
  }), { headers: { 'Content-Type': 'text/event-stream' } })
}
const texts = (messages: Turn['context']) => messages.map(({ role, text }) => ({ role, text }))

describe('local native OpenResponses acceptance (synthetic only)', () => {
  it('decodes fragmented UTF-8 and commits two completed turns with exact prior context', async () => {
    const chat = new ChatSession()
    chat.open('fixture')
    const first = chat.send('source question')!
    expect(await acceptFixture(first, responseOf(events('source ', '來源')))).toBe(true)
    const next = chat.send('plugin question')!
    expect(texts(next.context)).toEqual([
      { role: 'user', text: 'source question' }, { role: 'assistant', text: 'source 來源' },
      { role: 'user', text: 'plugin question' },
    ])
    expect(await acceptFixture(next, responseOf(events('plugin ', '字幕')))).toBe(true)
    expect(texts(chat.messages)).toEqual([
      ...texts(next.context), { role: 'assistant', text: 'plugin 字幕' },
    ])
    expect(new Set(chat.messages.map(message => message.id)).size).toBe(4)
  })

  it('rejects mismatched, missing, repeated and failed terminals without saving partial turns', async () => {
    const chat = new ChatSession()
    chat.open('fixture')
    const good = events('answer')
    const variants: Event[][] = [
      good.slice(0, -1),
      [...good.slice(0, -2), { type: 'response.output_text.done', text: 'wrong' }, good.at(-1)!],
      [...good, good.at(-1)!],
      [...good.slice(0, -2), { type: 'response.failed' }],
    ]
    for (const variant of variants) {
      expect(await acceptFixture(chat.send('question')!, responseOf(variant))).toBe(false)
      expect(chat.busy).toBe(false)
      expect(chat.messages).toEqual([])
    }
  })

  it.each([
    ['delta after text done', [...events('answer').slice(0, -1),
      { type: 'response.output_text.delta', delta: 'late' }, events('answer').at(-1)!]],
    ['non-string delta', [
      { type: 'response.output_text.delta', delta: 'partial' },
      { type: 'response.output_text.delta', delta: 42 as unknown as string },
      ...events('partial').slice(-2),
    ]],
  ] as const)('fails %s and releases the active turn', async (_name, frames) => {
    const chat = new ChatSession()
    chat.open('fixture')
    expect(await acceptFixture(chat.send('question')!, responseOf([...frames]))).toBe(false)
    expect(chat.busy).toBe(false)
    expect(chat.messages).toEqual([])
    const fresh = chat.send('fresh')!
    expect(texts(fresh.context)).toEqual([{ role: 'user', text: 'fresh' }])
    expect(await acceptFixture(fresh, responseOf(events('fresh answer')))).toBe(true)
  })

  it('cancels a held stream on account change and admits only a fresh explicit turn', async () => {
    const chat = new ChatSession()
    chat.open('fixture-a')
    const old = chat.send('old question')!
    let cancelled = 0
    const response = new Response(new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(encode({ type: 'response.output_text.delta', delta: 'partial' }))
      },
      cancel() { cancelled++ },
    }), { headers: { 'Content-Type': 'text/event-stream' } })
    const pending = acceptFixture(old, response)
    await new Promise<void>(resolve => setTimeout(resolve, 0))
    expect(chat.messages.at(-1)?.text).toBe('partial')
    chat.open('fixture-b')
    expect(await pending).toBe(false)
    expect(cancelled).toBe(1)
    expect(old.append('late')).toBe(false)
    expect(chat.messages).toEqual([])
    const fresh = chat.send('fresh')!
    expect(texts(fresh.context)).toEqual([{ role: 'user', text: 'fresh' }])
    expect(await acceptFixture(fresh, responseOf(events('fresh response')))).toBe(true)
    expect(texts(chat.messages)).toEqual([
      { role: 'user', text: 'fresh' }, { role: 'assistant', text: 'fresh response' },
    ])
  })
})
