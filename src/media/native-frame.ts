// Use the same-origin FFmpeg MOV demuxer only after the server authorizes
// this exact scene. WebCodecs owns VP9 decoding.
import type LibAV from '@libav.js/variant-webcodecs'
import { nativeAssetUrl, waitForNativeAsset, UnsupportedMediaError, CorruptMediaError, DecodeMediaError } from './native-assets'

const libraryFile='libav-6.11.9.0.2-webcodecs.mjs'
const maxFrames=4096

export interface NativeFrameReference {
  filename:string;
  index:number;
  width:number;
  height:number;
}

function colorSpace(matrix:number,range:number,primaries:number,transfer:number):VideoColorSpaceInit {
  // FFmpeg's original swscale default is limited-range BT.601 when the native
  // writer does not specify a matrix. Preserve supported explicit metadata.
  const matrices:Record<number,VideoMatrixCoefficients>={0:'rgb',1:'bt709',2:'smpte170m',5:'bt470bg',6:'smpte170m'}
  const primary:Record<number,VideoColorPrimaries>={1:'bt709',5:'bt470bg',6:'smpte170m'}
  const transfers:Record<number,VideoTransferCharacteristics>={1:'bt709',6:'smpte170m',13:'iec61966-2-1'}
  if (!matrices[matrix] || ![0,1,2].includes(range) ||
      (primaries!==2 && !primary[primaries]) || (transfer!==2 && !transfers[transfer])) {
    throw new UnsupportedMediaError('Unsupported native frame color format.')
  }
  return {
    matrix:matrices[matrix],
    fullRange:range===2,
    ...(primary[primaries] ? {primaries:primary[primaries]} : {}),
    ...(transfers[transfer] ? {transfer:transfers[transfer]} : {}),
  }
}

function frameBlob(frame:VideoFrame,width:number,height:number):Promise<Blob> {
  if (frame.displayWidth!==width || frame.displayHeight!==height) throw new CorruptMediaError('Native frame dimensions do not match.')
  const canvas=document.createElement('canvas')
  canvas.width=width
  canvas.height=height
  const context=canvas.getContext('2d')
  if (!context) throw new DecodeMediaError('Native frame canvas is unavailable.')
  context.drawImage(frame,0,0)
  return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob ? resolve(blob) : reject(new DecodeMediaError('Native frame is unavailable.')),'image/png'))
}

/** No decoder or decryption key is loaded by public metadata or a denied scene. */
export async function decodeNativeFrames(
  cipher:Uint8Array,key:string,width:number,height:number,requested:ReadonlySet<number>,signal?:AbortSignal,
):Promise<Map<number,Blob>> {
  if (!/^[a-f0-9]{32}$/i.test(key) || !requested.size || requested.size>128 ||
      [...requested].some(index=>!Number.isSafeInteger(index)||index<0||index>=maxFrames) ||
      !Number.isSafeInteger(width)||!Number.isSafeInteger(height)||width<=0||height<=0||
      width*height>64*1024*1024 || !cipher.length || cipher.length>32*1024*1024) {
    throw new Error('Invalid native frame request.')
  }
  signal?.throwIfAborted()
  if (typeof VideoDecoder === 'undefined') throw new UnsupportedMediaError('Native VP9 decoder is unavailable.')
  const url=nativeAssetUrl('libav/'+libraryFile)
  const library = await waitForNativeAsset(import(/* @vite-ignore */ url), signal) as typeof LibAV
  signal?.throwIfAborted()
  const libav = await waitForNativeAsset(Promise.resolve().then(() => library.LibAV({
    noworker: true, nothreads: true,
  })), signal, instance => instance.terminate())
  let context=0,pkt=0
  let decoder:VideoDecoder|undefined
  const abort=()=>{ if (decoder?.state==='configured') decoder.reset() }
  signal?.addEventListener('abort',abort,{once:true})
  try {
    signal?.throwIfAborted()
    await libav.writeFile('scene.mp4',cipher)
    const options=await libav.av_dict_set_js(0,'decryption_key',key,0)
    const [input,streams]=await libav.ff_init_demuxer_file('scene.mp4',{format:'mov',open_input_options:options})
    context=input
    // Native image streams are VP9 video only. Never process audio or other tracks.
    const stream=streams[0]
    if (!streams.length) throw new CorruptMediaError('Native image stream is missing.')
    if (streams.length!==1 || stream.codec_type!==libav.AVMEDIA_TYPE_VIDEO ||
        await libav.avcodec_get_name(stream.codec_id)!=='vp9') {
      throw new UnsupportedMediaError('Unsupported native image stream.')
    }
    if (await libav.AVCodecParameters_width(stream.codecpar)!==width ||
        await libav.AVCodecParameters_height(stream.codecpar)!==height) {
      throw new CorruptMediaError('Native image stream dimensions do not match.')
    }
    const profile=await libav.AVCodecParameters_profile(stream.codecpar)
    const level=await libav.AVCodecParameters_level(stream.codecpar)
    if (profile>1) throw new UnsupportedMediaError('Unsupported native VP9 profile.')
    const codec=`vp09.${profile===1?'01':'00'}.${[10,11,20,21,30,31,40,41,50,51,52,60,61,62].includes(level)?level:10}.08`
    const colors=colorSpace(
      await libav.AVCodecParameters_color_space(stream.codecpar),
      await libav.AVCodecParameters_color_range(stream.codecpar),
      await libav.AVCodecParameters_color_primaries(stream.codecpar),
      await libav.AVCodecParameters_color_trc(stream.codecpar),
    )
    const support=await VideoDecoder.isConfigSupported({codec,codedWidth:width,codedHeight:height,colorSpace:colors})
    if (!support.supported || !support.config) throw new UnsupportedMediaError('Native VP9 decoder is unavailable.')
    pkt=await libav.av_packet_alloc()
    const [result,packets]=await libav.ff_read_frame_multi(context,pkt)
    const chunks=packets[stream.index] ?? []
    if (result!==libav.AVERROR_EOF || !chunks.length || chunks.length>maxFrames) {
      throw new CorruptMediaError('Invalid native image stream.')
    }
    signal?.throwIfAborted()
    const selected=new Map<number,Promise<Blob>>()
    let index=0
    let failure:unknown
    decoder=new VideoDecoder({
      output:frame=>{
        try {
          if (requested.has(index)) {
            // Consume errors after flush; failing one frame fails the action.
            const out=frameBlob(frame,width,height)
            out.catch(()=>{})
            selected.set(index,out)
          }
          index++
        } catch (error) {
          // Preserve a proven dimension mismatch even if decoding also fails.
          if (error instanceof CorruptMediaError || failure === undefined) failure=error
        } finally { frame.close() }
      },
      error:error=>{failure ??= error},
    })
    decoder.configure(support.config)
    for (const chunk of chunks) {
      signal?.throwIfAborted()
      const pts=libav.i64tof64(chunk.pts??0,chunk.ptshi??0)
      decoder.decode(new EncodedVideoChunk({
        type:chunk.flags!&libav.AV_PKT_FLAG_KEY?'key':'delta',
        timestamp:Math.round(pts*1000000*stream.time_base_num/stream.time_base_den),
        data:new Uint8Array(chunk.data),
      }))
    }
    await decoder.flush().catch(error=>{failure ??= error})
    signal?.throwIfAborted()
    if (failure !== undefined) throw failure
    if (selected.size!==requested.size || index>maxFrames) throw new DecodeMediaError('Native frame selection failed.')
    return new Map(await Promise.all([...selected].map(async ([index,blob])=>[index,await blob] as const)))
  } catch (error) {
    signal?.throwIfAborted()
    if (error instanceof UnsupportedMediaError || error instanceof CorruptMediaError || error instanceof DecodeMediaError) throw error
    throw new DecodeMediaError('Native frame decoding failed.')
  } finally {
    signal?.removeEventListener('abort',abort)
    if (decoder && decoder.state!=='closed') decoder.close()
    try {
      if (context) await libav.avformat_close_input_js(context)
      if (pkt) await libav.av_packet_free_js(pkt)
    } finally {
      libav.terminate()
    }
  }
}
