import { afterEach, expect, it, vi } from 'vitest'
import { createHeliaLight } from 'helia/light'
import { unixfs } from '@helia/unixfs'
import { CID } from 'multiformats/cid'
import { sha256 } from 'multiformats/hashes/sha2'
import { MediaBlockstore } from '../../src/network/media-blockstore'
import { NetworkClient } from '../../src/network/client'

const [a, b, c] = await Promise.all([1, 2, 3].map(async n => CID.createV1(0x70, await sha256.digest(Uint8Array.of(n)))))
afterEach(() => vi.unstubAllGlobals())

it('bounds both retained bytes and entry count, and touches a CID on read', async () => {
  const store = new MediaBlockstore(5, 2)
  const input = new Uint8Array(8192).fill(3)
  input.set(a.bytes, 16)
  await store.put(CID.decode(input.subarray(16, 16 + a.bytes.length)), input.subarray(0, 2))
  input.fill(0)
  expect([...store.getAll()][0].cid.multihash.bytes.buffer.byteLength).toBeLessThanOrEqual(a.bytes.length)
  await store.put(b, [Uint8Array.of(4)])
  const [hit] = [...store.get(a.toV0())]
  expect(hit.buffer.byteLength).toBe(2)
  expect([...hit]).toEqual([3, 3])
  await store.put(c, Uint8Array.of(5))
  expect(store.has(b)).toBe(false)
  expect(store.has(a)).toBe(true)
  await store.put(a, Uint8Array.of(1, 2, 3, 4))
  expect(store.has(c)).toBe(true)
  await store.put(b, Uint8Array.of(5, 6))
  expect(store.has(a)).toBe(false)
  expect(store.has(b)).toBe(true)
  await store.put(c, new Uint8Array(6))
  expect(store.has(c)).toBe(false)
  expect(store.has(b)).toBe(true)
  expect(() => [...store.get(a)]).toThrow(expect.objectContaining({name: 'NotFoundError'}))
})

it('prevents a request or a streamed put from populating the next session', async () => {
  const store = new MediaBlockstore()
  const signal = store.signal
  await store.put(a, Uint8Array.of(1))
  const inFlight = store.put(b, (async function* () {
    yield Uint8Array.of(2)
    store.clear()
    yield Uint8Array.of(3)
  })())
  await expect(inFlight).rejects.toMatchObject({name: 'AbortError'})
  expect(signal.aborted).toBe(true)
  await expect(store.put(c, Uint8Array.of(3), {signal})).rejects.toMatchObject({name: 'AbortError'})
  expect([...store.getAll()]).toHaveLength(0)
  await store.put(a, Uint8Array.of(1))
  expect([...store.getAll()]).toHaveLength(1)
})

it('fetches only metadata and selected UnixFS leaves, replays offline and forgets bytes on clear or stop', async () => {
  const mib = 1024 * 1024
  const origin = new MediaBlockstore()
  const source = unixfs(createHeliaLight({blockstore: origin}))
  const cid = await source.addByteStream((async function* () {
    for (let i = 0; i < 33; i++) yield new Uint8Array(mib).fill(i)
  })())
  const store = new MediaBlockstore(3 * mib, 4)
  const retrieve = vi.fn(async (id: CID) => [...origin.get(id)][0])
  const fs = unixfs(createHeliaLight({blockstore: store, blockBrokers: [{name: 'fixture', retrieve}]}))
  const path = '/ipfs/' + cid
  const client = new NetworkClient()
  const start = vi.fn(async () => {})
  Object.assign(client, {fs, blocks: store, start})
  await expect(client.statFile(path)).resolves.toEqual({cid: cid.toV1().toString(), size: BigInt(33 * mib)})
  expect(retrieve).toHaveBeenCalledOnce()
  const options = {offset: 0, length: 2}
  await expect(client.readFileRange(path, options)).resolves.toEqual(Uint8Array.of(0, 0))
  await expect(client.readFileRange(path, {offset: 33 * mib - 2, length: 2})).resolves.toEqual(Uint8Array.of(32, 32))
  expect(retrieve).toHaveBeenCalledTimes(3)
  start.mockClear()
  const offline = {...options, offline: true}
  await expect(client.readFileRange(path, offline)).resolves.toEqual(Uint8Array.of(0, 0))
  client.clearMediaCache()
  await expect(client.readFileRange(path, offline)).rejects.toMatchObject({name: 'BlockNotFoundWhileOfflineError'})
  expect(start).not.toHaveBeenCalled()
  expect(retrieve).toHaveBeenCalledTimes(3)
  await expect(client.readFileRange(path, options)).resolves.toEqual(Uint8Array.of(0, 0))
  expect(retrieve).toHaveBeenCalledTimes(5)
  await client.stop()
  expect(store.has(cid)).toBe(false)
})

it('aborts a late range write across session changes and permits fresh reads', async () => {
  const client = new NetworkClient()
  const store = new MediaBlockstore()
  const stat = async () => ({type: 'file', size: 1n, cid: a})
  const cat = async function* (_cid: CID, {signal}: {signal: AbortSignal}) {
    await Promise.resolve()
    client.clearMediaCache()
    await store.put(a, Uint8Array.of(7), {signal})
    yield Uint8Array.of(7)
  }
  Object.assign(client, {blocks: store, start: async () => {}, fs: {stat, cat}})
  const range = client.readFileRange(a.toString(), {offset: 0, length: 1})
  await expect(range).rejects.toMatchObject({name: 'AbortError'})
  expect(store.has(a)).toBe(false)
  await expect(client.statFile(a.toString())).resolves.toEqual({size: 1n, cid: a.toString()})
})

it('stops unfinished UnixFS siblings before releasing fallback abort listeners', async () => {
  class LegacySignal extends AbortSignal {}
  Object.defineProperty(LegacySignal, 'any', {value: undefined})
  vi.stubGlobal('AbortSignal', LegacySignal)
  const client = new NetworkClient()
  const store = new MediaBlockstore()
  let sibling!: AbortSignal
  const failure = new Error('Missing first child')
  const cat = async function* (_cid: CID, {signal}: {signal: AbortSignal}) {
    sibling = signal
    throw failure
  }
  Object.assign(client, {blocks: store, start: async () => {}, fs: {cat}})
  await expect(client.readFile(a.toString(), {maxBytes: 2})).rejects.toBe(failure)
  client.clearMediaCache()
  await expect(store.put(a, Uint8Array.of(1), {signal: sibling})).rejects.toMatchObject({name: 'AbortError'})
  expect(store.has(a)).toBe(false)
})

it('retains a reader through eviction but interrupts it on a session change', async () => {
  const store = new MediaBlockstore(3, 1)
  await store.put(a, [Uint8Array.of(1), Uint8Array.of(2), Uint8Array.of(3)])
  const cursor = store.get(a)
  expect(cursor.next().value).toEqual(Uint8Array.of(1))
  await store.put(b, Uint8Array.of(4))
  expect(store.has(a)).toBe(false)
  expect(cursor.next().value).toEqual(Uint8Array.of(2))
  store.clear()
  expect(() => cursor.next()).toThrow(expect.objectContaining({name: 'AbortError'}))
})

it('avoids online root probes while offline and rejects a directory as a media file', async () => {
  vi.stubGlobal('navigator', {onLine: false})
  const client = new NetworkClient()
  const start = vi.fn()
  const stat = vi.fn().mockResolvedValueOnce({type: 'directory'}).mockResolvedValue({type: 'file', size: 1n, cid: b})
  const cat = vi.fn(async function* () { yield Uint8Array.of(7) })
  Object.assign(client, {start, fs: {stat, cat}})
  await expect(client.statFile(a.toString())).rejects.toThrow('not a file')
  await expect(client.readFileRange(a + '/video.mp4', {offset: 0, length: 1})).resolves.toEqual(Uint8Array.of(7))
  expect(start).not.toHaveBeenCalled()
  expect(stat).toHaveBeenCalledTimes(2)
  expect(stat).toHaveBeenLastCalledWith(a, expect.objectContaining({offline: true, path: 'video.mp4'}))
  expect(cat).toHaveBeenCalledWith(a, expect.objectContaining({offline: true, path: 'video.mp4'}))
})
