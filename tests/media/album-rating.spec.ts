import { expect, test, type Page } from '@playwright/test'
import { prepareCatalog } from './app-catalog'
import { holdAccount, purchases } from './reader-actions'

async function holdRatings(page: Page) {
  const catalog = await prepareCatalog(page)
  await page.route('**/tests/media/app-art/network.ts*', async route => {
    const response = await route.fetch()
    const body = await response.text() + `
      const client = localClient
      const reads = window.ratingReads = []
      localClient = issues => class extends client(issues) {
        async readFile(path, options) {
          if (issues.some(item => item.manifest.extendIpfsHash === path)) {
            await new Promise(resolve => reads.push({signal: options.signal, resolve}))
          }
          return super.readFile(path, options)
        }
      }
    `
    await route.fulfill({ response, body })
  })
  return catalog
}

const signals = (page: Page) => page.evaluate(() =>
  Reflect.get(window, 'ratingReads')?.map((read: { signal: AbortSignal }) => read.signal.aborted))
const release = (page: Page, index: number) => page.evaluate(i => Reflect.get(window, 'ratingReads')[i].resolve(), index)

for (const size of [{ width: 390, height: 844 }, { width: 1440, height: 900 }]) {
  test(`a delayed rating keeps the usable scene directory stable at ${size.width}px`, async ({ page }) => {
    await page.setViewportSize(size)
    const catalog = await holdRatings(page)
    await page.goto(catalog.album)
    await expect.poll(() => signals(page)).toEqual([false])
    const score = page.getByTitle('评分', { exact: true })
    const find = page.getByRole('searchbox', { name: '搜索书签或场景编号' })
    const card = page.getByRole('link', { name: new RegExp(catalog.sceneTitle) })
    await expect(find).toBeVisible()
    await expect(score).toHaveCount(0)
    await find.fill('第一封信')
    await expect(page.locator('.scene-grid li')).toHaveCount(1)
    await expect(card).toHaveAttribute('href', catalog.scene)
    await expect(card).toBeInViewport()
    const before = await card.boundingBox()
    const controls = await find.boundingBox()
    await release(page, 0)
    await expect(score).toHaveText(/3\.9\s*\(70\)/)
    await expect(find).toBeFocused()
    await expect(find).toHaveValue('第一封信')
    expect(await find.boundingBox()).toEqual(controls)
    expect(await card.boundingBox()).toEqual(before)
    expect(catalog.outside).toEqual([])
  })
}

test('a scene deep link reaches consent without starting a rating read', async ({ page }) => {
  const catalog = await holdRatings(page)
  await page.goto(catalog.scene)
  await expect(page.getByTestId('confirm-scene')).toBeEnabled()
  expect(await signals(page)).toEqual([])
  expect(await page.evaluate(() => localStorage.getItem('test-purchases'))).toBeNull()
  expect(catalog.outside).toEqual([])
})

test('reader entry cancels the rating and late results do not leak into another album', async ({ page }) => {
  const catalog = await prepareCatalog(page)
  // Model a response already in flight that still completes after cancellation.
  await page.route('**/src/app/runtime.ts*', async route => {
    const response = await route.fetch()
    const body = await response.text() + `
      const open = loadAlbum
      const reads = window.ratingReads = []
      loadAlbum = async (...args) => {
        const view = await open(...args)
        view.loadRating = signal => new Promise(resolve => reads.push({signal, resolve}))
        return view
      }
    `
    await route.fulfill({ response, body })
  })
  await page.goto(catalog.album)
  await expect.poll(() => signals(page)).toEqual([false])
  // Cancel the ordinary scene while its purchase is waiting on the account lock.
  const releaseAccount = await holdAccount(page)
  await page.getByRole('link', { name: new RegExp(catalog.sceneTitle) }).click()
  await expect(page).toHaveURL(catalog.scene)
  await expect(page.locator('.loading-reader')).toBeVisible()
  expect(await signals(page)).toEqual([true])
  expect(await purchases(page)).toBe(0)
  await page.getByRole('button', { name: '返回相册' }).click()
  await releaseAccount()
  await expect.poll(() => signals(page)).toEqual([true, false])
  const score = page.getByTitle('评分', { exact: true })
  await expect(score).toHaveCount(0)
  await page.getByRole('link', { name: catalog.sourceTitle, exact: true }).click()
  await page.getByRole('link', { name: /穿过风之谷地的列车/ }).first().click()
  await expect(page.getByRole('heading', { name: '穿过风之谷地的列车' })).toBeVisible()
  await expect.poll(() => signals(page)).toEqual([true, true, false])
  await page.evaluate(() => Reflect.get(window, 'ratingReads')[2].resolve({ rating: 4.7, ratingNum: 104 }))
  await expect(score).toHaveText(/4\.7\s*\(104\)/)
  await page.evaluate(async () => {
    const reads = Reflect.get(window, 'ratingReads')
    reads[0].resolve({ rating: 2, ratingNum: 7 })
    reads[1].resolve({ rating: 3.5, ratingNum: 91 })
    await new Promise(requestAnimationFrame)
  })
  await expect(score).toHaveText(/4\.7\s*\(104\)/)
  expect(await page.evaluate(() => localStorage.getItem('test-purchases'))).toBeNull()
  expect(catalog.outside).toEqual([])
})
