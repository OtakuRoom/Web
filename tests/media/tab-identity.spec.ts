import { expect, test, type Page } from '@playwright/test'
import { catalogModule, serveCatalog } from './catalog-fixture'
import { albumPath, fixtureModule, purchases, scenePath } from './reader-actions'

const workshop = (page: Page) => page.locator('.site-nav').getByRole('link', { name: '创意工坊' })
const settings = (page: Page) => page.locator('.site-nav').getByRole('link', { name: '设置' })
const login = (page: Page) => page.locator('#private-sign-in-id')
const identity = (page: Page) => page.locator('.identity bdi')
const account = (page: Page) => page.locator('[data-place=account-enter]')

async function security(page: Page) {
  await expect(page).toHaveURL('/settings')
  await page.getByRole('link', { name: '账号', exact: true }).click()
  await page.getByRole('link', { name: '账号与安全' }).click()
  await expect(identity(page)).toHaveText('test-user')
}

async function requestSwitch(page: Page) {
  await security(page)
  await submitSwitch(page)
}

async function submitSwitch(page: Page) {
  await page.locator('[data-intent=open-switch]').click()
  await login(page).fill('z'.repeat(32))
  await login(page).press('Enter')
}

async function switchUser(page: Page) {
  await requestSwitch(page)
  await expect(identity(page)).toHaveText('test-second-user')
  await expect(login(page)).toHaveCount(0)
}

async function openPublicLink(page: Page, path: string) {
  await page.getByRole('button', { name: '御宅室分享链接' }).click()
  const open = page.getByRole('dialog', { name: '御宅室分享链接' })
  await open.getByRole('textbox').fill(path)
  await open.getByRole('button', { name: '打开链接' }).click()
  await expect(page).toHaveURL(path)
}

async function backTo(page: Page, path: string) {
  await page.goBack()
  await expect(page).toHaveURL(path)
}

test('the same user can return to a filtered history and masked security without restoring a switch draft', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await serveCatalog(page, fixtureModule, 'cn')
  await page.goto('/history')
  await expect(account(page)).toHaveAttribute('title', 'test-user')
  const query = page.getByRole('searchbox')
  await query.fill('春日')
  await settings(page).click()
  await security(page)
  await page.locator('[data-intent=show-token]').click()
  const token = page.locator('.recovery-value')
  await expect(token).toHaveText('x'.repeat(32))
  await workshop(page).click()
  await expect(page).toHaveURL('/history')
  await expect(query).toHaveValue('春日')
  await settings(page).click()
  await expect(token).toHaveText('••••••••')
  await page.locator('[data-intent=open-switch]').click()
  await login(page).fill('partial')
  await workshop(page).click()
  await expect(query).toHaveValue('春日')
  await settings(page).click()
  await expect(token).toHaveText('••••••••')
  await expect(login(page)).toHaveCount(0)
  await page.locator('[data-intent=open-switch]').click()
  await expect(login(page)).toHaveValue('')
  expect(await purchases(page)).toBe(0)
})

async function searchInSource(page: Page) {
  await page.setViewportSize({ width: 390, height: 844 })
  const body = await catalogModule([
    { name: '海岸', albums: ['春日山林', '冬夜星空'] },
    { name: '小岛', albums: ['春日漫游'] },
  ])
  await serveCatalog(page, body, 'cn')
  await page.goto('/search')
  await expect(account(page)).toHaveAttribute('title', 'test-user')
  const query = page.getByRole('searchbox')
  const grid = page.locator('.album-grid a')
  await expect(grid).toHaveCount(3)
  await query.fill('春日')
  await query.press('Enter')
  await expect(grid).toHaveCount(2)
  await page.getByRole('button', { name: '进阶搜索' }).click()
  const sheet = page.getByRole('dialog', { name: '进阶搜索' })
  await sheet.getByRole('checkbox', { name: '海岸' }).check()
  await sheet.getByRole('button', { name: '应用' }).click()
  await expect(grid).toHaveText(['春日山林'])
  return { body, query, grid }
}

for (const mode of ['same document', 'after reload', 'after reload with full origin storage']) {
  test('switching accounts discards search filters on Back, ' + mode, async ({ page }) => {
    const { query, grid } = await searchInSource(page)
    await settings(page).click()
    await expect(page).toHaveURL('/settings')
    // A parked Tab retains the search. Then change identity within Workshop's
    // own ancestry, so browser Back actually revisits the old search entry.
    await workshop(page).click()
    await expect(page).toHaveURL('/search')
    await expect(query).toHaveValue('春日')
    await expect(grid).toHaveText(['春日山林'])
    await account(page).click()
    await page.getByRole('link', { name: '账号与安全' }).click()
    await expect(identity(page)).toHaveText('test-user')
    if (mode.endsWith('storage')) await page.evaluate(() => {
      const write = Storage.prototype.setItem
      Storage.prototype.setItem = function (key, value) {
        if (this === localStorage && key === 'otakuroom-view-reset-v1') throw new DOMException('Full', 'QuotaExceededError')
        return write.call(this, key, value)
      }
    })
    await submitSwitch(page)
    await expect(identity(page)).toHaveText('test-second-user')
    await expect(login(page)).toHaveCount(0)
    if (mode !== 'same document') {
      // Keep the current history entry. Firefox's remote reload can insert a second URL.
      await Promise.all([page.waitForEvent('load'), page.evaluate(() => location.reload())])
      await expect(account(page)).toHaveAttribute('title', 'test-second-user')
    }
    await expect(identity(page)).toHaveText('test-second-user')
    await expect(login(page)).toHaveCount(0)
    await backTo(page, '/account')
    await backTo(page, '/search')
    await expect.soft(query).toHaveValue('')
    await expect.soft(grid).toHaveCount(3)
    expect(await purchases(page)).toBe(0)
  })
}

for (const action of ['same user', 'switch', 'sign out']) {
  test('Back after leaving the app in a separate document, ' + action, async ({ page, context }) => {
    const { body, query, grid } = await searchInSource(page)
    await page.route('**/away.html', route => route.fulfill({ contentType: 'text/html', body: '<main>Outside</main>' }))
    await page.goto('/away.html')
    await expect(page.locator('main')).toHaveText('Outside')

    const other = await context.newPage()
    await serveCatalog(other, body, 'cn')
    await other.goto('/settings')
    if (action === 'switch') await switchUser(other)
    else {
      await security(other)
      if (action === 'sign out') {
        await other.locator('[data-intent=open-sign-out]').click()
        await other.locator('[data-intent=sign-out]').click()
        await expect(identity(other)).toHaveCount(0)
      }
    }

    await page.bringToFront()
    await backTo(page, '/search')
    if (action === 'same user') {
      await expect(account(page)).toHaveAttribute('title', 'test-user')
      await expect(query).toHaveValue('春日')
      await expect(grid).toHaveText(['春日山林'])
    } else {
      // A restored page can sign out while a new document can adopt the new login.
      await expect(account(page)).toHaveAttribute('title', action === 'switch' ? /^(test-second-user|账号)$/ : '账号')
      await expect(query).toHaveValue('')
      await expect(grid).toHaveCount(3)
    }
    expect(await purchases(page)).toBe(0)
  })
}

test('Back discards searches made by the previous user while a switch was in flight', async ({ page, context }) => {
  const { body, query, grid } = await searchInSource(page)
  const other = await context.newPage()
  await serveCatalog(other, body.replace("if(method==='sign_in') {", `
    if (method === 'sign_in' && request.signInRequest.signInId === 'z'.repeat(32)) {
      await new Promise(resolve => window.finishSwitch = resolve)
    }
    if (method === 'sign_in') {
  `), 'cn')
  await other.goto('/settings')
  await requestSwitch(other)
  await other.waitForFunction(() => !!Reflect.get(window, 'finishSwitch'))

  // This tab saw the request, but still has the original login until the reply.
  await page.bringToFront()
  await expect(query).toHaveValue('')
  await expect(account(page)).toHaveAttribute('title', 'test-user')
  await query.fill('冬夜')
  await query.press('Enter')
  await expect(grid).toHaveText(['冬夜星空'])
  const original = await page.evaluate(() => performance.timeOrigin)
  await page.route('**/away.html', route => route.fulfill({ contentType: 'text/html', body: '<main>Outside</main>' }))
  await page.goto('/away.html')
  await expect(page.locator('main')).toHaveText('Outside')

  await other.evaluate(() => Reflect.get(window, 'finishSwitch')())
  await expect(identity(other)).toHaveText('test-second-user')
  await backTo(page, '/search')
  const restored = await page.evaluate(start => performance.timeOrigin === start, original)
  await expect(account(page)).toHaveAttribute('title', restored ? '账号' : 'test-second-user')
  await expect(query).toHaveValue('')
  await expect(grid).toHaveCount(3)
  expect(await purchases(page)).toBe(0)
})

test('a switch in another browser tab retires history filters, resume and a previously displayed scene grant', async ({ page, context }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await serveCatalog(page, fixtureModule, 'cn')
  await page.goto(scenePath())
  const confirm = page.getByTestId('confirm-scene')
  const frame = page.locator('.reader-stage img')
  await confirm.click()
  await expect(frame).toBeInViewport()
  await expect(account(page)).toHaveAttribute('title', 'test-user')
  await page.locator('.reader-balance').click()
  await expect(page.locator('.profile')).toContainText('test-user')
  const profile = page.url()
  const resume = page.locator('.resume-link a')
  await expect(resume).toHaveAttribute('href', scenePath())
  expect(await purchases(page)).toBe(1)
  await workshop(page).click()
  await expect(page).toHaveURL('/')
  await page.getByRole('link', { name: '历史记录' }).click()
  await expect(resume).toHaveAttribute('href', scenePath())
  const scenes = page.getByRole('button', { name: '场景历史记录' })
  await scenes.click()
  const query = page.getByRole('searchbox')
  await query.fill('Scene one')
  await expect(page.locator('.saved-list a')).toHaveAttribute('href', scenePath())
  await settings(page).click()
  await expect(page).toHaveURL('/settings')

  const other = await context.newPage()
  await serveCatalog(other, fixtureModule, 'cn')
  await other.goto('/settings')
  await switchUser(other)
  await page.bringToFront()
  // The receiving tab signs out. Only a fresh document adopts the new login.
  await expect(account(page)).toHaveAttribute('title', '账号')
  await workshop(page).click()
  await expect(page).toHaveURL('/')
  await expect(resume).toHaveCount(0)
  // Discarded cross-Tab browser records must not be resurrected. Reopen the
  // same public history through its real navigation entry.
  await page.getByRole('link', { name: '历史记录' }).click()
  await expect(page).toHaveURL('/history')
  // Visits are browser-wide. Only the private view and reading state expire.
  await expect.soft(query).toHaveValue('')
  await expect.soft(scenes).toHaveAttribute('aria-pressed', 'false')
  await expect(resume).toHaveCount(0)
  await openPublicLink(page, albumPath)
  await account(page).click()
  await expect(page).toHaveURL(profile)
  await expect(page.getByText('尚未登录', { exact: true })).toBeVisible()
  await expect(resume).toHaveCount(0)
  // An explicit public link to the same scene in the same document still
  // needs a current account and grant; it cannot restore the old reader.
  await openPublicLink(page, scenePath())
  await expect(page.getByText('请先登录账号。')).toBeVisible()
  await expect(confirm).toHaveCount(0)
  await expect(frame).toHaveCount(0)
  await page.reload()
  await expect(account(page)).toHaveAttribute('title', 'test-second-user')
  await expect(confirm).toBeEnabled()
  await expect(frame).toHaveCount(0)
  expect(await purchases(page)).toBe(1)
})

for (const target of ['source', 'album']) {
  test('switching in another tab clears an open ' + target + ' filter and sheet', async ({ page, context }) => {
    const album = target === 'album'
    await page.setViewportSize(album ? { width: 1440, height: 900 } : { width: 390, height: 844 })
    const body = await catalogModule([{ name: '小岛', albums: ['冬夜星空', '春日山林'] }]) +
      '\nscenes[1].kind=3'
    await serveCatalog(page, body, 'cn')
    await page.goto('/')
    await expect(account(page)).toHaveAttribute('title', 'test-user')
    await page.locator('.source-grid a').click()
    if (album) await page.locator('.album-grid a').filter({ hasText: '冬夜星空' }).click()
    const query = page.getByRole('searchbox')
    const cards = page.locator(album ? '.scene-grid li' : '.album-grid a')
    await expect(cards).toHaveCount(2)
    const path = page.url()
    await query.fill(album ? 'one' : '春日')
    if (album) await page.getByRole('button', { name: '图片', exact: true }).click()
    else await query.press('Enter')
    await expect(cards).toHaveCount(1)
    await page.getByRole('button', { name: album ? '详情' : '进阶搜索', exact: true }).click()
    await expect(page.getByRole('dialog')).toBeVisible()

    const other = await context.newPage()
    await serveCatalog(other, body, 'cn')
    await other.goto('/settings')
    await switchUser(other)
    await page.bringToFront()
    await expect(account(page)).toHaveAttribute('title', '账号')
    await expect(page).toHaveURL(path)
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(query).toHaveValue('')
    await expect(cards).toHaveCount(2)
    await settings(page).click()
    await expect(page).toHaveURL('/settings')
    await workshop(page).click()
    await expect(page).toHaveURL('/')
    await openPublicLink(page, new URL(path).pathname + new URL(path).search)
    await expect(query).toHaveValue('')
    await expect(cards).toHaveCount(2)
    expect(await purchases(page)).toBe(0)
  })
}
