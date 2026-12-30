import { base64pad } from 'multiformats/bases/base64'
import { imageBlob } from '../media/images'
import { imageLimit } from './thumbnail'

// Offline WebKit can reject both Blob URLs and FileReader on a cached Blob.
// Keep only the validated preview bytes with the cache entry, never a reference
// into a potentially much larger publication buffer or a paid media object.
const originals = new WeakMap<Blob, Uint8Array>()

export function previewImage(bytes?: Uint8Array) {
  if (!bytes?.length || bytes.length > imageLimit) return
  try {
    const image = imageBlob(bytes)
    originals.set(image, new Uint8Array(bytes))
    return image
  } catch { return }
}

export function offlineImageUrl(image: Blob) {
  const data = originals.get(image)
  if (data) return 'data:' + image.type + ';base64,' + base64pad.baseEncode(data)
}

function weight(image: Blob) {
  return image.size + (originals.get(image)?.byteLength ?? 0)
}

const byteLimit = 8 * 1024 * 1024
const countLimit = 96
const discard = new WeakMap<Blob, () => void>()

export function discardArtwork(image: Blob) {
  discard.get(image)?.()
}

export type ArtworkAdmission = 'lru' | 'if-space'
type Load = (signal: AbortSignal) => Promise<Blob | undefined>
interface Request {
  controller: AbortController
  consumers: Set<(value: Blob | undefined, error?: unknown) => void>
}

/** One memory cache per verified catalog. Each mounted card owns a cancellable subscription. */
export function createArtworkCache() {
  const images = new Map<string, Blob>()
  const requests = new Map<string, Request>()
  let size = 0

  function evict(key: string) {
    const value = images.get(key)
    if (!value) return
    images.delete(key)
    size -= weight(value)
    originals.delete(value)
    discard.delete(value)
  }

  function remember(key: string, image: Blob, admission: ArtworkAdmission = 'lru') {
    const cost = weight(image)
    if (cost > byteLimit) return
    if (admission === 'if-space' && (images.size >= countLimit || size + cost > byteLimit)) return
    images.set(key, image)
    size += cost
    discard.set(image, () => { if (images.get(key) === image) evict(key) })
    for (const oldest of images.keys()) {
      if (size <= byteLimit && images.size <= countLimit) break
      evict(oldest)
    }
  }

  function prime(key: string, image: Blob, admission?: ArtworkAdmission) {
    if (!images.has(key) && !requests.has(key)) remember(key, image, admission)
  }

  function settle(key: string, request: Request, image?: Blob, failure?: unknown) {
    if (requests.get(key) !== request) return
    requests.delete(key)
    if (image) remember(key, image)
    for (const finish of request.consumers) finish(image, failure)
  }

  async function read(key: string, signal: AbortSignal | undefined, load: Load) {
    signal?.throwIfAborted()
    const hit = images.get(key)
    if (hit) {
      images.delete(key)
      images.set(key, hit)
      return hit
    }
    const existing = requests.get(key)
    if (!existing && globalThis.navigator?.onLine === false) throw new DOMException('Offline.', 'NetworkError')
    const request: Request = existing ?? { controller: new AbortController(), consumers: new Set() }
    return new Promise<Blob | undefined>((resolve, reject) => {
      function finish(value: Blob | undefined, error?: unknown) {
        signal?.removeEventListener('abort', leave)
        request.consumers.delete(finish)
        if (error !== undefined) reject(error)
        else resolve(value)
      }
      function leave() {
        finish(undefined, signal?.reason ?? new DOMException('Cancelled.', 'AbortError'))
        if (!request.consumers.size && requests.get(key) === request) {
          requests.delete(key)
          request.controller.abort()
        }
      }
      request.consumers.add(finish)
      signal?.addEventListener('abort', leave, { once: true })
      if (existing) return
      requests.set(key, request)
      try {
        load(request.controller.signal).then(
          value => settle(key, request, value),
          error => settle(key, request, undefined, error),
        )
      } catch (error) { settle(key, request, undefined, error) }
    })
  }

  function clear() {
    for (const [key, request] of requests) {
      request.controller.abort()
      settle(key, request, undefined, request.controller.signal.reason)
    }
    for (const key of images.keys()) evict(key)
  }

  return { read, prime, clear }
}
