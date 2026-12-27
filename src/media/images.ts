import { CorruptMediaError, UnsupportedMediaError } from './native-assets'

export const maxImagePixels = 64 * 1024 * 1024

export function checkDimensions(width: number, height: number) {
  if (!Number.isSafeInteger(width) || !Number.isSafeInteger(height) ||
      width < 1 || height < 1 || width * height > maxImagePixels) {
    throw new CorruptMediaError('Image dimensions exceed the reader limit.')
  }
}

// Read dimensions without allocating a potentially enormous decoded surface.
// The native decoder must still verify and display the actual pixels.
export function imageBlob(bytes: Uint8Array): Blob {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const tag = (at: number, value: string) => {
    for (let i = 0; i < value.length; i++) if (bytes[at + i] !== value.charCodeAt(i)) return false
    return true
  }
  const image = (type: string, width: number, height: number) => {
    checkDimensions(width, height)
    return new Blob([bytes.buffer instanceof ArrayBuffer ? new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength)
      : new Uint8Array(bytes)], { type })
  }
  if (tag(0, '\x89PNG\r\n\x1a\n')) {
    if (bytes.length >= 24 && view.getUint32(8) === 13 && tag(12, 'IHDR')) {
      return image('image/png', view.getUint32(16), view.getUint32(20))
    }
  } else if (tag(0, '\xff\xd8\xff')) {
    let cursor = 2
    while (cursor + 4 <= bytes.length && bytes[cursor] === 0xff) {
      while (bytes[cursor] === 0xff) cursor++
      const marker = bytes[cursor++]
      if (marker === 0xda || marker === 0xd9 || cursor + 2 > bytes.length) break
      if (marker === 1 || (marker >= 0xd0 && marker <= 0xd7)) continue
      const length = view.getUint16(cursor)
      if (length < 2 || cursor + length > bytes.length) break
      if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
        if (length < 8) break
        return image('image/jpeg', view.getUint16(cursor + 5), view.getUint16(cursor + 3))
      }
      cursor += length
    }
  } else if (tag(0, 'GIF87a') || tag(0, 'GIF89a')) {
    if (bytes.length >= 13) return image('image/gif', view.getUint16(6, true), view.getUint16(8, true))
  } else if (tag(0, 'RIFF') && tag(8, 'WEBP')) {
    if (tag(12, 'VP8X') && bytes.length >= 30) {
      const dimension = (at: number) => 1 + view.getUint16(at, true) + bytes[at + 2] * 65536
      return image('image/webp', dimension(24), dimension(27))
    }
    if (tag(12, 'VP8L') && bytes.length >= 25 && bytes[20] === 0x2f) {
      const dimensions = view.getUint32(21, true)
      return image('image/webp', (dimensions & 0x3fff) + 1, ((dimensions >>> 14) & 0x3fff) + 1)
    }
    if (tag(12, 'VP8 ') && bytes.length >= 30 && tag(23, '\x9d\x01\x2a')) {
      return image('image/webp', view.getUint16(26, true) & 0x3fff, view.getUint16(28, true) & 0x3fff)
    }
  } else {
    throw new UnsupportedMediaError('Unsupported image format.')
  }
  throw new CorruptMediaError('Invalid image header.')
}
