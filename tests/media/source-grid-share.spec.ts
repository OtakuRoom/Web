import { expect, test } from '@playwright/test'
import { prepareCatalog } from './app-catalog'
import { catalogModule, serveCatalog } from './catalog-fixture'
import { purchases, sourceName } from './reader-actions'

test.use({ hasTouch: true })

test('share a verified subscribed source without opening its catalog, and retire invalid menus', async ({ page }) => {
  const catalog = await prepareCatalog(page, { locale: 'en', fixed: 'multiple' })
  const source = catalog.names[2]
  const title = catalog.titles[2]
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (url: string) =>
      sessionStorage.setItem('sourceShareCopied', url) } })
    Object.defineProperty(navigator, 'share', { value: async (data: ShareData) =>
      sessionStorage.setItem('sourceShareSent', JSON.stringify(data)) })
  })
  await page.route('**/tests/media/app-art/network.ts', route => route.fulfill({
    contentType: 'text/javascript',
    body: `
      import { localClient as fixture } from '/tests/media/app-art/network.ts?fixture'
      import { p2p as policy } from '/src/content/schema/user.static.js'
      export const localClient = issues => {
        const target = issues[2].manifest.sourceAddress
        const catalogs = new Set(issues.flatMap(issue => [issue.manifest.metaIpfsHash, issue.manifest.extendIpfsHash]))
        const trace = window.sourceShareTrace = { names: 0, policy: 0, catalogs: 0, media: 0 }
        let bytes, notify
        return class extends fixture(issues) {
          observeOperation(listener) {
            super.observeOperation(listener)
            notify = listener
            addEventListener('withdraw-source-share', event => {
              const operation = policy.Operation.decode(bytes)
              operation.source.blockedViewAndAdd = [...operation.source.blockedViewAndAdd, event.detail]
              bytes = policy.Operation.encode(operation).finish()
              notify(bytes)
            })
          }
          async readOperation() {
            trace.policy++
            if (!bytes) return bytes = await super.readOperation()
            notify(bytes)
            return bytes
          }
          async resolveName(name, options) {
            trace.names++
            if (name === target && window.sourceSharePhase === 'hold')
              await new Promise(resolve => window.releaseSourceShare = resolve)
            if (name === target && window.sourceSharePhase === 'fail')
              throw new DOMException('Synthetic timeout', 'TimeoutError')
            return super.resolveName(name, options)
          }
          async readFile(path, options) {
            if (catalogs.has(path)) trace.catalogs++
            if (/\\/(crop_thumbnail|scene_meta_list|data_box\\.hive|sharing_box\\.hive)$/.test(path)) trace.media++
            return super.readFile(path, options)
          }
          async readFileRange(path, options) {
            trace.media++
            return super.readFileRange(path, options)
          }
        }
      }
    `,
  }))
  await page.setViewportSize({ width: 320, height: 740 })
  await page.goto('/')
  const grid = page.locator('.source-grid')
  const link = grid.getByRole('link', { name: title, exact: true })
  const trigger = grid.getByRole('button', { name: 'Share · ' + title + ' · ' + source, exact: true })
  const dialog = page.getByRole('dialog', { name: 'Share', exact: true })
  await expect(grid.locator('a.source-name')).toHaveText([title, catalog.titles[0], catalog.titles[1]])
  await expect(grid).toHaveAttribute('aria-busy', 'false')
  await expect(grid.locator('.source-icon img')).toHaveCount(3)
  const trace = () => page.evaluate(() => Reflect.get(window, 'sourceShareTrace'))
  const before = await trace()
  expect(before).toMatchObject({ catalogs: 0, media: 0 })

  for (const [width, height] of [[320, 740], [1280, 800]]) {
    await page.setViewportSize({ width, height })
    await trigger.scrollIntoViewIfNeeded()
    expect(await trigger.evaluate(el => {
      const r = el.getBoundingClientRect()
      return r.width >= 44 && r.height >= 44 && r.left >= 0 && r.right <= innerWidth &&
        r.top >= 0 && r.bottom <= innerHeight && el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))
    })).toBe(true)
    expect(await link.evaluate(el => {
      const r = el.getBoundingClientRect()
      return el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))
    })).toBe(true)
    if (width === 320) await trigger.tap()
    else await trigger.press('Enter')
    await expect(dialog).toBeVisible()
    await expect(dialog.getByRole('button', { name: 'Copy link' })).toBeFocused()
    const publicUrl = 'https://web.otakuroom.net/source/view/' + source
    await expect(dialog.getByRole('link', { name: 'Telegram', exact: true }))
      .toHaveAttribute('href', 'https://t.me/share/url?url=' + encodeURIComponent(publicUrl))
    await expect(page).toHaveURL('/')
    await page.keyboard.press('Escape')
    await expect(dialog).toHaveCount(0)
    await expect(trigger).toBeFocused()
  }
  expect(await trace()).toEqual(before)
  expect(await page.evaluate(() => [sessionStorage.getItem('sourceShareCopied'), sessionStorage.getItem('sourceShareSent')]))
    .toEqual([null, null])

  await trigger.press('Enter')
  await expect(dialog).toBeVisible()
  await dialog.getByRole('button', { name: 'Copy link', exact: true }).click()
  await expect(dialog.getByRole('status')).toHaveText('Link copied.')
  expect(await page.evaluate(() => [sessionStorage.getItem('sourceShareCopied'), sessionStorage.getItem('sourceShareSent')]))
    .toEqual(['https://web.otakuroom.net/source/view/' + source, null])
  await expect(page).toHaveURL('/')
  expect(await trace()).toEqual(before)
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  await expect(trigger).toBeFocused()
  await page.evaluate(() => sessionStorage.removeItem('sourceShareCopied'))

  // A different source is withdrawn. The selected source address is still
  // allowed, but its old row cannot continue an open menu during revalidation.
  await trigger.press('Enter')
  await expect(dialog).toBeVisible()
  await dialog.getByRole('button', { name: 'Copy link' }).evaluate((button, address) => {
    Reflect.set(window, 'sourceSharePhase', 'hold')
    dispatchEvent(new CustomEvent('withdraw-source-share', { detail: address }))
    // An already queued action in this same task must not copy a retired row.
    const control = button as HTMLButtonElement
    control.click()
  }, catalog.names[0])
  await page.waitForFunction(() => typeof Reflect.get(window, 'releaseSourceShare') === 'function')
  expect(await page.evaluate(async address => {
    const { previewSourceNames } = await import('/src/app/runtime.ts' as string) as typeof import('../../src/app/runtime')
    return previewSourceNames().includes(address)
  }, source)).toBe(true)
  await expect(dialog).toHaveCount(0)
  await expect(trigger).toHaveCount(0)
  expect(await page.evaluate(() => sessionStorage.getItem('sourceShareCopied'))).toBeNull()
  await page.evaluate(() => {
    Reflect.set(window, 'sourceSharePhase', undefined)
    Reflect.get(window, 'releaseSourceShare')()
  })
  await expect(trigger).toBeVisible()
  await expect(grid).toHaveAttribute('aria-busy', 'false')

  // A retained but failed source still has its original card and retry, not share.
  await page.evaluate(() => Reflect.set(window, 'sourceSharePhase', 'fail'))
  await page.locator('.subscriptions').getByRole('button', { name: 'Refresh', exact: true }).click()
  const retry = grid.getByRole('button', { name: 'Retry · ' + title, exact: true })
  await expect(retry).toBeVisible()
  await expect(link).toBeVisible()
  await expect(trigger).toHaveCount(0)
  await page.evaluate(() => Reflect.set(window, 'sourceSharePhase', undefined))
  await retry.click()
  await expect(trigger).toBeVisible()
  await trigger.press('Enter')
  await expect(dialog).toBeVisible()
  await page.evaluate(address => dispatchEvent(new CustomEvent('withdraw-source-share', { detail: address })), source)
  await expect(dialog).toHaveCount(0)
  await expect(trigger).toHaveCount(0)
  await expect(link).toHaveCount(0)
  await expect(grid.locator('a.source-name')).toHaveText([catalog.titles[1]])
  await expect(page).toHaveURL('/')
  expect(await purchases(page)).toBe(0)
  expect((await trace()).catalogs).toBe(0)
  expect((await trace()).media).toBe(0)
  expect(catalog.outside).toEqual([])
})

test('source sharing and artwork retry have separate reachable controls on a narrow card', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 })
  const body = await catalogModule([{ name: 'Retry source', albums: ['Local album'] }])
  const fixture = body.replace('export const loadSourceIcon=image,loadAlbumCover=image,loadSceneThumbnail=image', `
    export const loadAlbumCover=image,loadSceneThumbnail=image
    export const loadSourceIcon=async source=>{
      if(source.name==='Retry source') {
        window.retrySourceArtworkReads=(window.retrySourceArtworkReads??0)+1
        if(window.retrySourceArtworkReads<=2) throw Error('Synthetic artwork unavailable')
      }
      return image()
    }
  `)
  await serveCatalog(page, fixture)
  await page.goto('/')
  const row = page.locator('.source-grid li').first()
  const retry = row.locator('.thumbnail-retry')
  const share = row.getByRole('button', { name: 'Share · Retry source · ' + sourceName, exact: true })
  await expect(row.locator('a.source-name')).toHaveText('Retry source')
  await expect(retry).toBeVisible()
  await expect(share).toBeVisible()
  for (const control of [retry, share]) {
    expect(await control.evaluate(el => {
      const r = el.getBoundingClientRect()
      return r.width >= 44 && r.height >= 44 &&
        el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))
    })).toBe(true)
  }
  await retry.tap()
  await expect(row.locator('.card-artwork img')).toBeVisible()
  await expect(retry).toHaveCount(0)
  await expect(share).toBeVisible()
  await expect(page).toHaveURL('/')
  expect(await purchases(page)).toBe(0)
})
