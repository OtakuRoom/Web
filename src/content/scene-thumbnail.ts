// Narrow public thumbnail reader for Hive CE's native published sharing box.
// It does not deserialize Hive values or read any other frame's value.
type RangeRead = (offset: number, length: number) => Promise<Uint8Array>;

const maxBoxExtent = 32 * 1024 * 1024;
const maxImageBytes = 2 * 1024 * 1024;
const maxFrames = 128;

const uint32 = (bytes: Uint8Array, offset = 0) =>
  new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(offset, true);

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) {
      crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

async function exact(read: RangeRead, offset: number, length: number): Promise<Uint8Array> {
  const bytes = await read(offset, length);
  if (bytes.byteLength !== length) throw new Error('Truncated sharing box frame.');
  return bytes;
}

/** Hive CE stores each frame as length, key, optional value and checksum. */
export async function readThumbnailFrame(read: RangeRead): Promise<Uint8Array | undefined> {
  let offset = 0;
  let thumbnail: Uint8Array | undefined;
  for (let frameCount = 0; frameCount < maxFrames; frameCount++) {
    const header = await read(offset, 4);
    if (header.byteLength === 0) return thumbnail;
    if (header.byteLength !== 4) throw new Error('Invalid sharing box frame header.');
    const length = uint32(header);
    if (length < 9 || offset + length > maxBoxExtent) throw new Error('Sharing box frame exceeds its bounds.');

    // Only the key header is inspected for non-thumbnail frames.
    const keyType = (await exact(read, offset + 4, 1))[0];
    let keySize: number;
    let isThumbnail = false;
    if (keyType === 0) {
      keySize = 5;
    } else if (keyType === 1) {
      const size = (await exact(read, offset + 5, 1))[0];
      keySize = 2 + size;
      if (length < 4 + keySize + 4) throw new Error('Invalid sharing box key length.');
      const key = size ? await exact(read, offset + 6, size) : new Uint8Array();
      isThumbnail = size === 9 && new TextDecoder().decode(key) === 'thumbnail';
    } else {
      throw new Error('Unsupported sharing box frame key.');
    }
    const valueOffset = 4 + keySize;
    if (length < valueOffset + 4) throw new Error('Invalid sharing box frame length.');
    if (!isThumbnail) {
      // Confirm the skipped frame really ends within the file, without reading its value.
      await exact(read, offset + length - 1, 1);
    } else {
      const valueLength = length - valueOffset - 4;
      if (valueLength > maxImageBytes + 5) throw new Error('Thumbnail exceeds its size limit.');
      const frame = await exact(read, offset, length);
      if (uint32(frame, length - 4) !== crc32(frame.subarray(0, length - 4))) {
        throw new Error('Thumbnail frame checksum failed.');
      }
      if (valueLength === 0) {
        // Hive deletion frames have no value; the last record wins.
        thumbnail = undefined;
      } else {
        if (valueLength < 5 || frame[valueOffset] !== 5 ||
            uint32(frame, valueOffset + 1) !== valueLength - 5) {
          throw new Error('Unsupported thumbnail value.');
        }
        thumbnail = frame.slice(valueOffset + 5, length - 4);
      }
    }
    offset += length;
  }
  throw new Error('Sharing box frame count exceeds its limit.');
}
