import { expect, test } from '@playwright/test'
import { catalogModule, serveCatalog } from './catalog-fixture'

test('clearing an empty album search keeps keyboard focus in the search field', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await serveCatalog(page, await catalogModule([{ name: 'Local catalog', albums: ['Northern coast', 'Forest path'] }]))
  await page.goto('/search')

  const search = page.getByRole('searchbox', { name: 'Search albums' })
  const cards = page.locator('.album-grid .gallery-link')
  await expect(cards).toHaveCount(2)
  await search.fill('Unmatched title')
  await search.press('Enter')
  await expect(page.getByText('No matching results.')).toBeVisible()

  const clear = page.locator('.empty-state').getByRole('button', { name: 'Clear filters' })
  await search.focus()
  for (let i = 0; i < 12; i++) {
    await page.keyboard.press('Tab')
    if (await clear.evaluate(el => el === document.activeElement)) break
  }
  await expect(clear).toBeFocused()
  expect(await clear.evaluate(el => el.matches(':focus-visible'))).toBe(true)
  await page.keyboard.press('Enter')

  await expect(search).toHaveValue('')
  await expect(cards).toHaveCount(2)
  await expect(clear).toHaveCount(0)
  await expect(search).toBeFocused()
  await expect(page).toHaveURL('/search')
})
