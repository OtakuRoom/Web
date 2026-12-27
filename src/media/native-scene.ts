// Only explicit native reading builds use this adapter.
import { CID } from 'multiformats/cid'
import { UnsupportedMediaError, UnavailableAttachmentError, NativeAssetUnavailableError, CorruptMediaError, DecodeMediaError, nativeAssetUrl, waitForNativeAsset } from './native-assets'
import type { VideoFile, VideoType } from './video-range'
import type { CanvasConfig } from '@otakuroom/canvas-renderer'
import type { NativeFrameReference } from './native-frame'
import type { NetworkClient } from '../network/client'
import { isTransientRead, retryRead } from '../network/read-retry'
import { abortScope } from '../network/abort-scope'
import type { ReaderAction, SceneLayout } from '../reader-state'
import { album } from '../content/schema/scene-access.static.js'
import { isNativeSceneAccess, maxAttachmentBytes, type NativeSceneAccess, type PublicationNetwork } from '../content/publications'

const sceneMeta = album.SceneMetaList
const fileTree = album.FileTree
const maxSharingBytes = 8 * 1024 * 1024
const maxDataBytes = 32 * 1024 * 1024
const maxPacketBytes = 1024

export function decodeScenePackets(bytes: Uint8Array): ReadonlyMap<string, string> {
  const entries = sceneMeta.toObject(sceneMeta.decode(bytes), { arrays: true }).scenes as Record<string, unknown>[]
  const packets = new Map<string, string>()
  const identities = new Set<string>()
  for (const scene of entries) {
    const identity = scene.identity
    if (typeof identity !== 'string' || !identity || identities.has(identity)) {
      throw new Error('Ambiguous native test scene identity.')
    }
    identities.add(identity)
    const packet = scene.encryptionDataBytes
    if (packet instanceof Uint8Array && packet.length > 0 && packet.length <= maxPacketBytes) {
      packets.set(identity, btoa(String.fromCharCode(...packet)))
    }
  }
  return packets
}

export interface NativeCanvasTexture {
  id:string;
  width:number;
  height:number;
  source:Blob;
}

export interface NativeCanvas {
  config:CanvasConfig;
  textures:NativeCanvasTexture[];
}

export type NativeReaderAction = ReaderAction

export interface NativeReaderScene {
  layout: SceneLayout;
  actions: NativeReaderAction[];
}

type NativeCodec = {
  decode: (sharing: Uint8Array, data: Uint8Array, key: string) => string;
  resolveAttachment: (sharing: Uint8Array, key: string) => string;
}
declare global {
  interface Window {
    decodeNativeTestScene?: NativeCodec['decode']
    resolveNativeTestAttachment?: NativeCodec['resolveAttachment']
  }
}

let codec: Promise<NativeCodec> | undefined
function loadCodec(signal?: AbortSignal): Promise<NativeCodec> {
  signal?.throwIfAborted()
  if (!codec) {
    const script = document.createElement('script')
    // The app is served at its own origin; resolve against the build base, not the route.
    script.src = nativeAssetUrl('codec.js')
    script.async = true
    const loaded = new Promise<NativeCodec>((resolve, reject) => {
      script.onload = () => {
        const decode = window.decodeNativeTestScene
        const resolveAttachment = window.resolveNativeTestAttachment
        if (!decode || !resolveAttachment) reject(new NativeAssetUnavailableError())
        else resolve({decode,resolveAttachment})
      }
      script.onerror = () => reject(new NativeAssetUnavailableError())
      document.head.append(script)
    })
    // Bound the shared script itself, independently of any caller's cancellation.
    codec = waitForNativeAsset(loaded).catch(error => {
      script.remove()
      codec = undefined
      throw error
    }).finally(() => { script.onload = script.onerror = null })
  }
  return waitForNativeAsset(codec, signal)
}

function imageBlob(bytes: Uint8Array): Blob {
  const match = (offset: number, value: number[]) => value.every((x,i)=>bytes[offset+i]===x)
  const type = match(0,[137,80,78,71,13,10,26,10]) ? 'image/png'
    : match(0,[255,216,255]) ? 'image/jpeg'
    : match(0,[82,73,70,70]) && match(8,[87,69,66,80]) ? 'image/webp'
    : match(0,[71,73,70,56,55,97]) || match(0,[71,73,70,56,57,97]) ? 'image/gif'
    : undefined
  if (!type) throw new UnsupportedMediaError('Native action image format is unsupported.')
  return new Blob([new Uint8Array(bytes).buffer], {type})
}

export type SceneAuthorization = (request: {kind: 'scene' | 'attachment'; packet: string; sourceAddress: string; sceneIdentity: string; sceneIpfsHash: string}, signal?: AbortSignal) => Promise<string>

async function authorizedKey(authorize: SceneAuthorization, request: Parameters<SceneAuthorization>[0], signal?: AbortSignal) {
  const key = await authorize(request, signal)
  signal?.throwIfAborted()
  if (typeof key !== 'string' || ![16,24,32].includes(new TextEncoder().encode(key).byteLength)) {
    throw new Error('Native authorization is invalid.')
  }
  return key
}

export async function loadNativeScene(options: {
  network: Pick<NetworkClient,'readFile'|'listDirectory'>;
  authorize: SceneAuthorization;
  video?: {
    prepare: (type?: VideoType) => Promise<void>
    open: (path: string, size: number, type: VideoType) => VideoFile
  };
  access: NativeSceneAccess;
  retryId?: string;
  signal?: AbortSignal;
}): Promise<NativeReaderScene> {
  const {access,signal}=options
  const network = {
    listDirectory: options.network.listDirectory.bind(options.network),
    // Retry only the exact read, never authorization or a decoder. Each
    // attempt re-enters the original source-policy gate.
    readFile: (path: string, readOptions: Parameters<NetworkClient['readFile']>[1]) =>
      retryRead(() => options.network.readFile(path, readOptions), readOptions.signal ?? signal ?? new AbortController().signal),
  }
  if (!isNativeSceneAccess(access)) throw new Error('Native access requires verified scene provenance.')
  signal?.throwIfAborted()
  // No scene body is fetched before the server authorizes its exact opaque packet.
  // Only an explicit production read checks its pinned decoder before
  // authorizing a paid scene. No protected publication data is fetched here.
  const readyCodec = import.meta.env.VITE_NATIVE_CODEC_PRODUCTION === 'true' ? await loadCodec(signal) : undefined
  signal?.throwIfAborted()
  if (!isNativeSceneAccess(access)) throw new Error('Native access requires verified scene provenance.')
  const {sourceAddress,sceneIdentity,sceneIpfsHash}=access
  const context={sourceAddress,sceneIdentity,sceneIpfsHash}
  // Check this browser's native media path before any video purchase.
  const video = options.video
  if (access.sceneKind === 2) {
    if (!video) throw new UnsupportedMediaError('Video playback unavailable.')
    await video.prepare()
    signal?.throwIfAborted()
  }
  const key = await authorizedKey(options.authorize,{...context,kind:'scene',packet:access.sceneEncryptionData},signal)
  signal?.throwIfAborted()
  const root = `/ipfs/${access.sceneIpfsHash}`
  // Some original scenes store all visual streams as independent files.
  // Only a complete root listing proves that the optional material box is absent.
  // Retry only a stalled, read-only listing within the original 30s budget.
  // Retrying this listing must never replay authorization or other file reads.
  const deadline = abortScope(30_000, signal)
  const first = abortScope(10_000, deadline.signal)
  let directory: Awaited<ReturnType<NetworkClient['listDirectory']>>
  try {
    directory = await network.listDirectory(root,{signal:first.signal}).catch(async error => {
      deadline.signal.throwIfAborted()
      const offline = () => globalThis.navigator?.onLine === false
      if (offline() || !first.signal.aborted && !isTransientRead(error)) throw error
      first.dispose()
      // Let Bitswap flush its cancelled want before requesting the same CID.
      await new Promise(resolve => setTimeout(resolve, 100))
      deadline.signal.throwIfAborted()
      if (offline()) throw error
      return network.listDirectory(root,{signal:deadline.signal})
    })
  } finally {
    first.dispose()
    deadline.dispose()
  }
  signal?.throwIfAborted()
  const sharingBoxes=directory.filter(entry=>entry.name==='sharing_box.hive')
  const dataBoxes=directory.filter(entry=>entry.name==='data_box.hive')
  if (sharingBoxes.length!==1 || dataBoxes.length>1 ||
      (!dataBoxes.length && directory.some(entry=>entry.name==='data_box.hivec'))) {
    throw new CorruptMediaError('Invalid native scene box directory.')
  }
  const boxes = new AbortController()
  const boxScope = abortScope(undefined, signal, boxes.signal)
  let sharing: Uint8Array, data: Uint8Array
  try {
    [sharing,data] = await Promise.all([
      network.readFile(`${root}/sharing_box.hive`,{maxBytes:maxSharingBytes,signal:boxScope.signal}),
      dataBoxes.length
        ? network.readFile(`${root}/data_box.hive`,{maxBytes:maxDataBytes,signal:boxScope.signal})
        : Promise.resolve(new Uint8Array()),
    ])
  } catch (error) {
    // Stop the other read or its retry before releasing its parent listeners.
    boxes.abort()
    throw error
  } finally { boxScope.dispose() }
  signal?.throwIfAborted()
  const codec = readyCodec ?? await loadCodec(signal)
  signal?.throwIfAborted()
  let native: DecodedScene & {codecFailure?: unknown}
  try { native = JSON.parse(codec.decode(sharing,data,key)) }
  catch { throw new DecodeMediaError('Unable to decode the authorized native scene.') }
  if (native?.codecFailure === 'unsupported') throw new UnsupportedMediaError('Unsupported native scene format.')
  const expectedLayouts = [
    ['stack','tileLeft','tileRight','tileTop'], ['attachment'], ['video'], ['text'],
  ]
  if (!native || !Array.isArray(native.actions) || native.actions.length>128) throw new CorruptMediaError('Invalid native actions.')
  if (!expectedLayouts[access.sceneKind]?.includes(native.layout)) throw new UnsupportedMediaError('Native scene layout is unsupported.')
  // A page retry uses the same signed scene and permissions. Open only the
  // required streams, without decoding or replacing the other pages.
  const retryId = options.retryId
  // App videos can carry a screenshot at index 1. It is optional artwork,
  // never another page or proof that the video was displayed.
  const [clip, still] = native.actions
  const hasPoster = native.layout === 'video' && native.actions.length === 2 &&
    clip.id === '0' && clip.videoPath && still.id === '1' && !still.videoPath
  const content = hasPoster ? [clip] : native.actions
  const pages = retryId === undefined ? content : content.filter(page => page.id === retryId)
  const imageReader = createImageReader({...native,actions:pages},network,root,key,signal)
  const actions: NativeReaderAction[] = []
  let failure: Error | undefined
  async function addPage(id: string, load: () => Promise<NativeReaderAction>, path?: readonly string[]) {
    try {
      signal?.throwIfAborted()
      const page = await load()
      signal?.throwIfAborted()
      actions.push(page)
    } catch (error) {
      // A read deadline leaves earlier pages usable. An explicit cancellation
      // must discard the entire result, even if the transport reports a timeout.
      if (signal?.aborted && signal.reason?.name !== 'TimeoutError') throw signal.reason
      // A malformed scene, failed permission or missing decoder still fails closed.
      const problem = isTransientRead(error) ? 'read' : error instanceof UnsupportedMediaError ? 'unsupported' :
        error instanceof CorruptMediaError ? 'corrupt' : error instanceof DecodeMediaError ? 'decode' : undefined
      if (!problem) throw error
      // If every page failed, keep a recoverable scene-level action regardless of page order.
      if (!failure || problem === 'read' || (problem === 'decode' && !isTransientRead(failure))) failure = error as Error
      actions.push({id, path, label:path?.at(-1), problem})
    }
  }
  function finish() {
    if (!actions.length || (retryId !== undefined && actions.length !== 1)) throw new Error('Missing or ambiguous native page.')
    if (failure && actions.every(action => action.problem)) throw failure
    return {layout:native.layout,actions}
  }
  if (native.layout !== 'attachment' && native.layout !== 'video') {
    for (const action of pages) await addPage(action.id, () => decodeAction(action,imageReader))
    return finish()
  }
  // The scene permission never authorizes the attachment. Only after this
  // independent packet is granted can the protected root be resolved or fetched.
  if (typeof native.attachmentPacket !== 'string' ||
      !native.attachmentPacket.length || native.attachmentPacket.length>1368 ||
      !/^[A-Za-z0-9+/]+={0,2}$/.test(native.attachmentPacket)) {
    throw new UnavailableAttachmentError('Native attachment permission is unavailable.')
  }
  // This directory is already part of the authorized scene. Reject an
  // unusable attachment before asking the server to charge for it.
  const {files, videos} = prepareAttachments(native)
  const selection = native.layout === 'video' ? [...videos.values()] :
    files.filter((file,index) => (retryId === undefined || String(index) === retryId) && displayableFile(file))
  const unavailable = new Map<VideoType,unknown>()
  for (const type of new Set(selection.filter(playableVideo).map(videoType))) {
    try {
      if (!video) throw new UnsupportedMediaError('Video playback unavailable.')
      await video.prepare(type)
    } catch (error) {
      signal?.throwIfAborted()
      unavailable.set(type,error)
    }
  }
  signal?.throwIfAborted()
  // A mixed gallery can still show its other files. Never buy a directory
  // when none of the selected files is usable on this browser.
  if (unavailable.size && selection.every(file => playableVideo(file) && unavailable.has(videoType(file)))) {
    throw unavailable.values().next().value
  }
  const attachmentKey = await authorizedKey(options.authorize,{...context,kind:'attachment',packet:native.attachmentPacket},signal)
  signal?.throwIfAborted()
  let rootCid: string
  try {
    const root = codec.resolveAttachment(sharing,attachmentKey).replace(/^\/ipfs\//,'')
    if (!root || root.includes('/')) throw new Error('Invalid attachment root.')
    const cid = CID.parse(root)
    if (cid.code!==0x70 || cid.multihash.code!==0x12 || cid.multihash.digest.length!==32) {
      throw new Error('Invalid attachment root.')
    }
    rootCid = cid.toV1().toString()
  } catch {
    throw new CorruptMediaError('Native attachment root is invalid.')
  }
  const locationOf = (file: AttachmentFile) => `/ipfs/${rootCid}/${file.path.join('/')}`
  const stream = (file: AttachmentFile) => {
    const type = videoType(file)
    if (unavailable.has(type)) {
      const cause = unavailable.get(type)
      if (cause instanceof UnsupportedMediaError) throw cause
      throw new DOMException('Video service unavailable.', 'NetworkError')
    }
    return video!.open(locationOf(file),file.size,type)
  }
  const readAttachment = async (file: AttachmentFile) => {
    const bytes = await network.readFile(locationOf(file),{maxBytes:file.size,signal})
    if (bytes.length!==file.size) throw new CorruptMediaError('Native attachment size does not match its directory.')
    return attachmentBlob(file.path.at(-1)!,bytes)
  }
  if (native.layout === 'video') {
    for (const action of pages) {
      const file = videos.get(action.id)
      if (file) {
        await addPage(action.id, async () => {
          let thumbnail: Blob | undefined
          // Avoid another network read or delaying playback for optional art.
          if (hasPoster && still.bytes && !still.faces?.length && !still.canvas) {
            try { thumbnail = imageBlob(base64Bytes(still.bytes)) } catch { /* Play without a poster. */ }
          }
          return {id:action.id,video:stream(file),thumbnail,label:file.path.at(-1),path:file.path}
        }, file.path)
      } else {
        await addPage(action.id, () => decodeAction(action,imageReader))
      }
    }
  } else {
    for (const [index,file] of files.entries()) {
      const id = String(index)
      if (retryId !== undefined && retryId !== id) continue
      if (!displayableFile(file)) {
        actions.push({id, path:file.path, label:file.path.at(-1), problem:'unsupported'})
        continue
      }
      await addPage(id, async () => {
        const item = {id,label:file.path.at(-1),path:file.path}
        return playableVideo(file) ? {...item,video:stream(file)} : {...item,media:await readAttachment(file)}
      }, file.path)
    }
  }
  return finish()
}

interface DecodedImage {
  bytes?:string;
  frame?:NativeFrameReference;
  builtinIndex?:number;
  width?:number;
  height?:number;
}
interface DecodedFace extends DecodedImage {
  left:number;top:number;width:number;height:number;
}
interface DecodedAction extends DecodedImage {
  id:string;
  mime?:string;
  videoPath?:string;
  faces?:DecodedFace[];
  canvas?:{
    config:NativeCanvas['config'];
    textures:({id:string;width:number;height:number}&DecodedImage)[];
  };
}
interface DecodedScene {
  layout: NativeReaderScene['layout'];
  actions: DecodedAction[];
  attachmentPacket?:string;
  attachmentTree?:string;
  streams?:Record<string,string|null>;
}

function base64Bytes(encoded:string):Uint8Array {
  try { return Uint8Array.from(atob(encoded),value=>value.charCodeAt(0)) }
  catch { throw new CorruptMediaError('Invalid native base64 data.') }
}

// The public Web build does not redistribute the App's built-in texture art.
function rejectBuiltinTexture(image:DecodedImage):never {
  if (typeof image.builtinIndex!=='number' || ![-1,-2,-3].includes(image.builtinIndex) ||
      image.bytes!==undefined || image.frame!==undefined) {
    throw new Error('Unknown native built-in texture.')
  }
  throw new UnsupportedMediaError('Native built-in texture is unavailable in Web.')
}

type PreparedImageReader=(image:DecodedImage)=>Promise<Blob>

function createImageReader(native:DecodedScene,network:Pick<PublicationNetwork,'readFile'>,root:string,key:string,signal?:AbortSignal):PreparedImageReader {
  const requests=new Map<string,{width:number;height:number;indexes:Set<number>}>()
  const decoded=new Map<string,Promise<Map<number,Blob>>>()
  let externalBytes=0
  function collect(ref:NativeFrameReference|undefined) {
    if (!ref) return
    const {filename,index,width,height}=ref
    if (!Number.isSafeInteger(index)||index<0||index>=4096||
        !Number.isSafeInteger(width)||!Number.isSafeInteger(height)||width<=0||height<=0||
        width*height>64*1024*1024 ||
        !new RegExp(`^data_(?:bg|face_[0-9]+)_${width}_${height}\\.mp4$`).test(filename) ||
        !native.streams || !Object.hasOwn(native.streams,filename)) throw new Error('Invalid native image reference.')
    const existing=requests.get(filename)
    if (existing && (existing.width!==width || existing.height!==height)) throw new Error('Native frame size differs.')
    if (existing) existing.indexes.add(index)
    else requests.set(filename,{width,height,indexes:new Set([index])})
  }
  for (const action of native.actions) {
    collect(action.frame)
    for (const face of action.faces??[]) collect(face.frame)
    for (const texture of action.canvas?.textures??[]) collect(texture.frame)
  }
  if (requests.size>128) throw new Error('Too many native image streams.')
  async function frames(filename:string):Promise<Map<number,Blob>> {
    const request=requests.get(filename)
    if (!request) throw new Error('Native image stream is not referenced.')
    const embedded=native.streams![filename]
    let cipher:Uint8Array
    if (embedded===null) {
      cipher=await network.readFile(`${root}/${filename}`,{maxBytes:maxDataBytes-externalBytes,signal})
      externalBytes+=cipher.length
    } else if (typeof embedded==='string' && embedded.length<=Math.ceil(maxDataBytes*4/3)+4) {
      cipher=base64Bytes(embedded)
    } else throw new Error('Native image stream is invalid.')
    signal?.throwIfAborted()
    const {decodeNativeFrames}=await waitForNativeAsset(import('./native-frame'), signal)
    return decodeNativeFrames(cipher,key,request.width,request.height,request.indexes,signal)
  }
  return async image=>{
    if (image.builtinIndex!==undefined) return rejectBuiltinTexture(image)
    if (image.frame && image.bytes===undefined) {
      const name=image.frame.filename
      if (!decoded.has(name)) decoded.set(name,frames(name))
      const blob=(await decoded.get(name))?.get(image.frame.index)
      if (!blob) throw new Error('Native image frame is missing.')
      return blob
    }
    if (typeof image.bytes!=='string'||image.frame) throw new Error('Invalid native image.')
    return imageBlob(base64Bytes(image.bytes))
  }
}

async function compositeFaces(media:Blob,faces:DecodedFace[],width:number,height:number,read:PreparedImageReader):Promise<Blob> {
  if (!Number.isSafeInteger(width)||!Number.isSafeInteger(height)||width<=0||height<=0||
      width*height>64*1024*1024||faces.length>128) throw new Error('Invalid native face composition.')
  const canvas=document.createElement('canvas')
  canvas.width=width
  canvas.height=height
  const context=canvas.getContext('2d')
  if (!context) throw new Error('Native face canvas is unavailable.')
  const background=await createImageBitmap(media)
  try {
    if (background.width!==width||background.height!==height) throw new Error('Native background dimensions do not match.')
    context.drawImage(background,0,0)
  } finally { background.close() }
  for (const face of faces) {
    if (![face.left,face.top,face.width,face.height].every(Number.isSafeInteger)||
        face.left<0||face.top<0||face.width<=0||face.height<=0||
        face.left+face.width>width||face.top+face.height>height) throw new Error('Invalid native face rectangle.')
    const patch=await createImageBitmap(await read(face))
    try {
      if (patch.width!==face.width||patch.height!==face.height) throw new Error('Native face dimensions do not match.')
      context.clearRect(face.left,face.top,face.width,face.height)
      context.drawImage(patch,face.left,face.top)
    } finally { patch.close() }
  }
  return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(new Error('Native face composition failed.')),'image/png'))
}

async function decodeAction(action:DecodedAction,read:PreparedImageReader):Promise<NativeReaderAction> {
  if (typeof action.id!=='string') throw new Error('Invalid native action.')
  if (action.mime) {
    if (!['text/plain','text/markdown','text/html'].includes(action.mime)) {
      throw new UnsupportedMediaError('Unsupported native text format.')
    }
    if (typeof action.bytes !== 'string' || action.frame) throw new Error('Invalid native text data.')
    const bytes=base64Bytes(action.bytes)
    validateText(bytes)
    return {id:action.id,media:new Blob([new Uint8Array(bytes).buffer],{type:action.mime})}
  }
  let media=await read(action)
  if (action.faces?.length) media=await compositeFaces(media,action.faces,action.width!,action.height!,read)
  if (!action.canvas) return {id:action.id,media}
  const {config,textures}=action.canvas
  if (config.configType!=='build' || config.alignType!=='center' || config.enableGizmo!==false ||
      !Array.isArray(config.layers) || config.layers.length<2 || config.layers.length>64 ||
      !Array.isArray(textures) || !textures.length || textures.length>128) throw new Error('Invalid native canvas.')
  const ids=new Set<string>()
  const sources:NativeCanvasTexture[]=[]
  for (const texture of textures) {
    if (typeof texture.id!=='string' || ids.has(texture.id) || !Number.isSafeInteger(texture.width) ||
        !Number.isSafeInteger(texture.height) || texture.width<=0 || texture.height<=0 ||
        texture.width*texture.height>64*1024*1024) throw new Error('Invalid native canvas texture.')
    ids.add(texture.id)
    const source=texture.id==='background' && texture.bytes===undefined && texture.frame===undefined && texture.builtinIndex===undefined ? media : await read(texture)
    sources.push({id:texture.id,width:texture.width,height:texture.height,source})
  }
  const layerIds=new Set<number>()
  for (const layer of config.layers) {
    if (!Number.isSafeInteger(layer.id) || layer.id<0 || layerIds.has(layer.id) ||
        layer.enableGizmo!==false || !['image','particle'].includes(layer.type)) {
      throw new Error('Invalid native canvas layer.')
    }
    layerIds.add(layer.id)
    const references=layer.type==='image' ? layer.texture ? [layer.texture] : []
      : layer.textureBehavior?.textures ?? []
    if (references.some(texture=>!ids.has(texture.id))) throw new Error('Missing native canvas texture.')
  }
  const background=sources.find(texture=>texture.id==='background')
  if (!background || background.width!==config.canvasSize?.width || background.height!==config.canvasSize?.height) {
    throw new Error('Invalid native canvas size.')
  }
  return {id:action.id,canvas:{config,textures:sources}}
}

interface AttachmentFile {path:string[];size:number}

function videoType(file: AttachmentFile): VideoType {
  return /\.webm$/i.test(file.path.at(-1)!) ? 'video/webm' : 'video/mp4'
}

function playableVideo(file: AttachmentFile) {
  const name = file.path.at(-1)!
  // A shorter file cannot even contain the video signature.
  return (file.size >= 12 && /\.mp4$/i.test(name)) || (file.size >= 4 && /\.webm$/i.test(name))
}

function displayableFile(file: AttachmentFile) {
  const name = file.path.at(-1)!
  return playableVideo(file) || (file.size >= 3 && /\.(png|jpe?g|gif|webp)$/i.test(name))
    || (file.size > 0 && file.size <= 2 * 1024 * 1024 && /\.(txt|md)$/i.test(name))
}

function prepareAttachments(native: DecodedScene) {
  try {
    const {rootName, files} = attachmentFiles(native.attachmentTree, native.layout === 'video')
    if (!files.length) throw new Error('Native attachment directory is empty.')
    const videos = new Map<string, AttachmentFile>()
    if (native.layout === 'video') {
      for (const action of native.actions) {
        if (action.videoPath === undefined) continue // A still image in a video scene.
        // Both scene-relative and older root-relative paths exist. Never guess.
        const matches = files.filter(file => action.videoPath === file.path.join('/') ||
          (rootName && action.videoPath === [rootName, ...file.path].join('/')))
        if (matches.length !== 1) throw new Error('Native video is not uniquely present in its attachment directory.')
        if (!playableVideo(matches[0])) throw new Error('Native video format is unsupported.')
        videos.set(action.id, matches[0])
      }
      if (!videos.size) throw new Error('Native video is missing.')
    } else if (!files.some(displayableFile)) throw new Error('Native attachment format is unsupported.')
    return {files, videos}
  } catch (error) {
    throw new UnavailableAttachmentError(error instanceof Error ? error.message : 'Invalid attachment directory.')
  }
}

/** FileTree describes the authorized root, not arbitrary remote paths. Links are never followed. */
function attachmentFiles(encoded: unknown, streaming: boolean): {rootName:string;files:AttachmentFile[]} {
  if (typeof encoded!=='string' || encoded.length>1_400_000) throw new Error('Invalid attachment directory.')
  const bytes=Uint8Array.from(atob(encoded),value=>value.charCodeAt(0))
  const tree=fileTree.toObject(fileTree.decode(bytes),{arrays:true,defaults:true,longs:String})
  const files: AttachmentFile[]=[]
  let count=0
  let total=0
  function visit(node:Record<string,unknown>, path:string[]) {
    if (path.length>32 || ++count>512 || !Array.isArray(node.children)) throw new Error('Attachment directory exceeds limit.')
    if (node.type===2) {
      if (typeof node.size!=='string' || !/^\d+$/.test(node.size) || node.children.length || !path.length) throw new Error('Invalid attachment file.')
      const size=Number(node.size)
      total+=size
      if (!Number.isSafeInteger(total) || (!streaming && total>maxAttachmentBytes) || files.length>=128) throw new Error('Attachment files exceed limit.')
      files.push({path,size})
      return
    }
    if (node.type===1 && !node.children.length) return
    if (node.type!==0) throw new Error('Invalid attachment directory.')
    const names=new Set<string>()
    for (const child of node.children) {
      const name=child?.name
      if (typeof name!=='string' || !name || name.length>255 || name==='.' || name==='..' ||
          /[\\/\u0000-\u001f]/.test(name) || names.has(name)) throw new Error('Invalid attachment path.')
      names.add(name)
      visit(child,[...path,name])
    }
  }
  if (!tree.root || tree.root.type!==0) throw new Error('Invalid attachment directory root.')
  const rootName=tree.root.name
  if (typeof rootName!=='string' || rootName.length>255 || rootName==='.' || rootName==='..' ||
      /[\\/\u0000-\u001f]/.test(rootName)) throw new Error('Invalid attachment directory root.')
  visit(tree.root,[])
  return {rootName,files}
}

function attachmentBlob(name:string,bytes:Uint8Array):Blob {
  const ext=name.split('.').at(-1)?.toLowerCase()
  if (['png','jpg','jpeg','webp','gif'].includes(ext ?? '')) {
    try { return imageBlob(bytes) } catch { throw new CorruptMediaError('Native image header is invalid.') }
  }
  const mime=ext==='txt'?'text/plain':ext==='md'?'text/markdown':undefined
  if (mime) validateText(bytes)
  // Other attachment types are inert data, never executed in the reader.
  return new Blob([new Uint8Array(bytes).buffer],{type:mime ?? 'application/octet-stream'})
}

function validateText(bytes: Uint8Array) {
  try { new TextDecoder('utf-8',{fatal:true}).decode(bytes) }
  catch { throw new CorruptMediaError('Invalid native text encoding.') }
}
