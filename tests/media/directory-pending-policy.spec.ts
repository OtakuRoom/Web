import { expect, test } from '@playwright/test'
import { prepareCatalog } from './app-catalog'
import { purchases } from './reader-actions'

test('a cancelled directory read stays pending until the next verified policy arrives', async ({ page }) => {
  const catalog = await prepareCatalog(page, { fixed: 'multiple' })
  await page.route('**/tests/media/app-art/network.ts', route => route.fulfill({
    contentType: 'text/javascript',
    body: `
      import { localClient as fixture } from '/tests/media/app-art/network.ts?fixture'
      window.directoryLookups = 0
      export const localClient = issues => class extends fixture(issues) {
        observeOperation(listener) {
          super.observeOperation(listener)
          addEventListener('directory-policy-pending', () => listener('pending'))
          addEventListener('directory-policy-ready', () => { void this.readOperation() })
        }
        async resolveName(name, options) {
          // Track the first fixed source only; the other two can complete normally.
          const count = name === issues[2].manifest.sourceAddress ? ++window.directoryLookups : 0
          const path = await super.resolveName(name, options)
          if (count === 1) {
            if (!options?.signal) throw Error('Missing directory signal')
            const cancelled = () => { window.directoryLookupCancelled = true }
            if (options.signal.aborted) cancelled()
            else options.signal.addEventListener('abort', cancelled, { once: true })
            await new Promise(resolve => window.releaseDirectoryLookup = resolve)
          }
          return path
        }
      }
    `,
  }))
  await page.goto('/')
  await page.waitForFunction(() => Reflect.has(window, 'releaseDirectoryLookup'))
  const directory = page.locator('.subscriptions')
  const links = directory.locator('.source-grid a')
  await expect(directory).toHaveAttribute('data-loading', 'true')
  await expect(links).toHaveText([catalog.titles[0], catalog.titles[1]])

  await page.evaluate(() => dispatchEvent(new Event('directory-policy-pending')))
  await page.waitForFunction(() => Reflect.get(window, 'directoryLookupCancelled') === true)
  // Let the deliberately late result finish, and observe the actual render
  // after the cancelled attempt has unwound.
  await page.evaluate(async () => {
    Reflect.get(window, 'releaseDirectoryLookup')()
    await new Promise<void>(resolve => requestAnimationFrame(() => resolve()))
  })
  expect(await page.evaluate(async () => {
    const { pendingPolicy } = await import('/src/app/runtime.ts' as string) as typeof import('../../src/app/runtime')
    return pendingPolicy.value
  })).toBe(true)
  await expect(directory).toHaveAttribute('data-loading', 'true')
  await expect(directory.locator('.empty-state')).toHaveCount(0)
  await expect(links).toHaveCount(0)

  await page.evaluate(() => dispatchEvent(new Event('directory-policy-ready')))
  await expect(links).toHaveText([catalog.titles[2], catalog.titles[0], catalog.titles[1]])
  await expect(directory).toHaveAttribute('data-loading', 'false')
  expect(await page.evaluate(() => Reflect.get(window, 'directoryLookups'))).toBe(2)
  expect(await purchases(page)).toBe(0)
  expect(catalog.outside).toEqual([])
})
