import type { NetworkClient } from '../network/client'
import { CorruptMediaError } from './native-assets'

export const rangeBytes = 256 * 1024
export type VideoType = 'video/mp4' | 'video/quicktime' | 'video/webm' | 'video/x-matroska'

export interface VideoFile {
  readonly type: VideoType
  readonly size: number
  read(offset: number, length: number, signal: AbortSignal): Promise<Uint8Array>
}

function bmff(type: VideoType) {
  return type === 'video/mp4' || type === 'video/quicktime'
}

/** The signed file tree has names and byte counts, but no codec metadata. */
export function videoType(name: string, size: number): VideoType | undefined {
  // Purchase eligibility needs room for a standalone track and a frame.
  // See docs/architecture.md for the Web thresholds and their limitations.
  // Range reads still check the actual container signature after the grant.
  if (!Number.isSafeInteger(size) || size < 128) return
  const extension = name.slice(name.lastIndexOf('.')).toLowerCase()
  if (extension === '.webm') return 'video/webm'
  if (extension === '.mkv') return 'video/x-matroska'
  if (size < 640) return
  if (extension === '.mov') return 'video/quicktime'
  if (extension === '.mp4' || extension === '.m4v') return 'video/mp4'
}

/** A response may span gigabytes. Never truncate browser offsets to 32 bits. */
export function parseVideoRange(header: string | null, size: number) {
  if (!Number.isSafeInteger(size) || size <= 0 || !header || header.length > 100) return
  const range = /^bytes=(\d*)-(\d*)$/i.exec(header)
  if (!range) return
  const first = Number(range[1])
  const last = Number(range[2])
  if (!Number.isSafeInteger(first) || !Number.isSafeInteger(last)) return
  if (!range[1]) {
    const length = Math.min(last, size)
    if (length) return { offset: size - length, length }
    return
  }
  const end = range[2] ? Math.min(last, size - 1) : size - 1
  if (first <= end) return { offset: first, length: end - first + 1 }
}

function checkSignature(type: VideoType, bytes: Uint8Array, size: number) {
  if (bmff(type)) {
    const atom = String.fromCharCode(...bytes.subarray(4, 8))
    const length = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(0)
    // Older QuickTime writers can put media data before the movie index.
    const known = atom === 'ftyp' || (type === 'video/quicktime' && ['moov', 'wide', 'mdat', 'free'].includes(atom))
    if (known && (length === 1 || (length >= (atom === 'ftyp' ? 12 : 8) && length <= size))) return
  } else if (bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3) return
  throw new CorruptMediaError('Invalid video header.')
}

/**
 * Keep the verified UnixFS path in the granting page. A pending policy returns
 * its wake-up promise. Waking only means it is time to check that policy again.
 */
export function videoFile(
  network: Pick<NetworkClient, 'statFile' | 'readFileRange'>,
  verify: (signal: AbortSignal) => void | Promise<void>,
  path: string, size: number, type: VideoType,
): VideoFile {
  const prefix = bmff(type) ? 12 : 4
  if (!Number.isSafeInteger(size) || size < prefix) throw new CorruptMediaError('Invalid video size.')
  let cid: string | undefined
  let identified = false

  function permission(signal: AbortSignal) {
    signal.throwIfAborted()
    return verify(signal)
  }

  return {
    size, type,
    async read(offset, length, signal) {
      if (!Number.isSafeInteger(offset) || !Number.isSafeInteger(length) || offset < 0 ||
          length < 1 || length > rangeBytes || offset > size - length) throw new RangeError('Invalid video range.')
      // Avoid an asynchronous gap between a synchronous permission decision
      // and I/O. The same checks apply to data from the offline block cache.
      let pending: void | Promise<void>
      while ((pending = permission(signal))) await pending
      if (!cid) {
        const stat = await network.statFile(path, { signal })
        while ((pending = permission(signal))) await pending
        if (!stat.cid || stat.size !== BigInt(size) || (cid && stat.cid !== cid)) {
          throw new CorruptMediaError('Video does not match its attachment.')
        }
        cid = stat.cid
      }
      // A two-byte probe or a tail-index seek can be the first request.
      if (!identified && (offset !== 0 || length < prefix)) {
        const start = await network.readFileRange(cid, { offset: 0, length: prefix, signal })
        while ((pending = permission(signal))) await pending
        if (start.byteLength !== prefix) throw new CorruptMediaError('Short video header.')
        checkSignature(type, start, size)
        identified = true
        if (offset + length <= prefix) return start.slice(offset, offset + length)
      }
      const bytes = await network.readFileRange(cid, { offset, length, signal })
      while ((pending = permission(signal))) await pending
      if (bytes.byteLength !== length) throw new CorruptMediaError('Short video data.')
      if (!identified) {
        checkSignature(type, bytes, size)
        identified = true
      }
      return bytes
    },
  }
}
