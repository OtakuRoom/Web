import { expect, test, type Page } from '@playwright/test'
import { catalogModule, serveCatalog, sourcePath } from './catalog-fixture'
import { purchases, sourceName } from './reader-actions'

const first = {
  name: 'Atlas',
  albums: [
    { name: '星空物语', identity: 'seed', sceneNum: 110, systemTagIds: [2], customTagKeys: ['/g/A:B'] },
    { name: '物语星空', identity: 'peer', systemTagIds: [0] },
  ],
}
const second = {
  name: 'Index',
  albums: [{ name: 'Mountain', identity: 'other', systemTagIds: [2], customTagKeys: ['/g/A:B'] }],
}
const cards = (page: Page) => page.locator('.album-grid a')
const similar = (page: Page) => page.locator('button[data-place="album-similar"]')
const settled = (page: Page) => expect(page.locator('.search-view')).toHaveAttribute('aria-busy', 'false')
const tag = (page: Page) => new URL(page.url()).searchParams.getAll('tag')

test.afterEach(async ({ page }) => {
  expect(await page.pageErrors()).toEqual([])
  expect(await purchases(page)).toBe(0)
})

test('local comparison performs no candidate reads and Back restores the original scene controls', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const body = (await catalogModule([first]))
    .replace('const view=directory(address)', 'reads.push("gallery");const view=directory(address)')
    .replace('const {source,albums}=directory(hint)', 'reads.push("album");const {source,albums}=directory(hint)')
    .replace('loadAlbumCover=image', 'loadAlbumCover=(album)=>{reads.push("cover:"+album.identity);return image()}')
    .replace('await accountSession.authorizer', 'reads.push("content");await accountSession.authorizer')
  await serveCatalog(page, body + '\nconst reads=window.reads=[]')
  await page.goto('/search')
  await settled(page)
  await cards(page).first().press('Enter')
  const search = page.getByRole('searchbox', { name: 'Bookmark or scene number' })
  const pages = page.getByRole('combobox', { name: 'Scene pages' })
  await search.fill('Frame')
  await pages.selectOption('1')
  await similar(page).focus()
  // Returning from page two can restart the original cover load before comparison begins.
  await expect(page.locator('.album-info .cover .card-artwork[aria-busy="false"] img')).toBeInViewport()
  const before = await page.evaluate(() => ({ y: scrollY, reads: Reflect.get(window, 'reads') }))
  expect(before.reads).toContain('album')
  await similar(page).press('Enter')
  const dialog = page.getByRole('dialog')
  const peer = dialog.getByRole('link', { name: /物语星空/ })
  await expect(peer).toBeVisible()
  await expect(dialog.locator('img, canvas, video')).toHaveCount(0)
  expect(await page.evaluate(() => Reflect.get(window, 'reads'))).toEqual(before.reads)
  await peer.press('Enter')
  await expect(page.locator('.album-info h2')).toHaveText('物语星空')
  await expect(search).toHaveValue('')
  await page.goBack()
  await expect(similar(page)).toBeFocused()
  await expect(search).toHaveValue('Frame')
  await expect(pages).toHaveValue('1')
  expect(Math.abs(await page.evaluate(() => scrollY) - before.y)).toBeLessThanOrEqual(2)
})

test('both tag surfaces offer allowed system scopes and a colon key stays with its publisher', async ({ page }) => {
  await serveCatalog(page, await catalogModule([first, second]))
  await page.goto('/search')
  await settled(page)
  await cards(page).first().click()
  const manga = page.locator('.album-info').getByRole('button', { name: 'Manga' })
  await manga.press('Enter')
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('link', { name: 'All allowed sources' }).press('Enter')
  await settled(page)
  expect(tag(page)).toEqual(['system:2'])
  await expect(cards(page)).toHaveText(['星空物语', 'Mountain'])
  await page.goBack()
  await expect(manga).toBeFocused()
  await page.getByRole('button', { name: 'Detail', exact: true }).press('Enter')
  await dialog.getByRole('button', { name: 'Manga' }).press('Enter')
  await expect(dialog).toHaveCount(1)
  const scope = dialog.getByRole('link', { name: 'This source' })
  await expect(scope).toBeFocused()
  await scope.press('Enter')
  await settled(page)
  await expect(cards(page)).toHaveText(['星空物语'])
  await page.goBack()
  await page.locator('.album-info').getByRole('link', { name: 'A:B' }).press('Enter')
  await settled(page)
  expect(new URL(page.url()).pathname).toBe(sourcePath)
  expect(tag(page)).toEqual(['source:' + sourceName + ':/g/A:B'])
  await expect(cards(page)).toHaveText(['星空物语'])
})

test('sections and page links retain a required tag and invalid URLs stay closed until cleared', async ({ page }) => {
  const albums = Array.from({ length: 64 }, (_, i) => ({ name: 'Item ' + i, systemTagIds: [i === 63 ? 0 : 2], publishedTimestamp: 100 + i }))
  await serveCatalog(page, await catalogModule([{ name: 'Atlas', albums }]))
  await page.goto(sourcePath + '?tag=system:2')
  await page.locator('[data-place=all-published]').click()
  await expect(page.locator('.grid-heading h2')).toHaveText('New releases')
  expect(tag(page)).toEqual(['system:2'])
  await page.locator('.pagination').getByRole('button', { name: 'Next page' }).click()
  await expect(cards(page)).toHaveText(['Item 2', 'Item 1', 'Item 0'])
  expect(tag(page)).toEqual(['system:2'])
  await page.goBack()
  await expect(cards(page)).toHaveCount(60)
  expect(tag(page)).toEqual(['system:2'])
  for (const query of ['?tag', '?tag=', '?tag=system:2&tag=system:0', '?tag=system:999']) {
    await page.goto(sourcePath + query)
    await settled(page)
    await expect(cards(page)).toHaveCount(0)
    await page.getByRole('button', { name: 'Clear filters' }).click()
    await expect(cards(page)).toHaveCount(60)
    expect(tag(page)).toEqual([])
  }
})

test('cold section Back retains the original tag, including malformed conditions', async ({ page }) => {
  await serveCatalog(page, await catalogModule([first]))
  for (const query of ['tag=system:2', 'tag=', 'tag', 'tag=system:0&tag=system:2']) {
    await page.goto(sourcePath + '?section=published&' + query)
    await settled(page)
    await page.locator('.grid-heading button').click()
    await expect(page).toHaveURL(sourcePath + '?' + query)
    await settled(page)
    await expect(cards(page)).toHaveText(query === 'tag=system:2' ? ['星空物语'] : [])
  }
})

test('revoking the signed head during a yielded comparison prevents late links', async ({ page }) => {
  const albums = [...first.albums, ...Array.from({ length: 128 }, (_, i) => '星空 ' + i)]
  const body = await catalogModule([{ ...first, albums }])
  await serveCatalog(page, body + `
    import {forgetPublication} from '/src/catalog/snapshots.ts'
    window.withdraw = () => forgetPublication(name)
  `)
  await page.goto('/search')
  await settled(page)
  await cards(page).first().click()
  await expect(similar(page)).toBeVisible()
  await holdBatch(page)
  await similar(page).press('Enter')
  await page.waitForFunction(() => Reflect.has(window, 'resumeBatch'))
  await page.evaluate(() => {
    Reflect.get(window, 'withdraw')()
    Reflect.get(window, 'resumeBatch')()
  })
  await expect(page.locator('.album-info, dialog, .result')).toHaveCount(0)
})

async function holdBatch(page: Page) {
  await page.evaluate(() => {
    const Native = MessageChannel
    window.MessageChannel = class extends Native {
      constructor() {
        super()
        window.MessageChannel = Native
        this.port1.addEventListener('message', event => {
          event.stopImmediatePropagation()
          Reflect.set(window, 'resumeBatch', () => this.port1.dispatchEvent(new MessageEvent('message')))
        }, { once: true })
      }
    }
  })
}

for (const filter of ['category', 'tag']) test('a pending ' + filter + ' filter retires cards and actions before the next batch', async ({ page }) => {
  const albums = Array.from({ length: 4200 }, (_, i) => ({ name: 'Row ' + i, systemTagIds: [i === 4199 ? 2 : 0] }))
  await serveCatalog(page, await catalogModule([{ name: 'Atlas', albums }]))
  await page.goto('/search')
  await settled(page)
  await expect(cards(page)).toHaveCount(60)
  await page.getByRole('button', { name: 'Advanced Search' }).click()
  const dialog = page.getByRole('dialog')
  if (filter === 'category') await dialog.getByRole('button', { name: 'Manga' }).click()
  else {
    await dialog.getByRole('combobox', { name: 'Tag', exact: true }).selectOption('system:2')
    await dialog.getByRole('button', { name: 'Add tag' }).click()
  }
  await holdBatch(page)
  await dialog.getByRole('button', { name: 'Apply' }).press('Enter')
  await page.waitForFunction(() => Reflect.has(window, 'resumeBatch'))
  await expect(page.locator('.gallery-card, .shuffle, .suggestions')).toHaveCount(0)
  await page.evaluate(() => Reflect.get(window, 'resumeBatch')())
  await settled(page)
  await expect(cards(page)).toHaveText(['Row 4199'])
})
