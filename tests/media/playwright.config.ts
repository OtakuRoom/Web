import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: '.',
  testMatch: '**/*.spec.ts',
  use: {
    baseURL: 'http://127.0.0.1:4179',
    launchOptions: { executablePath: process.env.MEDIA_TEST_CHROMIUM_EXECUTABLE || undefined },
  },
  outputDir: '../../test-results/media',
  webServer: {
    command: 'node node_modules/vite/bin/vite.js --host 127.0.0.1 --port 4179 --strictPort',
    cwd: process.cwd(),
    url: 'http://127.0.0.1:4179',
    reuseExistingServer: false,
    env: { VITE_NATIVE_CODEC_TEST: 'true', OTAKU_BROWSER_TEST: 'true' },
  },
});
