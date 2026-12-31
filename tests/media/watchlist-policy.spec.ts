import { expect, test } from '@playwright/test'
import { base36 } from 'multiformats/bases/base36'
import { CID } from 'multiformats/cid'
import { sha256 } from 'multiformats/hashes/sha2'
import { prepareCatalog } from './app-catalog'
import { fixtureAccountKey } from './personal-fixture'

for (const stage of ['lookup', 'confirmation', 'replacement']) {
  test('a newer policy suspends watchlist ' + stage + ' even when the allowed sources stay the same', async ({ page }) => {
    await page.setViewportSize(stage === 'replacement' ? { width: 1440, height: 900 } : { width: 390, height: 844 })
    const catalog = await prepareCatalog(page, { fixed: 'single' })
    const signer = CID.parse(catalog.sourceName, base36).toString()
    const cid = CID.createV1(0x55, await sha256.digest(new TextEncoder().encode('edition-1/1')))
    const saved = {
      path: '/album/view/' + cid + '?source=' + catalog.sourceName, title: '列车初版',
      album: { signer, identity: 'edition-1', version: 1 },
    }
    await page.addInitScript(({ key, entry }) => localStorage.setItem(key, JSON.stringify([entry])),
      { key: fixtureAccountKey('otakuroom-favorites'), entry: saved })
    // Announce a signed head before its body arrives. Keep an obsolete read
    // alive past revalidation so that a late reply cannot quietly replace a link.
    await page.route('**/tests/media/app-art/network.ts', route => route.fulfill({
      contentType: 'text/javascript',
      body: `
        import { localClient as fixture } from '/tests/media/app-art/network.ts?fixture'
        export const localClient = issues => class extends fixture(issues) {
          observeOperation(listener) {
            super.observeOperation(listener)
            addEventListener('signed-head', () => listener('pending'))
          }
          async resolveName(name, { signal }) {
            if (sessionStorage.getItem('hold-directory')) {
              sessionStorage.removeItem('hold-directory')
              dispatchEvent(new Event('signed-head'))
              await new Promise(resolve => addEventListener('release-directory', resolve, { once: true }))
              sessionStorage.setItem('directory-aborted', String(signal.aborted))
            }
            return super.resolveName(name)
          }
        }
      `,
    }))

    await page.goto('/favorites')
    const check = page.getByRole('button', { name: '检查新版' })
    const offer = page.getByRole('button', { name: /^有新版/ })
    const dialog = page.getByRole('dialog')
    if (stage !== 'lookup') {
      await check.click()
      await offer.click()
      await expect(dialog).toContainText(saved.title)
      await expect(dialog).toContainText(signer)
    }
    if (stage === 'confirmation') {
      await page.evaluate(() => dispatchEvent(new Event('signed-head')))
    } else {
      await page.evaluate(() => sessionStorage.setItem('hold-directory', 'yes'))
      await (stage === 'lookup' ? check : dialog.getByRole('button', { name: '更新关注' })).click()
    }

    await expect(page.locator('.library-view [role=status]')).toContainText('正在核对源权限')
    await expect(page.locator('.saved-list, dialog, .favorite-notice')).toHaveCount(0)
    await expect(page.getByRole('button', { name: '停止' })).toHaveCount(0)
    await expect(page.locator('body')).not.toContainText(signer)
    await page.evaluate(() => dispatchEvent(new Event('online')))
    await expect(page.locator('.saved-list a')).toHaveText([saved.title])
    if (stage !== 'confirmation') {
      await page.evaluate(() => dispatchEvent(new Event('release-directory')))
      await expect.poll(() => page.evaluate(() => sessionStorage.getItem('directory-aborted'))).toBe('true')
    }
    await expect(dialog).toHaveCount(0)
    await expect(offer).toHaveCount(0)
    await check.click()
    await expect(offer).toBeVisible()
    expect(await page.evaluate(key => JSON.parse(localStorage.getItem(key)!), fixtureAccountKey('otakuroom-favorites'))).toEqual([saved])
    expect(await page.evaluate(() => localStorage.getItem('test-purchases'))).toBeNull()
    expect(catalog.outside).toEqual([])
  })
}
