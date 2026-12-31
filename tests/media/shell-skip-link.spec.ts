import { expect, test } from '@playwright/test'
import { prepareCatalog } from './app-catalog'

for (const [width, height] of [[390, 844], [1440, 900]]) {
  test(`Tab and Enter skip application navigation into the page at ${width}×${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    const catalog = await prepareCatalog(page)
    await page.goto(catalog.home)
    await expect(page.locator('.source-grid a')).toHaveText(catalog.titles.slice(0, 6))

    const skip = page.getByRole('link', { name: '跳到正文', exact: true })
    await expect(skip).toHaveAttribute('href', '#main')
    await expect(skip).not.toBeInViewport()
    await page.keyboard.press('Tab')
    await expect(skip).toBeFocused()
    await expect(skip).toBeInViewport()
    await page.keyboard.press('Enter')
    await expect(page.getByRole('main')).toBeFocused()
    await page.keyboard.press('Tab')
    await expect(page.locator('#main :focus')).toHaveCount(1)

    await expect(page).toHaveURL(catalog.home)
    expect(await page.evaluate(() => Number(localStorage.getItem('test-purchases')))).toBe(0)
    expect(catalog.outside).toEqual([])
  })
}
