import { expect, test } from '@playwright/test'
import { p2p } from '../../src/content/schema/publication.static.js'
import { prepareCatalog } from './app-catalog'
import { fixtureCid, holdAccount, purchases } from './reader-actions'
import { fixtureAccountKey } from './personal-fixture'

for (const verdict of ['restricted', 'replaced', 'changed then timed out', 'timeout']) {
  test('the reader and saved covers follow a Gift publication lookup with outcome ' + verdict, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    const catalog = await prepareCatalog(page, { fixed: 'single' })
    // A new publication either restricts the source or no longer lists this album.
    // The timeout instead fails to read metadata at the original immutable path.
    const record = p2p.Source.encode({ name: '改版', tagIds: verdict === 'restricted' ? [100] : [] }).finish()
    const changed = '/ipfs/' + fixtureCid(record)
    await page.route('**/tests/media/app-art/network.ts', route => route.fulfill({
      contentType: 'text/javascript',
      body: `
        import { localClient as fixture } from '/tests/media/app-art/network.ts?fixture'
        window.giftReads = []
        export const localClient = issues => class extends fixture(issues) {
          updated = new (fixture([{ ...issues[0], name: '恢复后的晴岛画报' }]))()
          async resolveName(name) {
            const original = await super.resolveName(name)
            if (name !== issues[0].manifest.sourceAddress) return original
            this.original = original
            const phase = sessionStorage.getItem('publication')
            if (phase === 'recovered') {
              this.updatedPath = await this.updated.resolveName(name)
              return this.updatedPath
            }
            return phase === 'gift' && '${verdict}' !== 'timeout' ? '${changed}' : original
          }
          async readFile(path, options) {
            if (path === this.updatedPath) return this.updated.readFile(path, options)
            if (path === '${changed}') {
              window.giftReads.push('new')
              if ('${verdict}' === 'changed then timed out') throw new DOMException('Slow metadata', 'TimeoutError')
              return new Uint8Array(${JSON.stringify([...record])})
            }
            if (path === this.original && sessionStorage.getItem('publication') === 'gift') {
              window.giftReads.push('original')
              throw new DOMException('Slow metadata', 'TimeoutError')
            }
            return super.readFile(path, options)
          }
        }
      `,
    }))
    await page.addInitScript(({ key, entry }) => localStorage.setItem(key, JSON.stringify([entry])),
      { key: fixtureAccountKey('otakuroom-history'), entry: { path: catalog.album, title: catalog.albumTitle } })
    await page.goto('/history')
    const saved = page.locator('.saved-list .record').filter({ has: page.locator('a[href="' + catalog.album + '"]') })
    await saved.locator('a').click()
    await expect(page.locator('.album-info img')).toBeVisible()
    // Keep the ordinary scene purchase pending until Gift has cancelled or invalidated it.
    const releaseAccount = await holdAccount(page)
    const retry = page.locator('main .empty-state').getByRole('button', { name: '重试' })
    try {
      await page.locator('.scene-grid a').first().click()
      await expect(page).toHaveURL(catalog.scene)
      await expect(page.locator('.loading-reader')).toBeVisible()
      await expect.poll(() => page.evaluate(async () => (await navigator.locks.query()).pending?.some(item => item.name === 'otakuroom-account-v1'))).toBe(true)
      expect(await purchases(page)).toBe(0)
      await page.evaluate(() => sessionStorage.setItem('publication', 'gift'))
      await page.getByRole('button', { name: '礼物' }).click()
      const dialog = page.getByRole('dialog', { name: '礼物' })
      if (verdict === 'timeout') {
        await expect(dialog.getByRole('status')).toContainText('暂时无法加载广告')
        expect(await page.evaluate(() => Reflect.get(window, 'giftReads'))).toEqual(['original', 'original'])
        await dialog.getByRole('button', { name: '取消' }).click()
        await page.locator('[data-intent=next-scene]').click()
        await expect(page).toHaveURL(catalog.scene.replace(catalog.sceneId, 'edition-0-2'))
        await page.getByRole('button', { name: '返回相册' }).click()
        await expect(page.locator('.album-info img')).toBeVisible()
      } else {
        await expect(retry).toBeVisible()
        expect(await page.evaluate(() => Reflect.get(window, 'giftReads'))).toEqual(['new'])
        await expect(dialog).toHaveCount(0)
        await expect(page.locator('.scene-reader, [data-intent=next-scene]')).toHaveCount(0)
        await page.goBack()
        await expect(page).toHaveURL(catalog.album)
        await expect(retry).toBeVisible()
        await expect(page.locator('.album-info, .scene-grid')).toHaveCount(0)
      }
      await page.goBack()
      await expect(page).toHaveURL('/history')
      expect(await purchases(page)).toBe(0)
    } finally { await releaseAccount() }
    expect(await purchases(page)).toBe(0)
    if (verdict !== 'timeout') {
      await expect(saved.locator('.initial')).toBeVisible()
      await expect(saved.locator('.card-artwork, img')).toHaveCount(0)
      await page.getByRole('button', { name: '场景历史记录' }).click()
      const visit = page.locator('.saved-list .record').filter({ has: page.locator('a[href="' + catalog.scene + '"]') })
      await expect(visit.locator('.initial')).toBeVisible()
      await page.getByRole('button', { name: '相册历史记录' }).click()
      await saved.locator('a').click()
      await expect(retry).toBeVisible()
      await page.evaluate(() => sessionStorage.setItem('publication', 'recovered'))
      await retry.click()
      await expect(page.locator('.breadcrumbs')).toContainText('恢复后的晴岛画报')
      await expect(page.locator('.album-info img')).toBeVisible()
      await page.goBack()
    }
    await expect(saved.locator('img')).toBeVisible()
    expect(await purchases(page)).toBe(0)
    expect(catalog.outside).toEqual([])
  })
}
