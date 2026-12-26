import { encode } from '@ipld/dag-cbor'
import { NetworkClient } from '../../src/network/client'
import { describe, expect, it, vi } from 'vitest'
import { peerIdFromString } from '@libp2p/peer-id'
import { multiaddr } from '@multiformats/multiaddr'
import { startProjectPeering } from '../../src/network/project-peers'

const pin = peerIdFromString('12D3KooWFhSEiH4U5EzsEXgAuVkvhnG4V4QSDi8rFpRqFwAh997J')
const other = peerIdFromString('12D3KooWBA3FCXd5bLFGejGJZDpLgUZotC2tgetbRSn6NPGUQaoL')
const host = '/ip4/127.0.0.1/udp/47815/quic-v1'
const first = '/certhash/uEiDMHvzk-J0XPTmoTjwhuTNeVOv8xcSqLX0dxz-jDOOHcQ'
const second = '/certhash/uEiBfI0Ud4GMHlWnEuo9GrJYIvUjAzJaWc1BsN6PLNAtwnQ'
const wt = host + '/webtransport' + first + second
const addr = (port: number) => multiaddr(wt.replace('47815', String(port)))

function fixture() {
  const lifetime = new AbortController()
  const findPeer = vi.fn(async () => ({id: pin, multiaddrs: [addr(1)]}))
  const findProviders = vi.fn(async function* (): AsyncGenerator<{id: typeof pin; multiaddrs: ReturnType<typeof addr>[]}> {})
  const dial = vi.fn(async (addresses: ReturnType<typeof addr>[], _options: {signal: AbortSignal}) =>
    ({status: 'open', remotePeer: pin, remoteAddr: addresses.at(-1)!, close: vi.fn()}))
  const merge = vi.fn()
  const getConnections = vi.fn(() => [] as {status: string; remoteAddr: ReturnType<typeof addr>}[])
  const events = new EventTarget()
  const lib = {addEventListener: events.addEventListener.bind(events), peerRouting: {findPeer}, contentRouting: {findProviders}, getConnections, dial, peerStore: {merge}}
  const start = () => startProjectPeering(lib as unknown as Parameters<typeof startProjectPeering>[0], lifetime.signal)
  return {lifetime, events, start, findPeer, findProviders, getConnections, dial, merge}
}

describe('browser project peering', () => {
  it('shares discovery, skips invalid addresses and binds the first reachable WebTransport to the official peer', async () => {
    const f = fixture()
    f.findPeer.mockResolvedValue({id: pin, multiaddrs: [
      host, wt + '/p2p/' + other, wt + '/p2p/' + other + '/p2p-circuit/p2p/' + pin,
      host + '/webtransport' + first, host + '/webtransport' + first + first,
      wt.replace('uEiDM', 'uEi'), wt, wt, addr(2).toString(),
    ].map(value => multiaddr(value))})
    const ready = f.start()
    await Promise.all([ready(f.lifetime.signal), ready(f.lifetime.signal)])
    expect(f.findPeer).toHaveBeenCalledTimes(1)
    expect(f.findPeer).toHaveBeenCalledWith(pin, expect.objectContaining({useCache: false}))
    expect(f.dial).toHaveBeenCalledOnce()
    expect(f.dial.mock.calls[0][0].map(String)).toEqual([wt, String(addr(2))].map(a => a + '/p2p/' + pin))
    expect(f.merge).toHaveBeenCalledWith(pin, {tags: {'otakuroom-pin': {value: 100}}})
  })

  it('never keeps an unverified routing result, remote peer or certificate address', async () => {
    for (const failure of ['routing', 'identity', 'certificate']) {
      const f = fixture()
      if (failure === 'routing') f.findPeer.mockResolvedValue({id: other, multiaddrs: [addr(1)]})
      const close = vi.fn()
      const expected = addr(1) + '/p2p/' + pin
      f.dial.mockResolvedValue({status: 'open', remotePeer: failure === 'identity' ? other : pin,
        remoteAddr: multiaddr(failure === 'certificate' ? expected.replace('uEiDM', 'uEiBM') : expected), close})
      await f.start()(f.lifetime.signal)
      expect(f.merge).not.toHaveBeenCalled()
      if (failure === 'routing') expect(f.dial).not.toHaveBeenCalled()
      expect(close).not.toHaveBeenCalled()
    }
  })

  it('leaves a shared Bitswap connection alone if libp2p reuses it for a provider hint', async () => {
    const f = fixture()
    f.findPeer.mockRejectedValue(Error('offline'))
    f.findProviders.mockImplementationOnce(async function* () {
      yield {id: other, multiaddrs: [addr(4)]}
    })
    const shared = {status: 'open', remotePeer: other, remoteAddr: multiaddr('/dns4/example.org/tcp/443/tls/ws/p2p/' + other), close: vi.fn()}
    f.dial.mockResolvedValue(shared)
    await f.start()(f.lifetime.signal)
    await vi.waitFor(() => expect(f.dial).toHaveBeenCalledOnce())
    expect(shared.close).not.toHaveBeenCalled()
    expect(f.merge).not.toHaveBeenCalled()
  })

  it('rediscovers rotated Pin addresses once after disconnect, without reusing a WebSocket', async () => {
    vi.useFakeTimers()
    const f = fixture()
    try {
      const ws = multiaddr('/dns4/example.org/tcp/443/tls/ws/p2p/' + pin)
      f.getConnections.mockReturnValue([{status: 'open', remoteAddr: ws}])
      await f.start()(f.lifetime.signal)
      expect(f.dial).toHaveBeenCalledWith([addr(1).encapsulate('/p2p/' + pin)], expect.objectContaining({force: true}))
      f.findPeer.mockResolvedValue({id: pin, multiaddrs: [ws, addr(2)]})
      const disconnect = () => f.events.dispatchEvent(new CustomEvent('connection:close', {detail: {remotePeer: pin}}))
      disconnect()
      disconnect()
      await vi.advanceTimersByTimeAsync(30_000)
      expect(f.dial).toHaveBeenCalledTimes(2)
      expect(f.dial.mock.calls[1][0].map(String)).toEqual([addr(2) + '/p2p/' + pin])
      disconnect()
      f.lifetime.abort()
      await vi.advanceTimersByTimeAsync(60_000)
      expect(f.findPeer).toHaveBeenCalledTimes(2)
    } finally { vi.useRealTimers() }
  })

  it('bounds failed candidates and lets public routing proceed, retrying on a later read', async () => {
    const f = fixture()
    f.findPeer.mockResolvedValue({id: pin, multiaddrs: Array.from({length: 30}, (_, i) => addr(i+1))})
    f.dial.mockRejectedValue(Error('bad certificate'))
    const ready = f.start()
    await ready(f.lifetime.signal)
    await ready(f.lifetime.signal)
    expect(f.dial).toHaveBeenCalledOnce()
    expect(f.dial.mock.calls[0][0]).toHaveLength(6)
    expect(f.merge).not.toHaveBeenCalled()
    const now = vi.spyOn(Date, 'now').mockReturnValue(Date.now()+60_000)
    try {
      await ready(f.lifetime.signal)
      expect(f.findPeer).toHaveBeenCalledTimes(2)
    } finally { now.mockRestore() }
  })

  it('continues with the verified CID through the normal read path if project discovery fails', async () => {
    const client = new NetworkClient()
    const path = '/ipfs/bafybeiawr4vicwej2xkvwvnf2mf3lzthisistheotakuroomanchorhase'
    const node = {
      start: vi.fn(), stop: vi.fn(),
      libp2p: {
        getConnections: () => [], addEventListener: vi.fn(),
        peerRouting: {findPeer: vi.fn().mockRejectedValue(Error('offline'))},
        contentRouting: {findProviders: vi.fn().mockImplementation(async function* () { throw Error('offline') })},
      },
    }
    const names = {resolve: async function* () { yield {value: path, record: {data: encode({Sequence: 1})}} }}
    const readFile = vi.fn().mockResolvedValue(Uint8Array.of(3))
    Object.assign(client, {node, names, readFile})
    await expect(client.readOperation()).resolves.toEqual(Uint8Array.of(3))
    expect(node.libp2p.peerRouting.findPeer).toHaveBeenCalledOnce()
    expect(readFile).toHaveBeenCalledWith(path, expect.objectContaining({signal: expect.any(AbortSignal)}))
    await client.stop()
  })

  it('warms providers independently with a short protection period and bounded discovery', async () => {
    const f = fixture()
    f.findPeer.mockRejectedValue(Error('offline'))
    let count = 0
    f.findProviders.mockImplementationOnce(async function* () {
      for (let i = 0; i < 100; i++) { count++; yield {id: other, multiaddrs: []} }
    }).mockImplementationOnce(async function* () {
      yield {id: pin, multiaddrs: [addr(3)]}
      yield {id: other, multiaddrs: [addr(4)]}
    })
    f.dial.mockImplementation(async ([remoteAddr]) => ({status: 'open', remotePeer: other, remoteAddr, close: vi.fn()}))
    await f.start()(f.lifetime.signal)
    await vi.waitFor(() => expect(count).toBe(50))
    expect(f.findProviders).toHaveBeenCalledTimes(2)
    expect(f.dial).toHaveBeenCalledOnce()
    expect(f.merge).toHaveBeenCalledWith(other, {tags: {'otakuroom-provider': {value: 10, ttl: 450_000}}})
  })

  it('cancels only the waiting reader and stops discovery with the node', async () => {
    const f = fixture()
    let finish!: () => void
    f.findPeer.mockImplementation(() => new Promise(resolve => {
      finish = () => resolve({id: pin, multiaddrs: [addr(1)]})
    }))
    const wait = f.start()
    const first = new AbortController()
    const pending = wait(first.signal)
    first.abort()
    await expect(pending).rejects.toMatchObject({name: 'AbortError'})
    const second = wait(f.lifetime.signal)
    finish()
    await second
    expect(f.dial).toHaveBeenCalledOnce()
    const signal = f.dial.mock.calls[0][1].signal
    expect(signal.aborted).toBe(false)
    f.lifetime.abort()
    expect(signal.aborted).toBe(true)
  })
})
