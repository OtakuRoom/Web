import { expect, test } from '@playwright/test'
import { catalogModule, serveCatalog, sourcePath } from './catalog-fixture'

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
