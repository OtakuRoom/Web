import type { HeliaWithLibp2p } from '@helia/libp2p/light'
import { peerIdFromString } from '@libp2p/peer-id'
import type { Multiaddr } from '@multiformats/multiaddr'
import { CID } from 'multiformats/cid'
import { abortScope, waitFor } from './abort-scope'
import { browserAddresses } from './browser-addresses'

const pin = peerIdFromString('12D3KooWFhSEiH4U5EzsEXgAuVkvhnG4V4QSDi8rFpRqFwAh997J')
// Kubo canonicalizes the padding bits of the App's discovery CIDs.
const anchors = [
  CID.parse('bafybeiawr4vicwej2xkvwvnf2mf3lzthisistheotakuroomanchorhase'),
  CID.parse('bafybeic2p6d32in76ezwp57qazmo46thisistheotakuroomanchorhase'),
]

type Network = Pick<HeliaWithLibp2p['libp2p'],
  'peerRouting' | 'contentRouting' | 'getConnections' | 'dial' | 'peerStore' | 'addEventListener'>

function candidates(id: typeof pin, addresses: Multiaddr[]) {
  return browserAddresses(id, addresses.slice(0, 50), id.equals(pin)).slice(0, 6)
}

async function protectPeer(network: Network, id: typeof pin, routes: Multiaddr[], signal: AbortSignal) {
  signal.throwIfAborted()
  if (!routes.length) return false
  const primary = pin.equals(id)
  // A single dial preserves libp2p's per-address fallback budget. Another
  // Bitswap operation may already own the returned connection.
  const link = await network.dial(routes, {signal, force: primary}).catch(() => {
    // A failed candidate is only a missed routing hint. Never tag it.
    return undefined
  })
  signal.throwIfAborted()
  if (link?.status !== 'open' || !id.equals(link.remotePeer) ||
      !routes.some(address => address.equals(link.remoteAddr))) return false
  const tags = primary ? {'otakuroom-pin': {value: 100}} : {'otakuroom-provider': {value: 10, ttl: 450_000}}
  await network.peerStore.merge(id, {tags})
  return true
}

async function findPin(network: Network, lifetime: AbortSignal) {
  const scope = abortScope(25_000, lifetime)
  try {
    const info = await network.peerRouting.findPeer(pin, {signal: scope.signal, useCache: false})
    if (info.id.equals(pin)) await protectPeer(network, pin, candidates(pin, info.multiaddrs), scope.signal)
  } finally {
    scope.dispose()
  }
}

async function findProvider(network: Network, cid: CID, lifetime: AbortSignal) {
  const scope = abortScope(10_000, lifetime)
  try {
    let remaining = 50
    let dials = 5
    const providers = network.contentRouting.findProviders(cid, {signal: scope.signal})
    for await (const {id, multiaddrs} of providers) {
      scope.signal.throwIfAborted()
      if (!pin.equals(id)) {
        const routes = candidates(id, multiaddrs)
        if (routes.length) {
          if (await protectPeer(network, id, routes, scope.signal)) return
          if (--dials === 0) return
        }
      }
      if (--remaining === 0) return
    }
  } finally {
    scope.dispose()
  }
}

/** Begin independent routing hints. Only a short Pin wait is on the Operation path. */
export function startProjectPeering(network: Network, lifetime: AbortSignal) {
  let pending: Promise<void> | undefined
  let nextLookup = 0
  let reconnect: ReturnType<typeof setTimeout> | undefined

  function refresh() {
    if (lifetime.aborted || pending || Date.now() < nextLookup) return
    const connected = network.getConnections(pin).some(link =>
      link.status === 'open' && browserAddresses(pin, [link.remoteAddr]).length > 0)
    if (connected) return
    nextLookup = Date.now() + 30_000
    pending = findPin(network, lifetime).catch(() => {
      // Pin is optional. The normal verified Bitswap path remains available.
    }).finally(() => { pending = undefined })
  }

  if (!lifetime.aborted) {
    network.addEventListener('connection:close', ({detail}) => {
      if (!detail.remotePeer.equals(pin) || reconnect !== undefined || lifetime.aborted) return
      reconnect = setTimeout(() => {
        reconnect = undefined
        refresh()
      }, Math.max(1_000, nextLookup - Date.now()))
    }, {signal: lifetime})
    lifetime.addEventListener('abort', () => clearTimeout(reconnect), {once: true})
    refresh()
    for (const anchor of anchors) {
      void findProvider(network, anchor, lifetime).catch(() => {
        // Anchors advertise providers only. No actual content depends on these lookups.
      })
    }
  }

  return async (signal: AbortSignal) => {
    signal.throwIfAborted()
    lifetime.throwIfAborted()
    refresh()
    if (!pending) return
    const grace = abortScope(5_000, signal, lifetime)
    try {
      await waitFor(pending, grace.signal)
    } catch (error) {
      signal.throwIfAborted()
      lifetime.throwIfAborted()
      if (!grace.signal.aborted) throw error
    } finally {
      grace.dispose()
    }
  }
}
