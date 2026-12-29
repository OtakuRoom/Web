import { beforeEach, expect, it, vi } from 'vitest'
import { withBitswap } from '@helia/bitswap'
import { withLibp2pLight } from '@helia/libp2p'
import { peerIdFromString } from '@libp2p/peer-id'
import { createHeliaLight } from 'helia/light'
import { CID, varint } from 'multiformats'
import { sha256 } from 'multiformats/hashes/sha2'
import { NetworkClient } from '../../src/network/client'
import { MediaBlockstore } from '../../src/network/media-blockstore'

// Keep the installed broker, codec and protocol handlers. Substitute a single
// in-memory connection so neither client configuration can reach a real peer.
vi.mock('../../src/network/peer-identity', () => ({loadPeerIdentity: async () => ({})}))
vi.mock('../../src/network/project-peers', () => ({startProjectPeering: vi.fn()}))
vi.mock('@helia/libp2p', () => ({
  libp2pDefaults: () => ({}),
  withLibp2pLight: (node: object) => Object.assign(node, {libp2p: transport}),
}))

const codec = new URL('./pb/message.js', import.meta.resolve('@helia/bitswap')).href
const {BitswapMessage} = await import(/* @vite-ignore */ codec)
const remotePeer = peerIdFromString('12D3KooWBA3FCXd5bLFGejGJZDpLgUZotC2tgetbRSn6NPGUQaoL')
const loopback = '/ip4/127.0.0.1/udp/443/quic-v1/webtransport/certhash/uEiDMHvzk-J0XPTmoTjwhuTNeVOv8xcSqLX0dxz-jDOOHcQ'

function connection() {
  type Handler = (stream: object, connection: object) => void
  const handlers = new Map<string, Handler>()
  const abort = vi.fn()
  const send = vi.fn((_chunk: Uint8Array) => true)
  return {
    handlers, abort, send,
    handle(protocols: string[], handler: Handler) {
      for (const protocol of protocols) handlers.set(protocol, handler)
    },
    unhandle(protocols: string[]) {
      for (const protocol of protocols) handlers.delete(protocol)
    },
    register: () => 'fixture', unregister: vi.fn(),
    getConnections: () => [{remotePeer}], dial: vi.fn(),
    dialProtocol: async () => ({closeRead() {}, close() {}, abort, send}),
    receive(message: object) {
      const body = BitswapMessage.encode(message)
      const frame = new Uint8Array(varint.encodingLength(body.length) + body.length)
      varint.encodeTo(body.length, frame)
      frame.set(body, frame.length - body.length)
      const stream = {
        close() {}, abort,
        addEventListener(name: string, listener: (event?: object) => void) {
          if (name === 'message') listener({data: frame})
          if (name === 'remoteCloseWrite') listener()
        },
      }
      handlers.get('/ipfs/bitswap/1.2.0')!(stream, {remotePeer})
    },
    messages() {
      return send.mock.calls.map(([chunk]) => {
        const frame = chunk.subarray()
        const [, offset] = varint.decode(frame)
        return BitswapMessage.decode(frame.subarray(offset))
      })
    },
  }
}

let transport: ReturnType<typeof connection>
beforeEach(() => { transport = connection() })

async function block(data: Uint8Array) {
  const cid = CID.createV1(0x55, await sha256.digest(data))
  return {cid, data, prefix: cid.bytes.slice(0, 4)}
}

const small = await block(Uint8Array.of(11))
const large = await block(new Uint8Array(2048).fill(22))
const missing = await block(Uint8Array.of(33))
const wanted = await block(Uint8Array.of(44))
const cancelled = await block(Uint8Array.of(55))
const wantlist = {entries: [
  {cid: small.cid.bytes, wantType: 'WantBlock'},
  {cid: large.cid.bytes, wantType: 'WantHave'},
  {cid: missing.cid.bytes, wantType: 'WantHave', sendDontHave: true},
  // A newly received block must not answer a standing peer request either.
  {cid: wanted.cid.bytes, wantType: 'WantBlock'},
]}

it('observes block, have and do-not-have replies with the default Bitswap configuration', async () => {
  const node = withBitswap(withLibp2pLight(createHeliaLight({blockstore: new MediaBlockstore()}), {}))
  await node.start()
  try {
    for (const {cid, data} of [small, large]) await node.blockstore.put(cid, data)
    transport.receive({wantlist})
    await vi.waitFor(() => expect(transport.send).toHaveBeenCalledOnce())
    expect(transport.messages()[0]).toMatchObject({
      blocks: [{data: small.data}],
      blockPresences: [
        {cid: large.cid.bytes, type: 'HaveBlock'},
        {cid: missing.cid.bytes, type: 'DoNotHaveBlock'},
      ],
    })
  } finally {
    await node.stop()
  }
})

it.each([false, true])('receives mixed messages without disclosing cached blocks or presence (isolated=%s)', async isolated => {
  const client = new NetworkClient({isolated, bootstrapAddresses: isolated ? [loopback] : []})
  await client.start()
  try {
    for (const item of [small, large, wanted]) {
      const pending = client.readFile(item.cid.toString(), {maxBytes: item.data.length})
      await vi.waitFor(() => expect(transport.messages().at(-1)?.wantlist.entries).toMatchObject([{cid: item.cid.bytes}]))
      transport.receive({blocks: [item], wantlist: item === wanted ? wantlist : undefined})
      await expect(pending).resolves.toEqual(item.data)
    }
    const cancel = new AbortController()
    const pending = client.readFile(cancelled.cid.toString(), {maxBytes: 1, signal: cancel.signal})
    await vi.waitFor(() => expect(transport.messages().at(-1)?.wantlist.entries).toMatchObject([{cid: cancelled.cid.bytes}]))
    cancel.abort()
    await expect(pending).rejects.toMatchObject({name: 'AbortError'})
    for (const message of transport.messages()) {
      expect(message.blocks).toEqual([])
      expect(message.blockPresences).toEqual([])
    }
    expect(transport.messages()).toHaveLength(4)
    expect(transport.abort).not.toHaveBeenCalled()
  } finally {
    await client.stop()
  }
  expect(transport.handlers.size).toBe(0)
  expect(transport.unregister).toHaveBeenCalledOnce()
  expect(transport.unregister).toHaveBeenCalledWith('fixture')
})
