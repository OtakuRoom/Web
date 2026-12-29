import { expect, test, type Locator, type Page } from '@playwright/test'
import { prepareCatalog } from './app-catalog'
import { catalogModule, serveCatalog } from './catalog-fixture'
import { purchases } from './reader-actions'

async function filteredCatalog(page: Page) {
  const titles = Array.from({ length: 54 }, (_, i) => '海岸手记 ' + (i + 1))
  const albums = titles.map(name => ({ name, systemTagIds: [201], sceneNum: 182 }))
  // Each control independently excludes a different album.
  const body = await catalogModule([
    { name: '灯塔', albums: [...albums, { ...albums[0], name: '远山' }, '海岸外篇'] },
    { name: '小岛', albums: [{ ...albums[0], name: '海岸别册' }] },
  ])
  await serveCatalog(page, body + `
    Object.assign(scenes[1], {kind:3, bookmark:'北岸 2'})
    extras.forEach((scene, i) => {scene.bookmark='北岸 '+(i+3)})
  `, 'cn')
  return titles
}

const top = (card: Locator) => card.evaluate(el => el.getBoundingClientRect().top)
async function center(card: Locator) {
  await card.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
  await expect(card).toBeInViewport({ ratio: 1 })
  expect(await card.evaluate(() => scrollY)).toBeGreaterThan(100)
  return top(card)
}

let outside: string[]
test.beforeEach(async ({ page, baseURL }) => {
  outside = []
  const origin = new URL(baseURL!).origin
  page.on('request', request => {
    const url = new URL(request.url())
    if (/^https?:$/.test(url.protocol) && url.origin !== origin) outside.push(url.origin)
  })
})
test.afterEach(async ({ page }) => {
  expect(outside).toEqual([])
  expect(await purchases(page)).toBe(0)
  expect(await page.pageErrors()).toEqual([])
})

for (const viewport of [{ width: 390, height: 844 }, { width: 1440, height: 900 }]) {
  test.describe('destination visits at ' + viewport.width, () => {
    const touch = viewport.width === 390
    test.use({ viewport, hasTouch: touch })
    const activate = (link: Locator) => touch ? link.tap() : link.press('Enter')

    test('the album and security page keep their own Back paths, filters and scroll', async ({ page }) => {
      const titles = await filteredCatalog(page)
      await page.goto('/')
      const nav = page.locator('.site-nav')
      const selected = nav.locator('[aria-current]')
      const settings = nav.getByRole('link', { name: '设置' })
      const workshop = nav.getByRole('link', { name: '创意工坊' })
      const back = page.getByRole('button', { name: '返回', exact: true })
      const account = page.getByRole('link', { name: '账号', exact: true })
      const security = page.getByRole('link', { name: '账号与安全', exact: true })
      await expect(nav.getByRole('link')).toHaveText(['创意工坊', '设置'])
      await expect(page.locator('.account-enter')).toHaveAttribute('title', 'test-user')
      await activate(page.getByRole('link', { name: '全局搜索' }))
      const grid = page.locator('.album-grid a')
      const search = page.getByRole('searchbox', { name: '搜索相册' })
      await expect(grid).toHaveCount(titles.length + 3)
      await search.fill('海岸')
      await search.press('Enter')
      await expect(grid).toHaveCount(titles.length + 2)
      const advanced = page.getByRole('button', { name: '进阶搜索' })
      const sheet = page.getByRole('dialog', { name: '进阶搜索' })
      const publisher = sheet.getByRole('checkbox', { name: '灯塔' })
      await activate(advanced)
      await publisher.check()
      await sheet.getByRole('combobox', { name: '标签', exact: true }).selectOption({ label: '中文' })
      await activate(sheet.getByRole('button', { name: '添加标签' }))
      await activate(sheet.getByRole('button', { name: '应用' }))
      await expect(grid).toHaveText(titles)
      const album = grid.filter({ hasText: '海岸手记 42' })
      const albumTop = await center(album)
      const path = (await album.getAttribute('href'))!
      await activate(album)
      await expect(page).toHaveURL(path)
      const query = page.getByRole('searchbox', { name: '搜索书签或场景编号' })
      const image = page.getByRole('button', { name: '图片', exact: true })
      const pages = page.getByRole('combobox', { name: '场景分页' })
      await query.fill('北岸')
      await activate(image)
      await pages.selectOption('1')
      const scene = page.locator('.scene-grid li').filter({ hasText: '北岸 147' })
      const sceneTop = await center(scene)
      await activate(settings)
      await expect(page).toHaveURL('/settings')
      await activate(account)
      await activate(security)
      const masked = page.locator('.recovery-value')
      await expect(masked).toHaveText('••••••••')

      async function checkAlbum() {
        await expect(page).toHaveURL(path)
        await expect(selected).toHaveText('创意工坊')
        await expect(query).toHaveValue('北岸')
        await expect(image).toHaveAttribute('aria-pressed', 'true')
        await expect(pages).toHaveValue('1')
        await expect(page.locator('.scene-grid li')).toHaveCount(84)
        await expect.poll(async () => Math.abs(await top(scene) - sceneTop)).toBeLessThan(3)
      }
      async function checkSecurity() {
        await expect(page).toHaveURL('/account/security')
        await expect(selected).toHaveText('设置')
        await expect(masked).toHaveText('••••••••')
      }
      await activate(workshop)
      await checkAlbum()
      // System and in-page Back both follow the active Tab's ancestry.
      await page.goBack()
      await expect(page).toHaveURL('/search')
      await expect(search).toHaveValue('海岸')
      await page.goForward()
      await checkAlbum()
      await activate(back)
      await expect(page).toHaveURL('/search')
      await expect(search).toHaveValue('海岸')
      await expect(grid).toHaveText(titles)
      await expect.poll(async () => Math.abs(await top(album) - albumTop)).toBeLessThan(3)
      if (!touch) await expect(album).toBeFocused()
      await activate(advanced)
      await expect(publisher).toBeChecked()
      await expect(sheet.getByRole('button', { name: /必须包含 · 中文/ })).toBeVisible()
      await page.keyboard.press('Escape')

      await activate(settings)
      await checkSecurity()
      await activate(back)
      await expect(page).toHaveURL('/account')
      await expect(selected).toHaveText('设置')
      await expect(security).toBeVisible()
      await activate(back)
      await expect(page).toHaveURL('/settings')
      await expect(account).toBeVisible()
      await activate(workshop)
      await expect(page).toHaveURL('/search')
      await expect(search).toHaveValue('海岸')
      await expect(grid).toHaveText(titles)
    })

    test('two visits to the same account URL retain distinct parents', async ({ page }) => {
      await prepareCatalog(page)
      await page.goto('/')
      const nav = page.locator('.site-nav')
      const selected = nav.locator('[aria-current]')
      const back = page.getByRole('button', { name: '返回', exact: true })
      await activate(page.getByRole('link', { name: '历史记录' }))
      await expect(page).toHaveURL('/history')
      await activate(page.locator('.account-enter'))
      await expect(page).toHaveURL('/account')
      await expect(page.locator('.profile')).toContainText('test-user')
      await expect(selected).toHaveText('创意工坊')
      await activate(nav.getByRole('link', { name: '设置' }))
      await activate(page.getByRole('link', { name: '账号', exact: true }))
      await expect(page).toHaveURL('/account')
      await expect(selected).toHaveText('设置')
      await activate(nav.getByRole('link', { name: '创意工坊' }))
      await expect(selected).toHaveText('创意工坊')
      await expect(page).toHaveURL('/account')
      await expect(page.locator('.profile')).toContainText('test-user')
      await activate(back)
      await expect(page).toHaveURL('/history')
      await activate(nav.getByRole('link', { name: '设置' }))
      await expect(page).toHaveURL('/account')
      await expect(selected).toHaveText('设置')
      await activate(back)
      await expect(page).toHaveURL('/settings')
    })
  })
}

test('a shorter Tab branch rejects stale Forward and root Back leaves the app', async ({ page }) => {
  await prepareCatalog(page)
  await page.route('**/outside-document.html', route => route.fulfill({ contentType: 'text/html', body: '<main>Outside</main>' }))
  await page.goto('/outside-document.html')
  await expect(page.locator('main')).toHaveText('Outside')
  await page.goto('/')
  await expect(page.locator('.account-enter')).toHaveAttribute('title', 'test-user')
  const nav = page.locator('.site-nav')
  const workshop = nav.getByRole('link', { name: '创意工坊' })
  const settings = nav.getByRole('link', { name: '设置' })
  await page.getByRole('link', { name: '全局搜索' }).click()
  await expect(page).toHaveURL('/search')
  await settings.click()
  await expect(page).toHaveURL('/settings')
  await page.getByRole('link', { name: '账号', exact: true }).click()
  await page.getByRole('link', { name: '账号与安全', exact: true }).click()
  await expect(page).toHaveURL('/account/security')
  await workshop.click()
  await expect(page).toHaveURL('/search')
  await page.goBack()
  await expect(page).toHaveURL('/')
  await page.goForward()
  await expect(page).toHaveURL('/search')
  // Re-select Workshop: its shallow root must not reactivate a prior Settings
  // branch through the browser's discarded Forward entry.
  await workshop.press('Enter')
  await expect(page).toHaveURL('/')
  await page.evaluate(() => {
    const traversed: string[] = []
    Reflect.set(window, 'testTabForward', traversed)
    window.addEventListener('popstate', () => traversed.push(location.pathname))
    history.forward()
  })
  await page.waitForFunction(() => (Reflect.get(window, 'testTabForward') as string[]).length >= 2)
  await expect(page).toHaveURL('/')
  await expect(workshop).toHaveAttribute('aria-current', 'page')
  await settings.click()
  await expect(page).toHaveURL('/account/security')
  await page.goBack()
  await expect(page).toHaveURL('/account')
  await page.goBack()
  await expect(page).toHaveURL('/settings')
  await page.goBack()
  await expect(page).toHaveURL('/outside-document.html')
  await expect(page.locator('main')).toHaveText('Outside')
})

test('a direct history entry without this document ownership is never overwritten', async ({ page }) => {
  await prepareCatalog(page)
  await page.goto('/search')
  await expect(page.locator('.account-enter')).toHaveAttribute('title', 'test-user')
  await page.evaluate(() => {
    const { tabOwner, tabEntry, ...unknown } = history.state
    history.replaceState(unknown, '')
  })
  const settings = page.locator('.site-nav').getByRole('link', { name: '设置' })
  await settings.click()
  await expect(page).toHaveURL('/settings')
  await page.goBack()
  await expect(page).toHaveURL('/search')
  await expect(page.getByRole('searchbox')).toBeVisible()
  await page.reload()
  await expect(page.getByRole('searchbox')).toBeVisible()
  await expect(page.locator('.site-nav').getByRole('link', { name: '创意工坊' })).toHaveAttribute('aria-current', 'location')
})

test('the browser Back closes the search sheet before leaving its active branch', async ({ page }) => {
  await prepareCatalog(page)
  await page.goto('/')
  await page.getByRole('link', { name: '全局搜索' }).click()
  await expect(page).toHaveURL('/search')
  await page.getByRole('button', { name: '进阶搜索' }).click()
  const dialog = page.getByRole('dialog', { name: '进阶搜索' })
  await expect(dialog).toBeVisible()
  await page.evaluate(() => history.back())
  await expect(dialog).toHaveCount(0)
  await expect(page).toHaveURL('/search')
  await page.goBack()
  await expect(page).toHaveURL('/')
})

test('a new Tab click waits for the actual history traversal and then wins', async ({ page }) => {
  await prepareCatalog(page)
  await page.goto('/')
  await page.getByRole('link', { name: '全局搜索' }).click()
  await expect(page).toHaveURL('/search')
  await page.evaluate(() => {
    const actual = history.go.bind(history)
    history.go = delta => {
      if (typeof delta === 'number' && delta < 0) {
        history.go = actual
        Reflect.set(window, 'releaseTabProjection', () => actual(delta))
      } else actual(delta)
    }
  })
  const nav = page.locator('.site-nav')
  await nav.getByRole('link', { name: '设置' }).click()
  await page.waitForFunction(() => typeof Reflect.get(window, 'releaseTabProjection') === 'function')
  await expect(page).toHaveURL('/settings')
  await nav.getByRole('link', { name: '创意工坊' }).click()
  await page.evaluate(() => Reflect.get(window, 'releaseTabProjection')())
  await expect(page).toHaveURL('/search')
  await page.goBack()
  await expect(page).toHaveURL('/')
})

test('an unexpected real Back during a pending projection keeps the browser destination', async ({ page }) => {
  await prepareCatalog(page)
  await page.goto('/')
  await page.getByRole('link', { name: '全局搜索' }).click()
  await expect(page).toHaveURL('/search')
  await page.locator('.account-enter').click()
  await expect(page).toHaveURL('/account')
  // Hold the scripted traversal to the branch start. A real browser Back
  // to the intermediate entry is a different navigation, not permission to
  // rewrite that entry as the pending Tab.
  await page.evaluate(() => {
    const actual = history.go.bind(history)
    history.go = delta => {
      if (typeof delta === 'number' && delta < -1) {
        history.go = actual
        Reflect.set(window, 'projectionHeld', true)
      } else actual(delta)
    }
  })
  await page.locator('.site-nav').getByRole('link', { name: '设置' }).click()
  await page.waitForFunction(() => Reflect.get(window, 'projectionHeld') === true)
  await page.goBack()
  await expect(page).toHaveURL('/search')
  await expect(page.getByRole('searchbox')).toBeVisible()
  await page.goBack()
  await expect(page).toHaveURL('/')
})

test('opening a public album from Settings starts the new active branch', async ({ page }) => {
  const catalog = await prepareCatalog(page)
  await page.route('**/outside-document.html', route => route.fulfill({ contentType: 'text/html', body: '<main>Outside</main>' }))
  await page.goto('/outside-document.html')
  await page.goto('/settings')
  await page.getByRole('link', { name: '账号', exact: true }).click()
  await expect(page).toHaveURL('/account')
  await page.getByRole('button', { name: '御宅室分享链接' }).click()
  const open = page.getByRole('dialog', { name: '御宅室分享链接' })
  await open.getByRole('textbox').fill(catalog.album)
  await open.getByRole('button', { name: '打开链接' }).click()
  await expect(page).toHaveURL(catalog.album)
  await expect(page.locator('.scene-grid li').first()).toBeVisible()
  const nav = page.locator('.site-nav')
  await expect(nav.getByRole('link', { name: '创意工坊' })).toHaveAttribute('aria-current', 'location')
  await nav.getByRole('link', { name: '设置' }).click()
  await expect(page).toHaveURL('/account')
  await nav.getByRole('link', { name: '创意工坊' }).click()
  await expect(page).toHaveURL(catalog.album)
  await page.goBack()
  await expect(page).toHaveURL('/outside-document.html')
})

test('an identity reset during a held Tab projection cannot restore the old card or filter', async ({ page, context }) => {
  const titles = await filteredCatalog(page)
  await page.goto('/')
  await expect(page.locator('.account-enter')).toHaveAttribute('title', 'test-user')
  await page.getByRole('link', { name: '全局搜索' }).click()
  const query = page.getByRole('searchbox', { name: '搜索相册' })
  await query.fill('海岸')
  await query.press('Enter')
  const grid = page.locator('.album-grid a')
  await expect(grid).toHaveCount(titles.length + 2)
  const card = grid.filter({ hasText: '海岸手记 42' })
  await center(card)
  await card.focus()
  const nav = page.locator('.site-nav')
  await nav.getByRole('link', { name: '设置' }).click()
  await page.getByRole('link', { name: '账号', exact: true }).click()
  await expect(page).toHaveURL('/account')
  const other = await context.newPage()
  const otherCatalog = await prepareCatalog(other)
  await other.goto('/settings')
  await expect(other.locator('.account-enter')).toHaveAttribute('title', 'test-user')
  await page.bringToFront()
  await page.evaluate(() => {
    const actual = history.go.bind(history)
    history.go = delta => {
      if (typeof delta === 'number' && delta < 0) {
        history.go = actual
        Reflect.set(window, 'releaseIdentityProjection', () => actual(delta))
      } else actual(delta)
    }
  })
  await nav.getByRole('link', { name: '创意工坊' }).click()
  await page.waitForFunction(() => typeof Reflect.get(window, 'releaseIdentityProjection') === 'function')
  await expect(page).toHaveURL('/search')
  try {
    expect(await other.evaluate(async () => {
      const { accountSession } = await import('/src/account/browser.ts' as string) as typeof import('../../src/account/browser')
      return accountSession.signIn('z'.repeat(32))
    })).toBe(true)
    await expect(page.locator('.account-enter')).toHaveAttribute('title', '账号')
  } finally {
    await page.evaluate(() => Reflect.get(window, 'releaseIdentityProjection')())
  }
  await expect(page).toHaveURL('/search')
  await expect(query).toHaveValue('')
  await expect(grid).toHaveCount(titles.length + 3)
  await expect(card).not.toBeFocused()
  await expect.poll(() => page.evaluate(() => scrollY)).toBeLessThan(100)
  expect(otherCatalog.outside).toEqual([])
})
