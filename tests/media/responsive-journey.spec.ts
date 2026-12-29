import { expect, test } from '@playwright/test'
import { prepareCatalog } from './app-catalog'

test.use({ hasTouch: true, viewport: { width: 568, height: 320 } })

test('short landscape keeps signed-in actions separate from workshop tabs after rotation', async ({ page }) => {
  const catalog = await prepareCatalog(page, { locale: 'en' })
  await page.goto('/')
  await expect(page.locator('.source-grid a')).toHaveText(catalog.titles.slice(0, 6))
  await expect(page.getByRole('link', { name: 'Gift', exact: true })).toBeVisible()

  // A signed-in header also reserves space for Gift. The language picker must
  // never intercept a tap intended for History, even at the shortest widths.
  for (const width of [480, 568]) {
    await page.setViewportSize({ width, height: 320 })
    const targets = page.locator('.workshop-tabs .tab, .account-enter, .language select, .gift-enter')
    const covered = await targets.evaluateAll(items => items.filter(item => {
      const r = item.getBoundingClientRect()
      return r.width < 44 || r.height < 44 || !item.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))
    }).map(item => item.getAttribute('aria-label') || item.textContent))
    expect(covered, width + 'px landscape').toEqual([])
  }
  await page.getByRole('link', { name: 'History', exact: true }).tap()
  await expect(page).toHaveURL('/history')
  await page.setViewportSize({ width: 320, height: 568 })
  await page.getByRole('button', { name: 'Account', exact: true }).tap()
  await expect(page).toHaveURL('/account')
  const gift = page.getByRole('main').getByRole('link', { name: 'Gift', exact: true })
  await gift.tap()
  await expect(page.getByRole('button', { name: 'View ad' })).toBeVisible()
  await page.goBack()
  await expect(gift).toBeFocused()
  await expect(gift).toBeInViewport()
  expect(await page.evaluate(() => Number(localStorage.getItem('test-purchases')))).toBe(0)
  expect(catalog.outside).toEqual([])
})

test('gift in short landscape shows publisher, destination and limits before dismissal', async ({ page }) => {
  const catalog = await prepareCatalog(page, { locale: 'en' })
  await page.goto('/gifts?source=' + catalog.sourceName)
  const open = page.getByRole('button', { name: 'View ad' })
  await open.tap()
  const dialog = page.getByRole('dialog')
  await expect(dialog.locator('.gift-ad .tag')).toHaveText('Advertisement')
  await expect(dialog.locator('.gift-ad bdi').last()).toHaveText('studio.example.org')
  await expect(dialog.getByRole('status')).toContainText('Viewing it won’t earn you a gift.')
  const cancel = dialog.getByRole('button', { name: 'Cancel' })
  await expect(cancel).toBeFocused()
  for (const item of [dialog.locator('.gift-ad'), dialog.getByRole('status'), cancel]) {
    await expect(item).toBeInViewport({ ratio: 1, timeout: 2000 })
  }
  await cancel.tap()
  await expect(open).toBeFocused()
  expect(await page.evaluate(() => Number(localStorage.getItem('test-purchases')))).toBe(0)
  expect(catalog.outside).toEqual([])
})

test('a tap on a scrolled preview restores the same album after a rotation', async ({ page }) => {
  const catalog = await prepareCatalog(page)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/explore')
  const source = page.locator('.source-list .details').first()
  await source.tap()
  const last = page.locator('.preview-strip a').nth(7)
  await last.scrollIntoViewIfNeeded()
  const path = await last.getAttribute('href')
  await last.tap()
  await expect(page).toHaveURL(path!)
  await expect(page.locator('.album-info')).toBeVisible()
  await page.setViewportSize({ width: 844, height: 390 })
  await page.goBack()
  await expect(last).toBeFocused({ timeout: 3000 })
  await expect(last).toBeInViewport({ ratio: 0.75 })
  await page.getByRole('dialog').getByRole('button', { name: '关闭', exact: true }).tap()
  await expect(source).toBeFocused()
  expect(catalog.outside).toEqual([])
})
