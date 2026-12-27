import { afterEach, expect, it, vi } from 'vitest'
import { createArtworkCache, discardArtwork } from '../../src/artwork-cache'

afterEach(() => vi.unstubAllGlobals())

it('reuses only cached images offline, isolating readers, sources and rejected images', async () => {
  const cache = createArtworkCache()
  const load = vi.fn(async () => new Blob(['cover']))
  const image = await cache.read('A/cover/1', undefined, load)
  vi.stubGlobal('navigator', { onLine: false })
  await expect(cache.read('A/cover/1', undefined, load)).resolves.toBe(image)
  await expect(cache.read('B/cover/1', undefined, load)).rejects.toMatchObject({ name: 'NetworkError' })
  await expect(createArtworkCache().read('A/cover/1', undefined, load)).rejects.toMatchObject({ name: 'NetworkError' })
  discardArtwork(image!)
  await expect(cache.read('A/cover/1', undefined, load)).rejects.toMatchObject({ name: 'NetworkError' })
  expect(load).toHaveBeenCalledTimes(1)
})

it.each([[96, 1], [4, 2 * 1024 * 1024]])('evicts least recently used images at %i entries of %i bytes', async (capacity, size) => {
  const cache = createArtworkCache()
  const load = vi.fn(async () => new Blob([new Uint8Array(size)]))
  const read = (key: number) => cache.read(String(key), undefined, load)
  const first = await read(0)
  for (let i = 1; i < capacity; i++) await read(i)
  await read(0)
  await read(capacity)
  expect(await read(0)).toBe(first)
  expect(load).toHaveBeenCalledTimes(capacity + 1)
  await read(1)
  expect(load).toHaveBeenCalledTimes(capacity + 2)
})

it('shares one read, cancels only the departing subscriber and rejects late writes after clearing', async () => {
  const cache = createArtworkCache()
  let complete!: (value: Blob) => void
  const load = vi.fn((_signal: AbortSignal) => new Promise<Blob>(resolve => { complete = resolve }))
  const one = new AbortController()
  const first = cache.read('A', one.signal, load)
  const second = cache.read('A', undefined, load)
  one.abort()
  await expect(first).rejects.toMatchObject({ name: 'AbortError' })
  expect(load).toHaveBeenCalledTimes(1)
  expect(load.mock.calls[0][0].aborted).toBe(false)
  cache.clear()
  await expect(second).rejects.toMatchObject({ name: 'AbortError' })
  expect(load.mock.calls[0][0].aborted).toBe(true)
  const fresh = new Blob(['new'])
  expect(await cache.read('A', undefined, async () => fresh)).toBe(fresh)
  complete(new Blob(['stale']))
  expect(await cache.read('A', undefined, load)).toBe(fresh)
  expect(load).toHaveBeenCalledTimes(1)
})

it('drops the last cancelled read before a card can request the same key again', async () => {
  const cache = createArtworkCache()
  const card = new AbortController()
  let finish!: (value: Blob) => void
  const load = vi.fn((_signal: AbortSignal) => new Promise<Blob>(resolve => { finish = resolve }))
  const old = cache.read('A', card.signal, load)
  card.abort()
  const image = new Blob(['fresh'])
  const next = cache.read('A', undefined, async () => image)
  finish(new Blob(['late']))
  await expect(old).rejects.toMatchObject({ name: 'AbortError' })
  expect(load.mock.calls[0][0].aborted).toBe(true)
  expect(await next).toBe(image)
  expect(await cache.read('A', undefined, load)).toBe(image)
})
