type RangeRead = (offset: number, length: number) => Promise<Uint8Array>
const name = new TextEncoder().encode('thumbnail')
const frameLimit = 128
const boxLimit = 32 * 1024 * 1024
export const imageLimit = 2 * 1024 * 1024

const crcTable = Uint32Array.from({ length: 256 }, (_, index) => {
  let word = index
  for (let bit = 0; bit < 8; bit++) word = (word >>> 1) ^ (word & 1 ? 0xedb88320 : 0)
  return word
})

function valueOf(frame: Uint8Array) {
  const data = new DataView(frame.buffer, frame.byteOffset, frame.length)
  const end = frame.length - 4
  let sum = 0xffffffff
  for (let n = 0; n < end; n++) sum = crcTable[(sum ^ frame[n]) & 255] ^ (sum >>> 8)
  if ((~sum >>> 0) !== data.getUint32(end, true)) throw Error('Invalid thumbnail checksum.')
  const start = 6 + name.length
  if (end === start) return undefined // Tombstone
  if (end - start < 5 || frame[start] !== 5 || data.getUint32(start + 1, true) !== end - start - 5) {
    throw Error('Invalid thumbnail byte list.')
  }
  return frame.subarray(start + 5, end)
}

/** Inspect Hive keys and frame boundaries only. Never request another key's value. */
export async function readThumbnailFrame(read: RangeRead) {
  async function take(offset: number, length: number) {
    const bytes = await read(offset, length)
    if (bytes.length !== length) throw Error('Truncated sharing box.')
    return bytes
  }
  let image: Uint8Array | undefined
  let cursor = 0
  for (let n = 0; n <= frameLimit; n++) {
    const bytes = await read(cursor, 4)
    if (!bytes.length) return image
    if (n === frameLimit || bytes.length !== 4) throw Error('Invalid frame count or header.')
    const size = new DataView(bytes.buffer, bytes.byteOffset, 4).getUint32(0, true)
    if (size < 10 || cursor + size > boxLimit) throw Error('Invalid frame bounds.')
    const [type] = await take(cursor + 4, 1)
    if (type !== 0 && type !== 1) throw Error('Invalid Hive key type.')
    const length = type ? (await take(cursor + 5, 1))[0] : 0
    if (size < (type ? 10 + length : 13)) throw Error('Invalid Hive key length.')
    const key = length === name.length ? await take(cursor + 6, length) : undefined
    if (key && name.every((byte, index) => byte === key[index])) {
      if (size > imageLimit + 15 + length) throw Error('Thumbnail too large.')
      image = valueOf(await take(cursor, size))
    } else {
      await take(cursor + size - 1, 1)
    }
    cursor += size
  }
  return image
}
