import { expect, test } from '@playwright/test'

test('already open tabs share saved device appearance and language without reload', async ({ page, context, isMobile }) => {
  await context.addInitScript(() => {
    Object.defineProperty(navigator, 'languages', { value: ['en-US'] })
    Object.defineProperty(navigator, 'language', { value: 'en-US' })
  })
  await context.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1'
    ? route.continue() : route.abort('blockedbyclient'))
  const other = await context.newPage()
  await page.goto('/settings')
  await other.goto('/settings')
  const appearance = (tab: typeof page) => tab.getByRole('combobox', { name: 'Appearance', exact: true })
  const language = (tab: typeof page) => tab.locator('.language select')
  await expect(appearance(page)).toHaveValue('system')
  await expect(appearance(other)).toHaveValue('system')

  await appearance(page).selectOption('dark')
  await expect(appearance(other)).toHaveValue('dark')
  await expect(other.locator('html')).toHaveAttribute('data-theme', 'dark')
  if (!isMobile) {
    await page.locator('.rail-toggle').click()
    await expect(other.locator('html')).toHaveAttribute('data-rail', 'collapsed')
    await other.locator('.rail-toggle').click()
    await expect(page.locator('html')).toHaveAttribute('data-rail', 'expanded')
  }
  await appearance(other).selectOption('light')
  await expect(appearance(page)).toHaveValue('light')
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
  await language(other).selectOption('ja')
  await expect(language(page)).toHaveValue('ja')
  await expect(page.locator('html')).toHaveAttribute('lang', 'ja')
  await expect(other.locator('html')).toHaveAttribute('lang', 'ja')
  await other.close()
})
