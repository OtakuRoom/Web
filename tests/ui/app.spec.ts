import { test, expect } from '@playwright/test'
import manifest from '../../package.json' with { type: 'json' }

test('a failed entry script leaves a keyboard reload link on the same deep link', async ({page}) => {
  const deepLink = '/album/view/test/scene/one?source=example'
  let settings = 0
  page.on('request', request => { if (request.url().endsWith('/config.json')) settings++ })
  await page.route('**/assets/index-*.js', route => route.abort('connectionreset'), {times:1})
  await page.goto(deepLink)
  const reload = page.getByRole('link',{name:'Reload'})
  await expect(reload).toBeVisible({timeout:7500})
  expect(settings).toBe(0)
  await reload.focus()
  await page.keyboard.press('Enter')
  await expect(page.locator('.site-header')).toBeVisible()
  expect(new URL(page.url()).pathname + new URL(page.url()).search).toBe(deepLink)
  expect(settings).toBe(1)
})

for (const missing of [['any'], ['timeout'], ['any','timeout']]) {
  test(`starts through the explicit config with missing AbortSignal APIs: ${missing.join(',')}`, async ({page}) => {
    const requests: string[] = []
    await page.addInitScript(names => {
      for (const name of names) Object.defineProperty(AbortSignal,name,{value:undefined,configurable:true})
    },missing)
    await page.route('**/*', route => {
      const url=new URL(route.request().url())
      return url.hostname === '127.0.0.1' ? route.continue() : route.abort('blockedbyclient')
    })
    await page.route('**/config.json', route => {
      requests.push(route.request().url())
      return route.fulfill({json:{}})
    })
    await page.goto('/')
    await expect(page.locator('.site-header')).toBeVisible()
    await expect(page.locator('.site-config-error')).toHaveCount(0)
    expect(requests).toHaveLength(1)
    // The application must not patch browser globals to get through startup.
    expect(await page.evaluate(names=>names.every(name=>typeof (AbortSignal as unknown as Record<string,unknown>)[name]==='undefined'),missing)).toBe(true)
  })
}

test('temporary configuration errors retry once and respect Retry-After', async ({page}) => {
  let attempts = 0
  await page.route('**/config.json', route => {
    attempts++
    if (attempts === 1) return route.fulfill({status:503,headers:{'retry-after':'60'},body:'Unavailable'})
    if (attempts === 2) return route.fulfill({status:503,body:'Unavailable'})
    return route.continue()
  })
  await page.goto('/')
  await expect(page.locator('.site-config-error')).toBeVisible()
  await page.waitForTimeout(950)
  expect(attempts).toBe(1)
  await expect(page.locator('.site-header')).toHaveCount(0)
  const retry = await page.locator('.site-config-error button').boundingBox()
  expect(retry).not.toBeNull()
  await page.mouse.dblclick(retry!.x + retry!.width/2, retry!.y + retry!.height/2)
  await expect(page.locator('.site-header')).toBeVisible()
  expect(attempts).toBe(3)
})

test('reconnecting resumes only a failed offline startup, once', async ({page,context}) => {
  let attempts = 0
  await page.route('**/config.json', async route => {
    if (++attempts !== 1) return route.continue()
    await context.setOffline(true)
    return route.abort('internetdisconnected')
  })
  await page.goto('/')
  await expect(page.getByRole('alert')).toContainText('offline')
  await expect(page.locator('.site-header')).toHaveCount(0)
  expect(attempts).toBe(1)
  await context.setOffline(false)
  await expect(page.locator('.site-header')).toBeVisible()
  await page.evaluate(() => dispatchEvent(new Event('online')))
  expect(attempts).toBe(2)
})

test('opens native links and fails closed without test configuration', async ({ page }) => {
  await page.addInitScript(() => { localStorage.setItem('otakuroom-language', 'en') })
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Workshop' })).toBeVisible()
  await page.getByRole('button', {name:'OtakuRoom share link'}).click()
  const input = page.getByRole('textbox', {name:'OtakuRoom share link'})
  await input.fill('https://evil.test/album/view/a')
  await page.getByRole('button', { name: 'Open link' }).click()
  await expect(page.getByRole('alert')).toBeVisible()
  const name = 'k51qzi5uqu5diwt9jtoj58nc0scd99g9jo8qruewwx8xyiybpqmdgv4horfgm6'
  await input.fill('https://go.otakuroom.net/source/view/' + name + '?_invitation=sample')
  await page.getByRole('button', { name: 'Open link' }).click()
  await expect(page).toHaveURL('/source/view/' + name)
  await expect(page.getByText('This publication could not be loaded.')).toBeVisible()
  await expect(page.getByRole('link', { name: 'Open in OtakuRoom' })).toHaveAttribute('href', 'https://go.otakuroom.net/source/view/' + name)
  await page.reload()
  await expect(page.getByText('This publication could not be loaded.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Add to watchlist' })).toHaveCount(0)
})

test('the four languages select and persist without horizontal scrolling', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'languages', { value: ['en-US'] })
    Object.defineProperty(navigator, 'language', { value: 'en-US' })
  })
  await page.goto('/')
  const selector = page.locator('select').filter({ has: page.locator('option[value="cn"]') })
  for (const [locale, lang] of [['cn','zh-Hans'],['tw','zh-Hant'],['ja','ja'],['en','en']]) {
    await selector.selectOption(locale)
    await expect(page.locator('html')).toHaveAttribute('lang', lang)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(await page.evaluate(() => window.innerWidth))
  }
  await selector.selectOption('tw')
  await expect(page.locator('html')).toHaveAttribute('lang', 'zh-Hant')
  await page.reload()
  await expect(selector).toHaveValue('tw')
  await expect(page.locator('html')).toHaveAttribute('lang', 'zh-Hant')
})

test('shows a localized language save failure beside either selector without losing the choice', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('otakuroom-language', 'en')
    const setItem = Storage.prototype.setItem
    Storage.prototype.setItem = function (key, value) {
      if (key === 'otakuroom-language' && value !== 'en') throw Error('storage unavailable')
      setItem.call(this, key, value)
    }
  })
  await page.route('**/*', route => {
    return new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort('blockedbyclient')
  })
  for (const [path, locale, tag, message] of [
    ['/settings', 'cn', 'zh-Hans', '无法保存语言，刷新后可能恢复原设置。'],
    ['/', 'ja', 'ja', '言語を保存できません。再読み込みすると元の設定に戻る場合があります。'],
  ]) {
    await page.goto(path)
    const selector = page.locator('.language select')
    const notice = page.getByRole('status').filter({ hasText: message })
    await expect(selector).toHaveValue('en')
    await expect(page.getByText('Language could not be saved and may reset on reload.', { exact: true })).toHaveCount(0)
    await selector.selectOption(locale)
    await expect(notice).toBeVisible()
    await expect(selector).toHaveValue(locale)
    await expect(page.locator('html')).toHaveAttribute('lang', tag)
    expect(await page.evaluate(() => localStorage.getItem('otakuroom-language'))).toBe('en')
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(await page.evaluate(() => window.innerWidth))
    await selector.selectOption('en')
    await expect(page.getByText('Language could not be saved and may reset on reload.', { exact: true })).toHaveCount(0)
    await expect(notice).toHaveCount(0)
    await expect(page.locator('html')).toHaveAttribute('lang', 'en')
  }
})

test('reports appearance and desktop navigation save failures independently and clears each after recovery', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('otakuroom-language', 'en')
    const blocked = new Set(['otakuroom-theme', 'otakuroom-navigation'])
    const setItem = Storage.prototype.setItem
    window.addEventListener('allow-device-preference-save', event => {
      blocked.delete((event as CustomEvent<string>).detail)
    })
    Storage.prototype.setItem = function (key, value) {
      if (this === localStorage && blocked.has(key)) throw Error('storage unavailable')
      setItem.call(this, key, value)
    }
  })
  await page.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1'
    ? route.continue() : route.abort('blockedbyclient'))
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('/settings')
  const theme = page.getByRole('combobox', { name: 'Appearance', exact: true })
  const rail = page.locator('.rail-toggle')
  const themeNotice = page.getByText('Appearance settings could not be saved and may reset on reload.', { exact: true })
  const railNotice = page.getByText('Navigation layout could not be saved and may reset on reload.', { exact: true })
  const html = page.locator('html')
  await expect(theme).toHaveValue('system')
  await expect(rail).toBeVisible()
  await expect(themeNotice).toHaveCount(0)
  await expect(railNotice).toHaveCount(0)

  await theme.selectOption('dark')
  await expect(html).toHaveAttribute('data-theme', 'dark')
  await expect(themeNotice).toBeVisible()
  await expect(themeNotice).toHaveAttribute('role', 'status')
  await expect(railNotice).toHaveCount(0)
  expect(await page.evaluate(() => localStorage.getItem('otakuroom-theme'))).toBeNull()
  await rail.click()
  await expect(html).toHaveAttribute('data-rail', 'collapsed')
  await expect(railNotice).toBeVisible()
  await expect(railNotice).toHaveAttribute('role', 'status')
  await expect(themeNotice).toBeVisible()
  expect(await page.evaluate(() => localStorage.getItem('otakuroom-navigation'))).toBeNull()

  await page.evaluate(() => window.dispatchEvent(new CustomEvent('allow-device-preference-save', { detail: 'otakuroom-theme' })))
  await theme.selectOption('light')
  await expect(themeNotice).toHaveCount(0)
  await expect(railNotice).toBeVisible()
  expect(await page.evaluate(() => localStorage.getItem('otakuroom-theme'))).toBe('light')
  await page.evaluate(() => window.dispatchEvent(new CustomEvent('allow-device-preference-save', { detail: 'otakuroom-navigation' })))
  await rail.click()
  await expect(html).toHaveAttribute('data-rail', 'expanded')
  await expect(railNotice).toHaveCount(0)
  expect(await page.evaluate(() => localStorage.getItem('otakuroom-navigation'))).toBe('expanded')
  await page.reload()
  await expect(theme).toHaveValue('light')
  await expect(html).toHaveAttribute('data-rail', 'expanded')
  await expect(themeNotice).toHaveCount(0)
  await expect(railNotice).toHaveCount(0)
})

test('settings help works locally without an account in all four languages', async ({ page, isMobile }) => {
  await page.goto('/settings')
  const panel = page.locator('main details')
  const summary = panel.locator('summary')
  const language = page.locator('.language select')
  await expect(summary).toContainText('Web ' + manifest.version)
  await expect(panel).toHaveJSProperty('open', false)
  const requests: string[] = []
  page.on('request', request => requests.push(request.url()))
  const storage = () => page.evaluate(() => ({ ...localStorage }))
  for (const width of isMobile ? [320, 390] : [1280]) {
    await page.setViewportSize({ width, height: width === 320 ? 568 : 800 })
    for (const [locale, title, caution, reload] of [
      ['cn', '本地数据与阅读恢复', '请勿重复购买', '重新加载内容'],
      ['tw', '本機資料與閱讀復原', '請勿重複購買', '重新載入內容'],
      ['en', 'Local data and reading recovery', 'don’t buy again', 'Reload content'],
      ['ja', 'ローカルデータと閲覧の再開', '再購入しないでください', '内容を再読込'],
    ]) {
      await language.selectOption(locale)
      await expect(summary).toContainText(title)
      expect((await summary.boundingBox())!.height).toBeGreaterThanOrEqual(44)
      const before = await storage()
      if (isMobile) await summary.tap()
      else await summary.press('Enter')
      await expect(panel.getByText(caution)).toBeVisible()
      await expect(panel.getByText(reload)).toBeVisible()
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
      if (isMobile) await summary.tap()
      else await summary.press('Space')
      await expect(panel).toHaveJSProperty('open', false)
      if (!isMobile) await expect(summary).toBeFocused()
      await expect(page).toHaveURL('/settings')
      expect(await storage()).toEqual(before)
    }
  }
  expect(requests).toEqual([])
})

const languageCases = [
  { languages: ['zh-Hans-HK'], language: 'zh-Hant-HK', lang: 'zh-Hans', locale: 'cn' },
  { languages: ['zh-Hant-CN'], language: 'zh-CN', lang: 'zh-Hant', locale: 'tw' },
  { languages: ['zh-HK'], language: 'en-US', lang: 'zh-Hant', locale: 'tw' },
  { languages: ['zh-MO'], language: 'en-US', lang: 'zh-Hant', locale: 'tw' },
  { languages: ['zh-CN'], language: 'en-US', lang: 'zh-Hans', locale: 'cn' },
  { languages: ['fr-FR', 'ja-JP'], language: 'fr-FR', lang: 'ja', locale: 'ja' },
  { languages: ['en-GB', 'ja-JP'], language: 'en-GB', lang: 'en', locale: 'en' },
  { languages: ['fr-FR', 'de-DE'], language: 'fr-FR', lang: 'en', locale: 'en' },
  { languages: ['not_a_tag', 'ja-JP'], language: 'not_a_tag', lang: 'ja', locale: 'ja' },
  { languages: [], language: 'ja-JP', lang: 'ja', locale: 'ja' },
  { languages: undefined, language: 'zh-TW', lang: 'zh-Hant', locale: 'tw' },
  { languages: [], language: '', lang: 'en', locale: 'en' },
]
for (const [index, languageCase] of languageCases.entries()) {
  test(`browser language preference ${index + 1}: ${languageCase.lang}`, async ({ page }) => {
    await page.addInitScript(({ languages, language }) => {
      Object.defineProperty(navigator, 'languages', { value: languages })
      Object.defineProperty(navigator, 'language', { value: language })
      localStorage.setItem('otakuroom-language', 'unsupported')
    }, languageCase)
    await page.goto('/')
    await expect(page.locator('html')).toHaveAttribute('lang', languageCase.lang)
    await expect(page.locator('select').filter({ has: page.locator('option[value="cn"]') })).toHaveValue(languageCase.locale)
  })
}

test('unconfigured account never creates a wallet or prompts for a private ID, including on retry', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('otakuroom-language', 'en'))
  await page.goto('/')
  await page.getByRole('button', { name: 'Account', exact: true }).click()
  await expect(page.getByText('Can’t access your account. Check your connection and browser storage permissions.')).toBeVisible()
  await expect(page.getByText('0 Coins')).toHaveCount(0)
  expect(await page.evaluate(() => localStorage.getItem('otakuroom-account-v1'))).toBeNull()
  await expect(page).toHaveURL(/\/account$/)
  await expect(page.locator('.account-popover, .recovery-value, .invitation-panel')).toHaveCount(0)
  await expect(page.getByRole('link', { name: 'Sign in with token' })).toHaveCount(0)
  await page.goto('/account/security')
  await expect(page).toHaveURL(/\/account\/security$/)
  await expect(page.getByRole('button', { name: 'Sign in with token' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Retry', exact: true }).click()
  await expect(page.getByText('Can’t access your account. Check your connection and browser storage permissions.')).toBeVisible()
  await expect(page.locator('input[type=password]')).toHaveCount(0)
  await expect(page).toHaveURL(/\/account\/security$/)
  expect(await page.evaluate(() => localStorage.getItem('otakuroom-account-v1'))).toBeNull()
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
