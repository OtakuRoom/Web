import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { defineConfig } from 'vitest/config'
import vue from '@vitejs/plugin-vue'
import { assetVersion } from './native-scene-codec/asset-version.mjs'
import manifest from './package.json' with { type: 'json' }

const productionCodec = process.env.VITE_NATIVE_CODEC_PRODUCTION === 'true'
const testCodec = process.env.VITE_NATIVE_CODEC_TEST === 'true'
const nativeWasm = productionCodec || testCodec ? " 'wasm-unsafe-eval'" : ''
const readerCsp = [
  "default-src 'none'", "script-src 'self'"+nativeWasm, "style-src 'self' 'unsafe-inline'",
  "img-src 'self' blob: data:", "media-src 'self' blob:", "font-src 'self'",
  "connect-src 'self' https: wss:", "worker-src 'self' blob:",
  "object-src 'none'", "base-uri 'none'", "frame-ancestors 'none'", "form-action 'none'",
].join('; ')

export default defineConfig(({ command }) => {
  // A production flag by itself is not a build: the wrapper must have prepared
  // the pinned codec and corresponding source assets before Vite runs.
  if (productionCodec && testCodec) throw new Error('Native codec build modes are mutually exclusive.')
  if (command === 'build' && productionCodec) {
    const stage = process.env.OTAKU_NATIVE_CODEC_STAGE
    const assetBase = process.env.VITE_NATIVE_CODEC_ASSET_BASE
    if (!stage || !assetBase || !/^_native-production\/[0-9a-f]{64}$/.test(assetBase) ||
      !['codec.js', 'libav/libav-6.11.9.0.2-webcodecs.wasm.wasm', 'libav/sources/SHA256SUMS']
      .every(path => existsSync(join(stage, path)))) {
      throw new Error('Use build:native-production to prepare the production codec and corresponding sources.')
    }
    if (assetBase!==`_native-production/${assetVersion(stage)}`) {
      throw new Error('Production native codec version does not match its assets.')
    }
  }
  return {
    plugins: [vue()],
    // Inline the version so opening Settings doesn't fetch a shared chunk with the full package manifest.
    define: { 'import.meta.env.OTAKU_WEB_VERSION': JSON.stringify(manifest.version) },
    test: { include: ['tests/**/*.test.ts'] },
    // A browser fixture must not reload midway through a simulated purchase.
    ...(process.env.OTAKU_BROWSER_TEST === 'true' ? {server:{hmr:false}} : {}),
    build: {
      target: 'es2022',
      rolldownOptions: {
        output: {
          // The dialog and its retry share a chunk named after a Vue style
          // module. Keep its hash and both entry URLs within the Pages naming policy.
          chunkFileNames: ({ name }) => /^ChatDialog\.vue_vue_type_style_index_0_scoped_[0-9a-f]{8}_lang$/.test(name)
            ? 'assets/ChatDialog-shared-[hash].js'
            : 'assets/[name]-[hash].js',
        },
      },
    },
    ...(process.env.OTAKU_TEST_CSP==='true' ? {preview:{headers:{'Content-Security-Policy':readerCsp}}} : {}),
  }
})
