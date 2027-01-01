import { accountSession } from '../account/browser'
import type { ChatAdmission } from '../account/session'
import { p2p } from '../content/schema/user.static.js'
import type { ChatCapability } from './entry'
import { textBytes, type ChatMessage } from './history'
import { readChatStream } from './stream'

type Policy = { url: string; cost: number }

export function decodeChatPolicy(body: Uint8Array): Policy | undefined {
  try {
    const config = p2p.Operation.decode(body).aiServer
    const base = config?.agent?.baseUrl
    const price = config?.perChatCoinCost
    if (!base || base.length > 2048 || !/^https:\/\/[^/]/i.test(base) || /[\s\\?#]/.test(base) ||
        typeof price !== 'number' || !Number.isFinite(price)) return
    const url = new URL(base)
    if (url.username || url.password || url.protocol !== 'https:') return
    url.pathname = url.pathname.replace(/\/+$/, '') + '/plugins/otakuroom/chat'
    return { url: url.href, cost: Math.max(0, price) }
  } catch {
    // A malformed signed record or URL disables this optional capability only.
    return
  }
}

// The browser sends text only. Never forward local IDs, reading history,
// tools or a previous response ID. Keep the newest whole pairs that fit.
function requestBody(context: readonly ChatMessage[], maxCoinCost: number) {
  const input = []
  let units = 0
  let bytes = 0
  for (let i = context.length - 1; i >= 0 && input.length < 128; i--) {
    const { role, text } = context[i]
    const message = { type: 'message', role, content: text }
    units += text.length
    bytes += textBytes(JSON.stringify(message)) + 1
    // Leave room for the fixed envelope and numeric cap.
    if (units > 49152 || text.length > 32768 || bytes > 256 * 1024 - 256) break
    input.push(message)
  }
  if (input.length % 2 === 0) input.pop()
  if (!input.length) throw Error('Chat message too long.')
  return JSON.stringify({ turnId: crypto.randomUUID(), maxCoinCost, input: input.reverse(), stream: true })
}

async function refusal(response: Response): Promise<ChatAdmission> {
  const reader = response.body?.getReader()
  if (!reader) return { kind: 'unknown' }
  try {
    const bytes = new Uint8Array(4096)
    let n = 0
    for (;;) {
      const chunk = await reader.read()
      if (chunk.done) break
      if (chunk.value.length > bytes.length - n) return { kind: 'unknown' }
      bytes.set(chunk.value, n)
      n += chunk.value.length
    }
    const body: unknown = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes.subarray(0, n)))
    if (!body || typeof body !== 'object' || !('code' in body)) return { kind: 'unknown' }
    const { status } = response
    if (status === 402 && body.code === 'payment_required') return { kind: 'refused', reason: 'payment' }
    if (status === 402 && body.code === 'insufficient_coin') return { kind: 'refused', reason: 'insufficient' }
    if (status === 429 && body.code === 'daily_limit') return { kind: 'refused', reason: 'limit' }
    if (status === 409 && body.code === 'busy') return { kind: 'refused', reason: 'busy' }
    if ((status === 401 && body.code === 'invalid_ticket') || (status === 403 && body.code === 'forbidden') ||
        (status === 400 && body.code === 'invalid_request')) return { kind: 'refused', reason: 'refused' }
    // A duplicate or infrastructure failure cannot rule out a prior debit.
    return { kind: 'unknown' }
  } finally {
    // An unreadable or oversized error cannot prove refusal even if cleanup fails.
    void reader.cancel().catch(() => {})
    reader.releaseLock()
  }
}

function amount(value: string | null) {
  return value && /^\d+(?:\.\d+)?(?:e[-+]?\d+)?$/i.test(value) ? Number(value) : NaN
}

export async function dispatchChat(
  terms: Policy, user: string, ...[request, observer, signal]: Parameters<ChatCapability['dispatch']>
): ReturnType<ChatCapability['dispatch']> {
  const { maxCoinCost } = request
  if (maxCoinCost !== 0 && maxCoinCost !== terms.cost) return { kind: 'failed' }
  const body = requestBody(request.context, maxCoinCost)
  const admission = await accountSession.admitChat(user, signal, async ticket => {
    if (signal.aborted || !observer.dispatched()) throw Error('Chat cancelled.')
    const response = await fetch(terms.url, {
      method: 'POST', body, signal, redirect: 'error', credentials: 'omit', referrerPolicy: 'no-referrer',
      cache: 'no-store', headers: {
        Authorization: 'Bearer ' + ticket, 'Content-Type': 'application/json', Accept: 'text/event-stream',
      },
    })
    if (response.status !== 200 && !response.redirected &&
        !response.headers.has('X-Chat-Coin') && !response.headers.has('X-Chat-Cost-Coin') &&
        !response.headers.has('X-Chat-Day-Count') &&
        /^application\/json(?:\s*;|$)/i.test(response.headers.get('content-type') ?? '')) {
      return refusal(response)
    }
    const coin = amount(response.headers.get('X-Chat-Coin'))
    const cost = amount(response.headers.get('X-Chat-Cost-Coin'))
    const dayCount = amount(response.headers.get('X-Chat-Day-Count'))
    if (response.status !== 200 || response.redirected || !Number.isFinite(coin) || !Number.isFinite(cost) || cost > maxCoinCost ||
        !Number.isSafeInteger(dayCount) || dayCount < 1) {
      // No valid receipt. Cancelling the body cannot undo an admission.
      void response.body?.cancel().catch(() => {})
      return { kind: 'unknown' }
    }
    return { kind: 'admitted', coin, cost, dayCount, response }
  })
  if (admission.kind === 'refused' && admission.reason === 'payment') {
    return !maxCoinCost && terms.cost > 0 ? { ...admission, price: terms.cost } : { kind: 'refused' }
  }
  if (admission.kind !== 'admitted') return admission
  if (!observer.accepted({ cost: admission.cost, dayCount: admission.dayCount })) {
    // Already superseded. No consumer remains even when cancellation fails.
    void admission.response.body?.cancel().catch(() => {})
    return { kind: 'unknown' }
  }
  return readChatStream(admission.response, observer, signal)
}
