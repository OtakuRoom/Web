import { readFile } from 'node:fs/promises';
import { describe, expect, it } from 'vitest';
import { readThumbnailFrame } from '../../src/content/scene-thumbnail';
import { crc32 } from 'node:zlib';

const box = await readFile(new URL('./fixtures/public-thumbnail.hive', import.meta.url));
const lastImage = await readFile(new URL('./fixtures/crop-thumbnail.jpg', import.meta.url));
const frames: {start:number; end:number; key:string; valueStart:number}[] = [];
for (let offset=0; offset<box.length;) {
  const length = box.readUInt32LE(offset);
  const keySize = box[offset+5];
  frames.push({start:offset,end:offset+length,key:box.subarray(offset+6,offset+6+keySize).toString(),valueStart:offset+6+keySize});
  offset+=length;
}

function reader(bytes: Uint8Array, records: {offset:number;length:number}[] = []) {
  return async (offset:number,length:number) => {
    records.push({offset,length});
    return new Uint8Array(bytes.slice(offset,offset+length));
  };
}

describe('strict public Hive thumbnail',()=>{
  it('reads the latest genuine native frame and never reads unrelated values',async()=>{
    const records: {offset:number;length:number}[]=[];
    const thumbnail = await readThumbnailFrame(reader(box, records));
    expect(thumbnail).toEqual(new Uint8Array(lastImage));
    expect(frames.filter(frame=>frame.key==='thumbnail')).toHaveLength(2);
    for (const frame of frames.filter(frame=>frame.key!=='thumbnail')) {
      // Apart from frame headers and checksums, no application request touches another value.
      expect(records.some(({offset,length})=>offset<frame.end-4 && offset+length>frame.valueStart)).toBe(false);
    }
  });

  it('returns missing for an honest box with no thumbnail and respects native deletion records',async()=>{
    const nonImage=frames.filter(frame=>frame.key!=='thumbnail').map(frame=>box.subarray(frame.start,frame.end));
    expect(await readThumbnailFrame(reader(Buffer.concat(nonImage)))).toBeUndefined();
    // A Hive deletion contains the same key header and checksum, without a value.
    const existing=frames.filter(frame=>frame.key==='thumbnail').at(-1)!;
    const header=box.subarray(existing.start,existing.valueStart);
    const tombstone=Buffer.alloc(header.length+4);
    header.copy(tombstone);
    tombstone.writeUInt32LE(tombstone.length,0);
    tombstone.writeUInt32LE(crc32(tombstone.subarray(0,-4)),tombstone.length-4);
    expect(await readThumbnailFrame(reader(Buffer.concat([box,tombstone])))).toBeUndefined();
  });

  it('rejects a malformed or corrupt thumbnail instead of accepting other values',async()=>{
    const last=frames.filter(frame=>frame.key==='thumbnail').at(-1)!;
    const corrupt=Buffer.from(box);
    corrupt[last.end-1]^=1;
    await expect(readThumbnailFrame(reader(corrupt))).rejects.toThrow('checksum');
    await expect(readThumbnailFrame(reader(box.subarray(0,box.length-1)))).rejects.toThrow('Truncated');
    const oversized=Buffer.from(box);
    oversized.writeUInt32LE(33*1024*1024,0);
    await expect(readThumbnailFrame(reader(oversized))).rejects.toThrow('bounds');
  });
});
