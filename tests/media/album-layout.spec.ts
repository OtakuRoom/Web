import { expect, test } from '@playwright/test'
import { prepareCatalog } from './app-catalog'

test.use({ hasTouch: true })

test('view options resize cards in place and share the existing cover settings', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const catalog = await prepareCatalog(page)
  await page.goto('/categories/all')
  const view = page.getByRole('button', { name: '视图', exact: true })
  const options = page.getByRole('dialog', { name: '视图选项' })
  const size = options.getByRole('slider', { name: '相册格大小' })
  const columns = () => page.locator('.album-grid').evaluate(el => getComputedStyle(el).gridTemplateColumns.split(' ').length)
  const albums = () => page.locator('.album-grid a').evaluateAll(links => links.map(link => link.getAttribute('href')))
  const shelf = page.locator('[data-shelf=popular]')
  await expect(page.locator('.search-view')).toHaveAttribute('data-loading', 'false')
  await expect(shelf.locator('img').first()).toBeVisible()
  const order = await albums()
  expect(await columns()).toBe(3)
  await page.evaluate(() => scrollTo(0, 16))
  const before = await page.evaluate(() => scrollY)
  const box = (await view.boundingBox())!
  await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height - 10)
  await expect(size).toHaveValue('0.4')
  await size.press('End')
  await expect.poll(columns).toBe(2)
  await expect(options.getByRole('slider', { name: '毛玻璃强度' })).toBeDisabled()
  await options.getByRole('switch', { name: '封面毛玻璃' }).tap()
  await options.getByRole('slider', { name: '毛玻璃强度' }).press('End')
  await expect(shelf.locator('img').first()).toHaveCSS('filter', 'blur(20px)')
  await page.keyboard.press('Escape')
  await expect(view).toBeFocused()
  expect(await page.evaluate(() => scrollY)).toBe(before)
  await expect(page).toHaveURL('/categories/all')
  expect(await albums()).toEqual(order)
  await page.reload()
  await expect.poll(columns).toBe(2)
  await page.goto('/settings')
  await expect(page.getByRole('switch', { name: '封面毛玻璃' })).toBeChecked()
  await expect(page.getByRole('slider', { name: '毛玻璃强度' })).toHaveValue('20')
  expect(catalog.outside).toEqual([])
})

test('resizing a scrolled shelf keeps its leading cover, including when storage is unavailable', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  const catalog = await prepareCatalog(page, { fixed: 'single' })
  await page.addInitScript(() => {
    const set = Storage.prototype.setItem
    Storage.prototype.setItem = function (key, value) {
      if (key === 'otakuroom-album-grid-ratio') throw new DOMException('Denied', 'SecurityError')
      set.call(this, key, value)
    }
  })
  await page.goto(catalog.home)
  const row = page.locator('[data-shelf=popular]')
  const fourth = row.locator('li').nth(3)
  await expect(fourth).toBeVisible()
  await row.evaluate(el => el.scrollTo({ left: el.children[3].getBoundingClientRect().left -
    el.firstElementChild!.getBoundingClientRect().left, behavior: 'instant' }))
  const left = () => fourth.evaluate(el => el.getBoundingClientRect().left)
  const start = await left()
  const trigger = page.getByRole('button', { name: '视图', exact: true })
  await trigger.press('Enter')
  const size = page.getByRole('slider', { name: '相册格大小' })
  for (const key of ['End', 'Home']) {
    await size.press(key)
    await expect(size).toHaveValue(key === 'End' ? '1' : '0')
    await expect.poll(async () => Math.abs(await left() - start)).toBeLessThan(2)
  }
  await expect(page.getByRole('dialog').getByRole('status')).toContainText('无法保存相册格大小')
  await page.keyboard.press('Escape')
  await expect(trigger).toBeFocused()
  expect(catalog.outside).toEqual([])
})
