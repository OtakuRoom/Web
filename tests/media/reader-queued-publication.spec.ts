import { expect, test } from '@playwright/test'
import { prepareCatalog } from './app-catalog'
import { purchases } from './reader-actions'
import { holdVisit } from './visit-lock'
import { fixtureAccountKey } from './personal-fixture'

for (const edit of ['first frame', 'zoom']) {
  test('a Gift lookup replacing the signed directory cancels a queued ' + edit + ' save', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    const catalog = await prepareCatalog(page, { fixed: 'single' })
    await page.route('**/tests/media/app-art/network.ts', route => route.fulfill({
      contentType: 'text/javascript',
      body: `
        import { localClient as fixture } from '/tests/media/app-art/network.ts?fixture'
        export const localClient = issues => class extends fixture(issues) {
          replacement = new (fixture([{ ...issues[0], name: '新版晴岛画报' }]))()
          async resolveName(name) {
            if (sessionStorage.getItem('replace')) return this.changed = await this.replacement.resolveName(name)
            return window.originalPath = await super.resolveName(name)
          }
          readFile(path, options) {
            return path === this.changed ? this.replacement.readFile(path, options) : super.readFile(path, options)
          }
        }
      `,
    }))
    const state = () => page.evaluate(async name => {
      const { sourceCatalogRevision, previewSourceNames } = await import('/src/app/runtime.ts' as string)
      const { currentPath } = await import('/src/catalog/snapshots.ts' as string)
      return { revision: sourceCatalogRevision.value, allowed: previewSourceNames().includes(name),
        current: currentPath(name, Reflect.get(window, 'originalPath')) }
    }, catalog.sourceName)
    await page.goto(catalog.scene)
    await expect(page.getByTestId('confirm-scene')).toBeEnabled()
    const original = await state()
    expect(original).toMatchObject({ current: true, allowed: true })
    const read = () => page.evaluate(key => navigator.locks.request(key, () =>
      JSON.parse(localStorage.getItem('otakuroom-last-read-v1:"test-user"') ?? 'null')), fixtureAccountKey('otakuroom-history'))
    const display = async () => {
      await page.getByTestId('confirm-scene').click()
      await expect(page.locator('.reader-stage img')).toBeInViewport()
      await expect.poll(() => page.evaluate(async () => {
        const { accountStorage } = await import('/src/account/storage.ts' as string)
        return accountStorage.getItem('otakuroom-undisplayed-grants-v1:test-user')
      })).toBe('[]')
      expect(await purchases(page)).toBe(1)
    }
    if (edit === 'zoom') await display()
    const before = await read()
    if (edit === 'zoom') expect(before?.viewport.hint.zoom).toBe(1)
    else expect(before).toBeNull()

    const lock = await holdVisit(page)
    if (edit === 'zoom') await page.locator('.scene-reader').press('=')
    else await display()
    await lock.queued()
    await page.evaluate(() => sessionStorage.setItem('replace', 'yes'))
    await page.getByRole('button', { name: '礼物' }).click()
    await expect(page.locator('main .empty-state').getByRole('button', { name: '重试' })).toBeVisible()
    await expect(page.locator('.scene-reader')).toHaveCount(0)
    expect(await state()).toEqual({ ...original, current: false })
    await lock.finish()
    expect(await purchases(page)).toBe(1)
    expect(catalog.outside).toEqual([])
    expect(await read()).toEqual(before)
  })
}
