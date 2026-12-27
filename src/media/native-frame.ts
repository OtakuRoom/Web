import type LibAV from '@libav.js/variant-webcodecs'
import { checkDimensions } from './images'
import { CorruptMediaError, DecodeMediaError, nativeAssetUrl, UnsupportedMediaError, waitForNativeAsset } from './native-assets'

export interface NativeFrameReference {
  filename: string
  index: number
  width: number
  height: number
}

const moduleFile = 'libav/libav-6.11.9.0.2-webcodecs.mjs'
const maxFrames = 4096

async function decoderConfig(lib: LibAV.LibAV, stream: LibAV.Stream, width: number, height: number) {
  if (stream.codec_type !== lib.AVMEDIA_TYPE_VIDEO || await lib.avcodec_get_name(stream.codec_id) !== 'vp9') {
    throw new UnsupportedMediaError('The image stream must contain VP9 video.')
  }
  const params = stream.codecpar
  if (await lib.AVCodecParameters_width(params) !== width || await lib.AVCodecParameters_height(params) !== height) {
    throw new CorruptMediaError('Image stream dimensions differ from the descriptor.')
  }

  const profile = await lib.AVCodecParameters_profile(params)
  const level = await lib.AVCodecParameters_level(params)
  const matrix = await lib.AVCodecParameters_color_space(params)
  const range = await lib.AVCodecParameters_color_range(params)
  const primary = await lib.AVCodecParameters_color_primaries(params)
  const transfer = await lib.AVCodecParameters_color_trc(params)
  // Native writers without a matrix use FFmpeg's limited-range BT.601 default.
  const matrices: Record<number, VideoMatrixCoefficients> = {
    0: 'rgb', 1: 'bt709', 2: 'smpte170m', 5: 'bt470bg', 6: 'smpte170m',
  }
  const primaries: Record<number, VideoColorPrimaries> = { 1: 'bt709', 5: 'bt470bg', 6: 'smpte170m' }
  const transfers: Record<number, VideoTransferCharacteristics> = { 1: 'bt709', 6: 'smpte170m', 13: 'iec61966-2-1' }
  if (profile > 1 || !matrices[matrix] || ![0, 1, 2].includes(range) ||
      (primary !== 2 && !primaries[primary]) || (transfer !== 2 && !transfers[transfer])) {
    throw new UnsupportedMediaError('Unsupported image profile or color format.')
  }
  const declared = [10, 11, 20, 21, 30, 31, 40, 41, 50, 51, 52, 60, 61, 62].includes(level) ? level : 10
  const codec = 'vp09.' + (profile === 1 ? '01' : '00') + '.' + declared + '.08'
  const { supported, config } = await VideoDecoder.isConfigSupported({
    codec, codedWidth: width, codedHeight: height,
    colorSpace: { matrix: matrices[matrix], fullRange: range === 2, primaries: primaries[primary], transfer: transfers[transfer] },
  })
  if (!supported || !config) throw new UnsupportedMediaError('VP9 decoding is unavailable.')
  return config
}

async function extract(
  lib: LibAV.LibAV, input: number, stream: LibAV.Stream, config: VideoDecoderConfig,
  requested: ReadonlySet<number>, signal?: AbortSignal,
) {
  const canvas = document.createElement('canvas')
  canvas.width = config.codedWidth!
  canvas.height = config.codedHeight!
  const context = canvas.getContext('2d')
  if (!context) throw new DecodeMediaError('The frame canvas is unavailable.')
  const frames = new Map<number, Blob>()
  const encoding = new Set<Promise<void>>()
  let failure: unknown
  let output = 0
  let wake: (() => void) | undefined

  const decoder = new VideoDecoder({
    output(frame) {
      const index = output++
      try {
        if (frame.displayWidth !== canvas.width || frame.displayHeight !== canvas.height || index >= maxFrames) {
          failure = new CorruptMediaError('Decoded frame does not match the image stream.')
          return
        }
        if (!requested.has(index) || signal?.aborted || failure) return
        context.drawImage(frame, 0, 0)
        const job = new Promise<void>(resolve => {
          canvas.toBlob(blob => {
            if (blob) frames.set(index, blob)
            else failure ??= new DecodeMediaError('Frame conversion failed.')
            resolve()
          }, 'image/png')
        })
        encoding.add(job)
        void job.then(() => encoding.delete(job))
      } catch (error) {
        // Output callbacks cannot reject the decoder's caller directly.
        failure ??= error
      } finally {
        frame.close()
      }
    },
    error(error) {
      failure ??= error
      wake?.()
    },
  })
  decoder.ondequeue = () => wake?.()
  function abort() {
    if (decoder.state === 'configured') decoder.reset()
    wake?.()
  }
  signal?.addEventListener('abort', abort, { once: true })
  let packet = 0
  try {
    decoder.configure(config)
    packet = await lib.av_packet_alloc()
    if (!packet) throw new DecodeMediaError('Cannot allocate a video packet.')
    let count = 0
    for (;;) {
      signal?.throwIfAborted()
      // Limit demuxer batches and browser queues separately. Flushing after
      // each batch would require a fresh key frame and break dependent frames.
      const [status, batch] = await lib.ff_read_frame_multi(input, packet, { limit: 512 * 1024 })
      const chunks = batch[stream.index] ?? []
      count += chunks.length
      if (count > maxFrames || (status !== lib.AVERROR_EOF && (status !== -lib.EAGAIN || !chunks.length))) {
        throw new CorruptMediaError('Invalid image packets.')
      }
      for (const chunk of chunks) {
        while (!failure && !signal?.aborted && decoder.decodeQueueSize >= 4) {
          await new Promise<void>(resolve => { wake = resolve })
          wake = undefined
        }
        if (encoding.size >= 2) await Promise.all(encoding)
        signal?.throwIfAborted()
        if (failure) throw failure
        const pts = lib.i64tof64(chunk.pts ?? 0, chunk.ptshi ?? 0)
        const timestamp = Math.round(pts * 1_000_000 * stream.time_base_num / stream.time_base_den)
        decoder.decode(new EncodedVideoChunk({
          type: (chunk.flags ?? 0) & lib.AV_PKT_FLAG_KEY ? 'key' : 'delta',
          timestamp, data: new Uint8Array(chunk.data),
        }))
      }
      if (status === lib.AVERROR_EOF) break
    }
    if (!count) throw new CorruptMediaError('Empty image stream.')
    // A verified mismatch from the output callback is more specific than a
    // later generic decoder rejection, so keep the original cause.
    await decoder.flush().catch(error => { failure ??= error })
    await Promise.all(encoding)
    signal?.throwIfAborted()
    if (failure) throw failure
    if (frames.size !== requested.size) throw new DecodeMediaError('Missing image frames.')
    return frames
  } finally {
    signal?.removeEventListener('abort', abort)
    if (decoder.state !== 'closed') decoder.close()
    canvas.width = 0
    if (packet) await lib.av_packet_free_js(packet)
  }
}

/** Decode authorized image material only. Video playback uses the range bridge. */
export async function decodeNativeFrames(
  cipher: Uint8Array, key: string, width: number, height: number, requested: ReadonlySet<number>, signal?: AbortSignal,
): Promise<Map<number, Blob>> {
  signal?.throwIfAborted()
  checkDimensions(width, height)
  if (!/^[0-9a-f]{32}$/i.test(key) || !cipher.length || cipher.length > 32 * 1024 ** 2 ||
      !requested.size || requested.size > 128 ||
      [...requested].some(index => !Number.isSafeInteger(index) || index < 0 || index >= maxFrames)) {
    throw new CorruptMediaError('Invalid native frame request.')
  }
  if (typeof VideoDecoder === 'undefined') throw new UnsupportedMediaError('VP9 decoding is unavailable.')
  const url = nativeAssetUrl(moduleFile)
  const bundle: typeof LibAV = await waitForNativeAsset(import(/* @vite-ignore */ url), signal)
  signal?.throwIfAborted()
  const lib = await waitForNativeAsset(
    Promise.resolve().then(() => bundle.LibAV({ noworker: true, nothreads: true })), signal, instance => instance.terminate(),
  )
  let input = 0
  try {
    signal?.throwIfAborted()
    await lib.writeFile('material.mp4', cipher)
    const options = await lib.av_dict_set_js(0, 'decryption_key', key, 0)
    const [handle, streams] = await lib.ff_init_demuxer_file('material.mp4', { format: 'mov', open_input_options: options })
    input = handle
    if (!streams.length) throw new CorruptMediaError('Missing native image stream.')
    if (streams.length !== 1) throw new UnsupportedMediaError('Unexpected image tracks.')
    const config = await decoderConfig(lib, streams[0], width, height)
    signal?.throwIfAborted()
    return await extract(lib, input, streams[0], config, requested, signal)
  } catch (error) {
    signal?.throwIfAborted()
    if (error instanceof CorruptMediaError || error instanceof UnsupportedMediaError || error instanceof DecodeMediaError) throw error
    // Do not surface raw demuxer output, media details or key material.
    throw new DecodeMediaError('Native frame decoding failed.')
  } finally {
    try { if (input) await lib.avformat_close_input_js(input) }
    finally { lib.terminate() }
  }
}
