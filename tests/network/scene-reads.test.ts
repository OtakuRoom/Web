import { expect, it, vi } from 'vitest'
import { setImmediate } from 'node:timers/promises'
import { CID } from 'multiformats/cid'
import { sha256 } from 'multiformats/hashes/sha2'
import { NetworkClient } from '../../src/network/client'
import { retryRead } from '../../src/network/read-retry'
import { CorruptMediaError, DecodeMediaError, UnsupportedMediaError } from '../../src/media/native-assets'

const roots = await Promise.all(Array.from({length: 12}, async (_, i) =>
  CID.createV1(0x70, await sha256.digest(Uint8Array.of(i + 1)))))
const [root, other] = roots

function fixture() {
  const client = new NetworkClient()
  let release!: () => void
  const ready = new Promise<void>(resolve => { release = resolve })
  const stat = vi.fn(async (_cid: CID, {signal}: {signal: AbortSignal; path?: string}) => {
    await ready
    signal.throwIfAborted()
    return {type: 'file', size: 4n}
  })
  const ls = vi.fn(async function* (cid: CID) { yield {name: 'sharing_box.hive', cid, size: 4n} })
  const cat = vi.fn(async function* () { yield new Uint8Array(4) })
  Object.assign(client, {start: async () => {}, fs: {stat, ls, cat}})
  const thumbnail = (signal: AbortSignal, cid: CID = root) =>
    client.readFileRange(cid.toV0() + '/sharing_box.hive', {offset: 0, length: 4, signal})
  return {client, thumbnail, stat, ls, cat, release}
}

async function retireCards(f: ReturnType<typeof fixture>, cids: CID[]) {
  const cards = new AbortController()
  const pending = cids.map(cid => expect(f.thumbnail(cards.signal, cid)).rejects.toMatchObject({name: 'AbortError'}))
  await setImmediate()
  const active = f.stat.mock.calls.filter(([, {signal}]) => !signal.aborted).map(([cid]) => cid.toV1())
  cards.abort()
  await Promise.all(pending)
  expect(active).toEqual(cids)
}

it('retires old stalled roots before each new wave of visible thumbnails', async () => {
  const f = fixture()
  for (let start = 0; start < roots.length; start += 4) await retireCards(f, roots.slice(start, start + 4))
  await f.client.stop()
  f.release()
  expect(f.stat.mock.calls.every(([, {signal}]) => signal.aborted)).toBe(true)
  expect(f.cat).not.toHaveBeenCalled()
})

it('retains a fifth live root until its last caller, a directory listing, leaves', async () => {
  const f = fixture()
  const cards = new AbortController()
  const reader = new AbortController()
  const first = expect(f.thumbnail(cards.signal)).rejects.toMatchObject({name: 'AbortError'})
  const duplicate = expect(f.thumbnail(cards.signal)).rejects.toMatchObject({name: 'AbortError'})
  const listing = expect(f.client.listDirectory(String(root), {signal: reader.signal})).rejects.toMatchObject({name: 'AbortError'})
  await setImmediate()
  cards.abort()
  await Promise.all([first, duplicate])
  const visible = roots.slice(1, 5).map(cid => f.thumbnail(new AbortController().signal, cid))
  await setImmediate()
  const signals = f.stat.mock.calls.map(([, options]) => options.signal)
  expect(signals).toHaveLength(5)
  expect(signals.every(signal => !signal.aborted)).toBe(true)
  reader.abort()
  await listing
  expect(signals.map(signal => signal.aborted)).toEqual([true, false, false, false, false])
  f.release()
  await Promise.all(visible)
  expect(f.cat).toHaveBeenCalledTimes(4)
  expect(f.ls).not.toHaveBeenCalled()
})

it('stops admission if eviction clears the cache and ignores late results after reentry', async () => {
  const f = fixture()
  let finish!: () => void
  f.stat.mockImplementationOnce(() => new Promise(resolve => {
    finish = () => resolve({type: 'file', size: 4n})
  }))
  await retireCards(f, roots.slice(0, 4))
  f.stat.mock.calls[0][1].signal.addEventListener('abort', () => f.client.clearMediaCache(), {once: true})
  const active = new AbortController().signal
  await expect(f.thumbnail(active, roots[4])).rejects.toMatchObject({name: 'AbortError'})
  expect(f.stat).toHaveBeenCalledTimes(4)
  expect(f.stat.mock.calls.every(([, {signal}]) => signal.aborted)).toBe(true)
  const fresh = f.thumbnail(active)
  await setImmediate()
  finish()
  await setImmediate()
  const duplicate = f.thumbnail(active)
  await setImmediate()
  expect(f.stat).toHaveBeenCalledTimes(5)
  f.release()
  await Promise.all([fresh, duplicate])
  expect(f.cat).toHaveBeenCalledTimes(2)
})

it('expires even an unresponsive stat without extending the deadline or blocking a fresh request', async () => {
  const f = fixture()
  const deadlines: AbortController[] = []
  const timeout = AbortSignal.timeout
  const clock = vi.spyOn(AbortSignal, 'timeout').mockImplementation(ms => {
    if (ms !== 8000) return timeout(ms)
    const deadline = new AbortController()
    deadlines.push(deadline)
    return deadline.signal
  })
  let fail!: (error: Error) => void
  f.stat.mockImplementationOnce(() => new Promise<never>((_, reject) => { fail = reject }))
  try {
    const active = new AbortController().signal
    const expired = new DOMException('root deadline', 'TimeoutError')
    const first = expect(f.thumbnail(active)).rejects.toBe(expired)
    const listing = f.client.listDirectory(String(root))
    await setImmediate()
    expect(deadlines).toHaveLength(1)
    expect(f.ls).not.toHaveBeenCalled()
    // Queue a new reader just before the deadline, so it sees the expired
    // probe before its asynchronous cleanup can remove it.
    const fresh = f.thumbnail(active)
    await Promise.resolve()
    deadlines[0].abort(expired)
    await setImmediate()
    expect(deadlines).toHaveLength(2)
    await first
    await expect(listing).resolves.toHaveLength(1)
    fail(Error('late failure'))
    await setImmediate()
    const duplicate = f.thumbnail(active)
    await setImmediate()
    expect(f.stat).toHaveBeenCalledTimes(2)
    f.release()
    await expect(Promise.all([fresh, duplicate])).resolves.toEqual([new Uint8Array(4), new Uint8Array(4)])
  } finally {
    clock.mockRestore()
    f.release()
  }
})

it('keeps a pending thumbnail root for the reader, without blocking other CIDs', async () => {
  const f = fixture()
  const card = new AbortController()
  const thumbnail = expect(f.thumbnail(card.signal)).rejects.toThrow()
  await vi.waitFor(() => expect(f.stat).toHaveBeenCalledOnce())
  card.abort()
  await thumbnail
  expect(f.stat.mock.calls[0][1].signal.aborted).toBe(false)
  expect(f.stat.mock.calls[0][1].path).toBeUndefined()
  const scene = f.client.listDirectory('/ipfs/' + root)
  await f.client.listDirectory(String(other))
  expect(f.ls.mock.calls.map(([cid]) => cid)).toEqual([other])
  f.release()
  await expect(scene).resolves.toMatchObject([{name: 'sharing_box.hive'}])
  expect(f.stat).toHaveBeenCalledOnce()
  expect(f.cat).not.toHaveBeenCalled()
  expect(f.ls).toHaveBeenCalledTimes(2)
})

it('cancels just the waiting reader while concurrent cards share metadata', async () => {
  const f = fixture()
  const reader = new AbortController()
  const thumbnail = f.thumbnail(new AbortController().signal)
  const duplicate = f.thumbnail(new AbortController().signal)
  await vi.waitFor(() => expect(f.stat).toHaveBeenCalledOnce())
  const scene = f.client.listDirectory(String(root), {signal: reader.signal})
  await Promise.resolve()
  reader.abort()
  await expect(scene).rejects.toThrow()
  expect(f.ls).not.toHaveBeenCalled()
  f.release()
  await expect(thumbnail).resolves.toHaveLength(4)
  await expect(duplicate).resolves.toHaveLength(4)
  expect(f.stat.mock.calls.map(([,options]) => options.path)).toEqual([undefined, 'sharing_box.hive', 'sharing_box.hive'])
})

it('does not reuse a failed thumbnail as the result of a directory read or a later attempt', async () => {
  const f = fixture()
  f.stat.mockImplementationOnce(async () => { throw Error('missing thumbnail') })
  const thumbnail = f.thumbnail(new AbortController().signal)
  const scene = f.client.listDirectory(String(root))
  await expect(thumbnail).rejects.toThrow('missing thumbnail')
  await expect(scene).resolves.toHaveLength(1)
  f.release()
  await expect(f.thumbnail(new AbortController().signal)).resolves.toHaveLength(4)
  expect(f.stat).toHaveBeenCalledTimes(3)
})

it('only temporary online reads receive one bounded retry; cancellation and permanent failures never repeat', async () => {
  vi.useFakeTimers()
  try {
    vi.stubGlobal('navigator',{onLine:true})
    for (const name of ['NetworkError','TimeoutError']) {
      const failure=new DOMException('Synthetic read failed',name)
      const read=vi.fn().mockRejectedValueOnce(failure).mockResolvedValueOnce('recovered')
      const recovered=expect(retryRead(read,new AbortController().signal)).resolves.toBe('recovered')
      await Promise.all([vi.advanceTimersByTimeAsync(1000),recovered])
      expect(read).toHaveBeenCalledTimes(2)
    }
    const failure=new DOMException('Synthetic disconnect','NetworkError')
    const exhausted=vi.fn().mockRejectedValue(failure)
    await Promise.all([vi.advanceTimersByTimeAsync(1000),expect(retryRead(exhausted,new AbortController().signal)).rejects.toBe(failure)])
    expect(exhausted).toHaveBeenCalledTimes(2)
    for (const error of [new CorruptMediaError(),new DecodeMediaError(),new UnsupportedMediaError()]) {
      const permanent=vi.fn().mockRejectedValue(error)
      await expect(retryRead(permanent,new AbortController().signal)).rejects.toBe(error)
      expect(permanent).toHaveBeenCalledOnce()
    }
    vi.stubGlobal('navigator',{onLine:false})
    const offline=vi.fn().mockRejectedValue(failure)
    await expect(retryRead(offline,new AbortController().signal)).rejects.toBe(failure)
    expect(offline).toHaveBeenCalledOnce()
    vi.stubGlobal('navigator',{onLine:true})
    const cancelled=new AbortController(),read=vi.fn().mockRejectedValue(failure)
    const result=expect(retryRead(read,cancelled.signal)).rejects.toHaveProperty('name','AbortError')
    await vi.advanceTimersByTimeAsync(1);cancelled.abort();await result
    expect(read).toHaveBeenCalledOnce()
  } finally {vi.unstubAllGlobals();vi.useRealTimers()}
})
