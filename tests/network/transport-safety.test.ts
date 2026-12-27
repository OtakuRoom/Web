import { encode } from '@ipld/dag-cbor'
import { multiaddr } from '@multiformats/multiaddr'
import { CID } from 'multiformats/cid'
import { sha256 } from 'multiformats/hashes/sha2'
import { expect, it, vi } from 'vitest'
import { PurchaseBlockedBeforeSend } from '../../src/account/session'
import { p2p, user } from '../../src/content/schema/user.static.js'
import { denyPublicDial } from '../../src/network/browser-addresses'
import { NetworkClient } from '../../src/network/client'
import { MediaBlockstore } from '../../src/network/media-blockstore'
import { isTransientRead, retryRead } from '../../src/network/read-retry'
import { UserAccountClient } from '../../src/network/user-account'
import { operationEndpoint } from '../../src/network/user-wire'

const cid = CID.createV1(0x55, await sha256.digest(Uint8Array.of(4)))
const path = '/ipfs/' + cid

it('keeps WebTransport public routes on public hosts with valid certificate hashes', () => {
  const pin = '/certhash/uEiDMHvzk-J0XPTmoTjwhuTNeVOv8xcSqLX0dxz-jDOOHcQ'
  const route = (host: string, hash = pin) =>
    multiaddr('/dns4/' + host + '/udp/443/quic-v1/webtransport' + hash)
  expect(denyPublicDial(route('provider.example'))).toBe(false)
  for (const host of ['127.0.0.1', 'localhost.', 'provider.localhost', '127.1']) {
    expect(denyPublicDial(route(host))).toBe(true)
  }
  expect(denyPublicDial(route('provider.example', pin.slice(0, -4)))).toBe(true)
})

it('drops a completed read after its caller leaves and classifies wrapped Bitswap failures conservatively', async () => {
  const controller = new AbortController()
  const read = vi.fn(async () => {
    controller.abort()
    return new Uint8Array(1)
  })
  await expect(retryRead(read, controller.signal)).rejects.toMatchObject({ name: 'AbortError' })
  expect(read).toHaveBeenCalledOnce()
  const loadFailure = (...errors: Error[]) => Object.assign(new AggregateError(errors), {name: 'LoadBlockFailedError'})
  const timeout = new DOMException('Stalled', 'TimeoutError')
  expect(isTransientRead(loadFailure(timeout))).toBe(true)
  expect(isTransientRead(loadFailure(timeout, Error('Invalid block')))).toBe(false)
  expect(isTransientRead(loadFailure())).toBe(false)
})

it('keeps cached bytes immutable and does not let queued iterators follow a new cache generation', async () => {
  const store = new MediaBlockstore()
  await store.put(cid, Uint8Array.of(4))
  const [first] = [...store.get(cid)]
  first[0] = 33
  expect([...store.get(cid)][0]).toEqual(Uint8Array.of(4))
  const queued = store.get(cid)
  const listing = [...store.getAll()][0]
  store.clear()
  await store.put(cid, Uint8Array.of(4))
  expect(() => queued.next()).toThrow(expect.objectContaining({ name: 'AbortError' }))
  expect(() => listing.bytes.next()).toThrow(expect.objectContaining({ name: 'AbortError' }))
})

it('rejects early EOF within an advertised range before allowing a partial video chunk downstream', async () => {
  const client = new NetworkClient()
  const fs = {
    stat: async () => ({cid, type: 'file', size: 100n}),
    cat: async function* () { yield Uint8Array.of(4) },
  }
  Object.assign(client, { start: async () => {}, fs })
  await expect(client.readFileRange(path, { offset: 98, length: 4 })).rejects.toMatchObject({name: 'UnexpectedEOFError'})
  await expect(client.readFileRange(path, { offset: 99, length: 4 })).resolves.toEqual(Uint8Array.of(4))
})

function operationFixture() {
  const client = new NetworkClient()
  const observe = vi.fn()
  client.observeOperation(observe)
  const peer = '12D3KooWBA3FCXd5bLFGejGJZDpLgUZotC2tgetbRSn6NPGUQaoL'
  let sequence = 1
  const body = () => p2p.Operation.encode({
    userServer: { webPeerId: peer, webPeerAddrs: ['/dns4/server' + sequence + '.example/tcp/443/wss'] },
  }).finish()
  const resolve = vi.fn(async function* () {
    yield {record: {data: encode({Sequence: sequence})}, value: path + '/' + sequence}
  })
  Object.assign(client, {start: async () => {}, names: {resolve}, readFile: async () => body()})
  return {client, observe, resolve, endpoint: operationEndpoint(body()), advance: () => { sequence++ }}
}

it('ignores a slow resolver failure after a newer verified Operation has already reached the catalog', async () => {
  const {client, observe, resolve, advance} = operationFixture()
  let refuse!: (error: Error) => void
  resolve.mockImplementationOnce(async function* () {
    await new Promise<never>((_, reject) => { refuse = reject })
  })
  const old = client.readOperation()
  await vi.waitFor(() => expect(resolve).toHaveBeenCalledOnce())
  advance()
  const current = await client.readOperation()
  refuse(Error('Stale resolution'))
  await expect(old).rejects.toThrow('Stale resolution')
  expect(observe.mock.calls).toEqual([['pending'], [current]])
})

it('stops an unsent debit if the signed server address changes during stream negotiation', async () => {
  const {client, endpoint, advance} = operationFixture()
  const send = vi.fn()
  const abort = vi.fn()
  const connection = {
    remotePeer: endpoint.peer, remoteAddr: endpoint.addresses[0], status: 'open',
    newStream: async () => {
      advance()
      await client.readOperation()
      return {send, abort}
    },
  }
  Object.assign(client, {node: {libp2p: {getConnections: () => [connection]}}})
  const channel = await client.openUserChannel()
  await expect(channel.request('buy_scene', Uint8Array.of(1))).rejects.toBeInstanceOf(PurchaseBlockedBeforeSend)
  expect(send).not.toHaveBeenCalled()
  expect(abort).toHaveBeenCalledOnce()
})

it('rechecks invitation consent on the negotiated stream before writing the request', async () => {
  const {client, endpoint} = operationFixture()
  const stream = {abort: vi.fn(), send: vi.fn()}
  let consent = true
  const connection = {
    remotePeer: endpoint.peer, remoteAddr: endpoint.addresses[0], status: 'open',
    newStream: async () => {
      consent = false
      return stream
    },
  }
  Object.assign(client, {node: {libp2p: {getConnections: () => [connection]}}})
  const channel = await client.openUserChannel()
  const signInId = 'x'.repeat(32)
  const response = user.UserServerResponse
  const adapter = new UserAccountClient({
    peerIdentity: async () => 'fixture-peer',
    openUserChannel: async () => ({
      async request(method, ...args) {
        if (method === 'connect') return response.encode({connectResponse: {clientId: 'local'}}).finish()
        if (method === 'sign_in') return response.encode({
          signInResponse: {userId: 'viewer', signInId, coinInfo: {coin: 9}},
        }).finish()
        return channel.request(method, ...args)
      },
    }),
  })
  await adapter.signIn('device', signInId)
  await expect(adapter.exchangeInvitation('io2r' + 'b'.repeat(26), undefined, () => {
    if (!consent) throw new PurchaseBlockedBeforeSend()
  })).rejects.toBeInstanceOf(PurchaseBlockedBeforeSend)
  expect(stream.send).not.toHaveBeenCalled()
  expect(stream.abort).toHaveBeenCalledOnce()
})

it('cancels a waiting exchange without writing to a stream that opens late', async () => {
  const {client, endpoint} = operationFixture()
  const caller = new AbortController()
  const stream = {abort: vi.fn(), send: vi.fn()}
  let opened!: () => void
  const connection = {
    remotePeer: endpoint.peer, remoteAddr: endpoint.addresses[0], status: 'open',
    newStream: () => new Promise(resolve => { opened = () => resolve(stream) }),
  }
  Object.assign(client, {node: {libp2p: {getConnections: () => [connection]}}})
  const channel = await client.openUserChannel()
  const result = channel.request('exchange_reward', Uint8Array.of(1), caller.signal)
  caller.abort()
  await expect(result).rejects.toBeInstanceOf(PurchaseBlockedBeforeSend)
  opened()
  await vi.waitFor(() => expect(stream.abort).toHaveBeenCalledOnce())
  expect(stream.send).not.toHaveBeenCalled()
})

it('drains an invitation receipt after the user leaves and never reports a dispatched write as unsent', async () => {
  const {client, endpoint} = operationFixture()
  const caller = new AbortController()
  const stream = {
    send: vi.fn(() => { caller.abort(); return true }),
    close: vi.fn(), abort: vi.fn(),
    async *[Symbol.asyncIterator]() { yield Uint8Array.of(0, 0, 0, 1, 9) },
  }
  const connection = {
    remotePeer: endpoint.peer, remoteAddr: endpoint.addresses[0], status: 'open',
    newStream: async () => stream,
  }
  Object.assign(client, {node: {libp2p: {getConnections: () => [connection]}}})
  const channel = await client.openUserChannel()
  await expect(channel.request('exchange_reward', Uint8Array.of(1), caller.signal)).resolves.toEqual(Uint8Array.of(9))
  expect(stream.abort).not.toHaveBeenCalled()
  stream.send.mockImplementationOnce(() => { throw new PurchaseBlockedBeforeSend() })
  await expect(channel.request('buy_attachment', Uint8Array.of(1))).rejects.not.toBeInstanceOf(PurchaseBlockedBeforeSend)
  expect(stream.send).toHaveBeenCalledTimes(2)
})

it('does not leak transport diagnostics into an unsent purchase marker', async () => {
  const {client, endpoint} = operationFixture()
  const connection = {
    remotePeer: endpoint.peer, remoteAddr: endpoint.addresses[0], status: 'open',
    newStream: async () => { throw Error('synthetic private transport details') },
  }
  Object.assign(client, {node: {libp2p: {getConnections: () => [connection]}}})
  const channel = await client.openUserChannel()
  const attempt = channel.request('buy_scene', Uint8Array.of(1))
  await expect(attempt).rejects.toBeInstanceOf(PurchaseBlockedBeforeSend)
  await expect(attempt).rejects.not.toThrow('synthetic private')
})
