import {describe, expect, it, vi} from 'vitest'
import {parseVideoRange, videoFile} from '../../src/media/video-range'
import {CorruptMediaError} from '../../src/media/native-assets'

describe('one private video request', () => {
  const size = 5 * 1024 ** 3
  it('supports browser probes and tail seeks without coercing to 32 bits', () => {
    expect(parseVideoRange('bytes=0-1',size)).toEqual({offset:0,length:2})
    expect(parseVideoRange('bytes=3-',size)).toEqual({offset:3,length:size-3})
    expect(parseVideoRange('bytes=-100',size)).toEqual({offset:size-100,length:100})
    expect(parseVideoRange('bytes=-100',12)).toEqual({offset:0,length:12})
    expect(parseVideoRange('bytes=4096-'+size,size)).toEqual({offset:4096,length:size-4096})
    expect(parseVideoRange('bytes='+(size-5)+'-'+size,size)).toEqual({offset:size-5,length:5})
  })
  it('rejects malformed or multiple byte ranges and unsafe sizes', () => {
    for (const value of [null, '', 'bytes=-', 'bytes=-0','bytes=1-0','bytes=2-3,4-5','bytes='+size+'-', 'bytes=9007199254740992-', 'bytes=1-1.1']) {
      expect(parseVideoRange(value,size)).toBeUndefined()
    }
  })
  it('checks permissions again even on a cached file and after an asynchronous read', async () => {
    let allowed = true
    const verify = () => { if (!allowed) throw new Error('revoked') }
    const signal = new AbortController().signal
    const statFile = vi.fn(async () => ({size: BigInt(size),cid:'file'}))
    const readFileRange = vi.fn(async () => new Uint8Array([1,2,3]))
      .mockResolvedValueOnce(new Uint8Array([0,0,0,12,102,116,121,112,0,0,0,0]))
    const file = videoFile({statFile,readFileRange},verify,'/ipfs/root/movie.mp4',size,'video/mp4')
    expect(statFile).not.toHaveBeenCalled()
    expect(await file.read(size-3,3,signal)).toEqual(new Uint8Array([1,2,3]))
    expect(statFile).toHaveBeenCalledWith('/ipfs/root/movie.mp4',{signal})
    expect(readFileRange).toHaveBeenCalledWith('file',{offset:size-3,length:3,signal})
    readFileRange.mockImplementationOnce(async () => { allowed = false; return new Uint8Array(3) })
    await expect(file.read(size-3,3,signal)).rejects.toThrow('revoked')
    await expect(file.read(size-3,3,signal)).rejects.toThrow('revoked')
    expect(statFile).toHaveBeenCalledTimes(1)
    expect(readFileRange).toHaveBeenNthCalledWith(1,'file',{offset:0,length:12,signal})
    expect(readFileRange).toHaveBeenCalledTimes(3)
  })
  it('does not read changed size, return short data or accept a bad header', async () => {
    const statFile = vi.fn(async () => ({size: 20n,cid:'file'}))
    const readFileRange = vi.fn(async () => new Uint8Array(12))
    const file = videoFile({statFile,readFileRange}, () => {}, '/ipfs/root/movie.mp4',12,'video/mp4')
    const signal = new AbortController().signal
    await expect(file.read(0,12,signal)).rejects.toBeInstanceOf(CorruptMediaError)
    expect(readFileRange).not.toHaveBeenCalled()
    statFile.mockResolvedValueOnce({size:12n,cid:'file'})
    await expect(file.read(0,12,signal)).rejects.toBeInstanceOf(CorruptMediaError)
    await expect(file.read(2,2,signal)).rejects.toBeInstanceOf(CorruptMediaError)
    readFileRange.mockResolvedValueOnce(new Uint8Array([0,0,0,12,102,116,121,112,0,0,0,0]))
    expect(await file.read(0,12,signal)).toHaveLength(12)
  })
})
