import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: '.',
  testMatch: ['render.spec.ts', 'reader-text.spec.ts', 'shared-canvas.spec.ts', 'account-browser.spec.ts', 'account-reader-ui.spec.ts', 'reading-recovery.spec.ts', 'publication-csp.spec.ts', 'share-menu.spec.ts', 'gift-panel.spec.ts', 'reader-video.spec.ts', 'artwork.spec.ts', 'media-grid.spec.ts', 'album-filters.spec.ts', 'site-sources.spec.ts', 'catalog-recovery.spec.ts', 'mobile-navigation.spec.ts', 'favorites.spec.ts'],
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
