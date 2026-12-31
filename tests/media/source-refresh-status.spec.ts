import { expect, test } from '@playwright/test'
import { catalogModule, serveCatalog } from './catalog-fixture'

test('a failed recommendation refresh identifies the previous source details until retry succeeds', async ({ page }) => {
  const body = (await catalogModule([{ name: 'Local catalog', albums: ['Local album'] }]))
    .replace('loadSourceSummary=async address=>directory(address).source', `loadSourceSummary=async address=>{
      if (window.failSourceRefresh) throw new DOMException('Synthetic timeout', 'TimeoutError')
      return directory(address).source
    }`)
  await serveCatalog(page, body)
  await page.goto('/explore')

  const row = page.locator('.source-list > li')
  const title = row.locator('.details strong')
  const stale = row.getByText('Refresh failed. Showing the previous copy.')
  const retry = row.getByRole('button', { name: 'Retry', exact: true })
  await expect(title).toHaveText('Local catalog')
  await expect(stale).toHaveCount(0)
  await page.evaluate(() => Reflect.set(window, 'failSourceRefresh', true))
  await page.locator('.explore').getByRole('button', { name: 'Refresh', exact: true }).click()

  await expect(retry).toBeVisible()
  await expect(page.locator('.source-list')).toHaveAttribute('aria-busy', 'false')
  await expect(title).toHaveText('Local catalog')
  await expect(stale).toBeVisible()
  await page.evaluate(() => Reflect.set(window, 'failSourceRefresh', false))
  await retry.click()
  await expect(page.locator('.source-list')).toHaveAttribute('aria-busy', 'false')
  await expect(retry).toHaveCount(0)
  await expect(stale).toHaveCount(0)
  await expect(title).toHaveText('Local catalog')
})
