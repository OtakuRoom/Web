import { expect, test } from '@playwright/test'
import { catalogModule, serveCatalog, sourcePath } from './catalog-fixture'

test('an unnamed recommended source keeps the same visible identity through navigation', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await serveCatalog(page, await catalogModule([{ name: '', albums: ['Local album'] }]))
  await page.goto('/explore')

  const address = sourcePath.slice('/source/view/'.length)
  const row = page.locator('.source-list .details')
  await expect(row).toHaveCount(1)
  await expect(row.locator('strong')).toHaveText(address)
  await row.press('Enter')

  const detail = page.locator('.source-preview')
  await expect(detail.locator('.source-heading h2')).toHaveText(address)
  await detail.locator('[data-place="open-preview"]').press('Enter')
  await expect(page).toHaveURL(sourcePath)
  await expect(page.locator('.source-heading h2')).toHaveText(address)
})
