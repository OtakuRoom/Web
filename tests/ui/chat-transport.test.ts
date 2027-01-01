import { afterEach, describe, expect, it, vi } from 'vitest'
import { accountSession } from '../../src/account/browser'
import { p2p } from '../../src/content/schema/user.static.js'
import { ChatAction } from '../../src/chat/entry'
import { decodeChatPolicy, dispatchChat } from '../../src/chat/transport'
import { delta, headers, start, tail } from './chat-stream-fixture'

const terms = { url: 'https://chat.invalid/agent/plugins/otakuroom/chat', cost: 1.25 }
function fixture(...responses: Response[]) {
  const post = vi.fn<typeof fetch>(async () => responses.shift()!)
  vi.stubGlobal('fetch', post)
  vi.spyOn(accountSession, 'admitChat').mockImplementation((_user, _signal, send) => send('test-ticket'))
  const action = new ChatAction({
    owner: { kind: 'account', key: 'test' }, accountRevision: 1, signal: new AbortController().signal,
    dispatch: (...args) => dispatchChat(terms, 'test', ...args),
  }, () => {})
  action.open()
  return { action, post }
}

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('account-backed chat admission', () => {
  it('derives only the HTTPS route and price from the signed projection', () => {
    const policy = (baseUrl: string, perChatCoinCost = 1.25) => decodeChatPolicy(
      p2p.Operation.encode({ aiServer: { agent: { baseUrl }, perChatCoinCost } }).finish())
    expect(policy('https://chat.invalid/agent/')).toEqual(terms)
    expect(policy('https://chat.invalid/agent', 0.1)?.cost).toBe(Math.fround(0.1))
    expect(policy('https://chat.invalid/agent', Infinity)).toBeUndefined()
    for (const base of ['http://chat.invalid', 'https://user@chat.invalid', 'https://chat.invalid?x', '/chat']) {
      expect(policy(base)).toBeUndefined()
    }
  })

  it.each([
    [402, 'insufficient_coin', 'insufficient'], [429, 'daily_limit', 'limit'], [409, 'busy', 'busy'],
    [401, 'invalid_ticket', 'refused'], [409, 'duplicate', 'unknown'], [503, 'unavailable', 'unknown'],
    [200, 'payment_required', 'unknown'], [402, 'unknown_code', 'unknown'],
  ] as const)('handles %i %s without replay', async (status, code, notice) => {
    const { action, post } = fixture(Response.json({ code }, { status }))
    await action.send('hello')
    expect(action.notice).toBe(notice)
    expect(action.restore?.price).toBeUndefined()
    expect(action.messages).toEqual([])
    expect(post).toHaveBeenCalledOnce()
  })

  it('requires a matching explicit confirmation, then consumes it before the single paid dispatch', async () => {
    const { action, post } = fixture(Response.json({ code: 'payment_required' }, { status: 402 }),
      new Response(start + delta('reply') + tail('reply'), { headers: { ...headers, 'X-Chat-Coin': '3',
        'X-Chat-Cost-Coin': '1.25', 'X-Chat-Day-Count': '4' } }))
    await action.send('hello', 1.25)
    expect(post).not.toHaveBeenCalled()
    await action.send('hello')
    expect(action.restore).toEqual({ text: 'hello', price: 1.25 })
    await action.send('other', 1.25)
    await action.send('hello', 2)
    expect(post).toHaveBeenCalledOnce()
    await action.send('hello', 1.25)
    await action.send('hello', 1.25)
    expect(post).toHaveBeenCalledTimes(2)
    const [url, init] = post.mock.calls[1]
    expect(url).toBe(terms.url)
    expect(init).toMatchObject({ method: 'POST', credentials: 'omit', redirect: 'error',
      referrerPolicy: 'no-referrer', headers: { Authorization: 'Bearer test-ticket' } })
    expect(JSON.parse(String(init!.body)).maxCoinCost).toBe(1.25)
    expect(action.receipt).toEqual({ cost: 1.25, dayCount: 4 })
    expect(action.messages.map(m => m.text)).toEqual(['hello', 'reply'])
  })

  it('does not offer a paid replay for contradictory evidence or a lost paid outcome', async () => {
    const { action, post } = fixture(
      Response.json({ code: 'payment_required' }, { status: 402, headers: { 'X-Chat-Cost-Coin': '1' } }),
      Response.json({ code: 'payment_required' }, { status: 402 }),
      Response.json({ code: 'unavailable' }, { status: 503 }))
    await action.send('first')
    expect(action.notice).toBe('unknown')
    expect(action.restore).toBeUndefined()
    await action.send('second')
    await action.send('second', 1.25)
    expect(action.notice).toBe('chargeUnknown')
    expect(action.restore).toBeUndefined()
    expect(action.receipt).toBeUndefined()
    expect(post).toHaveBeenCalledTimes(3)
  })

  it('drops whole old pairs and rejects an unapproved debit even with a valid stream', async () => {
    const { post } = fixture(new Response(start + delta('answer') + tail('answer'), {
      headers: { ...headers, 'X-Chat-Coin': '5', 'X-Chat-Cost-Coin': '1', 'X-Chat-Day-Count': '4' },
    }))
    const context = Array.from({ length: 201 }, (_, i) =>
      ({ id: 'private', role: i % 2 ? 'assistant' as const : 'user' as const, text: String(i) }))
    const accepted = vi.fn(() => true)
    expect(await dispatchChat(terms, 'test', { context, maxCoinCost: 0 }, {
      dispatched: () => true, append: () => true, accepted,
    }, new AbortController().signal)).toEqual({ kind: 'unknown' })
    expect(accepted).not.toHaveBeenCalled()
    const { input } = JSON.parse(String(post.mock.calls[0][1]!.body))
    expect(input).toHaveLength(127)
    expect(input[0]).toEqual({ type: 'message', role: 'user', content: '74' })
    expect(input.at(-1).content).toBe('200')
  })
})
