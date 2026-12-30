import { isNativeSceneAccess, type NativeSceneAccess } from '../catalog/publications'
import { album } from '../content/schema/scene-access.static.js'
import { abortScope } from '../network/abort-scope'
import type { NetworkClient } from '../network/client'
import { isTransientRead, retryRead } from '../network/read-retry'
import type { ReaderAction, ReaderCanvas, SceneLayout } from '../reader/state'
import { attachmentDirectory, attachmentRoot, videoFormat, type Attachment, type AttachmentCheck } from './attachments'
import { imageBlob } from './images'
import {
  CorruptMediaError, DecodeMediaError, mediaIssue, nativeCodec,
  UnavailableAttachmentError, UnsupportedMediaError,
} from './native-assets'
import { materialLimit, pageReader, textBlob, videoPoster, type DecodedAction } from './reader'
import type { VideoFile, VideoType } from './video-range'

export type NativeCanvas = ReaderCanvas
export type NativeCanvasTexture = ReaderCanvas['textures'][number]
export type NativeReaderAction = ReaderAction
export interface NativeReaderScene { layout: SceneLayout; actions: ReaderAction[] }
export type SceneAuthorization = (
  target: Pick<NativeSceneAccess, 'sourceAddress' | 'sceneIdentity' | 'sceneIpfsHash'> &
    { kind: 'scene' | 'attachment'; packet: string },
  signal?: AbortSignal,
) => Promise<string>

interface LoadOptions {
  network: Pick<NetworkClient, 'readFile' | 'listDirectory'>
  authorize: SceneAuthorization
  onAttachmentCheck?(check: AttachmentCheck): void
  video?: {
    prepare(type?: VideoType): Promise<void>
    open(path: string, size: number, type: VideoType): VideoFile
  }
  access: NativeSceneAccess
  retryId?: string
  signal?: AbortSignal
}

interface Descriptor {
  layout: SceneLayout
  actions: DecodedAction[]
  attachmentPacket?: string
  attachmentTree?: string
  streams?: Record<string, string | null>
  codecFailure?: string
}

export function decodeScenePackets(bytes: Uint8Array): ReadonlyMap<string, string> {
  const result = new Map<string, string>()
  const seen = new Set<string>()
  for (const { identity, encryptionDataBytes: packet } of album.SceneMetaList.decode(bytes).scenes) {
    if (!identity || seen.has(identity)) throw new CorruptMediaError('Ambiguous native scene identity.')
    seen.add(identity)
    if (packet?.length && packet.length <= 1024) result.set(identity, btoa(String.fromCharCode(...packet)))
  }
  return result
}

function checkAccess(access: NativeSceneAccess, signal?: AbortSignal) {
  signal?.throwIfAborted()
  if (!isNativeSceneAccess(access)) throw Error('Native access requires verified scene provenance.')
}

/** The only point that can request a grant. No transport retry may enclose this call. */
async function requestKey({ access, signal, authorize }: LoadOptions, kind: 'scene' | 'attachment', packet: string) {
  checkAccess(access, signal)
  const { sourceAddress, sceneIdentity, sceneIpfsHash } = access
  const key = await authorize({ kind, packet, sourceAddress, sceneIdentity, sceneIpfsHash }, signal)
  checkAccess(access, signal)
  if (typeof key !== 'string' || ![16, 24, 32].includes(new TextEncoder().encode(key).length)) {
    throw Error('Native authorization is invalid.')
  }
  return key
}

async function sceneBoxes(
  options: LoadOptions, root: string, read: (path: string, maxBytes: number, signal?: AbortSignal) => Promise<Uint8Array>,
) {
  // An absent data box is valid only when a complete listing confirms it.
  // Bound both attempts by the same deadline and allow the cancelled want to drain.
  const budget = abortScope(30_000, options.signal)
  const first = abortScope(10_000, budget.signal)
  const list = async (signal: AbortSignal) => {
    checkAccess(options.access, signal)
    const entries = await options.network.listDirectory(root, { signal })
    checkAccess(options.access, signal)
    return entries.map(entry => entry.name)
  }
  const offline = () => globalThis.navigator?.onLine === false
  let names: string[]
  try {
    names = await list(first.signal).catch(async error => {
      budget.signal.throwIfAborted()
      if ((!isTransientRead(error) && !first.signal.aborted) || offline()) throw error
      first.dispose()
      await new Promise(resolve => setTimeout(resolve, 100))
      budget.signal.throwIfAborted()
      if (offline()) throw error
      return list(budget.signal)
    })
  } finally {
    first.dispose()
    budget.dispose()
  }
  const data = names.filter(name => name === 'data_box.hive').length
  if (names.filter(name => name === 'sharing_box.hive').length !== 1 || data > 1 ||
      (!data && names.includes('data_box.hivec'))) throw new CorruptMediaError('Invalid native scene box directory.')

  const done = new AbortController()
  const scope = abortScope(undefined, options.signal, done.signal)
  try {
    return await Promise.all([
      read(root + '/sharing_box.hive', 8 * 1024 ** 2, scope.signal),
      data ? read(root + '/data_box.hive', materialLimit, scope.signal) : new Uint8Array(),
    ])
  } finally {
    // A failed sibling also cancels any read still waiting in retry backoff.
    done.abort()
    scope.dispose()
  }
}

function descriptor(decode: () => string, kind: number) {
  let scene: Descriptor
  try { scene = JSON.parse(decode()) }
  catch {
    // The Dart exception may describe protected data. Fail without exposing it.
    throw new DecodeMediaError('Unable to decode the authorized native scene.')
  }
  const layouts = [['stack', 'tileLeft', 'tileRight', 'tileTop'], ['attachment'], ['video'], ['text']]
  if (scene?.codecFailure === 'unsupported' || !layouts[kind]?.includes(scene?.layout)) {
    throw new UnsupportedMediaError('Native scene layout is unsupported.')
  }
  const ids = new Set<string>()
  if (!Array.isArray(scene.actions) || scene.actions.length > 128) throw new CorruptMediaError('Invalid native actions.')
  for (const page of scene.actions) {
    if (!page || typeof page.id !== 'string' || !page.id || ids.has(page.id)) {
      throw new CorruptMediaError('Invalid native action identity.')
    }
    ids.add(page.id)
  }
  return scene
}

type Page = { id: string; image: DecodedAction } | { id: string; file: Attachment; poster?: DecodedAction }

function pagesFor(scene: Descriptor, retryId?: string): Page[] {
  const { actions, layout } = scene
  let pages: Page[]
  if (layout === 'attachment') {
    const { files } = attachmentDirectory(scene.attachmentTree, false)
    pages = files.map((file, index) => ({ id: String(index), file }))
  } else if (layout === 'video') {
    const { video } = attachmentDirectory(scene.attachmentTree, true)
    const [clip, still] = actions
    // Native video action 1 may be a screenshot. It cannot settle a video purchase.
    const poster = actions.length === 2 && clip.id === '0' && clip.videoPath && still.id === '1' && !still.videoPath
      ? still : undefined
    pages = (poster ? [clip] : actions).map(image => image.videoPath === undefined
      ? { id: image.id, image } : { id: image.id, file: video(image.videoPath), poster })
    if (!pages.some(page => 'file' in page)) throw new UnavailableAttachmentError('Native video is missing.')
  } else {
    pages = actions.map(image => ({ id: image.id, image }))
  }
  if (retryId !== undefined) pages = pages.filter(page => page.id === retryId)
  if (!pages.length) throw new CorruptMediaError('Missing native page.')
  return pages
}

async function openAttachments(
  options: LoadOptions, scene: Descriptor, files: Attachment[], resolve: (key: string) => string,
) {
  const packet = scene.attachmentPacket
  try {
    if (!packet || packet.length > 1368) throw new Error()
    const bytes = atob(packet)
    if (!bytes.length || bytes.length > 1024 || btoa(bytes) !== packet) throw new Error()
  } catch {
    // A missing, malformed or oversized packet cannot authorize an attachment.
    throw new UnavailableAttachmentError('Native attachment permission is unavailable.')
  }
  const { video, access, signal } = options
  const unavailable = new Map<VideoType, unknown>()
  const formats = new Set(files.map(file => file.format))
  for (const type of formats) {
    if (!videoFormat(type)) continue
    checkAccess(access, signal)
    try {
      if (!video) throw new UnsupportedMediaError('Video playback unavailable.')
      await video.prepare(type)
    } catch (error) {
      // A failed video probe affects that format only. A mixed gallery can
      // still display its other formats, provided permission is still current.
      checkAccess(access, signal)
      if (error instanceof Error && error.name === 'AbortError') throw error
      unavailable.set(type, error)
    }
  }
  checkAccess(access, signal)
  const check: AttachmentCheck = Object.freeze(files.map(({ format }) => {
    const status = format === 'unsupported' ? 'unavailable'
      : !videoFormat(format) || !unavailable.has(format) ? 'candidate'
      : unavailable.get(format) instanceof UnsupportedMediaError ? 'unavailable' : 'unknown'
    return Object.freeze({ format, status })
  }))
  if (!check.some(file => file.status === 'candidate')) {
    // A failed probe can recover. Do not bury it behind an unsupported sibling.
    for (const error of unavailable.values()) if (!(error instanceof UnsupportedMediaError)) throw error
    if (unavailable.size) throw unavailable.values().next().value
    throw new UnavailableAttachmentError('Native attachment format is unsupported.')
  }
  options.onAttachmentCheck?.(check)
  const key = await requestKey(options, 'attachment', packet)
  checkAccess(access, signal)
  const root = attachmentRoot(() => resolve(key))
  return { root, unavailable }
}

/** Read a verified scene, keeping usable pages on a recoverable partial failure. */
export async function loadNativeScene(options: LoadOptions): Promise<NativeReaderScene> {
  const { access, signal, network, video } = options
  checkAccess(access, signal)
  const ready = import.meta.env.VITE_NATIVE_CODEC_PRODUCTION === 'true' ? await nativeCodec(signal) : undefined
  checkAccess(access, signal)
  if (access.sceneKind === 2) {
    if (!video) throw new UnsupportedMediaError('Video playback unavailable.')
    await video.prepare()
  }
  // Protected reads must wait for the scene grant. A visible cover cannot
  // guarantee that the body will load or display after a charge.
  const key = await requestKey(options, 'scene', access.sceneEncryptionData)
  const root = '/ipfs/' + access.sceneIpfsHash
  const lifetime = signal ?? new AbortController().signal
  const read = (path: string, maxBytes: number, current = signal) => retryRead(async () => {
    checkAccess(access, current)
    const bytes = await network.readFile(path, { maxBytes, signal: current })
    checkAccess(access, current)
    if (bytes.length > maxBytes) throw new CorruptMediaError('Media data exceeds limit.')
    return bytes
  }, current ?? lifetime)
  const [sharing, data] = await sceneBoxes(options, root, read)
  const codec = ready ?? await nativeCodec(signal)
  checkAccess(access, signal)
  const scene = descriptor(() => codec.decode(sharing, data, key), access.sceneKind)
  const pages = pagesFor(scene, options.retryId)
  const pictures = pages.flatMap(page => 'image' in page ? [page.image] : [])
  const decodePage = pageReader(pictures, scene.streams, key, (file, limit) => read(root + '/' + file, limit), signal)
  const files = pages.flatMap(page => 'file' in page ? [page.file] : [])
  const attachments = files.length
    ? await openAttachments(options, scene, files, value => codec.resolveAttachment(sharing, value)) : undefined

  async function load(page: Page): Promise<ReaderAction> {
    checkAccess(access, signal)
    if ('image' in page) return decodePage(page.image)
    const { format, path, size } = page.file
    const info = { id: page.id, path, label: path.at(-1) }
    if (format === 'unsupported') throw new UnsupportedMediaError('Unsupported attachment.')
    const location = attachments!.root + path.join('/')
    if (!videoFormat(format)) {
      const bytes = await read(location, size)
      if (bytes.length !== size) throw new CorruptMediaError('Attachment size does not match its directory.')
      if (format !== 'image') return { ...info, media: textBlob(bytes, format) }
      try { return { ...info, media: imageBlob(bytes) } }
      catch (error) {
        if (error instanceof UnsupportedMediaError) throw new CorruptMediaError('Invalid attachment image header.')
        throw error
      }
    }
    if (attachments!.unavailable.has(format)) {
      const failure = attachments!.unavailable.get(format)
      if (failure instanceof UnsupportedMediaError) throw failure
      throw new DOMException('Video bridge unavailable.', 'NetworkError')
    }
    return { ...info, video: video!.open(location, size, format), thumbnail: videoPoster(page.poster) }
  }

  const actions: ReaderAction[] = []
  let failure: unknown
  let priority = -1
  for (const page of pages) {
    try {
      const action = await load(page)
      checkAccess(access, signal)
      actions.push(action)
    } catch (error) {
      // A page timeout may leave earlier pages intact. Revocation or leaving
      // the reader invalidates the entire result, including decoded pages.
      checkAccess(access)
      if (signal?.aborted && signal.reason?.name !== 'TimeoutError') throw signal.reason
      const reason = mediaIssue(error)
      // A partial page can recover from a transport failure. A policy error
      // or other unexpected failure still invalidates the whole request.
      if (reason === 'read' && !isTransientRead(error)) throw error
      const rank = ['unsupported', 'corrupt', 'decode', 'assets', 'read'].indexOf(reason)
      if (rank > priority) {
        priority = rank
        failure = error
      }
      const path = 'file' in page ? page.file.path : undefined
      actions.push({ id: page.id, path, label: path?.at(-1), problem: reason })
    }
  }
  if (actions.every(action => action.problem)) throw failure
  return { layout: scene.layout, actions }
}
