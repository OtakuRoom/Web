import { expect, test, type Page } from '@playwright/test'
import { base36 } from 'multiformats/bases/base36'
import { CID } from 'multiformats/cid'
import { serveCatalog } from './catalog-fixture'
import { albumPath, fixtureCid, fixtureModule, holdAccount, purchases, scenePath, sourceName } from './reader-actions'
import { fixtureAccountKey, waitForFixtureOwner } from './personal-fixture'

const progressKey = 'otakuroom-last-read-v1:"test-user"'
const edition = { identity: 'fixture', version: 1, signer: CID.parse(sourceName, base36).toString() }
const saved = JSON.stringify({ path: scenePath('frame-97'), title: '海风', edition })
const finale = '归航之前的最后一封信'.repeat(8)
const titles: Record<number, string> = { 2: '', 96: '海风', 97: '海风', 501: '501', 611: finale }
const card = (page: Page, n: number) => page.locator('li[data-place="scene-frame-' + n + '"]')
const visits = (page: Page) => page.evaluate(key => JSON.parse(localStorage.getItem(key) ?? '[]')
  .map((item: { path: string }) => item.path), fixtureAccountKey('otakuroom-history'))

async function directory(page: Page, empty = false, holdOwner = false, numericConflict = false) {
  const frames = Array.from({ length: 611 }, (_, i) => {
    const n = i + 1, identity = 'frame-' + n
    return { identity, ipfsHash: fixtureCid(identity), version: 1, actionNum: 1, kind: n === 501 ? 3 : 0,
      bookmark: empty ? '' : numericConflict && n === 502 ? '501' : titles[n] ?? '第 ' + n + ' 话' }
  })
  const fixture = holdOwner ? fixtureModule.replace('await accountSession.start()', `
    await new Promise(done => window.finishBookmarkLogin = done)
    await accountSession.start()
  `) : fixtureModule
  await serveCatalog(page, fixture + `
    Object.assign(album, ${JSON.stringify(edition)}, { sceneNum: 611 })
    scenes.splice(0, scenes.length, ...${JSON.stringify(frames)})
    const read = loadSceneContent
    loadSceneContent = (...args) => {
      localStorage.setItem('test-bookmark-content', args[0].identity)
      return read(...args)
    }
  `, 'cn')
  const panel = page.getByRole('dialog', { name: '书签' })
  return {
    trigger: page.getByRole('button', { name: empty ? '书签' : '书签 610', exact: true }),
    panel, rows: panel.getByRole('button', { name: /^场景 / }),
    pages: panel.getByRole('combobox', { name: '书签分页' }),
    scenes: page.getByRole('combobox', { name: '场景分页' }),
    primary: page.locator('[data-place=album-open]'),
  }
}

async function located(page: Page, n: number) {
  await expect(page.getByRole('dialog')).toHaveCount(0)
  const item = card(page, n)
  await expect(item).toBeFocused()
  await expect(item).toHaveAttribute('tabindex', '-1')
  await expect(item).toBeInViewport({ ratio: 1 })
  await expect(item.getByRole('link')).toHaveAttribute('href', scenePath('frame-' + n))
  await page.keyboard.press('Enter')
  await expect(item).toBeFocused()
}

test.use({ hasTouch: true, contextOptions: { reducedMotion: 'reduce' } })
test.afterEach(async ({ page }) => {
  expect(await page.evaluate(() => localStorage.getItem('test-bookmark-content'))).toBeNull()
  expect(await purchases(page)).toBe(0)
})

test('touch locates duplicate and numeric bookmarks across scene pages and filters, including cold Back', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const { trigger, panel, rows, pages, scenes, primary } = await directory(page)
  await page.goto(albumPath)
  await expect(trigger).toHaveAttribute('aria-haspopup', 'dialog')
  await trigger.tap()
  await expect(rows).toHaveCount(48)
  await expect(rows.nth(1)).toHaveAccessibleName('场景 3 · 第 3 话')
  await expect(pages.locator('option')).toHaveCount(13)
  await panel.getByRole('button', { name: '下一页' }).tap()
  await expect(rows.nth(46)).toHaveAccessibleName('场景 96 · 海风')
  await expect(rows.last()).toHaveAccessibleName('场景 97 · 海风')
  await rows.nth(46).tap()
  await located(page, 96)
  await expect(scenes).toHaveValue('0')

  const search = page.getByRole('searchbox', { name: '搜索书签或场景编号' })
  const image = page.getByRole('button', { name: '图片', exact: true })
  await search.fill('海风')
  await image.tap()
  await trigger.tap()
  await pages.selectOption('1')
  await panel.getByRole('button', { name: '场景 97 · 海风', exact: true }).tap()
  await located(page, 97)
  await expect(search).toHaveValue('海风')
  await expect(image).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('.scene-grid li')).toHaveCount(2)

  await trigger.tap()
  await pages.selectOption('10')
  const hidden = panel.getByRole('button', { name: '场景 501 · 501 · 定位时清除筛选', exact: true })
  await expect(hidden).toBeVisible()
  await panel.getByRole('button', { name: '关闭' }).tap()
  await expect(trigger).toBeFocused()
  await expect(search).toHaveValue('海风')
  await expect(image).toHaveAttribute('aria-pressed', 'true')
  await trigger.tap()
  await pages.selectOption('10')
  await hidden.tap()
  await located(page, 501)
  const center = await card(page, 501).evaluate(el => {
    const box = el.getBoundingClientRect()
    return Math.abs(box.top + box.height / 2 - innerHeight / 2)
  })
  expect(center).toBeLessThan(60)
  await expect(search).toHaveValue('')
  await expect(page.getByRole('button', { name: '全部', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await expect(scenes).toHaveValue('5')
  await expect(primary).toHaveText('打开')
  await expect(page).toHaveURL(albumPath)
  await expect.poll(() => visits(page)).toEqual([albumPath])

  const release = await holdAccount(page)
  await card(page, 501).getByRole('link').tap()
  await expect(page).toHaveURL(scenePath('frame-501'))
  await page.locator('.reader-options').click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await release()
  await page.keyboard.press('Escape')
  const consent = page.getByTestId('confirm-scene')
  await expect(consent).toBeEnabled()
  await Promise.all([page.waitForEvent('load'), page.evaluate(() => location.reload())])
  await expect(consent).toBeEnabled()
  await page.goBack()
  await expect(page).toHaveURL(albumPath)
  await expect(scenes).toHaveValue('5')
  await located(page, 501)
  expect(await page.evaluate(key => localStorage.getItem(key), progressKey)).toBeNull()
})

test('distinguishes an original scene number from a different numeric bookmark', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const { trigger, panel, pages } = await directory(page, false, false, true)
  await page.goto(albumPath)
  const search = page.getByRole('searchbox', { name: '搜索书签或场景编号' })
  const image = page.getByRole('button', { name: '图片', exact: true })
  await search.fill('501')
  await expect(page.locator('.scene-grid li')).toHaveCount(2)
  await expect(card(page, 501)).toHaveAttribute('aria-posinset', '501')
  await expect(card(page, 501).getByRole('link')).toHaveAccessibleName('场景 501')
  await expect(card(page, 502)).toHaveAttribute('aria-posinset', '502')
  await expect(card(page, 502).getByRole('link')).toHaveAccessibleName('场景 502 · 501')
  await image.tap()
  await expect(page.locator('.scene-grid li')).toHaveCount(1)
  await expect(card(page, 501)).toHaveCount(0)
  await expect(card(page, 502)).toHaveAttribute('aria-posinset', '502')
  await trigger.tap()
  await pages.selectOption('10')
  await expect(panel.getByRole('button', { name: '场景 501 · 501 · 定位时清除筛选', exact: true })).toBeVisible()
  await panel.getByRole('button', { name: '场景 502 · 501', exact: true }).tap()
  await located(page, 502)
  await expect(search).toHaveValue('501')
  await expect(image).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('.scene-grid li')).toHaveCount(1)
  await expect(page).toHaveURL(albumPath)
})

test('keyboard jumps leave the explicit scene and the separate last-read action intact', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  const { trigger, panel, rows, pages, scenes, primary } = await directory(page)
  await page.addInitScript(({ key, saved }) => localStorage.setItem(key, saved), { key: progressKey, saved })
  const url = albumPath + '&scene=frame-611'
  await page.goto(url)
  await expect(card(page, 611)).toBeFocused()
  await waitForFixtureOwner(page)
  await trigger.focus()
  const top = await page.evaluate(() => scrollY)
  await page.keyboard.press('Enter')
  const last = panel.getByRole('button', { name: '最近阅读：97/611', exact: true })
  try {
    await expect(last).toBeVisible()
  } catch (error) {
    let timeout: number | undefined
    try {
      const diagnostic = page.evaluate(async ({ key, expected, route, scene, source, book, edition }) => {
        const dialog = document.querySelector('dialog[open]')
        const recent = dialog?.querySelector('.bookmark.recent')
        const focus = document.activeElement
        const state = {
          routeMatches: location.pathname + location.search + location.hash === route,
          bookmarkDialog: !!dialog?.querySelector('.bookmark-pages'),
          recentButton: !!recent,
          recentLabelMatches: recent?.getAttribute('aria-label') === '最近阅读：97/611',
          triggerFocused: !!focus?.matches('.bookmark-trigger'),
          explicitCardFocused: !!focus?.closest('[data-place="scene-frame-611"]'),
          storedMatches: localStorage.getItem(key) === expected,
        }
        try {
          const { personalScope } = await import('/src/account/personalScope.ts' as string) as typeof import('../../src/account/personalScope')
          const { owner, waiting, inScope } = await import('/src/records/scope.ts' as string) as typeof import('../../src/records/scope')
          const { lastReadForAlbum } = await import('/src/records/storage.ts' as string) as typeof import('../../src/records/storage')
          const { canReadScenes, previewSourceNames } = await import('/src/app/runtime.ts' as string) as typeof import('../../src/app/runtime')
          return { ...state, confirmed: personalScope.value?.kind === 'account' && owner.value === 'test-user',
            resumeAllowed: canReadScenes() && !waiting.value && previewSourceNames().includes(source) && inScope(scene),
            matchingProgress: lastReadForAlbum('test-user', { ...edition, sourceName: source, ipfsHash: book })?.path === scene }
        } catch { return { ...state, modulesUnavailable: true } }
      }, { key: progressKey, expected: saved, route: url, scene: scenePath('frame-97'), source: sourceName,
        book: fixtureCid('reader-album'), edition }).catch(() => undefined)
      const facts = await Promise.race([diagnostic, new Promise<undefined>(resolve => { timeout = setTimeout(resolve, 1000) })])
      console.info('Scene bookmark return diagnostics:', JSON.stringify(facts ?? { unavailable: true }))
    } catch { /* Preserve the original assertion failure. */ }
    finally {
      if (timeout !== undefined) clearTimeout(timeout)
      throw error
    }
  }
  await pages.selectOption('12')
  await expect(rows).toHaveCount(34)
  await expect(rows.last()).toHaveAccessibleName('场景 611 · ' + finale)
  await page.keyboard.press('Escape')
  await expect(trigger).toBeFocused()
  expect(await page.evaluate(() => scrollY)).toBe(top)
  await expect(scenes).toHaveValue('6')

  await trigger.press('Enter')
  await last.press('Enter')
  await located(page, 97)
  await expect(scenes).toHaveValue('1')
  await expect(card(page, 97).getByRole('link')).toHaveAccessibleName(/最近阅读/)
  await expect(primary).toHaveAccessibleName(/打开\s*611/)
  await trigger.press('Enter')
  await pages.selectOption('12')
  await rows.last().press('Enter')
  await located(page, 611)
  await expect(card(page, 611).getByRole('link')).toHaveAttribute('aria-current', 'location')
  await expect(page).toHaveURL(url)
  await expect.poll(() => visits(page)).toEqual([albumPath])
  expect(await page.evaluate(key => localStorage.getItem(key), progressKey)).toBe(saved)
})

test('an unmarked album offers a jump only for matching reading progress', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const { trigger, panel, rows, primary } = await directory(page, true)
  await page.goto(albumPath)
  await expect(primary).toHaveText('打开')
  await expect(page.getByRole('button', { name: /^书签/ })).toHaveCount(0)
  await page.evaluate(({ key, saved }) => localStorage.setItem(key, saved), { key: progressKey, saved })
  await page.reload()
  await expect(primary).toHaveAccessibleName(/继续阅读\s*97/)
  await trigger.click()
  await expect(rows).toHaveCount(0)
  await panel.getByRole('button', { name: '最近阅读：97/611', exact: true }).click()
  await located(page, 97)
  await expect(page).toHaveURL(albumPath)
})

test('Undo in another tab restores the last-read shortcut without reopening the sheet', async ({ page, context }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const { trigger, panel, primary } = await directory(page, true)
  await page.addInitScript(({ key, saved }) => localStorage.setItem(key, saved), { key: progressKey, saved })
  await page.goto(albumPath)
  await expect(primary).toHaveAccessibleName(/继续阅读\s*97/)
  await trigger.press('Enter')
  await expect(panel).toBeVisible()

  const peer = await context.newPage()
  await directory(peer, true)
  await peer.goto('/history')
  await peer.locator('[data-intent="forget:' + albumPath + '"]').click()
  await peer.locator('[data-intent=confirm-history]').click()
  await expect(trigger).toHaveCount(0)
  await expect(panel).toHaveCount(0)
  const search = page.getByRole('searchbox', { name: '搜索书签或场景编号' })
  await search.fill('97')
  await expect(search).toBeFocused()

  await peer.locator('[data-intent=undo-history]').click()
  await expect(trigger).toHaveAttribute('aria-expanded', 'false')
  await expect(panel).toHaveCount(0)
  await expect(search).toBeFocused()
  await expect(search).toHaveValue('97')
  await trigger.press('Enter')
  await expect(panel.getByRole('button', { name: '最近阅读：97/611' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(trigger).toBeFocused()
})

test('a late initial account confirmation does not reclaim bookmark focus', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  const { trigger, panel, primary } = await directory(page, false, true)
  await page.addInitScript(({ key, saved }) => localStorage.setItem(key, saved), { key: progressKey, saved })
  const url = albumPath + '&scene=frame-611'
  await page.goto(url)
  await page.waitForFunction(() => Reflect.has(window, 'finishBookmarkLogin'))
  await expect(card(page, 611)).toBeFocused()
  await trigger.focus()
  await expect(trigger).toBeFocused()
  await page.evaluate(() => Reflect.get(window, 'finishBookmarkLogin')())
  await waitForFixtureOwner(page)
  // Observe the actual scheduled selection work after confirmation.
  await page.evaluate(() => new Promise<void>(done => requestAnimationFrame(() => done())))
  await expect(trigger).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(panel.getByRole('button', { name: '最近阅读：97/611', exact: true })).toBeVisible()
  await expect(primary).toHaveAccessibleName(/打开\s*611/)
  await expect(page).toHaveURL(url)
  expect(await page.evaluate(key => localStorage.getItem(key), progressKey)).toBe(saved)
})
