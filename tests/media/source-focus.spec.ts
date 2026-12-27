import { expect, test, type Locator } from '@playwright/test'
import { prepareCatalog } from './app-catalog'

test.use({ hasTouch: true })

async function expectReachable(link: Locator) {
  await expect(link).toBeFocused()
  await expect.poll(() => link.evaluate(element => {
    const box = element.getBoundingClientRect()
    const x = box.left + box.width / 2
    return [box.top + 1, box.bottom - 1].every(y => element.contains(document.elementFromPoint(x, y)))
  })).toBe(true)
}

for (const [width, height] of [[390, 844], [844, 390], [1440, 900]]) {
  test(`subscription titles stay clear of the toolbar on Tab and Back at ${width}×${height}`, async ({ page }) => {
    const catalog = await prepareCatalog(page)
    await page.setViewportSize({ width, height })
    await page.goto('/')
    const links = page.locator('.source-grid a')
    await expect(links).toHaveText(catalog.titles.slice(0, 6))
    await links.nth(3).focus()
    await page.keyboard.press('Tab')
    await expectReachable(links.nth(4))
    await page.keyboard.press('Tab')
    await expectReachable(links.nth(5))
    const top = await page.evaluate(() => scrollY)

    await page.keyboard.press('Enter')
    await expect(page.locator('.source-heading h2')).toHaveText(catalog.titles[5])
    await page.locator('.site-header .icon-button').first().tap()
    await expectReachable(links.nth(5))
    expect(Math.abs(await page.evaluate(() => scrollY) - top)).toBeLessThanOrEqual(1)

    await page.keyboard.press('Shift+Tab')
    await expectReachable(links.nth(4))
    expect(catalog.outside).toEqual([])
  })
}

test('an offline notice does not cover the focused subscription', async ({ page, context }) => {
  const catalog = await prepareCatalog(page)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  const links = page.locator('.source-grid a')
  await expect(links).toHaveText(catalog.titles.slice(0, 6))
  await context.setOffline(true)
  await expect(page.locator('.network-status')).toBeVisible()
  await links.nth(3).focus()
  await page.keyboard.press('Tab')
  await page.keyboard.press('Tab')
  await expectReachable(links.nth(5))
  expect(catalog.outside).toEqual([])
})
