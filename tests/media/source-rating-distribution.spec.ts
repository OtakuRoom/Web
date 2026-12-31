import { expect, test } from '@playwright/test'
import { catalogModule, serveCatalog, sourcePath } from './catalog-fixture'
import { purchases } from './reader-actions'

test('an existing source directory can show only its loaded rated albums without another read', async ({ page }) => {
  const body = await catalogModule([
    { name: 'Rating source', albums: [
      { name: '独特甲', rating: 1, ratingNum: 99 },
      { name: 'Second', rating: 1.5, ratingNum: 2 },
      { name: 'Third', rating: 3, ratingNum: 10 },
      { name: 'Fourth', rating: 4.2, ratingNum: 5 },
      { name: 'Fifth', rating: 5, ratingNum: 12 },
      { name: 'No rating' },
      { name: 'No positive rating', rating: 0 },
    ] },
    { name: 'Another source', albums: [{ name: 'Other album', rating: 2 }] },
  ], `window.distributionReads = (window.distributionReads ?? 0) + 1; return view`)
  await serveCatalog(page, body)
  await page.goto(sourcePath)
  await expect(page.locator('.search-view')).toHaveAttribute('aria-busy', 'false')
  const links = page.locator('.album-grid a')
  await expect(links).toHaveCount(6)
  await expect(links.filter({ hasText: 'No positive rating' })).toHaveCount(0)
  await expect(links.filter({ hasText: 'No rating' })).toHaveCount(1)
  const reads = await page.evaluate(() => Reflect.get(window, 'distributionReads'))
  expect(reads).toBeGreaterThan(0)
  const distribution = page.locator('.source-rating-distribution')
  await expect(distribution.locator('dl')).toHaveCount(0)
  await distribution.locator('summary').click()
  await expect(distribution.locator('dd')).toHaveText(['1', '1', '1', '0', '2'])
  await page.getByRole('searchbox').fill('独特甲')
  await expect(page.locator('.album-grid a')).toHaveCount(1)
  await expect(distribution.locator('dd')).toHaveText(['1', '1', '1', '0', '2'])
  expect(await page.evaluate(() => Reflect.get(window, 'distributionReads'))).toBe(reads)
})

test('a loaded source with no positive album ratings shows an empty distribution in every language', async ({ page }) => {
  const outside: string[] = []
  page.on('request', request => {
    const url = new URL(request.url())
    if (['http:', 'https:'].includes(url.protocol) && url.hostname !== '127.0.0.1') outside.push(url.hostname)
  })
  const body = await catalogModule([
    { name: 'Unrated source', albums: [
      { name: 'No rating' },
      { name: 'Unknown score', ratingNum: 12 },
      { name: 'Zero rating', rating: 0 },
    ] },
  ], `window.distributionReads = (window.distributionReads ?? 0) + 1; return view`)
  await serveCatalog(page, body)
  await page.goto(sourcePath)
  await expect(page.locator('.search-view')).toHaveAttribute('aria-busy', 'false')
  await expect(page.locator('.album-grid a')).toHaveText(['No rating', 'Unknown score'])
  const reads = await page.evaluate(() => Reflect.get(window, 'distributionReads'))
  expect(reads).toBeGreaterThan(0)

  const distribution = page.locator('.source-rating-distribution')
  const summary = distribution.locator('summary')
  const language = page.locator('.site-header .language select')
  await expect(distribution).toHaveJSProperty('open', false)
  await expect(distribution.locator('dl')).toHaveCount(0)
  await summary.click()
  for (const [locale, title, empty] of [
    ['en', 'Rating distribution of loaded albums', 'No album ratings are available.'],
    ['cn', '已加载相册的评分分布', '当前没有可用相册评分。'],
    ['tw', '已載入相簿的評分分布', '目前沒有可用相簿評分。'],
    ['ja', '読み込み済みアルバムの評価分布', '利用できるアルバムの評価がありません。'],
  ]) {
    await language.selectOption(locale)
    await expect(summary).toHaveText(title)
    await expect(distribution).toHaveJSProperty('open', true)
    await expect(distribution.getByText(empty, { exact: true })).toBeVisible()
    await expect(distribution.locator('dl, dd')).toHaveCount(0)
    expect(await page.evaluate(() => Reflect.get(window, 'distributionReads'))).toBe(reads)
  }
  await summary.click()
  await expect(distribution).toHaveJSProperty('open', false)
  await expect(distribution.locator('p, dl')).toHaveCount(0)
  await expect(page).toHaveURL(sourcePath)
  expect(await page.evaluate(() => Reflect.get(window, 'distributionReads'))).toBe(reads)
  expect(await purchases(page)).toBe(0)
  expect(outside).toEqual([])
})
