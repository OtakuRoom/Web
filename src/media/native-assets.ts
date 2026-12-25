// The deployment wrapper pins the complete production decoder bundle to the
// HTML/JS build. A running page must never discover a newer decoder at runtime.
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
