import { readFile } from 'node:fs/promises'
import { expect, it, vi } from 'vitest'
import { imageBlob } from '../../src/media/images'
import { CorruptMediaError, UnsupportedMediaError } from '../../src/media/native-assets'
import { textBlob } from '../../src/media/reader'
import { parseVideoRange, rangeBytes, videoFile } from '../../src/media/video-range'

it('preserves an original U+FFFD but rejects truncated UTF-8 in reading text', async () => {
  const original = '原文\uFFFD'
  const bytes = new TextEncoder().encode(original)
  for (const mime of ['text/plain', 'text/markdown', 'text/html']) {
    expect(await textBlob(bytes, mime).text()).toBe(original)
    expect(() => textBlob(bytes.subarray(0, -1), mime)).toThrow(CorruptMediaError)
  }
})

it('rejects invalid geometry before a gallery image can allocate a bitmap', async () => {
  const original = await readFile(new URL('./fixtures/red.png', import.meta.url))
  expect(imageBlob(original).type).toBe('image/png')
  const oversized = Buffer.from(original)
  oversized.writeUInt32BE(50_000, 16)
  oversized.writeUInt32BE(50_000, 20)
  expect(() => imageBlob(oversized)).toThrow(CorruptMediaError)
  expect(() => imageBlob(original.subarray(0, 12))).toThrow(CorruptMediaError)
  expect(() => imageBlob(new TextEncoder().encode('<svg/>'))).toThrow(UnsupportedMediaError)
})

it('rejects unsafe ranges and noninteger lengths before accessing even a cached CID', async () => {
  for (const length of [0, -1, NaN, 1.5, Number.MAX_SAFE_INTEGER + 1]) {
    expect(parseVideoRange('bytes=0-', length)).toBeUndefined()
  }
  const network = { statFile: vi.fn(), readFileRange: vi.fn() }
  const source = videoFile(network, () => {}, 'test', rangeBytes * 2, 'video/mp4')
  for (const [offset, count] of [[NaN, 1], [1, 1.5], [0, rangeBytes + 1], [rangeBytes * 2, 1]]) {
    await expect(source.read(offset, count, new AbortController().signal)).rejects.toThrow(RangeError)
  }
  expect(network.statFile).not.toHaveBeenCalled()
  expect(network.readFileRange).not.toHaveBeenCalled()
})

it('checks the actual Matroska header for a two-byte browser probe before serving the tail', async () => {
  const network = {
    statFile: vi.fn(async () => ({ cid: 'verified', size: 100n })),
    readFileRange: vi.fn().mockResolvedValueOnce(Uint8Array.of(0x1a, 0x45, 0xdf, 0xa3))
      .mockResolvedValueOnce(Uint8Array.of(1, 2, 3)),
  }
  const file = videoFile(network, () => {}, 'clip.mkv', 100, 'video/x-matroska')
  const signal = new AbortController().signal
  await expect(file.read(0, 2, signal)).resolves.toEqual(Uint8Array.of(0x1a, 0x45))
  await expect(file.read(97, 3, signal)).resolves.toEqual(Uint8Array.of(1, 2, 3))
  expect(network.readFileRange.mock.calls).toEqual([
    ['verified', { offset: 0, length: 4, signal }],
    ['verified', { offset: 97, length: 3, signal }],
  ])
})

it('rechecks authorization when a newer catalog resolves during the first QuickTime read', async () => {
  let state: 'allowed' | 'pending' | 'revoked' = 'allowed'
  const network = {
    statFile: vi.fn(async () => ({ cid: 'verified', size: 100n })),
    readFileRange: vi.fn(async () => {
      state = 'pending'
      return Uint8Array.of(0, 0, 0, 8, 0x77, 0x69, 0x64, 0x65, 0, 0, 0, 8)
    }),
  }
  const check = () => {
    if (state === 'pending') return Promise.resolve().then(() => { state = 'revoked' })
    if (state === 'revoked') throw new Error('Access revoked')
  }
  const source = videoFile(network, check, 'clip.mov', 100, 'video/quicktime')
  const signal = new AbortController().signal
  await expect(source.read(90, 10, signal)).rejects.toThrow('Access revoked')
  await expect(source.read(0, 12, signal)).rejects.toThrow('Access revoked')
  expect(network.readFileRange).toHaveBeenCalledExactlyOnceWith('verified', { offset: 0, length: 12, signal })
})
