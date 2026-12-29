import { expect, test } from '@playwright/test'
import { prepareCatalog } from './app-catalog'

test('the normal shell has no assistant entry without a verified chat capability', async ({ page }) => {
  const catalog = await prepareCatalog(page, { locale: 'en' })
  await page.goto(catalog.home)
  await expect(page.locator('.source-grid a').first()).toBeVisible()
  await expect(page.getByRole('button', { name: 'Blake' })).toHaveCount(0)
  await page.getByRole('link', { name: 'Settings' }).click()
  await expect(page).toHaveURL('/settings')
  await expect(page.getByRole('button', { name: 'Blake' })).toHaveCount(0)
  expect(catalog.outside).toEqual([])
})

test('an explicitly supplied synthetic capability opens a non-route modal and retires on invalidation', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const catalog = await prepareCatalog(page, { locale: 'en' })
  await page.route('**/src/main.ts*', route => route.fulfill({
    contentType: 'text/javascript',
    body: "import '/tests/media/chat-shell-harness.ts'",
  }))
  await page.goto(catalog.home)
  const entry = page.getByRole('button', { name: 'Blake' })
  await expect(entry).toBeVisible()
  const position = await page.evaluate(() => history.state.position)
  await entry.click()
  const dialog = page.getByRole('dialog', { name: 'AI Chat' })
  const input = dialog.getByRole('textbox', { name: 'Message' })
  await expect(dialog).toBeVisible()
  await expect(page).toHaveURL(catalog.home)
  expect(await page.evaluate(() => history.state.position)).toBe(position)
  expect(await page.evaluate(() => Reflect.get(window, 'chatShellFixture').calls())).toBe(0)
  await input.fill('synthetic question')
  await dialog.getByRole('button', { name: 'Send' }).click()
  await expect(dialog.getByText('First frame', { exact: true })).toBeVisible()
  await expect(dialog.getByRole('button', { name: 'Stop' })).toBeVisible()
  await page.evaluate(() => Reflect.get(window, 'chatShellFixture').finish())
  await expect(dialog.getByText('First frame and complete', { exact: true })).toBeVisible()
  await dialog.getByRole('button', { name: 'Close' }).click()
  await expect(dialog).toHaveCount(0)
  await expect(entry).toBeFocused()
  await entry.click()
  await expect(dialog.getByText('First frame and complete', { exact: true })).toBeVisible()
  await input.fill('second synthetic question')
  await dialog.getByRole('button', { name: 'Send' }).click()
  await expect(dialog.getByRole('button', { name: 'Stop' })).toBeVisible()
  await page.evaluate(() => Reflect.get(window, 'chatShellFixture').disable())
  await expect(dialog).toHaveCount(0)
  await expect(entry).toHaveCount(0)
  expect(await page.evaluate(() => Reflect.get(window, 'chatShellFixture').calls())).toBe(2)
  expect(await page.evaluate(() => Reflect.get(window, 'chatShellFixture').cancelled())).toBe(1)
  await expect(page).toHaveURL(catalog.home)
  expect(await page.evaluate(() => history.state.position)).toBe(position)
  expect(await page.evaluate(() => Number(localStorage.getItem('test-purchases')))).toBe(0)
  expect(catalog.outside).toEqual([])
})

test('an explicit click can reopen the assistant after a lazy panel loader failure', async ({ page }) => {
  const catalog = await prepareCatalog(page, { locale: 'en' })
  await page.route('**/src/main.ts*', route => route.fulfill({
    contentType: 'text/javascript',
    body: "import '/tests/media/chat-shell-harness.ts'",
  }))
  // Fail the real Shell's loader once at the test-only module seam, without
  // poisoning the browser's module cache with a failed resource fetch.
  await page.route('**/src/app/Shell.vue*', async route => {
    const response = await route.fetch()
    const original = await response.text()
    const loader = /import\(["']\/src\/chat\/ChatDialog\.vue(?:\?[^"']*)?["']\)/.exec(original)
    if (!loader) return route.fulfill({ response })
    const failing = "(window.chatLazyAttempts=(window.chatLazyAttempts??0)+1, "
      + "window.chatLazyAttempts===1?Promise.reject(new Error('synthetic lazy failure')):" + loader[0] + ")"
    await route.fulfill({ response, body: original.replace(loader[0], failing) })
  })
  await page.goto(catalog.home)
  const entry = page.getByRole('button', { name: 'Blake' })
  const dialog = page.getByRole('dialog', { name: 'AI Chat' })
  await expect(entry).toBeVisible()
  await entry.click()
  await expect.poll(() => page.evaluate(() => Reflect.get(window, 'chatLazyAttempts'))).toBe(1)
  await expect(dialog).toHaveCount(0)
  await entry.click()
  await expect(dialog).toBeVisible()
  expect(await page.evaluate(() => Reflect.get(window, 'chatLazyAttempts'))).toBe(2)
  expect(await page.evaluate(() => Reflect.get(window, 'chatShellFixture').calls())).toBe(0)
  await expect(page).toHaveURL(catalog.home)
  expect(catalog.outside).toEqual([])
})
