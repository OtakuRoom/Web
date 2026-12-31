import { expect, test, type Page } from '@playwright/test'
import { base36 } from 'multiformats/bases/base36'
import { CID } from 'multiformats/cid'
import { sha256 } from 'multiformats/hashes/sha2'
import { prepareCatalog } from './app-catalog'
import { fixtureAccountKey, waitForFixtureOwner } from './personal-fixture'

async function prepare(page: Page, fixed?: 'single', holdOwner = false) {
  const catalog = await prepareCatalog(page, { fixed })
  // Lazy cover reads are expected while scrolling. Opening a menu must not
  // resolve another manifest, read a scene directory or load scene content.
  await page.route('**/tests/media/app-art/network.ts', route => route.fulfill({
    contentType: 'text/javascript',
    body: `
      import { localClient as fixture } from '/tests/media/app-art/network.ts?fixture'
      window.catalogReads = 0
      export const localClient = issues => {
        const counts = window.catalogSourceReads ??= issues.map(() => [0, 0, 0])
        const paths = new Map()
        issues.forEach(({ manifest }, index) => {
          paths.set(manifest.metaIpfsHash, [index, 1])
          paths.set(manifest.extendIpfsHash, [index, 2])
        })
        return class extends fixture(issues) {
          ${holdOwner ? `async openUserChannel() {
            const channel = await super.openUserChannel()
            return { ...channel, request: async (...args) => {
              if (args[0] === 'sign_in') await new Promise(resolve => window.releaseGalleryOwner = resolve)
              return channel.request(...args)
            } }
          }` : ''}
          observeOperation(listener) {
            super.observeOperation(listener)
            addEventListener('signed-head', () => listener('pending'))
          }
          async resolveName(name, options) {
            const path = await super.resolveName(name, options)
            const index = issues.findIndex(issue => issue.manifest.sourceAddress === name)
            if (index >= 0) paths.set(path, [index, 0])
            return path
          }
          readFile(path, options) {
            if (!path.endsWith('/crop_thumbnail')) window.catalogReads++
            const owner = paths.get(path)
            if (owner) counts[owner[0]][owner[1]]++
            return super.readFile(path, options)
          }
        }
      }
    `,
  }))
  await page.addInitScript(() => {
    const sends: string[] = []
    Reflect.set(window, 'sends', sends)
    Object.defineProperty(navigator, 'share', { value: async () => { sends.push('native') } })
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (url: string) => { sends.push(url) } } })
  })
  return catalog
}

const activity = (page: Page) => page.evaluate(key => ({
  reads: Reflect.get(window, 'catalogReads'),
  history: localStorage.getItem(key),
  purchases: Number(localStorage.getItem('test-purchases')),
}), fixtureAccountKey('otakuroom-history'))

test('keyboard sharing keeps the scrolled, filtered catalog and copies only the selected public album', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  const catalog = await prepare(page)
  await page.goto('/explore')
  await page.locator('.source-list .details').filter({ hasText: catalog.titles[6] }).click()
  await expect(page.locator('.preview-strip .album-tile')).toHaveCount(3)
  await expect(page.locator('.preview-strip .album-more')).toHaveCount(0)

  await page.goto('/search?_invitation=private&token=fake#secret')
  await expect(page.locator('.search-view')).toHaveAttribute('aria-busy', 'false')
  await page.getByRole('button', { name: '进阶搜索' }).click()
  const dialog = page.getByRole('dialog')
  for (const name of catalog.titles.slice(0, 2)) await dialog.getByRole('checkbox', { name }).check()
  await dialog.getByRole('button', { name: '应用', exact: true }).click()
  const grid = page.locator('.album-grid')
  await expect(grid.locator('li')).toHaveCount(42)
  const title = '末班巴士迟到了'
  const card = grid.locator('.album-tile').filter({ hasText: title })
  const link = card.locator('a')
  const path = await link.getAttribute('href')
  expect(path).toMatch(new RegExp('^/album/view/[a-z0-9]+\\?source=' + catalog.names[1] + '$'))
  await link.evaluate(el => el.scrollIntoView({ block: 'center' }))
  await link.press('Tab')
  const trigger = card.locator('button.album-more')
  await expect(trigger).toHaveAccessibleName('更多 · ' + title)
  await expect(trigger).toBeFocused()
  const position = () => trigger.evaluate(el => {
    const { x, y } = el.getBoundingClientRect()
    return { x, y, scrollY, url: location.href, filters: history.state.gallery }
  })
  const before = await position()
  expect(before.scrollY).toBeGreaterThan(0)
  const initial = await activity(page)
  expect(initial.reads).toBeGreaterThan(0)
  expect(initial).toMatchObject({ history: null, purchases: 0 })
  await page.keyboard.press('Enter')
  await expect(dialog.locator('.sheet-content button')).toHaveText(['生成分享链接', '添加到关注列表'])
  await expect(dialog.getByRole('button', { name: '生成分享链接', exact: true })).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.locator('dialog[open]')).toHaveCount(1)
  await expect(dialog.getByRole('button', { name: '复制链接', exact: true })).toBeFocused()
  expect(await position()).toEqual(before)
  const sends = () => page.evaluate(() => Reflect.get(window, 'sends'))
  expect(await sends()).toEqual([])
  await page.keyboard.press('Enter')
  await expect(dialog.getByRole('status')).toHaveText('链接已复制')
  expect(await sends()).toEqual(['https://web.otakuroom.net' + path])
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  await expect(trigger).toBeFocused()
  expect(await position()).toEqual(before)
  await expect(grid.locator('li')).toHaveCount(42)
  expect(await activity(page)).toEqual(initial)
  expect(catalog.outside).toEqual([])
})

test.describe('single-source phone', () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } })

  test('a shelf action saves the album and undo restores the last removed card across reload', async ({ page }) => {
    const catalog = await prepare(page, 'single')
    await page.goto('/')
    await expect(page.locator('.search-view')).toHaveAttribute('aria-busy', 'false')
    const initial = await activity(page)
    expect(initial).toEqual({ reads: expect.any(Number), history: null, purchases: 0 })
    const name = '更多 · ' + catalog.albumTitle
    const trigger = page.locator('[data-shelf=popular]').getByRole('button', { name, exact: true })
    await expect(trigger).toBeVisible()
    const size = (await trigger.boundingBox())!
    expect(Math.min(size.width, size.height)).toBeGreaterThanOrEqual(44)
    await trigger.tap()
    const dialog = page.getByRole('dialog')
    await dialog.getByRole('button', { name: '添加到关注列表', exact: true }).tap()
    const saved = page.locator('[data-shelf=watchlist]')
    await expect(saved.locator('a')).toHaveAttribute('href', catalog.album)
    await expect(dialog).toHaveCount(0)
    await expect(trigger).toBeFocused()
    const favorites = () => page.evaluate(key => JSON.parse(localStorage.getItem(key) ?? '[]'), fixtureAccountKey('otakuroom-favorites'))
    const entry = await favorites()
    expect(entry).toMatchObject([{ path: catalog.album, title: catalog.albumTitle,
      album: { identity: 'edition-0', version: 1, signer: expect.any(String) } }])
    await saved.getByRole('button', { name, exact: true }).tap()
    await dialog.getByRole('button', { name: '从关注列表移除', exact: true }).tap()
    await expect(saved).toHaveCount(0)
    await expect(page.locator('[data-shelf=popular] button.album-more').first()).toBeFocused()
    expect(await favorites()).toEqual([])
    await page.getByRole('button', { name: '撤销', exact: true }).tap()
    await expect(saved.locator('a')).toHaveAttribute('href', catalog.album)
    expect(await favorites()).toEqual(entry)
    await expect(saved.getByRole('button', { name, exact: true })).toBeFocused()
    await expect(page).toHaveURL('/')
    expect(await activity(page)).toEqual(initial)
    expect(await page.evaluate(() => Reflect.get(window, 'sends'))).toEqual([])
    await page.reload()
    await expect(saved.locator('a')).toHaveAttribute('href', catalog.album)
    expect(await favorites()).toEqual(entry)
    expect(catalog.outside).toEqual([])
  })
})

test('undo keeps the full album in view after a shelf reappears above it', async ({ page }) => {
  const catalog = await prepare(page, 'single')
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  await waitForFixtureOwner(page)
  const card = page.locator('.album-grid .album-tile').nth(6)
  const trigger = card.locator('.album-more')
  await card.evaluate(el => scrollBy(0, el.getBoundingClientRect().top - 605))
  const dialog = page.getByRole('dialog')
  const shelf = page.locator('[data-shelf=watchlist]')
  await page.evaluate(async () => {
    const { personalScope } = await import('/src/account/personalScope.ts' as string) as typeof import('../../src/account/personalScope')
    let observed = false
    let clickedScope: typeof personalScope.value
    function capture(event: MouseEvent) {
      const more = document.querySelectorAll('.album-grid .album-tile')[6]?.querySelector('.album-more')
      if (!more || !(event.target instanceof Node) || !more.contains(event.target)) return
      observed = true
      clickedScope = personalScope.value
      document.removeEventListener('click', capture, true)
    }
    function arm() {
      document.removeEventListener('click', capture, true)
      observed = false
      clickedScope = undefined
      document.addEventListener('click', capture, true)
    }
    arm()
    Reflect.set(window, 'galleryUndoMenuScope', {
      arm,
      read: () => ({
        moreClickObserved: observed,
        scopePresentAtClick: !!clickedScope,
        fixtureOwnerAtClick: clickedScope?.kind === 'account' && clickedScope.key === 'test-user',
        sameScopeAsClick: !!clickedScope && personalScope.value === clickedScope,
      }),
      dispose() {
        document.removeEventListener('click', capture, true)
        clickedScope = undefined
        Reflect.deleteProperty(window, 'galleryUndoMenuScope')
      },
    })
  }).catch(() => {})
  async function observeMenu(details = false) {
    let clearObservationTimeout = () => {}
    try {
      return await Promise.race([page.evaluate(async ({ source, details }) => {
        const { personalScope } = await import('/src/account/personalScope.ts' as string) as typeof import('../../src/account/personalScope')
        const menu = document.querySelector<HTMLDialogElement>('dialog.album-actions')
        const tile = document.querySelectorAll('.album-grid .album-tile')[6]
        const more = tile?.querySelector<HTMLButtonElement>('.album-more')
        const action = menu?.querySelector<HTMLElement>('.menu-items [data-intent^="follow:"]')
        const active = document.activeElement
        const observation = Reflect.get(window, 'galleryUndoMenuScope')
        const status = {
          ...(typeof observation?.read === 'function' ? observation.read() : { moreClickObserved: false }),
          fixtureOwner: personalScope.value?.kind === 'account' && personalScope.value.key === 'test-user',
          targetPresent: !!more?.isConnected,
          targetFocused: active === more,
          menuMounted: !!menu,
          menuOpen: menu?.open === true,
          menuFocused: !!active && !!menu?.contains(active),
          shareChoice: !!menu?.querySelector('.menu-items button:not([data-intent])'),
          addChoice: !!action?.dataset.intent?.startsWith('follow:add:'),
          otherChoice: !!action && !action.dataset.intent?.startsWith('follow:add:'),
          conflictChoice: !!menu?.querySelector('.menu-items [role="status"]:not(.owner-reopen-hint)'),
        }
        if (!details) return status
        const { currentPolicy, pendingPolicy, previewSourceNames } = await import('/src/app/runtime.ts' as string) as typeof import('../../src/app/runtime')
        const { favorites, favoritesUnavailable } = await import('/src/records/storage.ts' as string) as typeof import('../../src/records/storage')
        const link = tile?.querySelector<HTMLAnchorElement>('a.gallery-link')
        return { ...status,
          expectedRoute: location.pathname === '/' && !location.search && !location.hash,
          policyReady: !!currentPolicy.value && !pendingPolicy.value,
          sourceAllowed: previewSourceNames().includes(source),
          targetSourceMatches: !!link && new URL(link.href).searchParams.get('source') === source,
          languageMatches: document.documentElement.lang === 'zh-Hans',
          emptyFavorites: favorites.value.length === 0,
          favoritesUnavailable: favoritesUnavailable.value,
        }
      }, { source: catalog.sourceName, details }), new Promise<undefined>(resolve => {
        const timeout = setTimeout(() => resolve(undefined), 1000)
        clearObservationTimeout = () => clearTimeout(timeout)
      })])
    } catch { /* A closed or unresponsive synthetic page has no diagnostic. */ }
    finally { clearObservationTimeout() }
  }
  try {
    await trigger.click()
    const opened = await observeMenu()
    try {
      // An open menu never inherits a later personal owner. If the actual
      // click opened it before verification, follow the normal public-only
      // path once: let the owner settle, close it and open it explicitly.
      if (opened?.moreClickObserved === true && opened.scopePresentAtClick === false &&
          opened.menuOpen && opened.shareChoice && !opened.addChoice && !opened.otherChoice && !opened.conflictChoice) {
        await waitForFixtureOwner(page)
        await expect(dialog.locator('.menu-items button')).toHaveText(['生成分享链接'])
        await dialog.getByRole('button', { name: '关闭', exact: true }).click()
        await expect(dialog).toHaveCount(0)
        await expect(trigger).toBeFocused()
        await page.evaluate(() => Reflect.get(window, 'galleryUndoMenuScope')?.arm())
        await trigger.click()
        expect(await observeMenu()).toMatchObject({
          moreClickObserved: true, scopePresentAtClick: true, fixtureOwnerAtClick: true,
          sameScopeAsClick: true, menuOpen: true, addChoice: true,
        })
      }
      await dialog.getByRole('button', { name: '添加到关注列表' }).click()
    } catch (error) {
      console.info('Gallery undo menu failure after More', opened ?? { unavailable: true })
      const returned = await observeMenu(true)
      console.info('Gallery undo menu failure after Add', returned ?? { unavailable: true })
      throw error
    }
  } finally {
    await page.evaluate(() => Reflect.get(window, 'galleryUndoMenuScope')?.dispose()).catch(() => {})
  }
  await expect(shelf).toBeVisible()
  await trigger.click()
  await dialog.getByRole('button', { name: '从关注列表移除' }).click()
  await expect(shelf).toHaveCount(0)
  const top = (await card.boundingBox())!.y
  await page.getByRole('button', { name: '撤销', exact: true }).click()
  await expect(shelf).toBeVisible()
  await expect(trigger).toBeFocused()
  await expect.poll(async () => Math.abs((await card.boundingBox())!.y - top)).toBeLessThan(2)
  const box = (await card.boundingBox())!
  expect(box.y + box.height).toBeLessThan((await page.locator('.site-nav').boundingBox())!.y)
  expect(catalog.outside).toEqual([])
})

test('a slow watchlist save shows progress without interrupting a later share', async ({ page }) => {
  const catalog = await prepare(page, 'single')
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/search')
  const trigger = page.locator('.album-grid .album-more').first()
  await expect(trigger).toBeVisible()
  await page.evaluate(key => new Promise<void>(started => {
    void navigator.locks.request(key, () => new Promise<void>(release => {
      window.addEventListener('release-edit', () => release(), { once: true })
      started()
    }))
  }), fixtureAccountKey('otakuroom-favorites'))
  const dialog = page.getByRole('dialog')
  await trigger.click()
  await dialog.getByRole('button', { name: '添加到关注列表' }).click()
  await expect(page.locator('.favorite-notice')).toContainText('正在保存关注更改', { timeout: 2000 })
  await trigger.click()
  await expect(dialog.getByRole('button', { name: '添加到关注列表' })).toBeDisabled()
  await dialog.getByRole('button', { name: '生成分享链接' }).click()
  const copy = dialog.getByRole('button', { name: '复制链接' })
  await expect(copy).toBeFocused()
  await page.evaluate(() => dispatchEvent(new Event('release-edit')))
  await expect(page.locator('.favorite-notice')).toContainText('已添加到关注列表')
  await expect(copy).toBeFocused()
  await copy.click()
  const path = await page.locator('.album-grid a').first().getAttribute('href')
  expect(await page.evaluate(() => Reflect.get(window, 'sends'))).toEqual(['https://web.otakuroom.net' + path])
  await page.keyboard.press('Escape')
  await expect(trigger).toBeFocused()
  expect((await activity(page)).purchases).toBe(0)
  expect(catalog.outside).toEqual([])
})

test('Back cancels an upgrade and only a new explicit confirmation replaces the saved edition', async ({ page }) => {
  const catalog = await prepare(page)
  const signer = CID.parse(catalog.sourceName, base36).toString()
  const old = CID.createV1(0x55, await sha256.digest(new TextEncoder().encode('edition-1/1')))
  const saved = {
    path: '/album/view/' + old + '?source=' + catalog.sourceName, title: '列车初版',
    album: { signer, identity: 'edition-1', version: 1 },
  }
  await page.addInitScript(({ key, row }) => localStorage.setItem(key, JSON.stringify([row])),
    { key: fixtureAccountKey('otakuroom-favorites'), row: saved })
  await page.goto('/search?page=2')
  await waitForFixtureOwner(page)
  // All nine permitted sources must be present before counting menu activity.
  await expect(page.locator('.grid-heading .muted')).toHaveText('85')
  await expect(page.locator('.search-view')).toHaveAttribute('aria-busy', 'false')
  const sourceReads = () => page.evaluate(() => Reflect.get(window, 'catalogSourceReads'))
  const expectedReads = Array.from({ length: 9 }, () => [1, 1, 1])
  expect(await sourceReads()).toEqual(expectedReads)
  const before = await activity(page)
  expect(before).toEqual({ reads: 27, history: null, purchases: 0 })
  const entries = () => page.evaluate(key => JSON.parse(localStorage.getItem(key)!), fixtureAccountKey('otakuroom-favorites'))
  const dialog = page.getByRole('dialog')
  const card = page.locator('.album-grid .album-tile').filter({ hasText: '穿过风之谷地的列车' })
  const review = async () => {
    await page.locator('.pagination button').first().click()
    await card.hover()
    await card.locator('.album-more').click()
    await dialog.getByRole('button', { name: '更新关注' }).click()
    await expect(dialog.locator('.edition span')).toHaveText(['v1', 'v2'])
    await expect(dialog.getByRole('button', { name: '取消' })).toBeFocused()
    await expect(dialog).toContainText(signer)
    expect(await entries()).toEqual([saved])
    expect(await activity(page)).toEqual(before)
    expect(await sourceReads()).toEqual(expectedReads)
  }
  await review()
  await page.goBack()
  await expect(page).toHaveURL('/search?page=2')
  await expect(dialog).toHaveCount(0)
  await review()
  const path = await card.locator('a').getAttribute('href')
  await dialog.getByRole('button', { name: '更新关注' }).click()
  await expect(page.locator('.favorite-notice')).toContainText('已更新关注')
  expect(await entries()).toEqual([{ path, title: '穿过风之谷地的列车', album: { ...saved.album, version: 2 } }])
  expect(await activity(page)).toMatchObject({ history: null, purchases: 0 })
  expect(catalog.outside).toEqual([])
})

test('a newly announced policy takes an open album share out of circulation', async ({ page }) => {
  const catalog = await prepare(page, 'single')
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  await page.locator('.album-grid .album-more').first().click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: '生成分享链接' }).click()
  await expect(dialog.getByRole('button', { name: '复制链接' })).toBeFocused()
  await page.evaluate(() => dispatchEvent(new Event('signed-head')))
  await expect(dialog).toHaveCount(0)
  expect(await page.evaluate(() => Reflect.get(window, 'sends'))).toEqual([])
  expect(await activity(page)).toMatchObject({ history: null, purchases: 0 })
  expect(catalog.outside).toEqual([])
})

test('a public album menu stays public through first account confirmation', async ({ page }) => {
  const catalog = await prepare(page, 'single', true)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  await page.waitForFunction(() => Reflect.has(window, 'releaseGalleryOwner'))
  await page.locator('.album-grid .album-more').first().click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.locator('.menu-items button')).toHaveText(['生成分享链接'])
  await page.evaluate(() => Reflect.get(window, 'releaseGalleryOwner')())
  await waitForFixtureOwner(page)
  await expect(dialog.locator('.menu-items button')).toHaveText(['生成分享链接'])
  await dialog.getByRole('button', { name: '生成分享链接' }).click()
  await expect(dialog.getByRole('button', { name: '复制链接' })).toBeFocused()
  await page.evaluate(() => dispatchEvent(new Event('signed-head')))
  await expect(dialog).toHaveCount(0)
  expect(await page.evaluate(() => Reflect.get(window, 'sends'))).toEqual([])
  expect(await activity(page)).toMatchObject({ history: null, purchases: 0 })
  expect(catalog.outside).toEqual([])
})
