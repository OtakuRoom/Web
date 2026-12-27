import { abortScope } from './network/abort-scope'

const maxBytes = 8 * 1024 * 1024
const maxItems = 96
type Load = (signal: AbortSignal) => Promise<Blob | undefined>
type Pending = { controller: AbortController; result: ReturnType<Load>; users: number }

// Decoding runs in the card. A broken image must not win a manual retry.
const evictions = new WeakMap<Blob, () => void>()
export function discardArtwork(blob: Blob) { evictions.get(blob)?.() }

/** One verified publication reader's public thumbnails. Object URLs belong to the cards. */
export function createArtworkCache() {
  const images = new Map<string, Blob>()
  const pending = new Map<string, Pending>()
  let bytes = 0

  function remove(key: string) {
    const blob = images.get(key)
    if (!blob) return
    bytes -= blob.size
    images.delete(key)
    evictions.delete(blob)
  }

  function remember(key: string, blob: Blob) {
    if (!blob.size || blob.size > maxBytes) return
    images.set(key, blob)
    bytes += blob.size
    evictions.set(blob, () => remove(key))
    while (bytes > maxBytes || images.size > maxItems) remove(images.keys().next().value!)
  }

  async function read(key: string, signal: AbortSignal | undefined, load: Load) {
    signal?.throwIfAborted()
    const hit = images.get(key)
    if (hit) {
      images.delete(key)
      images.set(key, hit)
      return hit
    }
    if (globalThis.navigator?.onLine === false) throw new DOMException('Image unavailable offline.', 'NetworkError')

    let job = pending.get(key)
    if (!job) {
      const controller = new AbortController()
      const result = load(controller.signal).then(blob => {
        controller.signal.throwIfAborted()
        if (blob) remember(key, blob)
        return blob
      }).finally(() => {
        if (pending.get(key)?.controller === controller) pending.delete(key)
      })
      job = { controller, result, users: 0 }
      pending.set(key, job)
    }
    // A disappearing card may share a read with another visible card.
    job.users++
    const scope = abortScope(undefined, signal, job.controller.signal)
    return new Promise<Blob | undefined>((resolve, reject) => {
      const cancel = () => {
        reject(scope.signal.reason)
        if (--job.users === 0 && pending.get(key) === job) {
          pending.delete(key)
          job.controller.abort()
        }
      }
      if (scope.signal.aborted) cancel()
      else scope.signal.addEventListener('abort', cancel, { once: true })
      job.result.then(resolve, reject).finally(() => {
        scope.signal.removeEventListener('abort', cancel)
        scope.dispose()
      })
    })
  }

  function clear() {
    for (const job of pending.values()) job.controller.abort()
    pending.clear()
    for (const key of images.keys()) remove(key)
  }

  return { read, clear }
}
