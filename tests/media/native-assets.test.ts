import { afterEach, expect, it, vi } from 'vitest'
import { NativeAssetUnavailableError, nativeAssetUrl } from '../../src/media/native-assets'

afterEach(()=>{vi.unstubAllEnvs();vi.unstubAllGlobals()})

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
