import { expect, test } from '@playwright/test'
import { prepareCatalog } from './app-catalog'
import { delta, headers, start, tail } from '../ui/chat-stream-fixture'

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
  await expect(dialog.getByRole('log')).toHaveAttribute('aria-busy', 'false')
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
  await page.setViewportSize({ width: 390, height: 844 })
  const attempts: string[] = []
  await page.route('**/src/chat/ChatDialog.vue*', route => {
    const url = new URL(route.request().url())
    if (url.searchParams.has('vue')) return route.continue()
    attempts.push(url.href)
    return attempts.length === 1 ? route.abort('connectionreset') : route.continue()
  })
  await page.goto(catalog.home)
  const entry = page.getByRole('button', { name: 'Blake' })
  const dialog = page.getByRole('dialog')
  const alert = page.getByRole('alert')
  await entry.click()
  await expect(alert).toHaveText('Could not open AI Chat.')
  await expect(dialog).toHaveCount(0)
  for (const [locale, failure, retry] of [
    ['cn', '无法打开 AI 对话。', '重试'],
    ['tw', '無法開啟 AI 對話。', '重試'],
    ['ja', 'AI チャットを開けませんでした。', '再試行'],
    ['en', 'Could not open AI Chat.', 'Retry'],
  ]) {
    await page.locator('.language select').selectOption(locale)
    await expect(alert).toHaveText(failure)
    await expect(page.getByRole('button', { name: retry, exact: true })).toBeInViewport()
  }
  const retry = page.getByRole('button', { name: 'Retry', exact: true })
  await retry.focus()
  await page.keyboard.press('Enter')
  await expect(dialog).toBeVisible()
  expect(new Set(attempts).size).toBe(2)
  await expect(alert).toHaveCount(0)
  await page.keyboard.press('Escape')
  await expect(entry).toBeFocused()
  expect(await page.evaluate(() => Reflect.get(window, 'chatShellFixture').calls())).toBe(0)
  await expect(page).toHaveURL(catalog.home)
  expect(catalog.outside).toEqual([])
})

test('repeated panel failures offer a fresh tab without carrying the route or reviving an old grant', async ({ page }) => {
  const catalog = await prepareCatalog(page, { locale: 'en' })
  await page.route('**/src/main.ts*', route => route.fulfill({
    contentType: 'text/javascript',
    body: "import '/tests/media/chat-shell-harness.ts'",
  }))
  const attempts: string[] = []
  await page.route('**/src/chat/ChatDialog.vue*', route => {
    attempts.push(route.request().url())
    return route.abort('connectionreset')
  })
  await page.goto('/settings')
  const entry = page.getByRole('button', { name: 'Blake' })
  await entry.click()
  await page.getByRole('button', { name: 'Retry', exact: true }).click()
  const home = page.getByRole('link', { name: 'Open home in a new tab' })
  await expect(home).toHaveAttribute('href', '/')
  await expect(home).toHaveAttribute('target', '_blank')
  await expect(home).toHaveAttribute('rel', 'noopener noreferrer')
  await expect(entry).toBeFocused()
  await expect(page.getByRole('alert')).toContainText('still could not open')
  await entry.click()
  await expect(home).toBeVisible()
  expect(attempts).toHaveLength(2)
  expect(new Set(attempts).size).toBe(2)
  await page.evaluate(() => Reflect.get(window, 'chatShellFixture').revoke())
  await expect(home).toHaveCount(0)
  await expect(entry).toHaveCount(0)
  await expect(page.getByRole('alert')).toHaveCount(0)
  expect(await page.evaluate(() => Reflect.get(window, 'chatShellFixture').calls())).toBe(0)
  await expect(page).toHaveURL('/settings')
  expect(catalog.outside).toEqual([])
})

test('a retired grant cannot revive on same-account confirmation, abort or page restore', async ({ page }) => {
  const catalog = await prepareCatalog(page, { locale: 'en' })
  await page.route('**/src/main.ts*', route => route.fulfill({
    contentType: 'text/javascript',
    body: "import '/tests/media/chat-shell-harness.ts'",
  }))
  await page.goto(catalog.home)
  const entry = page.getByRole('button', { name: 'Blake' })
  const dialog = page.getByRole('dialog', { name: 'AI Chat' })
  const input = dialog.getByRole('textbox')
  const send = dialog.getByRole('button', { name: 'Send' })
  await entry.click()
  await page.evaluate(() => Reflect.get(window, 'chatShellFixture').unsent())
  await input.fill('recoverable draft')
  await send.click()
  await expect(dialog.getByRole('status')).toContainText('Message not sent')
  await expect(input).toHaveValue('recoverable draft')
  await send.click()
  await expect(dialog.getByText('First frame')).toBeVisible()
  await expect(dialog.locator('.assistant .plain')).toHaveText('First frame')
  const nextDraft = '猫'.repeat(5500)
  await input.fill(nextDraft)
  await dialog.getByRole('button', { name: 'Stop' }).click()
  await expect(dialog.getByText(/outcome is unknown/)).toBeVisible()
  await expect(dialog.getByText('Shorten your message before sending.')).toBeVisible()
  await expect(input).toHaveValue(nextDraft)
  await expect(send).toBeDisabled()
  expect(await page.evaluate(() => Reflect.get(window, 'chatShellFixture').calls())).toBe(2)
  await expect(dialog.getByRole('log')).toBeEmpty()
  await input.fill('fresh question')
  await send.click()
  await expect(dialog.getByText('First frame')).toBeVisible()
  await page.evaluate(() => Reflect.get(window, 'chatShellFixture').finish())
  await expect(dialog.getByText('First frame and complete')).toBeVisible()
  await input.fill('second')
  await send.click()
  await expect(dialog.getByText('First frame', { exact: true })).toBeVisible()
  await input.fill('private draft')
  expect(await page.evaluate(() => Reflect.get(window, 'chatShellFixture').reconfirm())).toBe(2)
  await expect(entry).toHaveCount(0)
  await expect(dialog).toHaveCount(0)
  await page.evaluate(() => Reflect.get(window, 'chatShellFixture').issue())
  await entry.click()
  await expect(input).toHaveValue('')
  await expect(dialog.getByRole('log')).toBeEmpty()
  await page.evaluate(() => Reflect.get(window, 'chatShellFixture').revoke())
  await expect(dialog).toHaveCount(0)
  await expect(entry).toHaveCount(0)
  await page.evaluate(() => Reflect.get(window, 'chatShellFixture').issue())
  await entry.click()
  await page.evaluate(() => {
    window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true }))
    window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }))
  })
  await expect(dialog).toHaveCount(0)
  await expect(entry).toHaveCount(0)
  expect(await page.evaluate(() => Reflect.get(window, 'chatShellFixture').calls())).toBe(4)
  expect(catalog.outside).toEqual([])
})

test('a broken tail after [DONE] discards the provisional reply without replay', async ({ page }) => {
  const catalog = await prepareCatalog(page, { locale: 'en' })
  await page.route('**/src/main.ts*', route => route.fulfill({
    contentType: 'text/javascript',
    body: "import '/tests/media/chat-shell-harness.ts'",
  }))
  await page.goto(catalog.home)
  const entry = page.getByRole('button', { name: 'Blake' })
  const dialog = page.getByRole('dialog', { name: 'AI Chat' })
  const log = dialog.getByRole('log')
  await entry.click()
  await dialog.getByRole('textbox').fill('question with a damaged reply')
  await dialog.getByRole('button', { name: 'Send' }).click()
  await expect(log.getByText('First frame')).toBeVisible()
  await page.evaluate(() => Reflect.get(window, 'chatShellFixture').terminal())
  await expect(log.locator('.assistant .plain')).toHaveText('First frame and complete')
  await expect(log).toHaveAttribute('aria-busy', 'true')
  await page.evaluate(() => Reflect.get(window, 'chatShellFixture').corruptTail())
  await expect(dialog.getByRole('status')).toContainText('outcome is unknown')
  await expect(log).toBeEmpty()
  await dialog.getByRole('button', { name: 'Close' }).click()
  await entry.click()
  await expect(log).toBeEmpty()
  await expect(dialog.getByRole('textbox')).toHaveValue('')
  expect(await page.evaluate(() => Reflect.get(window, 'chatShellFixture').calls())).toBe(1)
  expect(catalog.outside).toEqual([])
})

test('the account grants one capped paid send and records admission before a lost reply', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.addInitScript(() => sessionStorage.setItem('test-chat', 'yes'))
  const catalog = await prepareCatalog(page, { locale: 'en' })
  const requests: { turnId: string; maxCoinCost: number; input: object[] }[] = []
  await page.route('https://chat.invalid/agent/plugins/otakuroom/chat', async route => {
    const request = route.request()
    expect(request.method()).toBe('POST')
    expect(request.headers().authorization).toBe('Bearer ' + 't'.repeat(43))
    expect(request.headers().cookie).toBeUndefined()
    const body = request.postDataJSON()
    requests.push(body)
    const cors = {
      'Access-Control-Allow-Origin': 'http://127.0.0.1:4179',
      'Access-Control-Expose-Headers': 'X-Chat-Coin, X-Chat-Cost-Coin, X-Chat-Day-Count',
    }
    if (requests.length === 2 || requests.length === 3) {
      return route.fulfill({ status: 402, headers: cors, json: { code: 'payment_required' } })
    }
    const free = requests.length === 1
    return route.fulfill({
      headers: { ...headers, ...cors, 'X-Chat-Coin': free ? '128' : '126.75',
        'X-Chat-Day-Count': free ? '1' : '2', 'X-Chat-Cost-Coin': free ? '0' : '1.25' },
      body: start + delta('answer') + (free ? tail('answer') : ''),
    })
  })
  await page.goto(catalog.home)
  await page.getByRole('button', { name: 'Blake' }).click()
  const dialog = page.getByRole('dialog', { name: 'AI Chat' })
  const input = dialog.getByRole('textbox')
  const send = dialog.getByRole('button', { name: 'Send', exact: true })
  const pay = dialog.getByRole('button', { name: 'Send for up to 1.25 Coins' })
  expect(requests).toHaveLength(0)
  await input.fill('first')
  await send.click()
  await expect(dialog.getByText(/Free turn/)).toBeVisible()
  await expect(dialog.getByRole('log')).toHaveAttribute('aria-busy', 'false')
  await input.fill('second')
  await send.click()
  await expect(input).toHaveValue('second')
  await expect(pay).toBeVisible()
  await expect(dialog.getByText(/Charged on acceptance/)).toBeVisible()
  expect(requests.map(r => r.maxCoinCost)).toEqual([0, 0])
  await input.fill('edited')
  await expect(pay).toHaveCount(0)
  await send.click()
  await expect(pay).toBeVisible()
  await pay.click()
  await expect(dialog.getByText(/Charged this turn 1.25 Coins/)).toBeVisible()
  await expect(dialog.getByText(/outcome is unknown/)).toBeVisible()
  await expect(dialog.getByRole('log')).toHaveText('firstanswer')
  expect(requests.map(r => r.maxCoinCost)).toEqual([0, 0, 0, 1.25])
  expect(new Set(requests.map(r => r.turnId)).size).toBe(4)
  expect(requests[3]).toEqual({
    turnId: expect.stringMatching(/^[0-9a-f-]{14}4[0-9a-f-]{21}$/), maxCoinCost: 1.25, stream: true,
    input: [{ type: 'message', role: 'user', content: 'first' },
      { type: 'message', role: 'assistant', content: 'answer' },
      { type: 'message', role: 'user', content: 'edited' }],
  })
  expect(catalog.outside).toEqual([])
})

test('withdrawing the signed policy during wallet preflight retires the dialog before dispatch', async ({ page }) => {
  await page.addInitScript(() => {
    sessionStorage.setItem('test-chat', 'yes')
    sessionStorage.setItem('ordinary-entry-test-wallet-hold', 'yes')
  })
  const catalog = await prepareCatalog(page, { locale: 'en' })
  await page.goto(catalog.home)
  const entry = page.getByRole('button', { name: 'Blake' })
  await entry.click()
  const dialog = page.getByRole('dialog', { name: 'AI Chat' })
  await dialog.getByRole('textbox').fill('unpublished draft')
  await dialog.getByRole('button', { name: 'Send' }).click()
  await page.waitForFunction(() => !!Reflect.get(window, 'releaseOrdinaryEntryWallet'))
  await page.evaluate(async () => {
    const module = '/src/app/connection.ts'
    const { loadSourceNames } = await import(module)
    sessionStorage.setItem('policy-unavailable', 'yes')
    await loadSourceNames(new AbortController().signal, true).catch(() => {})
    Reflect.get(window, 'releaseOrdinaryEntryWallet')()
  })
  await expect(entry).toHaveCount(0)
  await expect(dialog).toHaveCount(0)
  expect(catalog.outside).toEqual([])
})

test('a late payment refusal preserves the next draft without offering to charge for it', async ({ page }) => {
  await page.addInitScript(() => sessionStorage.setItem('test-chat', 'yes'))
  const catalog = await prepareCatalog(page, { locale: 'en' })
  const caps: number[] = []
  let release!: () => void
  const held = new Promise<void>(resolve => { release = resolve })
  await page.route('https://chat.invalid/agent/plugins/otakuroom/chat', async route => {
    caps.push(route.request().postDataJSON().maxCoinCost)
    await held
    await route.fulfill({
      status: 402, headers: { 'Access-Control-Allow-Origin': 'http://127.0.0.1:4179' },
      json: { code: 'payment_required' },
    })
  })
  await page.goto(catalog.home)
  await page.getByRole('button', { name: 'Blake' }).click()
  const dialog = page.getByRole('dialog', { name: 'AI Chat' })
  const input = dialog.getByRole('textbox')
  const send = dialog.getByRole('button', { name: 'Send', exact: true })
  const pay = dialog.getByRole('button', { name: /Send for up to/ })
  await input.fill('previous message')
  await send.click()
  await expect.poll(() => caps).toEqual([0])
  await input.fill('next draft')
  release()
  await expect(dialog.getByRole('status')).toContainText('The previous message was declined. No coins were charged.')
  await expect(input).toHaveValue('next draft')
  await expect(pay).toHaveCount(0)
  await expect(dialog.getByRole('log')).toBeEmpty()
  await send.click()
  await expect(pay).toBeVisible()
  expect(caps).toEqual([0, 0])
  expect(catalog.outside).toEqual([])
})
