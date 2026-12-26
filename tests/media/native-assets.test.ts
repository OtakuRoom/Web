import { afterEach, expect, it, vi } from 'vitest'
import { NativeAssetUnavailableError, nativeAssetUrl, waitForNativeAsset } from '../../src/media/native-assets'

afterEach(()=>{vi.unstubAllEnvs();vi.unstubAllGlobals();vi.useRealTimers()})

it('pins both production decoder entries to one immutable same-origin version and keeps test mode separate',()=>{
  vi.stubGlobal('location',{origin:'https://example.test'})
  vi.stubEnv('BASE_URL','/app/')
  vi.stubEnv('VITE_NATIVE_CODEC_PRODUCTION','true')
  vi.stubEnv('VITE_NATIVE_CODEC_TEST','')
  const base='_native-production/'+'a'.repeat(64)
  vi.stubEnv('VITE_NATIVE_CODEC_ASSET_BASE',base)
  expect(nativeAssetUrl('codec.js')).toBe('https://example.test/app/'+base+'/codec.js')
  expect(nativeAssetUrl('libav/file.mjs')).toBe('https://example.test/app/'+base+'/libav/file.mjs')
  for(const invalid of ['', '_native-production/latest', '/'+base, base+'/', 'https://cdn.test/'+base]){
    vi.stubEnv('VITE_NATIVE_CODEC_ASSET_BASE',invalid)
    expect(()=>nativeAssetUrl('codec.js')).toThrow(NativeAssetUnavailableError)
  }
  vi.stubEnv('VITE_NATIVE_CODEC_ASSET_BASE',base)
  vi.stubEnv('VITE_NATIVE_CODEC_TEST','true')
  expect(()=>nativeAssetUrl('codec.js')).toThrow(NativeAssetUnavailableError)
  vi.stubEnv('VITE_NATIVE_CODEC_PRODUCTION','')
  expect(nativeAssetUrl('codec.js')).toBe('https://example.test/app/_native-test/codec.js')
})


it('cancels only the waiting caller, cleans its listener, and lets another caller finish', async () => {
  let complete!: (value: string) => void
  const pending = new Promise<string>(resolve => { complete = resolve })
  const controller = new AbortController()
  const remove = vi.spyOn(controller.signal, 'removeEventListener')
  const reason = new DOMException('cancelled', 'AbortError')
  const cancelled = waitForNativeAsset(pending, controller.signal)
  const remaining = waitForNativeAsset(pending)
  controller.abort(reason)
  await expect(cancelled).rejects.toBe(reason)
  expect(remove).toHaveBeenCalledWith('abort', expect.any(Function))
  complete('ready')
  await expect(remaining).resolves.toBe('ready')
})

it('bounds a stuck load and disposes a late per-call decoder', async () => {
  vi.useFakeTimers()
  let complete!: (value: string) => void
  const pending = new Promise<string>(resolve => { complete = resolve })
  const dispose = vi.fn()
  const waiting = waitForNativeAsset(pending, undefined, dispose)
  const rejected = expect(waiting).rejects.toBeInstanceOf(NativeAssetUnavailableError)
  await vi.advanceTimersByTimeAsync(30_000)
  await rejected
  complete('late decoder')
  await Promise.resolve()
  expect(dispose).toHaveBeenCalledExactlyOnceWith('late decoder')
  await expect(waitForNativeAsset(Promise.reject(Error('missing')))).rejects.toBeInstanceOf(NativeAssetUnavailableError)
})
