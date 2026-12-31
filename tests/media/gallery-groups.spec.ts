import { expect, test, type Page } from '@playwright/test'
import { catalogModule, serveCatalog, sourcePath } from './catalog-fixture'
import { fixtureCid, purchases, sourceName } from './reader-actions'
import { fixtureSigner } from './reader-fixture'
import { fixtureAccountKey } from './personal-fixture'

const phone = { width: 390, height: 844 }
const desktop = { width: 1440, height: 900 }
const albums = (count: number) => Array.from({ length: count }, (_, i) => ({
  name: '画集 ' + i, publishedTimestamp: 100 + i,
}))
const titles = (page: Page) => page.locator('.album-grid .gallery-link strong')
const pathFor = (i: number, scene = false) => '/album/view/' + fixtureCid(sourceName + '/album-' + i) +
  (scene ? '/scene/one' : '') + '?source=' + sourceName

function favorite(index: number) {
  return { path: pathFor(index), title: 'Saved title', album: { signer: fixtureSigner, identity: 'album-' + index, version: 1 } }
}

async function records(page: Page, favorites: (number | string)[], visits: string[]) {
  await page.addInitScript(({ followed, visits, favoriteKey, historyKey }) => {
    localStorage.setItem(favoriteKey, JSON.stringify(followed))
    localStorage.setItem(historyKey, JSON.stringify(visits.map(path => ({ path, title: 'Saved title' }))))
  }, { followed: favorites.map(entry => typeof entry === 'number' ? favorite(entry) : { path: entry, title: 'Saved title' }), visits,
    favoriteKey: fixtureAccountKey('otakuroom-favorites'), historyKey: fixtureAccountKey('otakuroom-history') })
}

test.afterEach(async ({ page }) => {
  expect(await purchases(page)).toBe(0)
})

test('a single followed album stays isolated through search, sorting and removing the last follow', async ({ page }) => {
  await page.setViewportSize(phone)
  await serveCatalog(page, await catalogModule([{ name: '小岛', albums: albums(10) }]), 'cn')
  await page.goto(sourcePath)
  const grid = titles(page)
  await expect(grid).toHaveCount(10)
  await grid.nth(4).click()
  const album = page.locator('.album-info')
  await expect(album.locator('h2')).toHaveText('画集 4')
  const follow = album.getByRole('button', { name: '关注', exact: true })
  const unfollow = album.getByRole('button', { name: '取消关注' })
  await follow.click()
  await expect(unfollow).toBeVisible()
  await page.goBack()
  const all = page.locator('[data-place=all-watchlist]')
  await all.click()
  const url = sourcePath + '?section=watchlist'
  const heading = page.locator('.grid-heading')
  await expect(page).toHaveURL(url)
  await expect(grid).toHaveText(['画集 4'])
  await expect(page.getByRole('button', { name: '随机相册' })).toHaveCount(0)
  await page.getByRole('combobox', { name: '排序' }).selectOption('published')
  const input = page.getByRole('searchbox')
  await input.fill('画')
  await expect(page.locator('.suggestions button')).toHaveText(['画集 4'])
  await input.fill('海岸')
  await expect(grid).toHaveCount(0)
  await expect(heading.locator('h2')).toHaveText('关注')
  await expect(page).toHaveURL(url)
  await page.locator('.empty-state button').click()
  await expect(grid).toHaveText(['画集 4'])
  await grid.click()
  await unfollow.click()
  await expect(follow).toBeVisible()
  await page.goBack()
  await expect(page).toHaveURL(url)
  await expect(page.getByText('暂无相册')).toBeVisible()
  await expect(heading.locator('h2')).toHaveText('关注')
  await expect(grid).toHaveCount(0)
  await heading.getByRole('button', { name: '返回' }).click()
  await expect(page).toHaveURL(sourcePath)
  await expect(grid).toHaveCount(10)
  await expect(all).toHaveCount(0)
  await page.locator('[data-place=all-history]').click()
  await expect(page).toHaveURL(sourcePath + '?section=history')
  await expect(grid).toHaveText(['画集 4'])
  await expect(page.locator('.shuffle')).toHaveCount(0)
  await page.evaluate(key => {
    localStorage.removeItem(key)
    dispatchEvent(new StorageEvent('storage', { key, storageArea: localStorage }))
  }, fixtureAccountKey('otakuroom-history'))
  await expect(grid).toHaveCount(0)
  await expect(heading.locator('h2')).toHaveText('历史记录')
  await expect(page.getByText('暂无相册')).toBeVisible()
})

test('history waits for its own first result, including a failed manifest and retry', async ({ page }) => {
  await page.setViewportSize(phone)
  await records(page, [], [pathFor(9, true), pathFor(9)])
  const body = await catalogModule([{ name: '小岛', albums: albums(10) }], `
    if (previous) {
      if (previous !== window.partial) throw Error('Retry lost the partial directory')
      return view
    }
    window.partial = { ...view, albums: view.albums.slice(0, 9), partial: true }
    progress(window.partial)
    await new Promise(resolve => window.failManifest = resolve)
    throw new DOMException('Slow manifest', 'TimeoutError')
  `)
  await serveCatalog(page, body, 'cn')
  const url = '/categories/all?section=history'
  await page.goto(url)
  await page.waitForFunction(() => Reflect.has(window, 'failManifest'))
  await page.getByRole('searchbox').focus()
  await expect(page.locator('.grid-heading h2')).toHaveText('历史记录')
  await expect(page.locator('.placeholders')).toBeVisible()
  await expect(titles(page)).toHaveCount(0)
  await expect(page.locator('.shuffle')).toHaveCount(0)
  await page.evaluate(() => Reflect.get(window, 'failManifest')())
  const retry = page.getByRole('button', { name: '重试', exact: true })
  await expect(retry).toBeVisible()
  await expect(titles(page)).toHaveCount(0)
  await retry.click()
  await expect(titles(page)).toHaveText(['画集 9'])
  await expect(page.locator('.catalog-new-results')).toHaveCount(0)
  await expect(page).toHaveURL(url)
})

test('an already loaded match appears if a record change empties the current list', async ({ page }) => {
  await records(page, [0, 9], [])
  const body = await catalogModule([{ name: '小岛', albums: albums(10) }], `
    progress({ ...view, albums: view.albums.slice(0, 9), partial: true })
    await new Promise(resolve => window.finishRead = resolve)
    return view
  `)
  await serveCatalog(page, body, 'cn')
  await page.goto(sourcePath + '?section=watchlist')
  await expect(titles(page)).toHaveText(['画集 0'])
  await page.getByRole('searchbox').focus()
  await page.evaluate(() => Reflect.get(window, 'finishRead')())
  await expect(page.locator('.catalog-new-results')).toBeVisible()
  await expect(titles(page)).toHaveText(['画集 0'])
  await page.evaluate(({ row, key }) => {
    localStorage.setItem(key, JSON.stringify([row]))
    dispatchEvent(new StorageEvent('storage', { key, storageArea: localStorage }))
  }, { row: favorite(9), key: fixtureAccountKey('otakuroom-favorites') })
  await expect(titles(page)).toHaveText(['画集 9'])
  await expect(page.locator('.catalog-new-results')).toHaveCount(0)
})

test('a release shelf excludes undated albums even when they are the only search matches', async ({ page }) => {
  const directory = { name: '小岛', albums: [...albums(2), ...Array.from({ length: 8 }, () => '海岸')] }
  await page.setViewportSize(phone)
  await serveCatalog(page, await catalogModule([directory]), 'cn')
  await page.goto(sourcePath)
  await page.locator('[data-place=all-published]').click()
  await expect(titles(page)).toHaveText(['画集 1', '画集 0'])
  await page.getByRole('searchbox').fill('海岸')
  await expect(page).toHaveURL(sourcePath + '?section=published')
  await expect(page.locator('.grid-heading h2')).toHaveText('新发布')
  await expect(page.getByText('没有匹配的相册')).toBeVisible()
  await expect(page.locator('.album-grid a, .shuffle, .suggestions button')).toHaveCount(0)
})

test('section pagination, return, explicit sort and random use the same eligible albums', async ({ page }) => {
  await page.setViewportSize(desktop)
  await records(page, Array.from({ length: 62 }, (_, i) => i + 4), [])
  await serveCatalog(page, await catalogModule([{ name: '小岛', albums: albums(80) }]), 'cn')
  await page.goto('/categories/all')
  await page.locator('[data-place=all-watchlist]').click()
  const url = '/categories/all?section=watchlist'
  const grid = titles(page)
  await expect(grid).toHaveCount(60)
  await expect(grid.first()).toHaveText('画集 4')
  await page.getByRole('button', { name: '下一页' }).click()
  await expect(page).toHaveURL(url + '&page=2')
  await expect(grid).toHaveText(['画集 64', '画集 65'])
  await grid.last().click()
  await expect(page.locator('.album-info h2')).toHaveText('画集 65')
  await page.goBack()
  await expect(page).toHaveURL(url + '&page=2')
  await expect(grid).toHaveText(['画集 64', '画集 65'])
  await expect(page.locator('.album-grid a').last()).toBeFocused()
  await page.getByRole('combobox', { name: '排序' }).selectOption('published')
  await expect(page).toHaveURL(url)
  await expect(grid.first()).toHaveText('画集 65')
  await expect(page.locator('.grid-heading .muted')).toHaveText('62')
  // Always pick the last eligible album, which is on page two and is not
  // the final album of the full catalog.
  await page.evaluate(() => { Math.random = () => .99999 })
  await page.getByRole('button', { name: '随机相册' }).click()
  await expect(page).toHaveURL(pathFor(4))
  await page.goBack()
  await expect(page).toHaveURL(url)
  await expect(grid.first()).toHaveText('画集 65')
  await expect(page.getByRole('combobox', { name: '排序' })).toHaveValue('published')
})

test('global search intersects records with source filters, deduplicates scenes and restores the scope', async ({ page }) => {
  await page.setViewportSize(desktop)
  await records(page, [sourcePath, 1, pathFor(1, true), 3], [pathFor(2), pathFor(2, true)])
  const body = await catalogModule([{ name: '小岛', albums: albums(5) }, { name: '山谷', albums: albums(5) }])
  await serveCatalog(page, body, 'cn')
  await page.goto('/search')
  const grid = titles(page)
  await expect(grid).toHaveCount(10)
  const trigger = page.getByRole('button', { name: '进阶搜索' })
  const dialog = page.getByRole('dialog')
  const apply = dialog.getByRole('button', { name: '应用' })
  await trigger.click()
  await dialog.getByRole('button', { name: '历史记录' }).click()
  await expect(grid).toHaveCount(10)
  await apply.click()
  await expect(grid).toHaveText(['画集 2'])
  await expect(page.locator('.grid-heading h2')).toHaveText('历史记录')
  await expect(page.locator('.source-grid, .shelf, .shuffle')).toHaveCount(0)
  await trigger.click()
  await dialog.getByRole('button', { name: '关注' }).click()
  await dialog.getByRole('checkbox', { name: '山谷' }).check()
  await apply.click()
  await expect(page.getByText('没有匹配的相册')).toBeVisible()
  await expect(page.getByRole('button', { name: '清除筛选' })).toHaveCount(1)
  await expect(grid).toHaveCount(0)
  await trigger.click()
  await dialog.getByRole('checkbox', { name: '山谷' }).uncheck()
  await apply.click()
  await expect(grid).toHaveText(['画集 1', '画集 3'])
  await grid.last().click()
  await expect(page).toHaveURL(pathFor(3))
  await page.goBack()
  await expect(page).toHaveURL('/search')
  await expect(grid).toHaveText(['画集 1', '画集 3'])
  await expect(page.locator('.filter-summary')).toContainText('关注')
  await page.getByRole('button', { name: '清除筛选' }).click()
  await expect(grid).toHaveCount(10)
})
