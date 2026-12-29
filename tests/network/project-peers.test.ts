import { encode } from '@ipld/dag-cbor'
import { once } from 'node:events'
import { setImmediate } from 'node:timers/promises'
import { NetworkClient } from '../../src/network/client'
import { describe, expect, it, vi } from 'vitest'
import { peerIdFromString } from '@libp2p/peer-id'
import { multiaddr } from '@multiformats/multiaddr'
import { CID } from 'multiformats/cid'
import { sha256 } from 'multiformats/hashes/sha2'
import { denyPublicDial } from '../../src/network/browser-addresses'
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
  return {lib, lifetime, events, start, findPeer, findProviders, getConnections, dial, merge}
}

const body = Uint8Array.of(8, 1)
const cid = CID.createV1(0x55, await sha256.digest(body))

// Run the public client path with synthetic verified IPNS and UnixFS results.
function operationFixture() {
  const f = fixture()
  const client = new NetworkClient()
  const node = {start: vi.fn(), stop: vi.fn(), libp2p: f.lib}
  const names = {resolve: async function* () {
    yield {value: '/ipfs/' + cid, record: {data: encode({Sequence: 1})}}
  }}
  const cat = vi.fn(async function* (_cid: CID, _options: {signal: AbortSignal}) { yield body })
  Object.assign(client, {node, names, fs: {cat}})
  let connect!: () => void
  f.findPeer.mockImplementation(() => new Promise(resolve => {
    connect = () => resolve({id: pin, multiaddrs: [addr(1)]})
  }))
  return {...f, client, cat, connect: () => connect()}
}

describe('browser project peering', () => {
  it('finishes an available Operation body while Pin discovery is still pending', async () => {
    vi.useFakeTimers()
    const f = operationFixture()
    try {
      const observed = vi.fn()
      f.client.observeOperation(observed)
      const read = f.client.readOperation()
      await vi.advanceTimersByTimeAsync(0)
      expect(f.findPeer).toHaveBeenCalledOnce()
      expect(f.dial).not.toHaveBeenCalled()
      const beforePin = observed.mock.calls.slice()
      f.connect()
      await expect(read).resolves.toEqual(body)
      expect(beforePin).toEqual([['pending'], [body]])
      expect(f.cat).toHaveBeenCalledWith(cid, expect.objectContaining({offline: false}))
    } finally {
      await f.client.stop()
      vi.useRealTimers()
    }
  })

  it('shares discovery, skips invalid addresses and binds the first reachable WebTransport to the official peer', async () => {
    const f = fixture()
    f.findPeer.mockResolvedValue({id: pin, multiaddrs: [
      host, wt + '/p2p/' + other, wt + '/p2p/' + other + '/p2p-circuit/p2p/' + pin,
      host + '/webtransport' + first, host + '/webtransport' + first + first,
      wt.replace('uEiDM', 'uEi'), wt, wt, addr(2).toString(),
    ].map(value => multiaddr(value))})
    const refresh = f.start()
    refresh()
    refresh()
    await setImmediate()
    expect(f.findPeer).toHaveBeenCalledTimes(1)
    expect(f.findPeer).toHaveBeenCalledWith(pin, expect.objectContaining({useCache: false}))
    expect(f.dial).toHaveBeenCalledOnce()
    expect(f.dial.mock.calls[0][0].map(String)).toEqual([wt, String(addr(2))].map(a => a + '/p2p/' + pin))
    expect(f.merge).toHaveBeenCalledWith(pin, {tags: {'otakuroom-pin': {value: 100}}})
  })

  it('keeps WebTransport candidates when secure WebSocket announcements fill the budget', async () => {
    const f = fixture()
    const sockets = Array.from({length: 7}, (_, i) => multiaddr('/dns4/pin' + i + '.example/tcp/443/tls/ws'))
    f.findPeer.mockResolvedValue({id: pin, multiaddrs: [...sockets, addr(1)]})
    f.start()
    await setImmediate()
    expect(f.dial).toHaveBeenCalledOnce()
    expect(f.dial.mock.calls[0][0].map(String)).toEqual(
      [sockets[0], sockets[1], addr(1)].map(a => a + '/p2p/' + pin))
    expect(f.merge).toHaveBeenCalledOnce()
  })

  it('restricts ordinary public dials to WSS and WT without imposing account peer or pin-pair rules', () => {
    const tcp = '/dns4/provider.example/tcp/4001'
    const onePin = '/dns4/provider.example/udp/4001/quic-v1/webtransport' + first
    for (const route of [tcp + '/tls/ws', tcp + '/wss', onePin, onePin + second]) {
      expect(denyPublicDial(multiaddr(route + '/p2p/' + other))).toBe(false)
    }
    for (const route of [tcp, tcp + '/ws', tcp + '/tls/sni/bad..name/ws', tcp + '/wss/p2p/' + other + '/p2p-circuit',
      '/ip4/127.0.0.1/tcp/443/tls/sni/user.example/ws', wt, '/dns4/provider.example/udp/4001/quic-v1']) {
      expect(denyPublicDial(multiaddr(route)), route).toBe(true)
    }
  })

  it('never keeps an unverified routing result, remote peer or certificate address', async () => {
    for (const failure of ['routing', 'identity', 'certificate']) {
      const f = fixture()
      if (failure === 'routing') f.findPeer.mockResolvedValue({id: other, multiaddrs: [addr(1)]})
      const close = vi.fn()
      const expected = addr(1) + '/p2p/' + pin
      f.dial.mockResolvedValue({status: 'open', remotePeer: failure === 'identity' ? other : pin,
        remoteAddr: multiaddr(failure === 'certificate' ? expected.replace('uEiDM', 'uEiBM') : expected), close})
      f.start()
      await setImmediate()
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
    f.start()
    await vi.waitFor(() => expect(f.dial).toHaveBeenCalledOnce())
    expect(shared.close).not.toHaveBeenCalled()
    expect(f.merge).not.toHaveBeenCalled()
  })

  it('keeps a live secure Pin connection and rediscovers WSS before WT after disconnect', async () => {
    vi.useFakeTimers()
    const f = fixture()
    try {
      const ws = multiaddr('/dns4/example.org/tcp/443/tls/ws/p2p/' + pin)
      f.getConnections.mockReturnValue([{status: 'open', remoteAddr: ws}])
      f.start()
      expect(f.findPeer).not.toHaveBeenCalled()
      f.getConnections.mockReturnValue([])
      f.findPeer.mockResolvedValue({id: pin, multiaddrs: [addr(2), ws, ws, multiaddr('/dns4/example.org/tcp/443/ws')]})
      const disconnect = () => f.events.dispatchEvent(new CustomEvent('connection:close', {detail: {remotePeer: pin}}))
      disconnect()
      disconnect()
      await vi.advanceTimersByTimeAsync(30_000)
      expect(f.dial).toHaveBeenCalledOnce()
      expect(f.dial).toHaveBeenCalledWith([ws, addr(2).encapsulate('/p2p/' + pin)], expect.objectContaining({force: true}))
      disconnect()
      f.lifetime.abort()
      await vi.advanceTimersByTimeAsync(60_000)
      expect(f.findPeer).toHaveBeenCalledOnce()
    } finally { vi.useRealTimers() }
  })

  it('bounds failed candidates and lets public routing proceed, retrying on a later read', async () => {
    const f = operationFixture()
    f.findPeer.mockResolvedValue({id: pin, multiaddrs: Array.from({length: 30}, (_, i) => addr(i+1))})
    f.dial.mockRejectedValue(Error('bad certificate'))
    vi.useFakeTimers()
    try {
      await expect(f.client.readOperation()).resolves.toEqual(body)
      await vi.advanceTimersByTimeAsync(29_999)
      await expect(f.client.readOperation()).resolves.toEqual(body)
      expect(f.dial).toHaveBeenCalledOnce()
      expect(f.dial.mock.calls[0][0]).toHaveLength(6)
      expect(f.merge).not.toHaveBeenCalled()
      await vi.advanceTimersByTimeAsync(1)
      await expect(f.client.readOperation()).resolves.toEqual(body)
      expect(f.findPeer).toHaveBeenCalledTimes(2)
    } finally {
      await f.client.stop()
      vi.useRealTimers()
    }
  })

  it('continues with the verified CID through the normal read path if project discovery fails', async () => {
    const f = operationFixture()
    f.findPeer.mockRejectedValue(Error('offline'))
    f.findProviders.mockImplementation(async function* () { throw Error('offline') })
    const readFile = vi.spyOn(f.client, 'readFile')
    await expect(f.client.readOperation()).resolves.toEqual(body)
    expect(f.findPeer).toHaveBeenCalledOnce()
    expect(readFile).toHaveBeenCalledWith('/ipfs/' + cid, expect.objectContaining({signal: expect.any(AbortSignal)}))
    await f.client.stop()
  })

  it('warms providers independently with a short protection period and bounded discovery', async () => {
    const f = fixture()
    f.findPeer.mockRejectedValue(Error('offline'))
    let count = 0
    f.findProviders.mockImplementationOnce(async function* () {
      for (let i = 0; i < 100; i++) { count++; yield {id: other, multiaddrs: []} }
    }).mockImplementationOnce(async function* () {
      yield {id: pin, multiaddrs: [addr(3)]}
      yield {id: other, multiaddrs: [multiaddr(host + '/webtransport' + first)]}
    })
    f.dial.mockImplementation(async ([remoteAddr]) => ({status: 'open', remotePeer: other, remoteAddr, close: vi.fn()}))
    f.start()
    await vi.waitFor(() => expect(count).toBe(50))
    expect(f.findProviders).toHaveBeenCalledTimes(2)
    expect(f.dial).toHaveBeenCalledOnce()
    expect(f.merge).toHaveBeenCalledWith(other, {tags: {'otakuroom-provider': {value: 10, ttl: 450_000}}})
  })

  it('cancels one Operation reader while a late Pin can still serve the other until node stop', async () => {
    vi.useFakeTimers()
    const f = operationFixture()
    try {
      // In this UnixFS fixture only the newly connected, verified peer has the body.
      f.merge.mockImplementation(() => f.events.dispatchEvent(new Event('connected')))
      f.cat.mockImplementation(async function* (_, {signal}) {
        await once(f.events, 'connected', {signal})
        yield body
      })
      const first = new AbortController()
      const pending = f.client.readOperation(first.signal)
      const second = f.client.readOperation()
      await vi.advanceTimersByTimeAsync(0)
      expect(f.cat).toHaveBeenCalledTimes(2)
      first.abort()
      await expect(pending).rejects.toMatchObject({name: 'AbortError'})
      await vi.advanceTimersByTimeAsync(6_000)
      expect(f.findPeer).toHaveBeenCalledOnce()
      expect(f.dial).not.toHaveBeenCalled()
      f.connect()
      await expect(second).resolves.toEqual(body)
      expect(f.dial).toHaveBeenCalledOnce()
      const signal = f.dial.mock.calls[0][1].signal
      expect(signal.aborted).toBe(false)
    } finally {
      await f.client.stop()
      vi.useRealTimers()
    }
    expect(f.dial.mock.calls[0][1].signal.aborted).toBe(true)
  })
})
