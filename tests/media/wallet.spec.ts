import { expect, test, type Page } from '@playwright/test'
import { confirmScene, fixtureModule, purchases, scenePath, sourceName } from './reader-actions'

const reads = (page: Page) => page.evaluate(() => Number(localStorage.getItem('wallet-reads') ?? 0))
const wallet = (page: Page) => page.locator('.account-wallet')
const notices = (page: Page) => wallet(page).locator('.receipts')
const account = '/account?source=' + sourceName
const unknown = /Unconfirmed purchases in this browser \(1\)/
const granted = /Authorized items with display unconfirmed \(1\)/

test.beforeEach(async ({ context, baseURL }) => {
  const local = new URL(baseURL!).origin
  await context.route('**/*', route => new URL(route.request().url()).origin === local ? route.fallback() : route.abort())
  await context.addInitScript(() => localStorage.setItem('otakuroom-language', 'en'))
  await context.route('**/src/app/runtime.ts*', route => route.fulfill({
    contentType: 'text/javascript',
    body: fixtureModule
      .replace("if(method==='user_detail')", `if(method==='user_detail'){
        count('wallet-reads')
        if(localStorage.getItem('bad-balance')) return response({userDetailResponse:{coinInfo:{coin:-1}}})
      }
      if(method==='user_detail')`)
      .replace('coinInfo:{coin:8}', "coinInfo:{coin:localStorage.getItem('bad-receipt')?NaN:8}")
      .replace('return {layout:', "if(intent==='scene') throw Error('No frame yet'); return {layout:"),
  }))
})

test('wallet keeps a lost purchase visible through balance failure, refresh and reload', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(scenePath('two'))
  await confirmScene(page, 0)
  const blocked = page.getByText('The previous purchase could not be confirmed. It will not be repeated automatically.')
  await expect(blocked).toBeVisible()
  await page.locator('.reader-balance').click()
  await expect(page).toHaveURL(account)
  await expect(notices(page)).toHaveText(unknown)
  const rules = wallet(page).getByRole('button', { name: /Coin Rules/ })
  const refresh = wallet(page).getByRole('button', { name: 'Refresh balance' })
  await rules.press('Enter')
  await expect(rules).toHaveAttribute('aria-expanded', 'true')
  await expect(wallet(page)).toContainText('Prices aren’t available in advance')
  await expect(wallet(page)).toContainText('Reload content')
  await rules.press('Space')
  await expect(rules).toHaveAttribute('aria-expanded', 'false')
  expect(await reads(page)).toBe(1)
  await page.evaluate(() => localStorage.setItem('bad-balance', '1'))
  await refresh.press('Enter')
  await expect(wallet(page)).toContainText('Couldn’t refresh the balance.')
  await expect(notices(page)).toHaveText(unknown)
  await expect(refresh).toBeFocused()
  await page.evaluate(() => localStorage.removeItem('bad-balance'))
  await page.keyboard.press('Enter')
  await expect(wallet(page).locator('strong')).toHaveText('7 coins')
  await expect(notices(page)).toHaveText(unknown)
  // A real reload preserves the current history entry in Firefox.
  await Promise.all([page.waitForEvent('load'), page.evaluate(() => location.reload())])
  await expect(notices(page)).toHaveText(unknown)
  await page.goBack()
  await expect(blocked).toBeVisible()
  expect(await purchases(page)).toBe(1)
})

test('the other wallet clears display status only after a visible frame on the original grant', async ({ page, context }) => {
  await page.goto(scenePath())
  await confirmScene(page, 0)
  const retry = page.getByRole('button', { name: 'Reload content' })
  await expect(retry).toBeVisible()
  const other = await context.newPage()
  await other.goto(account)
  await expect(notices(other)).toHaveText(granted)
  await expect(notices(other)).not.toHaveText(unknown)
  const before = await reads(other)
  await retry.click()
  await expect(page.locator('.reader-action img')).toBeInViewport()
  await expect(notices(other)).toHaveCount(0)
  expect(await reads(other)).toBe(before)
  expect(await purchases(other)).toBe(1)
})

test('a malformed purchase receipt remains pending only for the current account and source', async ({ page }) => {
  await page.goto(scenePath())
  await page.evaluate(() => localStorage.setItem('bad-receipt', '1'))
  await confirmScene(page, 0)
  await expect(page.getByText(/previous purchase could not be confirmed/)).toBeVisible()
  await page.locator('.reader-balance').click()
  await expect(notices(page)).toHaveText(unknown)
  for (const path of [account + '&source=' + sourceName, '/account?source=', '/account?source=not-a-name']) {
    await page.goto(path)
    await expect(wallet(page).locator('strong')).toHaveText('9 coins')
    await expect(notices(page)).toHaveCount(0)
  }
  await page.goto('/account')
  await expect(notices(page)).toHaveText(unknown)
  await page.getByRole('link', { name: 'Switch User' }).click()
  const input = page.locator('#private-sign-in-id')
  await input.fill('B'.repeat(32))
  await input.press('Enter')
  await expect(page.getByText('test-second-user', { exact: true })).toBeVisible()
  await page.goto('/account')
  await expect(page.locator('.profile')).toContainText('test-second-user')
  await expect(wallet(page).locator('strong')).toHaveText('9 coins')
  await expect(notices(page)).toHaveCount(0)
  expect(await purchases(page)).toBe(1)
})

test('an unreadable local record offers local retry without a balance request or sign-out', async ({ page }) => {
  await page.goto(account)
  await expect(wallet(page).locator('strong')).toHaveText('9 coins')
  await page.evaluate(async () => {
    const { accountStorage } = await import('/src/account/storage.ts' as string)
    await accountStorage.setItem('otakuroom-pending-purchases-v1', '["bad marker"]')
  })
  await page.reload()
  await expect(wallet(page)).toContainText('Can’t read the purchase status in this browser')
  await expect(notices(page)).toHaveCount(0)
  const before = await reads(page)
  await page.evaluate(async source => {
    const { accountStorage } = await import('/src/account/storage.ts' as string)
    const entry = JSON.stringify(['test-user', source, 'marker-scene', 'marker-cid', 'scene'])
    await accountStorage.setItem('otakuroom-pending-purchases-v1', JSON.stringify([entry, entry]))
  }, sourceName)
  await wallet(page).getByRole('button', { name: 'Retry' }).click()
  await expect(notices(page)).toHaveText(unknown)
  await expect(wallet(page)).not.toContainText(/marker-scene|marker-cid|k51qzi/)
  expect(await reads(page)).toBe(before)
  expect(await purchases(page)).toBe(0)
})
for (const leave of ['reload', 'close'] as const) test('the wallet explains lost tab access after ' + leave, async ({ page, context }) => {
  await page.goto(scenePath())
  await confirmScene(page, 0)
  await expect(page.getByRole('button', { name: 'Reload content' })).toBeVisible()
  const other = await context.newPage()
  await other.goto(account)
  await expect(notices(other)).toHaveText(granted)
  if (leave === 'close') await page.close()
  else await page.reload()
  await other.reload()
  await expect(notices(other)).toContainText('Access can’t be restored')
  await expect(wallet(other).getByRole('button', { name: 'Reload content' })).toHaveCount(0)
  await other.goto(scenePath())
  await expect(other.getByText(/Access was granted in a different session/)).toBeVisible()
  await expect(other.getByRole('button', { name: /Read using coins|Reload content/ })).toHaveCount(0)
  expect(await purchases(other)).toBe(1)
})
