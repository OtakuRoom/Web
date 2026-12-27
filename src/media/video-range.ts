import type { NetworkClient } from '../network/client'
import { retryRead } from '../network/read-retry'
import { CorruptMediaError } from './native-assets'

export const rangeBytes = 256 * 1024
export type VideoType = 'video/mp4' | 'video/webm'
export interface VideoFile {
  type: VideoType
  size: number
  read(offset: number, length: number, signal: AbortSignal): Promise<Uint8Array>
}

// Advertised ranges may span gigabytes. Individual UnixFS reads stay bounded.
export function parseVideoRange(range: string | null, size: number) {
  const match = range?.match(/^bytes=(\d*)-(\d*)$/i)
  if (!match || (!match[1] && !match[2])) return
  const start = Number(match[1])
  const end = Number(match[2])
  if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end)) return
  const offset = match[1] ? start : Math.max(0, size - end)
  const last = match[1] && match[2] ? Math.min(size-1, end) : size-1
  if (offset > last) return
  return {offset, length: last - offset + 1}
}

// The path and its verified file CID stay in the authorizing page. Only the
// selected video touches UnixFS, even when a scene contains several videos.
export function videoFile(
  network: Pick<NetworkClient, 'statFile' | 'readFileRange'>, verify: (signal: AbortSignal) => void | Promise<void>,
  path: string, size: number, type: VideoType,
): VideoFile {
  let cid: string | undefined
  let checked = false
  const prefix = type === 'video/mp4' ? 12 : 4
  function checkHeader(bytes: Uint8Array) {
    checked = type === 'video/mp4' ? bytes.length >= prefix && new TextDecoder().decode(bytes.subarray(4,8)) === 'ftyp'
      : bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3
    if (!checked) throw new CorruptMediaError('Invalid video header.')
  }
  return {
    size, type,
    async read(offset, length, signal) {
      if (offset < 0 || length < 1 || length > rangeBytes || offset + length > size) throw new RangeError()
      // Only a pending policy yields. Always recheck synchronously before
      // starting a read or delivering bytes, including after each wake-up.
      let pending: void | Promise<void>
      const bytes = await retryRead(async () => {
        while ((pending = verify(signal))) await pending
        if (!cid) {
          const file = await network.statFile(path, {signal})
          signal.throwIfAborted()
          while ((pending = verify(signal))) await pending
          if (file.size !== BigInt(size)) throw new CorruptMediaError('Video size mismatch.')
          cid = file.cid
        }
        // Safari can start with a two-byte probe, then seek to the tail index.
        if (!checked && (offset !== 0 || length < prefix)) {
          const start = await network.readFileRange(cid, {offset:0, length:prefix, signal})
          signal.throwIfAborted()
          while ((pending = verify(signal))) await pending
          checkHeader(start)
        }
        return network.readFileRange(cid, {offset, length, signal})
      }, signal)
      signal.throwIfAborted()
      while ((pending = verify(signal))) await pending
      if (bytes.length !== length) throw new CorruptMediaError('Short video data.')
      if (!checked) checkHeader(bytes)
      return bytes
    },
  }
}
