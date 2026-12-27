import type { HeliaWithLibp2p } from '@helia/libp2p/light'
import { peerIdFromString } from '@libp2p/peer-id'
import type { Multiaddr } from '@multiformats/multiaddr'
import { CID } from 'multiformats/cid'
import { browserAddresses } from './browser-addresses'
import { abortScope } from './abort-scope'

// The App's project bootstrap and discovery anchors. Addresses and certificates rotate.
const pin = peerIdFromString('12D3KooWFhSEiH4U5EzsEXgAuVkvhnG4V4QSDi8rFpRqFwAh997J')
// Kubo's canonical base32 spellings (the App's final padding bits are non-zero).
const anchors = [
  'bafybeiawr4vicwej2xkvwvnf2mf3lzthisistheotakuroomanchorhase',
  'bafybeic2p6d32in76ezwp57qazmo46thisistheotakuroomanchorhase',
]
type Network = Pick<HeliaWithLibp2p['libp2p'], 'peerRouting' | 'contentRouting' | 'getConnections' | 'dial' | 'peerStore' | 'addEventListener'>

function routes(peer: typeof pin, addresses: Multiaddr[]) {
  // Submit the complete bounded list once. libp2p coalesces separate calls
  // for the same peer and enforces the timeout of each address in its queue.
  return browserAddresses(peer, addresses.slice(0, 50), peer.equals(pin)).slice(0, 6)
}

async function connect(network: Network, peer: typeof pin, candidates: Multiaddr[], signal: AbortSignal) {
  if (!candidates.length) return false
  signal.throwIfAborted()
  const connection = await network.dial(candidates, {signal, force: peer.equals(pin)}).catch(() => undefined)
  // dial can return a shared Bitswap connection on another transport.
  // Only tag an exact match. We do not own the connection to close it.
  return connection?.status === 'open' && connection.remotePeer.equals(peer) &&
    candidates.some(a => a.equals(connection.remoteAddr))
}

async function connectPin(network: Network, lifetime: AbortSignal) {
  const scope = abortScope(25_000, lifetime)
  const signal = scope.signal
  try {
    const info = await network.peerRouting.findPeer(pin, {signal, useCache: false})
    if (info.id.equals(pin) && await connect(network, pin, routes(pin, info.multiaddrs), signal)) {
      signal.throwIfAborted()
      // Protect against pruning without asking libp2p to redial unfiltered cached addresses.
      await network.peerStore.merge(pin, {tags: {'otakuroom-pin': {value: 100}}})
    }
  } finally { scope.dispose() }
}

async function connectProvider(network: Network, anchor: string, lifetime: AbortSignal) {
  const scope = abortScope(10_000, lifetime)
  const signal = scope.signal
  try {
    let seen = 0
    let attempts = 0
    // Browser budget: at most one extra connection per anchor, never fetch the anchor.
    for await (const {id, multiaddrs} of network.contentRouting.findProviders(CID.parse(anchor), {signal})) {
      signal.throwIfAborted()
      const candidates = id.equals(pin) ? [] : routes(id, multiaddrs)
      if (candidates.length) attempts++
      if (candidates.length && await connect(network, id, candidates, signal)) {
        signal.throwIfAborted()
        await network.peerStore.merge(id, {tags: {'otakuroom-provider': {value: 10, ttl: 450_000}}})
        break
      }
      if (++seen >= 50 || attempts >= 5) break
    }
  } finally { scope.dispose() }
}

export function startProjectPeering(network: Network, lifetime: AbortSignal) {
  let pending: Promise<void> | undefined
  let retryAfter = 0
  function warm() {
    if (pending || lifetime.aborted || Date.now() < retryAfter) return
    if (network.getConnections(pin).some(c => c.status === 'open' && browserAddresses(pin, [c.remoteAddr]).length)) return
    retryAfter = Date.now() + 30_000
    pending = connectPin(network, lifetime).catch(() => { /* Public routing remains available. */ }).finally(() => { pending = undefined })
  }
  // A peer may have other open connections. Recheck the actual secure route when
  // a connection closes, respecting the same retry budget as Operation reads.
  let retry: ReturnType<typeof setTimeout> | undefined
  network.addEventListener('connection:close', ({detail}) => {
    if (!detail.remotePeer.equals(pin) || retry != null) return
    retry = setTimeout(() => {
      retry = undefined
      warm()
    }, Math.max(1_000, retryAfter - Date.now()))
  }, {signal: lifetime})
  lifetime.addEventListener('abort', () => clearTimeout(retry), {once: true})
  warm()
  for (const anchor of anchors) {
    void connectProvider(network, anchor, lifetime).catch(() => { /* Anchors are independent hints. */ })
  }

  // Resolve IPNS concurrently. A slow or missing Pin must leave time for
  // ordinary Bitswap discovery; cancelling one read cannot cancel shared work.
  return async (signal: AbortSignal) => {
    signal.throwIfAborted()
    warm()
    const connecting = pending
    if (!connecting) return
    const scope = abortScope(5_000, signal)
    const stop = scope.signal
    try {
      await new Promise<void>(resolve => {
        const done = () => {
          stop.removeEventListener('abort', done)
          resolve()
        }
        if (stop.aborted) done()
        else stop.addEventListener('abort', done, {once: true})
        connecting.then(done)
      })
      signal.throwIfAborted()
    } finally { scope.dispose() }
  }
}
