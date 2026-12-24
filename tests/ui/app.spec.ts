import { test, expect } from '@playwright/test'

test('opens native links and fails closed without test configuration', async ({ page }) => {
  await page.addInitScript(() => { localStorage.setItem('otakuroom-language', 'en') })
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Your next story awaits.' })).toBeVisible()
  await page.getByLabel('OtakuRoom share link').fill('https://evil.test/album/view/a')
  await page.getByRole('button', { name: 'Open link' }).click()
  await expect(page.getByRole('alert')).toBeVisible()
  await page.getByLabel('OtakuRoom share link').fill('https://go.otakuroom.net/source/view/test?_invitation=sample')
  await page.getByRole('button', { name: 'Open link' }).click()
  await expect(page).toHaveURL(/source\/view\/test$/)
  await expect(page.getByText('This publication could not be loaded.')).toBeVisible()
  await expect(page.getByRole('link', { name: 'Open in OtakuRoom' })).toHaveAttribute('href', 'https://go.otakuroom.net/source/view/test')
  await page.reload()
  await expect(page.getByText('This publication could not be loaded.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Save to favorites' })).toHaveCount(0)
})

test('the four languages select and persist without horizontal scrolling', async ({ page }) => {
  await page.addInitScript(() => { localStorage.setItem('otakuroom-language', 'en') })
  await page.goto('/')
  for (const [locale, lang] of [['cn','zh-Hans'],['tw','zh-Hant'],['ja','ja'],['en','en']]) {
    await page.locator('select').selectOption(locale)
    await expect(page.locator('html')).toHaveAttribute('lang', lang)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(await page.evaluate(() => window.innerWidth))
  }
})

test('unconfigured account cannot create a wallet or put sign-in ID into navigation', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('otakuroom-language', 'en'))
  await page.goto('/')
  await page.getByRole('button', { name: 'Account', exact: true }).click()
  await expect(page.getByText('Account service unavailable. No new account was created.')).toBeVisible()
  await expect(page.getByText('0 Coins')).toHaveCount(0)
  expect(await page.evaluate(() => localStorage.getItem('otakuroom-account-v1'))).toBeNull()
  await page.getByRole('button', { name: 'Sign in with an existing ID' }).click()
  const field = page.getByLabel('Sign-in ID')
  await expect(field).toHaveAttribute('type', 'password')
  await field.fill('invalid')
  await expect(page.getByRole('button', { name: 'Sign in',exact: true })).toBeDisabled()
  await page.getByRole('button', { name: 'Cancel' }).click()
  await expect(field).toHaveCount(0)
  expect(page.url()).not.toContain('invalid')
})


test('deployment preview CSP blocks inline JavaScript and dynamic evaluation', async ({page})=>{
  const response=await page.goto('/')
  const header=response?.headers()['content-security-policy']??''
  expect(header).toContain("script-src 'self'")
  expect(header).toContain("frame-ancestors 'none'")
  expect(header).not.toContain("'unsafe-eval'")
  // DevTools evaluate itself can bypass CSP. Run the eval probe as a regular
  // same-origin script, under the browser page's actual HTTP policy.
  await page.route('**/__fixture_csp_probe.js',route=>route.fulfill({
    contentType:'application/javascript',
    body:`try { new Function('return 1')(); document.documentElement.dataset.evalBlocked='no' }
      catch { document.documentElement.dataset.evalBlocked='yes' }`,
  }))
  await page.evaluate(()=>{
    const inline=document.createElement('script')
    inline.textContent='document.documentElement.dataset.executableProbe="yes"'
    document.head.append(inline)
    const external=document.createElement('script')
    external.src='/__fixture_csp_probe.js'
    document.head.append(external)
  })
  await expect(page.locator('html')).toHaveAttribute('data-eval-blocked','yes')
  expect(await page.locator('html').getAttribute('data-executable-probe')).toBeNull()
})
