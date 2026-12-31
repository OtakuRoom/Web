import { expect, test, type Page, type Request, type Route } from '@playwright/test'
import { prepareCatalog } from './app-catalog'
import { catalogModule } from './catalog-fixture'
import { holdAccount, purchases } from './reader-actions'

const settings = (page: Page) => page.locator('.site-nav').getByRole('link', { name: '设置' })
const workshop = (page: Page) => page.locator('.site-nav').getByRole('link', { name: '创意工坊' })
const settingsModule = '**/src/app/SettingsPage.vue*'

async function filtered(page: Page) {
  const body = await catalogModule([{ name: '湖畔', albums: ['候鸟归来', '山间来信'] }])
  // The recovery and modifier links open a new document. Serve the same synthetic directory in both.
  await page.context().route('**/*', route => {
    const url = new URL(route.request().url())
    if (url.hostname !== '127.0.0.1' || route.request().method() !== 'GET') return route.abort()
    if (url.pathname === '/src/app/runtime.ts') return route.fulfill({ contentType: 'text/javascript', body })
    return route.continue()
  })
  await page.context().addInitScript(() => localStorage.setItem('otakuroom-language', 'cn'))
  await page.goto('/')
  await expect(page.locator('.account-enter')).toHaveAttribute('title', 'test-user')
  await page.getByRole('link', { name: '全局搜索' }).click()
  const query = page.getByRole('searchbox', { name: '搜索相册' })
  await query.fill('候鸟')
  await query.press('Enter')
  const checkSearch = async () => {
    await expect(page).toHaveURL('/search')
    await expect(query).toHaveValue('候鸟')
    await expect(page.locator('.album-grid a')).toHaveText(['候鸟归来'])
  }
  await checkSearch()
  return checkSearch
}

async function delayedSwitch(page: Page, interrupt: () => Promise<void>, activate = () => settings(page).tap(),
  respond?: (route: Route) => Promise<void>) {
  let release!: () => void
  const gate = new Promise<void>(resume => { release = resume })
  await page.route(settingsModule, async route => {
    await gate
    if (respond) await respond(route)
    else await route.continue()
  }, { times: 1 })
  const finished = page.waitForEvent('requestfinished', r => r.url().includes('/src/app/SettingsPage.vue'))
  try {
    await activate()
    await expect(page.locator('.route-note[role=status]')).toBeVisible()
    await interrupt()
  } finally { release() }
  return (await finished).url()
}

test.afterEach(async ({ page }) => {
  expect(await purchases(page)).toBe(0)
  expect(await page.pageErrors()).toEqual([])
})

test.describe('slow Settings import', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })
  for (const next of ['history', 'browser Back', 'workshop', 'cancel'] as const) {
    test('a second Settings tap after ' + next + ' wins even while its first import is pending', async ({ page }) => {
      const checkSearch = await filtered(page)
      const target = next === 'history' ? '/history' : next === 'cancel' ? '/search' : '/'
      await delayedSwitch(page, async () => {
        if (next === 'history') await page.getByRole('link', { name: '历史记录' }).tap()
        else if (next === 'browser Back') await page.goBack()
        else if (next === 'cancel') await page.locator('.route-note').getByRole('button', { name: '取消' }).tap()
        else await workshop(page).tap()
        await expect(page).toHaveURL(target)
        await expect(page.locator('.route-note')).toHaveCount(0)
        await settings(page).tap()
      })
      await expect(page).toHaveURL('/settings')
      await expect(settings(page)).toHaveAttribute('aria-current', 'page')
      await workshop(page).tap()
      await expect(page).toHaveURL(target)
      if (next === 'cancel') await checkSearch()
    })
  }
  test('cancels a keyboard Settings wait and restores focus without leaving the current search', async ({ page }) => {
    const checkSearch = await filtered(page)
    for (let i = 0; i < 32 && !await settings(page).evaluate(el => el === document.activeElement); i++)
      await page.keyboard.press('Shift+Tab')
    await expect(settings(page)).toBeFocused()
    let requests = 0
    let phase = 'activation'
    const observed: { request: Request; phase: string }[] = []
    let loaded = ''
    const declaredDependencies = new Set<string>()
    expect(await page.evaluate(() => Reflect.has(window, 'settingsCancelModuleEvaluated'))).toBe(false)
    const record = (request: Request) => {
      if (new URL(request.url()).pathname === '/src/app/SettingsPage.vue') {
        requests++
        observed.push({ request, phase })
      }
    }
    page.on('request', record)
    try {
      await delayedSwitch(page, async () => {
        phase = 'notice'
        await expect(settings(page)).toBeFocused()
        const cancel = page.locator('.route-note').getByRole('button', { name: '取消' })
        for (let i = 0; i < 32 && !await cancel.evaluate(el => el === document.activeElement); i++)
          await page.keyboard.press('Tab')
        await expect(cancel).toBeFocused()
        phase = 'cancel-requested'
        await page.keyboard.press('Enter')
        await expect(page.locator('.route-note')).toHaveCount(0)
        phase = 'cancelled'
        await checkSearch()
        await expect(settings(page)).toBeFocused()
      }, () => page.keyboard.press('Enter'), async route => {
        // Observe the original module's evaluation, not a second dynamic import.
        loaded = route.request().url()
        const original = new URL(loaded)
        const response = await route.fetch({ maxRedirects: 0 })
        const source = await response.text()
        // Vite can emit separate same-path SFC modules. Admit only static imports
        // actually declared by this exact response, never arbitrary query variants.
        for (const match of source.matchAll(/^[ \t]*import(?:[ \t]+[^'"\r\n;]+?[ \t]+from)?[ \t]*(['"])([^'"\r\n]+)\1/gm)) {
          const dependency = new URL(match[2], original)
          if (dependency.origin === original.origin && dependency.pathname === original.pathname &&
              dependency.href !== original.href) declaredDependencies.add(dependency.href)
        }
        const headers = response.headers()
        delete headers['content-length']
        await route.fulfill({ response, headers,
          body: source + '\n;Reflect.set(globalThis, "settingsCancelModuleEvaluated", (Reflect.get(globalThis, "settingsCancelModuleEvaluated") ?? 0) + 1);\n',
        })
      })
      expect(new URL(loaded).origin).toBe(new URL(page.url()).origin)
      expect(new URL(loaded).pathname).toBe('/src/app/SettingsPage.vue')
      phase = 'await-original-module'
      await page.waitForFunction(() => Reflect.get(window, 'settingsCancelModuleEvaluated') === 1)
      phase = 'settled'
      try {
        expect(await page.evaluate(() => Reflect.get(window, 'settingsCancelModuleEvaluated'))).toBe(1)
        expect(observed.filter(({ request }) => request.url() === loaded)).toHaveLength(1)
        expect(observed.map(({ request }) => request.url()).filter(url => url !== loaded).sort())
          .toEqual([...declaredDependencies].sort())
        expect(requests).toBe(1 + declaredDependencies.size)
      } catch (error) {
        try {
          console.log('Settings import request evidence', JSON.stringify({ requests, declared: declaredDependencies.size,
            observed: observed.map(({ request, phase }) => ({ phase, sameAsLoaded: request.url() === loaded,
              declaredDependency: declaredDependencies.has(request.url()), resourceType: request.resourceType(),
              failed: !!request.failure(), redirected: !!request.redirectedFrom(),
            })),
          }))
        } catch { /* Preserve the original assertion failure. */ }
        throw error
      }
      await checkSearch()
      await expect(settings(page)).toBeFocused()
    } finally { page.off('request', record) }
  })
})

test('a failed Settings transfer opens a clean retry without replacing the original search', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const checkSearch = await filtered(page)
  await page.route(settingsModule, route => route.abort('failed'), { times: 1 })
  await settings(page).click()
  const notice = page.getByRole('alert')
  const retry = notice.getByRole('link', { name: '在新标签页重试' })
  await expect(retry).toHaveAttribute('href', new URL('/settings', page.url()).href)
  await checkSearch()
  const opened = page.context().waitForEvent('page')
  await retry.click()
  const fresh = await opened
  await expect(fresh).toHaveURL('/settings')
  await expect(fresh.getByRole('link', { name: '账号', exact: true })).toBeVisible()
  await fresh.close()
  await notice.getByRole('button', { name: '关闭' }).click()
  await checkSearch()
  await page.getByRole('link', { name: '历史记录' }).click()
  await expect(page).toHaveURL('/history')
  await page.goBack()
  await checkSearch()
})

async function sceneReview(page: Page) {
  await page.setViewportSize({ width: 390, height: 844 })
  const catalog = await prepareCatalog(page)
  await page.goto(catalog.scene)
  await expect(page.getByTestId('confirm-scene')).toBeEnabled()
  await page.goto('/history')
  await expect(page.locator('.account-enter')).toHaveAttribute('title', 'test-user')
  await page.getByRole('button', { name: '场景历史记录' }).click()
  const visit = page.locator('.saved-list .record a')
  await expect(visit).toHaveAttribute('href', catalog.scene)
  return { catalog, visit }
}

test('a failed scene history import never offers a normal progress-writing scene as a retry', async ({ page }) => {
  const { catalog, visit } = await sceneReview(page)
  await page.route('**/src/workshop/AlbumPage.vue*', route => route.abort('failed'), { times: 1 })
  await visit.click()
  const retry = page.getByRole('alert').getByRole('link')
  await expect(retry).toHaveAttribute('href', new URL('/history', page.url()).href)
  await expect(page).toHaveURL('/history')
  await expect(visit).toBeVisible()
  expect(catalog.outside).toEqual([])
})

test('a failed first Settings transfer from scene history retries Settings and preserves the review', async ({ page }) => {
  const { catalog, visit } = await sceneReview(page)
  const release = await holdAccount(page)
  await visit.click()
  await expect(page).toHaveURL(catalog.scene)
  await page.getByRole('button', { name: '更多', exact: true }).click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await release()
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('confirm-scene')).toBeEnabled()
  expect(await purchases(page)).toBe(0)
  await page.route(settingsModule, route => route.abort('failed'), { times: 1 })
  await page.getByRole('button', { name: '更多', exact: true }).click()
  await page.getByRole('dialog').getByRole('link', { name: '设置', exact: true }).click()
  const notice = page.getByRole('alert')
  await expect(notice.getByRole('link')).toHaveAttribute('href', new URL('/settings', page.url()).href)
  await notice.getByRole('button', { name: '关闭' }).click()
  await expect(page).toHaveURL(catalog.scene)
  await expect(page.locator('[data-intent=next-scene]')).toBeDisabled()
  await page.goBack()
  await expect(page).toHaveURL('/history')
  await expect(visit).toHaveAttribute('href', catalog.scene)
  expect(catalog.outside).toEqual([])
})

test('modified tab links open their public roots without disturbing either saved branch', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  const checkSearch = await filtered(page)
  await settings(page).click()
  await page.getByRole('link', { name: '账号', exact: true }).click()
  await expect(page).toHaveURL('/account')
  for (const [link, root] of [[workshop(page), '/'], [settings(page), '/settings']] as const) {
    await expect(link).toHaveAttribute('href', root)
    const current = page.url()
    const opened = page.context().waitForEvent('page', { timeout: 4000 })
    await link.click({ modifiers: ['ControlOrMeta'] })
    const fresh = await opened
    await expect(fresh).toHaveURL(root)
    await expect(fresh.locator('.site-nav [aria-current=page]')).toHaveAttribute('href', root)
    await fresh.close()
    await expect(page).toHaveURL(current)
    await link.click()
    if (root === '/') await checkSearch()
    else await expect(page).toHaveURL('/account')
  }
})
