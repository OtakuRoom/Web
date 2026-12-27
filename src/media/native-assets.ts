// The deployment wrapper pins the complete production decoder bundle to the
// HTML/JS build. A running page must never discover a newer decoder at runtime.
export class UnsupportedMediaError extends Error {}
export class CorruptMediaError extends Error { readonly name = 'CorruptMediaError' }
export class DecodeMediaError extends Error { readonly name = 'DecodeMediaError' }
export class UnavailableAttachmentError extends UnsupportedMediaError {}

export class NativeAssetUnavailableError extends Error {
  constructor() { super('The native reader assets for this page are unavailable.') }
}

export function nativeAssetUrl(file: string): string {
  const production = import.meta.env.VITE_NATIVE_CODEC_PRODUCTION === 'true'
  const directory = production ? import.meta.env.VITE_NATIVE_CODEC_ASSET_BASE : '_native-test'
  if (production && (import.meta.env.VITE_NATIVE_CODEC_TEST === 'true' ||
      !directory || !/^_native-production\/[0-9a-f]{64}$/.test(directory))) {
    throw new NativeAssetUnavailableError()
  }
  const url = new URL(`${import.meta.env.BASE_URL}${directory}/${file}`, location.origin)
  if (url.origin !== location.origin) throw new NativeAssetUnavailableError()
  return url.href
}

// A caller can stop waiting without cancelling a shared module/script load.
// If a per-call decoder finishes late, dispose it rather than retaining it.
export function waitForNativeAsset<T>(pending: Promise<T>, signal?: AbortSignal, discard?: (value: T) => void): Promise<T> {
  return new Promise((resolve, reject) => {
    let waiting = true
    const finish = () => {
      if (!waiting) return false
      waiting = false
      clearTimeout(timer)
      signal?.removeEventListener('abort', abort)
      return true
    }
    const unavailable = () => { if (finish()) reject(new NativeAssetUnavailableError()) }
    const abort = () => { if (finish()) reject(signal!.reason) }
    const timer = setTimeout(unavailable, 30_000)
    signal?.addEventListener('abort', abort, { once: true })
    if (signal?.aborted) abort()
    pending.then(value => {
      if (finish()) resolve(value)
      else {
        // No caller can consume a late per-call decoder.
        try { discard?.(value) } catch { /* Best-effort disposal. */ }
      }
    }, unavailable)
  })
}
