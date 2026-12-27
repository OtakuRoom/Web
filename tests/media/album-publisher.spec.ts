import { expect, test } from '@playwright/test'
import { prepareCatalog } from './app-catalog'
import { purchases } from './reader-actions'

test('Back to a source-less album keeps its first publisher when a second source serves the same CID', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  const catalog = await prepareCatalog(page)
  const [a, b] = catalog.names
  const path = '/album/view/' + catalog.cid
  const explicit = (name: string) => path + '?source=' + name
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
          readFile(path, options) {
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
  async function open(name: string) {
    await page.getByRole('button', { name: '御宅室分享链接' }).click()
    const dialog = page.getByRole('dialog')
    await dialog.getByRole('textbox').fill('https://web.otakuroom.net' + explicit(name))
    await dialog.getByRole('button', { name: '打开链接' }).click()
    await expect(page).toHaveURL(explicit(name))
    await check(name)
  }

  await page.goto(path)
  await check(b)
  expect(await reads()).toEqual({ names: [a, b], scenes: 1 })
  await open(a)
  await page.goBack()
  await expect(page).toHaveURL(path)
  await check(b)
  await page.locator('.album-actions .publication-share').click()
  const share = page.getByRole('dialog').getByRole('link', { name: 'Telegram' })
  const url = 'https://web.otakuroom.net' + explicit(b)
  await expect(share).toHaveAttribute('href', 'https://t.me/share/url?url=' + encodeURIComponent(url))
  await page.keyboard.press('Escape')

  // The same publisher is still mounted. Neither spelling needs another directory read.
  const before = await reads()
  await open(b)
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
