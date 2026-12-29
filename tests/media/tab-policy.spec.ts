import { expect, test, type Page } from '@playwright/test'
import { prepareCatalog } from './app-catalog'
import { expectAccountWithoutResume, purchases } from './reader-actions'

const settings = (page: Page) => page.locator('.site-nav').getByRole('link', { name: '设置' })
const workshop = (page: Page) => page.locator('.site-nav').getByRole('link', { name: '创意工坊' })
const back = (page: Page) => page.locator('.app-bar').getByRole('button', { name: '返回', exact: true })

async function dedicated(page: Page, fixed: 'single' | 'multiple') {
  const catalog = await prepareCatalog(page, { fixed })
  // Intercept validated Operation delivery at the same local boundary as the
  // catalog fixture. The real connection owns filtering and grant revocation.
  await page.route('**/tests/media/app-art/network.ts', route => route.fulfill({
    contentType: 'text/javascript',
    body: `
      import { localClient as fixture } from '/tests/media/app-art/network.ts?fixture'
      import { p2p } from '/src/content/schema/user.static.js'
      window.resolved = []
      window.sceneReads = 0
      window.authorizations = []
      export const localClient = issues => class extends fixture(issues) {
        observeOperation(listener) {
          super.observeOperation(bytes => {
            if (bytes && sessionStorage.getItem('withdraw')) {
              const message = p2p.Operation.decode(bytes)
              message.source.blockedViewAndAdd = [issues[0].manifest.sourceAddress]
              bytes = p2p.Operation.encode(message).finish()
            }
            listener(bytes)
            window.lastPolicy = bytes ? (sessionStorage.getItem('withdraw') || 'allowed') : 'unavailable'
          })
        }
        async openUserChannel() {
          const channel = await super.openUserChannel()
          return { request: (method, ...args) => {
            if (method.startsWith('buy_')) window.authorizations.push(method)
            return channel.request(method, ...args)
          } }
        }
        resolveName(name) {
          window.resolved.push(name)
          return super.resolveName(name)
        }
        readFile(path, options) {
          if (path.endsWith('/data_box.hive')) window.sceneReads++
          return super.readFile(path, options)
        }
      }
    `,
  }))
  return catalog
}

async function checkScope(page: Page, catalog: Awaited<ReturnType<typeof prepareCatalog>>, names: string[]) {
  const resolved = await page.evaluate(() => Reflect.get(window, 'resolved') as string[])
  expect([...new Set(resolved)].sort()).toEqual([...names].sort())
  await expect(page.getByRole('link', { name: '探索' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: /添加来源|管理订阅/ })).toHaveCount(0)
  expect(catalog.outside).toEqual([])
  expect(await page.pageErrors()).toEqual([])
}

test.describe('single-source phone', () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } })

  test('reselecting a filtered home resets only Workshop and keeps Settings parked', async ({ page }) => {
    const catalog = await dedicated(page, 'single')
    await page.goto('/')
    const search = page.getByRole('searchbox', { name: '搜索相册' })
    const shelf = page.locator('[data-place=all-popular]')
    await expect(shelf).toBeVisible()
    await search.fill('邮局')
    await search.press('Enter')
    const card = page.locator('.album-grid a')
    await expect(card).toHaveAttribute('href', catalog.album)
    await expect(page).toHaveURL('/')
    await settings(page).tap()
    await page.getByRole('link', { name: '账号', exact: true }).tap()
    await expect(page).toHaveURL('/account')

    // The second click of a double-click must not discard the restored filter.
    await workshop(page).dblclick()
    await expect(search).toHaveValue('邮局')
    const resolutions = () => page.evaluate(() => Reflect.get(window, 'resolved') as string[])
    const before = await resolutions()
    await workshop(page).press('Enter')
    await expect(search).toHaveValue('')
    await expect(shelf).toBeVisible()
    await expect(page).toHaveURL('/')
    // Reselecting the root does not create a second filtered same-URL Back
    // entry. The other Tab remains parked instead of being part of this chain.
    expect(await resolutions()).toEqual(before)
    await settings(page).tap()
    await expect(page).toHaveURL('/account')
    await back(page).tap()
    await expect(page).toHaveURL('/settings')
    await workshop(page).tap()
    await expect(search).toHaveValue('')
    await checkScope(page, catalog, [catalog.sourceName])
    expect(await purchases(page)).toBe(0)
  })

  test('the selected scene list and its parent shelf retain separate filters across Settings', async ({ page }) => {
    const catalog = await dedicated(page, 'single')
    await page.goto('/')
    await expect(page.locator('.source-heading h2')).toHaveText(catalog.sourceTitle)
    await page.locator('[data-place=all-popular]').tap()
    await expect(page).toHaveURL('/?section=popular')
    const albums = page.getByRole('searchbox', { name: '搜索相册' })
    await albums.fill('邮局')
    await albums.press('Enter')
    const card = page.locator('.album-grid a')
    await expect(card).toHaveCount(1)
    await expect(card).toHaveAttribute('href', catalog.album)
    await card.tap()
    const find = page.getByRole('searchbox', { name: '搜索书签或场景编号' })
    await find.fill('第一封信')
    const scene = page.locator('.scene-grid a')
    await expect(scene).toHaveAttribute('href', catalog.scene)
    await settings(page).tap()
    await expect(page).toHaveURL('/settings')
    await workshop(page).tap()
    await expect(page).toHaveURL(catalog.album)
    await expect(find).toHaveValue('第一封信')
    await expect(scene).toHaveAttribute('href', catalog.scene)
    await back(page).tap()
    await expect(page).toHaveURL('/?section=popular')
    await expect(albums).toHaveValue('邮局')
    await expect(card).toHaveCount(1)
    await expect(card).toHaveAttribute('href', catalog.album)
    await checkScope(page, catalog, [catalog.sourceName])
    expect(await purchases(page)).toBe(0)
  })
})

test('a dedicated multi-source search retains page two and its exact album on return', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  const catalog = await dedicated(page, 'multiple')
  await page.goto('/')
  await expect(page.locator('.source-grid a')).toHaveText([catalog.titles[2], catalog.titles[0], catalog.titles[1]])
  await page.getByRole('link', { name: '全局搜索' }).press('Enter')
  const grid = page.locator('.album-grid a')
  await expect(grid).toHaveCount(60)
  await page.getByRole('button', { name: '下一页', exact: true }).press('Enter')
  await expect(page).toHaveURL('/search?page=2')
  await expect(grid).toHaveCount(3)
  const paths = () => grid.evaluateAll(links => links.map(el => el.getAttribute('href')!))
  const original = await paths()
  await settings(page).press('Enter')
  await expect(page).toHaveURL('/settings')
  await workshop(page).press('Enter')
  await expect(page).toHaveURL('/search?page=2')
  await expect(page.locator('.search-view')).toHaveAttribute('aria-busy', 'false')
  await expect.poll(paths).toEqual(original)
  await grid.nth(1).press('Enter')
  await expect(page).toHaveURL(original[1])
  await expect(page.locator('.scene-grid li').first()).toBeVisible()
  await back(page).press('Enter')
  await expect(page).toHaveURL('/search?page=2')
  await expect.poll(paths).toEqual(original)
  await expect(grid.nth(1)).toBeFocused()
  await checkScope(page, catalog, catalog.names.slice(0, 3))
  expect(await purchases(page)).toBe(0)
})

for (const policy of ['withdraw', 'unavailable']) {
  test('an already read scene cannot be restored after a policy change in Settings: ' + policy, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    const catalog = await dedicated(page, 'single')
    await page.goto(catalog.scene)
    const consent = page.getByTestId('confirm-scene')
    await consent.click()
    const frame = page.locator('.reader-action img')
    await expect(frame).toBeInViewport()
    await expect(frame).toHaveJSProperty('naturalWidth', 864)
    await page.locator('.reader-balance').click()
    await expectAccountWithoutResume(page, catalog.scene)
    // Preserve the real positive History eligibility before changing the policy.
    const eligibleResume = () => page.evaluate(async () => {
      const { resumeFor } = await import('/src/records/scope.ts' as string)
      const { previewSourceNames } = await import('/src/app/runtime.ts' as string)
      return resumeFor(previewSourceNames())?.path ?? null
    })
    await expect.poll(eligibleResume).toBe(catalog.scene)
    const profile = page.url()
    await settings(page).click()
    await expect(page).toHaveURL('/settings')
    await expect(frame).toHaveCount(0)
    const activity = () => page.evaluate(() => ({
      scenes: Reflect.get(window, 'sceneReads'), names: Reflect.get(window, 'resolved'),
      sent: Reflect.get(window, 'authorizations'), purchases: Number(localStorage.getItem('test-purchases')),
    }))
    const before = await activity()
    expect(before).toMatchObject({ sent: ['buy_scene'], purchases: 1 })
    expect(before.scenes).toBeGreaterThan(0)
    await page.context().setOffline(true)
    await page.waitForFunction(() => !navigator.onLine)
    await page.evaluate(result => {
      sessionStorage.setItem(result === 'withdraw' ? result : 'policy-unavailable', result)
    }, policy)
    await page.context().setOffline(false)
    await expect.poll(() => page.evaluate(() => Reflect.get(window, 'lastPolicy'))).toBe(policy)
    await workshop(page).click()
    await expect(page).toHaveURL(profile)
    await expectAccountWithoutResume(page)
    // The account deliberately has no resume card, so inspect the same real
    // scoped History eligibility after the policy actually changed.
    await expect.poll(eligibleResume).toBeNull()
    await back(page).click()
    await expect(page).toHaveURL(catalog.scene)
    await expect(page.getByRole('alert')).toHaveText('此内容暂时无法加载。')
    await expect(consent).toHaveCount(0)
    await expect(frame).toHaveCount(0)
    await expect(page.getByText(catalog.sceneTitle)).toHaveCount(0)
    expect(await activity()).toEqual(before)
    await checkScope(page, catalog, [catalog.sourceName])

    // Reinstating the same source must not reinstate the expired grant.
    await page.context().setOffline(true)
    await page.waitForFunction(() => !navigator.onLine)
    await page.evaluate(() => {
      sessionStorage.removeItem('withdraw')
      sessionStorage.removeItem('policy-unavailable')
    })
    await page.context().setOffline(false)
    await expect.poll(() => page.evaluate(() => Reflect.get(window, 'lastPolicy'))).toBe('allowed')
    await expect(consent).toBeEnabled()
    await expect(frame).toHaveCount(0)
    expect(await activity()).toMatchObject({ scenes: before.scenes, sent: ['buy_scene'], purchases: 1 })
    await checkScope(page, catalog, [catalog.sourceName])
  })
}
