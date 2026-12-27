import type { ReaderAction, ReaderCanvas } from '../reader/state'
import type { NativeFrameReference } from './native-frame'
import { checkDimensions, imageBlob } from './images'
import { CorruptMediaError, DecodeMediaError, UnsupportedMediaError, waitForNativeAsset } from './native-assets'

export interface ImageLayer {
  source: Blob
  x: number
  y: number
  width: number
  height: number
}

export interface ImageAction { layers: ImageLayer[] }

async function paint(context: CanvasRenderingContext2D, layer: ImageLayer, replace = false) {
  const { source, x, y, width, height } = layer
  if (!/^image\/(png|jpeg|webp|gif|avif)$/.test(source.type) ||
      ![x, y, width, height].every(Number.isFinite) || width <= 0 || height <= 0) {
    throw new UnsupportedMediaError('Unsupported image layer.')
  }
  const bitmap = await createImageBitmap(source).catch(() => {
    // A browser decoder rejection cannot be used as an empty face layer.
    throw new DecodeMediaError('Image decoding failed.')
  })
  try {
    checkDimensions(bitmap.width, bitmap.height)
    if (replace) {
      if (bitmap.width !== width || bitmap.height !== height) throw new CorruptMediaError('Unexpected patch dimensions.')
      context.clearRect(x, y, width, height)
    }
    context.drawImage(bitmap, x, y, width, height)
  } finally {
    bitmap.close()
  }
}

function drawingSurface(width: number, height: number) {
  checkDimensions(width, height)
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d')
  if (!context) throw new DecodeMediaError('2D canvas is unavailable.')
  return context
}

/** Commit only a complete composition. Hold at most one decoded layer while drawing. */
export async function renderAction(canvas: HTMLCanvasElement, action: ImageAction): Promise<void> {
  if (!action.layers.length || action.layers.length > 129) throw new CorruptMediaError('Invalid layer count.')
  const dest = canvas.getContext('2d')
  if (!dest) throw new DecodeMediaError('2D canvas is unavailable.')
  const scene = drawingSurface(canvas.width, canvas.height)
  try {
    for (const layer of action.layers) await paint(scene, layer)
    dest.clearRect(0, 0, canvas.width, canvas.height)
    dest.drawImage(scene.canvas, 0, 0)
  } finally {
    scene.canvas.width = 0
  }
}

interface EncodedImage {
  bytes?: string
  frame?: NativeFrameReference
  builtinIndex?: number
}

interface Face extends EncodedImage {
  left: number
  top: number
  width: number
  height: number
}

export interface DecodedAction extends EncodedImage {
  id: string
  width?: number
  height?: number
  mime?: string
  videoPath?: string
  faces?: Face[]
  canvas?: {
    config: ReaderCanvas['config']
    textures: (EncodedImage & { id: string; width: number; height: number })[]
  }
}

export const materialLimit = 32 * 1024 ** 2

function decodeBytes(encoded: string): Uint8Array<ArrayBuffer> {
  if (typeof encoded !== 'string' || encoded.length > Math.ceil(materialLimit / 3) * 4) {
    throw new CorruptMediaError('Invalid native material size.')
  }
  let binary: string
  try { binary = atob(encoded) }
  catch { throw new CorruptMediaError('Invalid native material encoding.') } // The bridge promises base64.
  if (binary.length > materialLimit) throw new CorruptMediaError('Native media exceeds limit.')
  const data = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) data[i] = binary.charCodeAt(i)
  return data
}

export function textBlob(bytes: Uint8Array, mime: string) {
  if (!['text/plain', 'text/markdown', 'text/html'].includes(mime)) throw new UnsupportedMediaError('Unsupported text format.')
  if (bytes.byteLength > 2 * 1024 ** 2) throw new CorruptMediaError('Text exceeds limit.')
  try { new TextDecoder('utf-8', { fatal: true }).decode(bytes) }
  catch { throw new CorruptMediaError('Invalid native text encoding.') } // Reject malformed UTF-8 before rendering.
  return new Blob([new Uint8Array(bytes)], { type: mime })
}

export function videoPoster(still?: DecodedAction) {
  if (!still?.bytes || still.faces?.length || still.canvas || still.mime) return
  try { return imageBlob(decodeBytes(still.bytes)) }
  catch (error) {
    // An invalid optional screenshot does not invalidate the video itself.
    if (!(error instanceof CorruptMediaError || error instanceof UnsupportedMediaError)) throw error
  }
}

type ReadImage = (source: EncodedImage) => Promise<Blob>

async function patchedImage(action: DecodedAction, background: Blob, read: ReadImage) {
  const width = action.width!, height = action.height!
  const context = drawingSurface(width, height)
  try {
    await paint(context, { source: background, x: 0, y: 0, width, height }, true)
    for (const face of action.faces!) {
      const { left: x, top: y, width: w, height: h } = face
      checkDimensions(w, h)
      if (!Number.isSafeInteger(x) || !Number.isSafeInteger(y) || x < 0 || y < 0 || x + w > width || y + h > height) {
        throw new CorruptMediaError('Invalid native face rectangle.')
      }
      await paint(context, { source: await read(face), x, y, width: w, height: h }, true)
    }
    return await new Promise<Blob>((resolve, reject) => {
      context.canvas.toBlob(blob => blob ? resolve(blob) : reject(new DecodeMediaError('Cannot compose image.')), 'image/png')
    })
  } finally {
    context.canvas.width = 0
  }
}

async function canvasScene(scene: NonNullable<DecodedAction['canvas']>, base: Blob, read: ReadImage): Promise<ReaderCanvas> {
  const { config, textures } = scene
  if (config.configType !== 'build' || config.alignType !== 'center' || config.enableGizmo !== false ||
      !Array.isArray(config.layers) || config.layers.length < 2 || config.layers.length > 64 ||
      !textures.length || textures.length > 128) throw new CorruptMediaError('Invalid canvas configuration.')
  const sources = new Map<string, ReaderCanvas['textures'][number]>()
  for (const texture of textures) {
    const { id, width, height } = texture
    checkDimensions(width, height)
    if (!id || typeof id !== 'string' || sources.has(id)) throw new CorruptMediaError('Invalid canvas texture.')
    const background = id === 'background' && texture.bytes === undefined && !texture.frame && texture.builtinIndex === undefined
    sources.set(id, { id, width, height, source: background ? base : await read(texture) })
  }
  const background = sources.get('background')
  if (!background || !config.canvasSize || background.width !== config.canvasSize.width || background.height !== config.canvasSize.height) {
    throw new CorruptMediaError('Invalid canvas dimensions.')
  }
  const seen = new Set<number>()
  for (const layer of config.layers) {
    if (!Number.isSafeInteger(layer.id) || layer.id < 0 || seen.has(layer.id) ||
        layer.enableGizmo !== false || !['image', 'particle'].includes(layer.type)) {
      throw new CorruptMediaError('Invalid canvas layer.')
    }
    seen.add(layer.id)
    const refs = layer.type === 'image' ? (layer.texture ? [layer.texture] : []) : layer.textureBehavior?.textures ?? []
    if (refs.some(ref => !sources.has(ref.id))) throw new CorruptMediaError('Missing canvas texture.')
  }
  return { config, textures: [...sources.values()] }
}

/** Batch references per authorized stream. A single-page repair supplies just that page. */
export function pageReader(
  pages: DecodedAction[], streams: Record<string, string | null> | undefined, key: string,
  readStream: (file: string, limit: number) => Promise<Uint8Array>, signal?: AbortSignal,
) {
  const selections = new Map<string, Set<number>>()
  const decoded = new Map<string, Promise<Map<number, Blob>>>()
  let remaining = materialLimit
  for (const page of pages) {
    if ((page.faces?.length ?? 0) > 128 || (page.canvas?.textures.length ?? 0) > 128) {
      throw new CorruptMediaError('Too many native layers.')
    }
    for (const source of [page, ...(page.faces ?? []), ...(page.canvas?.textures ?? [])]) {
      if (!source.frame) continue
      const { filename, index, width, height } = source.frame
      checkDimensions(width, height)
      const match = /^data_(?:bg|face_\d+)_(\d+)_(\d+)\.mp4$/.exec(filename)
      if (match?.[1] !== String(width) || match[2] !== String(height) || !Number.isSafeInteger(index) ||
          index < 0 || index >= 4096 || !streams || !Object.hasOwn(streams, filename)) {
        throw new CorruptMediaError('Invalid native image reference.')
      }
      const selected = selections.get(filename) ?? new Set<number>()
      selected.add(index)
      selections.set(filename, selected)
      if (selections.size > 128 || selected.size > 128) throw new CorruptMediaError('Too many native image streams.')
    }
  }

  async function frames({ filename, width, height }: NativeFrameReference) {
    const embedded = streams![filename]
    const bytes = embedded === null ? await readStream(filename, remaining) : decodeBytes(embedded)
    remaining -= bytes.byteLength
    if (remaining < 0) throw new CorruptMediaError('Image streams exceed limit.')
    signal?.throwIfAborted()
    const { decodeNativeFrames } = await waitForNativeAsset(import('./native-frame'), signal)
    return decodeNativeFrames(bytes, key, width, height, selections.get(filename)!, signal)
  }

  const image: ReadImage = async ({ builtinIndex, frame, bytes }) => {
    signal?.throwIfAborted()
    if (builtinIndex !== undefined) {
      if (bytes !== undefined || frame || ![-1, -2, -3].includes(builtinIndex)) {
        throw new CorruptMediaError('Unknown native built-in texture.')
      }
      throw new UnsupportedMediaError('Native built-in texture is unavailable in Web.')
    }
    if (frame && bytes === undefined) {
      const name = frame.filename
      if (!decoded.has(name)) decoded.set(name, frames(frame))
      const result = (await decoded.get(name)!).get(frame.index)
      if (!result) throw new CorruptMediaError('Missing native frame.')
      return result
    }
    if (frame || !bytes) throw new CorruptMediaError('Invalid native image.')
    return imageBlob(decodeBytes(bytes))
  }

  return async (page: DecodedAction): Promise<ReaderAction> => {
    const { id, mime } = page
    if (mime) {
      if (page.bytes === undefined || page.frame) throw new CorruptMediaError('Invalid native text.')
      return { id, media: textBlob(decodeBytes(page.bytes), mime) }
    }
    let media = await image(page)
    if (page.faces?.length) media = await patchedImage(page, media, image)
    if (page.canvas) return { id, canvas: await canvasScene(page.canvas, media, image) }
    return { id, media }
  }
}
