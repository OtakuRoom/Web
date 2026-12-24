import { defineConfig } from 'vitest/config'
import vue from '@vitejs/plugin-vue'

// Test the deployable HTTP policy without changing any production host.
const nativeWasm = process.env.VITE_NATIVE_CODEC_TEST === 'true' ? " 'wasm-unsafe-eval'" : ''
const readerCsp = [
  "default-src 'none'", "script-src 'self'"+nativeWasm, "style-src 'self' 'unsafe-inline'",
  "img-src 'self' blob: data:", "media-src 'self' blob:", "font-src 'self'",
  "connect-src 'self' https: wss:", "worker-src 'self' blob:",
  "object-src 'none'", "base-uri 'none'", "frame-ancestors 'none'", "form-action 'none'",
].join('; ')

export default defineConfig({
  plugins: [vue()],
  test: { include: ['tests/**/*.test.ts'] },
  build: { target: 'es2022' },
  ...(process.env.OTAKU_TEST_CSP==='true' ? {preview:{headers:{'Content-Security-Policy':readerCsp}}} : {}),
})
