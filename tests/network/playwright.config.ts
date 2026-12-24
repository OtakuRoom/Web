import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: '.',
  use: {
    browserName: 'chromium',
    launchOptions: {
      executablePath: process.env.CHROME_PATH,
      args: ['--disable-background-networking', '--disable-component-update'],
    },
  },
})
