export class UnsupportedMediaError extends Error {}
export class UnavailableAttachmentError extends UnsupportedMediaError {}
export class CorruptMediaError extends Error { readonly name = 'CorruptMediaError' }
export class DecodeMediaError extends Error { readonly name = 'DecodeMediaError' }
export class NativeAssetUnavailableError extends Error {
  constructor() { super('The native reader assets for this page are unavailable.') }
}

export function mediaIssue(error: unknown) {
  if (error instanceof NativeAssetUnavailableError) return 'assets'
  if (error instanceof UnsupportedMediaError) return 'unsupported'
  if (error instanceof CorruptMediaError) return 'corrupt'
  if (error instanceof DecodeMediaError) return 'decode'
  return 'read'
}

/** The page and both native decoders must belong to the same immutable build. */
export function nativeAssetUrl(file: string): string {
  const production = import.meta.env.VITE_NATIVE_CODEC_PRODUCTION === 'true'
  const root = production ? import.meta.env.VITE_NATIVE_CODEC_ASSET_BASE : '_native-test'
  if (production && (import.meta.env.VITE_NATIVE_CODEC_TEST === 'true' ||
      !root || !/^_native-production\/[a-f0-9]{64}$/.test(root))) throw new NativeAssetUnavailableError()
  const prefix = new URL(import.meta.env.BASE_URL + root + '/', location.origin)
  if (prefix.origin !== location.origin || !/^(?:libav\/)?[a-zA-Z0-9_-][\w.-]*$/.test(file)) {
    throw new NativeAssetUnavailableError()
  }
  return new URL(file, prefix).href
}

/** Cancel only this caller. Per-reader WASM instances arriving late still need disposal. */
export async function waitForNativeAsset<T>(
  pending: Promise<T>, signal?: AbortSignal, discard?: (value: T) => void,
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined
  let abort: () => void
  const stopped = new Promise<never>((_, reject) => {
    abort = () => reject(signal!.reason)
    if (signal?.aborted) return abort()
    signal?.addEventListener('abort', abort, { once: true })
    timer = setTimeout(() => reject(new NativeAssetUnavailableError()), 30_000)
  })
  try {
    // The loader can fail in the script, dynamic import or WASM runtime. None
    // of their low-level diagnostics belong in a public playback error.
    return await Promise.race([stopped, pending.catch(() => { throw new NativeAssetUnavailableError() })])
  } catch (error) {
    if (discard) {
      // No owner remains after a timeout. A late rejection or failed disposal
      // cannot change the original failure or make the instance usable.
      void pending.then(discard).catch(() => {})
    }
    throw error
  } finally {
    clearTimeout(timer)
    signal?.removeEventListener('abort', abort!)
  }
}

type NativeCodec = {
  decode(sharing: Uint8Array, data: Uint8Array, key: string): string
  resolveAttachment(sharing: Uint8Array, key: string): string
}

declare global {
  interface Window {
    decodeNativeTestScene?: NativeCodec['decode']
    resolveNativeTestAttachment?: NativeCodec['resolveAttachment']
  }
}

let installed: Promise<NativeCodec> | undefined

export function nativeCodec(signal?: AbortSignal) {
  signal?.throwIfAborted()
  if (!installed) {
    const script = document.createElement('script')
    script.src = nativeAssetUrl('codec.js')
    const loading = new Promise<NativeCodec>((resolve, reject) => {
      script.onload = () => {
        const { decodeNativeTestScene: decode, resolveNativeTestAttachment: resolveAttachment } = window
        if (typeof decode === 'function' && typeof resolveAttachment === 'function') resolve({ decode, resolveAttachment })
        else reject(new NativeAssetUnavailableError())
      }
      script.onerror = () => reject(new NativeAssetUnavailableError())
      document.head.append(script)
    })
    installed = waitForNativeAsset(loading).catch(error => {
      installed = undefined
      script.remove()
      throw error
    }).finally(() => { script.onload = script.onerror = null })
  }
  return waitForNativeAsset(installed, signal)
}
