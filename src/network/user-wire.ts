import type { HeliaWithLibp2p } from '@helia/libp2p/light'
import { peerIdFromString } from '@libp2p/peer-id'
import { PurchaseBlockedBeforeSend } from '../account/session'
import { p2p } from '../content/schema/user.static.js'
import { abortScope, waitFor } from './abort-scope'
import { browserAddresses } from './browser-addresses'

export const userProtocol = '/otaku-room/user-web/1.0.0'
export const officialOperation = '/ipns/k51qzi5uqu5djoqaebkzgrn2c2j1zzystvbiaubc5uvqtk0wfe489wt3kwx0r9'
export const maxUserMessage = 256 * 1024

export interface UserChannel {
  request(method: string, bytes: Uint8Array, signal?: AbortSignal, beforeSend?: () => void): Promise<Uint8Array>
}

export function operationEndpoint(bytes: Uint8Array) {
  const server = p2p.Operation.decode(bytes).userServer
  if (!server?.webPeerId) throw new Error('No Web user server is advertised.')
  const peer = peerIdFromString(server.webPeerId)
  if (peer.type === 'url' || server.peerId && peer.equals(peerIdFromString(server.peerId))) {
    throw new Error('Expected an independent Web user server peer.')
  }
  const addresses = browserAddresses(peer, server.webPeerAddrs ?? [])
  if (addresses.length === 0) throw new Error('The Web user server has no browser WSS or WebTransport address.')
  return {peer, addresses}
}

export function frameRequest(method: string, bytes: Uint8Array): Uint8Array {
  if (!/^[a-z][a-z_]{0,63}$/.test(method) || bytes.byteLength > maxUserMessage) {
    throw new RangeError('Invalid user request size.')
  }
  // Two big-endian length-prefixed fields. Method names are strictly ASCII.
  const payload = 8 + method.length
  const frame = new Uint8Array(payload + bytes.byteLength)
  const view = new DataView(frame.buffer)
  view.setUint32(0, method.length)
  new TextEncoder().encodeInto(method, frame.subarray(4))
  view.setUint32(payload - 4, bytes.byteLength)
  frame.set(bytes, payload)
  return frame
}

type ReplyChunk = {byteLength: number; subarray(): Uint8Array}

export async function readReply(stream: AsyncIterable<ReplyChunk>): Promise<Uint8Array> {
  const prefix = new Uint8Array(4)
  let body: Uint8Array | undefined
  let filled = 0
  for await (const chunk of stream) {
    if (chunk.byteLength > maxUserMessage + prefix.length) throw new Error('Oversized user reply.')
    let data = chunk.subarray()
    if (!body) {
      const used = Math.min(data.length, prefix.length - filled)
      prefix.set(data.subarray(0, used), filled)
      filled += used
      if (filled < prefix.length) continue
      const size = new DataView(prefix.buffer).getUint32(0)
      if (size > maxUserMessage) throw new Error('Oversized user reply.')
      body = new Uint8Array(size)
      data = data.subarray(used)
      filled = 0
    }
    if (data.length > body.length - filled) throw new Error('Unexpected bytes after user reply.')
    body.set(data, filled)
    filled += data.length
  }
  if (!body || body.length !== filled) throw new Error('Incomplete user reply.')
  return body
}

type Network = Pick<HeliaWithLibp2p['libp2p'], 'getConnections' | 'dial'>
type Connection = ReturnType<Network['getConnections']>[number]
type Endpoint = ReturnType<typeof operationEndpoint>

function matches(connection: Connection, endpoint?: Endpoint) {
  return !!endpoint && connection.remotePeer.equals(endpoint.peer) &&
    endpoint.addresses.some(address => address.equals(connection.remoteAddr))
}

/** Pin the whole session to one authenticated Web connection, including rechecks at dispatch. */
export async function connectUserServer(
  network: Network, endpoint: Endpoint, lifetime: AbortSignal, current: () => Endpoint | undefined,
): Promise<UserChannel> {
  const dial = abortScope(30_000, lifetime)
  let connection: Connection
  try {
    dial.signal.throwIfAborted()
    const existing = network.getConnections(endpoint.peer).find(link => link.status === 'open' && matches(link, endpoint))
    connection = existing ?? await network.dial(endpoint.addresses, {force: true, signal: dial.signal})
    dial.signal.throwIfAborted()
    if (!matches(connection, endpoint)) {
      await connection.close({signal: dial.signal})
      throw new Error('User server transport identity mismatch.')
    }
    if (!matches(connection, current())) throw new Error('User server changed during connection.')
  } finally {
    dial.dispose()
  }

  return {
    async request(method, bytes, caller, beforeSend) {
      const mutation = method === 'buy_scene' || method === 'buy_attachment' || method === 'exchange_reward'
      const deadline = abortScope(30_000, lifetime)
      const sending = abortScope(undefined, deadline.signal, caller)
      // Navigation may cancel an unsent mutation. Once attempted, its receipt
      // belongs to the account for the rest of this same absolute deadline.
      const reply = mutation ? deadline.signal : sending.signal
      let stream: Awaited<ReturnType<Connection['newStream']>> | undefined
      let dispatched = false
      function check() {
        sending.signal.throwIfAborted()
        if (!matches(connection, current())) throw new Error('User server is no longer authorized.')
        try {
          beforeSend?.()
        } catch (error) {
          // This synchronous guard belongs to the account and catalog. Preserve
          // its refusal separately from any transport diagnostics.
          if (!mutation || error instanceof PurchaseBlockedBeforeSend) throw error
          throw new PurchaseBlockedBeforeSend(error instanceof Error ? error.message : undefined)
        }
        sending.signal.throwIfAborted()
      }
      let cancelled = false
      function cancel() {
        if (!stream || cancelled) return
        cancelled = true
        stream.abort(new Error('User request cancelled.'))
      }
      try {
        check()
        const frame = frameRequest(method, bytes)
        const opening = connection.newStream(userProtocol, {signal: sending.signal}).then(opened => {
          stream = opened
          // Protocol negotiation can finish after its caller has left.
          if (sending.signal.aborted) cancel()
          return opened
        })
        stream = await waitFor(opening, sending.signal)
        check()
        reply.addEventListener('abort', cancel, {once: true})
        dispatched = true
        if (!stream.send(frame)) await stream.onDrain({signal: reply})
        await stream.close({signal: reply})
        return await waitFor(readReply(stream), reply)
      } catch (error) {
        cancel()
        // Only failures before invoking send can release a pending ledger entry.
        // Even an exception thrown by send itself leaves the outcome unknown.
        if (mutation && !dispatched && !(error instanceof PurchaseBlockedBeforeSend)) {
          throw new PurchaseBlockedBeforeSend('User request cancelled before sending.')
        }
        if (dispatched && error instanceof PurchaseBlockedBeforeSend) throw new Error('User request outcome unknown.')
        throw error
      } finally {
        reply.removeEventListener('abort', cancel)
        sending.dispose()
        deadline.dispose()
      }
    },
  }
}
