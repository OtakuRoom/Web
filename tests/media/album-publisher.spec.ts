import { expect, test, type Page } from '@playwright/test'
import { prepareCatalog } from './app-catalog'
import { purchases } from './reader-actions'

async function sharedAlbum(page: Page) {
  await page.setViewportSize({ width: 1440, height: 900 })
  const catalog = await prepareCatalog(page)
  const [a, b] = catalog.names
  const path = '/album/view/' + catalog.cid
  // Keep both source records and the original album signatures. A is offline until B answers.
  await page.route('**/tests/media/app-art/network.ts', route => route.fulfill({
    contentType: 'text/javascript',
    body: `
      import { localClient as fixture } from '/tests/media/app-art/network.ts?fixture'
      export function localClient([first, second]) {
        const a = first.manifest.sourceAddress, b = second.manifest.sourceAddress
        const shared = { ...second, meta: first.meta, stats: first.stats, manifest: { ...first.manifest, sourceAddress: b } }
        window.reads = { names: [], scenes: 0 }
        return class extends fixture([first, shared]) {
          async resolveName(name) {
            window.reads.names.push(name)
            if (name === a && !window.reads.names.includes(b)) throw Error('Source unavailable')
            return super.resolveName(name)
          }
          async readFile(path, options) {
            if (path === first.manifest.metaIpfsHash) await window.waitForManifest?.()
            if (path.endsWith('/scene_meta_list')) window.reads.scenes++
            return super.readFile(path, options)
          }
        }
      }
    `,
  }))
  const reads = () => page.evaluate(() => Reflect.get(window, 'reads'))
  const source = page.locator('[data-place=album-source]')
  const firstScene = page.locator('.scene-grid .gallery-link').first()
  const scene = (name: string) => path + '/scene/' + catalog.sceneId + '?source=' + name
  async function check(name: string) {
    await expect(source).toHaveAttribute('href', '/source/view/' + name)
    await expect(firstScene).toHaveAttribute('href', scene(name))
  }
  async function open(link: string) {
    await page.getByRole('button', { name: '御宅室分享链接' }).click()
    const dialog = page.getByRole('dialog')
    await dialog.getByRole('textbox').fill('https://web.otakuroom.net' + link)
    await dialog.getByRole('button', { name: '打开链接' }).click()
    await expect(page).toHaveURL(link)
  }
  return { catalog, a, b, path, reads, check, open, scene, firstScene }
}

test('Back to a source-less album keeps its first publisher when a second source serves the same CID', async ({ page }) => {
  const { catalog, a, b, path, reads, check, open, scene, firstScene } = await sharedAlbum(page)
  const explicit = (name: string) => path + '?source=' + name
  await page.goto(path)
  await check(b)
  expect(await reads()).toEqual({ names: [a, b], scenes: 1 })
  await open(explicit(a))
  await check(a)
  await page.goBack()
  await expect(page).toHaveURL(path)
  await check(b)
  await page.locator('.album-actions .publication-share').click()
  const share = page.getByRole('dialog').getByRole('link', { name: 'Telegram' })
  const url = 'https://web.otakuroom.net' + explicit(b)
  await expect(share).toHaveAttribute('href', 'https://t.me/share/url?url=' + encodeURIComponent(url))
  await page.keyboard.press('Escape')
  await expect(share).toBeHidden()
  await expect(page.locator('.album-actions .publication-share')).toBeFocused()

  // The same publisher is still mounted. Neither spelling needs another directory read.
  const before = await reads()
  await open(explicit(b))
  await check(b)
  await page.goBack()
  await expect(page).toHaveURL(path)
  await check(b)
  await firstScene.click()
  await expect(page).toHaveURL(scene(b))
  await expect(page.getByTestId('confirm-scene')).toBeEnabled()
  expect(await reads()).toEqual(before)
  expect(await purchases(page)).toBe(0)
  expect(catalog.outside).toEqual([])
})

test('a manifest started before sign-out in another tab cannot choose the publisher on Back', async ({ page, context }) => {
  const { catalog, a, b, path, reads, check, open } = await sharedAlbum(page)
  let release!: () => void
  const blocked = new Promise<void>(resolve => { release = resolve })
  let waiting = false
  await page.exposeFunction('waitForManifest', () => {
    waiting = true
    return blocked
  })
  await page.goto('/account/security')
  const account = page.locator('[data-place=account-enter]')
  await expect(account).toHaveAttribute('title', 'test-user')
  await open(path)
  await expect.poll(() => waiting).toBe(true)
  expect(await reads()).toEqual({ names: [a, b], scenes: 0 })

  const other = await context.newPage()
  const otherCatalog = await prepareCatalog(other)
  await other.goto('/account/security')
  await other.locator('[data-intent=open-sign-out]').click()
  await other.locator('[data-intent=sign-out]').click()
  await page.bringToFront()
  await expect(account).toHaveAttribute('title', '账号')
  release()
  await check(b)

  // This tab can still show B's verified public directory. A fresh lookup
  // starts in catalog order, without inheriting the previous login's choice.
  await page.locator('.site-nav a[href="/settings"]').click()
  await expect(page).toHaveURL('/settings')
  await page.goBack()
  await expect(page).toHaveURL(path)
  await check(a)
  expect(await reads()).toEqual({ names: [a, b, a], scenes: 2 })
  expect(await purchases(page)).toBe(0)
  expect([...catalog.outside, ...otherCatalog.outside]).toEqual([])
})
