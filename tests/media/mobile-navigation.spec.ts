import { expect, test, type Page } from '@playwright/test'
import { prepareCatalog } from './app-catalog'
import { holdVisit } from './visit-lock'
import { fixtureSigner } from './reader-fixture'
import { albumCid, albumPath, confirmScene, fixtureCid, fixtureModule, ordinaryScene, purchases, scenePath } from './reader-actions'
import { fixtureAccountKey } from './personal-fixture'

const second = fixtureCid('second-album')
const scenes = Array.from({ length: 42 }, (_, i) => ({
  identity: 'item' + i, bookmark: 'Page ' + (i + 1), ipfsHash: fixtureCid('item' + i), version: 1, kind: 0, actionNum: 1,
}))
const fixture = fixtureModule.replace(/const scenes=\[.*\]/, 'const scenes=' + JSON.stringify(scenes))
  .replace('loadAlbum=async()=>({source,album,scenes})', `loadAlbum=async cid=>({
    source,album:{...album,ipfsHash:cid,sceneNum:scenes.length},scenes:cid===album.ipfsHash?scenes:
      ${JSON.stringify(scenes.map((item, i) => ({ ...item, ipfsHash: fixtureCid('other-' + i) })))}
  })`)

async function installReader(page: Page) {
  await page.route('**/src/app/runtime.ts*', route => route.fulfill({ contentType: 'text/javascript', body: fixture }))
  await page.addInitScript(() => localStorage.setItem('otakuroom-language', 'en'))
}

test('two app destinations and six workshop controls keep selection visible across phone and desktop', async ({ page }) => {
  const catalog = await prepareCatalog(page)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  const nav = page.locator('.site-nav')
  const tabs = page.locator('.workshop-tabs .tab')
  await expect(nav.locator('a')).toHaveText(['创意工坊', '设置'])
  await expect(tabs).toHaveCount(6)
  const titles = ['订阅', '探索', '分类', '全局搜索', '关注', '历史记录']
  for (const [i, title] of titles.entries()) await expect(tabs.nth(i)).toHaveAccessibleName(title)
  await expect(page.locator('.source-grid a')).toHaveText(catalog.titles.slice(0, 6))
  await expect(page.locator('main a[href^="/album/"]')).toHaveCount(0)
  await expect(nav.locator('[aria-current]')).toHaveText('创意工坊')
  expect(await nav.evaluate(el => el.getBoundingClientRect().bottom)).toBe(844)
  const selected = page.locator('.workshop-tabs .tab[aria-current]')
  const indicator = () => selected.evaluate(el => getComputedStyle(el, '::after').height)
  await expect(selected).toHaveAccessibleName('订阅')
  expect(await indicator()).toBe('3px')
  await tabs.nth(1).click()
  await expect(selected).toHaveAccessibleName('探索')
  await expect(page.locator('.source-list .details')).toHaveCount(6)
  await expect(page.locator('.source-list .album-tile')).toHaveCount(0)
  await tabs.nth(2).press('ArrowDown')
  const categories = page.locator('.category-list a')
  await expect(categories).toHaveCount(8)
  await expect(categories.first()).toBeFocused()
  await page.keyboard.press('ArrowDown')
  await expect(categories.nth(1)).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(tabs.nth(2)).toBeFocused()
  await tabs.nth(2).click()
  await page.getByRole('link', { name: '漫画', exact: true }).click()
  await expect(page).toHaveURL('/categories/manga')
  await expect(selected).toHaveAccessibleName('漫画 · 分类')
  await expect(selected).toContainText('漫画')
  for (const [i, path] of ['/search', '/favorites', '/history'].entries()) {
    await tabs.nth(i + 3).click()
    await expect(page).toHaveURL(path)
    await expect(selected).toHaveAccessibleName(titles[i + 3])
    await expect(nav.locator('[aria-current]')).toHaveText('创意工坊')
    expect(await indicator()).toBe('3px')
  }
  await nav.getByRole('link', { name: '设置' }).click()
  await expect(nav.locator('[aria-current]')).toHaveText('设置')
  await expect(tabs).toHaveCount(0)
  await page.setViewportSize({ width: 1440, height: 900 })
  await expect(nav).toHaveCSS('width', '144px')
  await nav.getByRole('button', { name: '收起导航栏' }).click()
  await expect(nav).toHaveCSS('width', '72px')
  const workshop = nav.getByRole('link', { name: '创意工坊' })
  await workshop.click()
  await expect(page).toHaveURL('/history')
  await expect(workshop).toHaveAttribute('aria-current', 'location')
  await expect(selected).toHaveAccessibleName('历史记录')
  await tabs.nth(3).hover()
  await expect(tabs.nth(3)).not.toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
  await expect(page).toHaveURL('/history')
  await expect(selected).toHaveAccessibleName('历史记录')
  await workshop.press('Enter')
  await expect(page).toHaveURL('/')
  await expect(workshop).toHaveAttribute('aria-current', 'page')
  await expect(selected).toHaveAccessibleName('订阅')
  expect(await purchases(page)).toBe(0)
  expect(catalog.outside).toEqual([])
})

for (const direct of [true, false]) test('opening a mobile album share locates the verified scene without reading it: ' +
  (direct ? 'direct' : 'paste'), async ({ page }) => {
  const catalog = await prepareCatalog(page, { locale: 'en' })
  await page.setViewportSize({ width: 390, height: 844 })
  const path = '/album/view/' + catalog.cid + '?scene=edition-0-27'
  const link = 'https://go.otakuroom.net' + path
  if (direct) await page.goto(path)
  else {
    await page.goto('/')
    await page.getByRole('button', { name: 'OtakuRoom share link' }).click()
    const input = page.getByRole('dialog').getByRole('textbox')
    await input.fill(link)
    await page.setViewportSize({ width: 844, height: 390 })
    await expect(input).toHaveValue(link)
    await input.press('Enter')
  }
  const card = page.locator('.scene-grid li').nth(26)
  const target = card.getByRole('link')
  await expect(card).toBeFocused()
  await expect(target).toHaveAttribute('aria-current', 'location')
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(path)
  await page.keyboard.press('Tab')
  await expect(target).toBeFocused()
  await expect(target).toBeInViewport()
  await expect(page.locator('.open-client')).toHaveAttribute('href', link)
  expect(await purchases(page)).toBe(0)
  await page.goto(catalog.album + '&scene=absent')
  await expect(page.getByRole('alert')).toHaveText('This scene could not be found in the album.')
  await expect(page.locator('.scene-grid .gallery-link')).toHaveCount(36)
  await expect(page.locator('.open-client, .scene-grid [aria-current]')).toHaveCount(0)
  expect(await purchases(page)).toBe(0)
  expect(catalog.outside).toEqual([])
})

for (const [section, moveFocus] of [['favorites', false], ['history', false], ['history', true]] as const)
test('filter, focus and scroll survive an account visit in ' + section + (moveFocus ? ' then refocusing search' : ''), async ({ page }) => {
  await installReader(page)
  await page.setViewportSize({ width: 390, height: 640 })
  const entries = Array.from({ length: 32 }, (_, i) => {
    const identity = 'garden-' + i
    const entry = {
      path: albumPath.replace(albumCid, fixtureCid(identity)), title: 'Garden ' + String(i).padStart(2, '0'),
    }
    return section === 'favorites' ? { ...entry, album: { signer: fixtureSigner, identity, version: 1 } } : entry
  })
  await page.addInitScript(({ key, entries }) => {
    localStorage.setItem(key, JSON.stringify(entries))
  }, { key: fixtureAccountKey('otakuroom-' + section), entries })
  await page.goto('/' + section)
  const filter = page.locator('main .list-filter')
  const account = page.locator('.account-enter')
  async function visit() {
    const point = (await account.boundingBox())!
    await page.mouse.click(point.x + 15, point.y + 15)
    await expect(page).toHaveURL('/account')
    await expect(page.locator('.account-card')).toContainText('test-user')
    await page.getByRole('button', { name: 'Back', exact: true }).click()
    await expect(page).toHaveURL('/' + section)
    await expect(account).toBeFocused()
  }
  await filter.fill('Garden 04')
  const links = page.locator('.saved-list a')
  await expect(links).toHaveCount(1)
  const savedList = page.locator('.saved-list')
  const listView = page.getByRole('button', { name: 'List view', exact: true })
  const gridView = page.getByRole('button', { name: 'Grid view', exact: true })
  await listView.focus()
  await listView.press('Enter')
  await expect(gridView).toBeFocused()
  await expect(savedList).toHaveClass(/\brows\b/)
  await expect(filter).toHaveValue('Garden 04')
  await expect(links).toHaveText(['Garden 04'])
  await visit()
  await expect(savedList).toHaveClass(/\brows\b/)
  await expect(filter).toHaveValue('Garden 04')
  await expect(links).toHaveText(['Garden 04'])
  await gridView.focus()
  await gridView.press('Enter')
  await expect(listView).toBeFocused()
  await expect(savedList).not.toHaveClass(/\brows\b/)
  await expect(filter).toHaveValue('Garden 04')
  await expect(links).toHaveText(['Garden 04'])
  await filter.clear()
  await expect(links).toHaveCount(32)
  const anchor = page.locator('.saved-list a[href="' + entries[22].path + '"]')
  await anchor.evaluate(node => node.scrollIntoView({ block: 'center' }))
  const position = () => anchor.evaluate(node => node.getBoundingClientRect().top)
  await expect(anchor).toBeInViewport()
  await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))
  const before = await position()
  expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(0)
  await visit()
  await expect.poll(async () => Math.abs(await position() - before)).toBeLessThan(2)
  // Force the visit write to finish after Back has restored the album.
  // Moving a focused row to the front can otherwise drop focus to the body.
  const visitWrite = section === 'history' ? await holdVisit(page) : undefined
  const point = (await anchor.boundingBox())!
  await page.mouse.click(point.x + 10, point.y + 5)
  await expect(page).toHaveURL(entries[22].path)
  await visitWrite?.queued()
  await page.goBack()
  if (visitWrite) {
    await expect(anchor).toBeFocused()
    await expect(anchor).toBeInViewport()
    if (moveFocus) {
      await filter.click()
      await expect(filter).toBeFocused()
    }
    const priorScroll = await page.evaluate(() => scrollY)
    await visitWrite.finish()
    await expect(links.first()).toHaveAttribute('href', entries[22].path)
    if (moveFocus) {
      await expect(filter).toBeFocused()
      expect(await page.evaluate(() => scrollY)).toBe(priorScroll)
      return
    }
  }
  await expect(anchor).toBeFocused()
  await expect(anchor).toBeInViewport()
  await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))
  await expect.poll(async () => Math.abs(await position() - before)).toBeLessThan(2)
})

test('an unknown scene cannot enter history, open the App, or spend', async ({ page }) => {
  const catalog = await prepareCatalog(page, { locale: 'en' })
  await page.goto(catalog.scene.replace(catalog.sceneId, 'absent'))
  await expect(page.getByRole('alert')).toHaveText('This scene could not be found in the album.')
  await expect(page.locator('.open-client, .scene-reader, .publication-share')).toHaveCount(0)
  expect(await page.evaluate(key => [localStorage.getItem(key), localStorage.getItem('test-purchases')], fixtureAccountKey('otakuroom-history'))).toEqual([null, null])
  expect(catalog.outside).toEqual([])
})

test('visible pages save one position per album and account, behind explicit scene links', async ({ page }) => {
  await installReader(page)
  await page.setViewportSize({ width: 390, height: 844 })
  const scene = (index: number) => page.locator('.scene-grid li').nth(index)
  const account = (id: string) => page.evaluate(async id => {
    const { accountSession } = await import('/src/account/browser.ts' as string) as typeof import('../../src/account/browser')
    return accountSession.signIn(id.repeat(32))
  }, id)
  const latest = () => page.evaluate(() => JSON.parse(localStorage.getItem('otakuroom-last-read-v1:"test-user"') ?? '{}').path)
  async function read(path: string, before: number) {
    await expect(page).toHaveURL(path)
    await confirmScene(page, before)
    await expect(page.locator('.reader-stage img')).toBeVisible()
    await expect.poll(latest).toBe(path)
    expect(await purchases(page)).toBe(before + 1)
  }
  await page.goto(scenePath('item31'))
  expect(await latest()).toBeUndefined()
  await read(scenePath('item31'), 0)
  await page.locator('.scene-reader').press('PageDown')
  await expect(page).toHaveURL(scenePath('item32'))
  await ordinaryScene(page, 1)
  await expect.poll(latest).toBe(scenePath('item32'))
  await page.getByRole('button', { name: 'Back to album' }).click()
  await expect(scene(32)).toBeFocused()
  await expect(scene(32)).toBeInViewport()
  await page.keyboard.press('Enter')
  await expect(scene(32)).toBeFocused()
  expect(await purchases(page)).toBe(2)
  const next = scenePath('item11').replace(albumCid, second)
  await page.goto(next)
  await read(next, 2)
  await page.goto(albumPath)
  await expect(scene(32)).toBeFocused()
  await page.goto(albumPath + '&scene=item8')
  await expect(scene(8)).toBeFocused()
  await expect(scene(32)).toContainText('Last read')
  await page.goto('/history')
  await page.getByRole('button', { name: 'Scene History' }).click()
  await expect(page.locator('.saved-list a[href="' + scenePath('item32') + '"]')).toContainText('Page 33')
  await expect(page.locator('.saved-list a[href="' + scenePath('item31') + '"]')).toContainText('Page 32')
  expect(await account('z')).toBe(true)
  await page.goto(albumPath)
  await expect(page.locator('.account-enter')).toHaveAttribute('title', 'test-second-user')
  await expect(scene(0)).toBeInViewport()
  await expect(page.locator('.scene-grid [aria-current]')).toHaveCount(0)
  expect(await account('x')).toBe(true)
  await page.goto(albumPath)
  await expect(scene(32)).toBeFocused()
  await page.goto('/history')
  await page.getByRole('button', { name: 'Clear history', exact: true }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Clear all' }).click()
  await expect(page.getByText('No history yet')).toBeVisible()
  await page.goto(albumPath)
  await expect(scene(0)).toBeInViewport()
  await expect(page.locator('.scene-grid [aria-current]')).toHaveCount(0)
  expect(await latest()).toBeUndefined()
  expect(await purchases(page)).toBe(3)
})

test.describe('quick taps across routes', () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } })
  for (const saved of [false, true]) test('closing a backdrop cannot ' +
    (saved ? 'remove a favorite' : 'purchase the scene under the gift panel'), async ({ page }) => {
    await installReader(page)
    if (!saved) await page.setViewportSize({ width: 768, height: 1024 })
    if (saved) await page.addInitScript(({ path, signer, key }) => localStorage.setItem(key,
      JSON.stringify([{ path, title: '春日', album: { signer, identity: 'fixture', version: 1 } }])),
    { path: albumPath, signer: fixtureSigner, key: fixtureAccountKey('otakuroom-favorites') })
    await page.goto(saved ? '/favorites' : scenePath('item0'))
    // Gifts have a distinct top-level route. The in-reader gift panel and the
    // watchlist's link dialog both leave active controls beneath their backdrops.
    const action = saved ? page.locator('.remove-favorite') : page.getByTestId('confirm-scene')
    await expect(action).toBeEnabled()
    const trigger = saved ? page.getByRole('button', { name: 'OtakuRoom share link' }) : page.locator('.reader-toolbar .gift-enter')
    await trigger.tap()
    const dialog = page.getByRole('dialog')
    await expect(dialog).toBeVisible()
    const rect = (await action.boundingBox())!
    const x = Math.floor(rect.x + rect.width / 2), y = Math.floor(rect.y + rect.height * .32)
    const sheet = (await dialog.boundingBox())!
    expect(y < sheet.y || y > sheet.y + sheet.height).toBe(true)
    const tap = () => page.touchscreen.tap(x, y)
    await tap()
    await expect(dialog).toHaveCount(0)
    expect(await action.evaluate((el, [x, y]) => el.contains(document.elementFromPoint(x, y)), [x, y])).toBe(true)
    await tap()
    // Observe the entire 400 ms protection interval before making a deliberate tap.
    await page.waitForTimeout(450)
    await expect(action).toBeVisible()
    expect(await purchases(page)).toBe(0)
    await tap()
    if (saved) await expect(action).toHaveCount(0)
    else {
      await expect(page.locator('.reader-stage img')).toBeVisible()
      expect(await purchases(page)).toBe(1)
    }
  })

  test('rapid taps from search through an album never pay for the scene under a tap', async ({ page }) => {
    await page.clock.install()
    const catalog = await prepareCatalog(page, { locale: 'en' })
    await page.goto('/search')
    await expect(page.locator('.album-grid a')).toHaveCount(60)
    // The top-right corner is now the album menu. Exercise both targets
    // at this height, then keep the same tap point through the route change.
    const first = await page.locator('.album-grid a').first().boundingBox()
    const x = Math.round(first!.x + first!.width / 2), y = 420
    const menuX = Math.round(first!.x + first!.width - 20)
    const more = await page.evaluate(([x, y]) =>
      document.elementFromPoint(x, y)?.closest('button')?.classList.contains('album-more'), [menuX, y])
    expect(more).toBe(true)
    await page.touchscreen.tap(menuX, y)
    await expect(page.locator('dialog.album-actions')).toBeVisible()
    await expect(page).toHaveURL('/search')
    expect(await purchases(page)).toBe(0)
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog')).toHaveCount(0)
    const tap = () => page.touchscreen.tap(x, y)
    const target = () => page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.closest('a')?.getAttribute('href'), [x, y])
    const album = await target()
    expect(album).toMatch(/^\/album\/view\/[^/]+\?source=/)
    let delayed = false
    await page.route(url => url.pathname === '/src/workshop/SceneGrid.vue', async route => {
      // The route shell can render before the verified scene actions arrive.
      await new Promise(resolve => setTimeout(resolve, 600))
      // Pause before the grid mounts so checking the URL and hit target
      // cannot consume the one-second protection window on a slow runner.
      await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now() + 1000)))
      delayed = true
      await route.continue()
    }, { times: 1 })
    await tap()
    await expect(page).toHaveURL(album!)
    await expect(page.locator('.scene-grid a').first()).toBeVisible()
    expect(delayed).toBe(true)
    const scene = await target()
    expect(scene).toContain('/scene/')
    // Explicitly cross the generic 400ms tap barrier after the slow
    // directory is usable. The first coincident activation is still unsafe.
    await page.clock.fastForward(450)
    await tap()
    await page.clock.resume()
    await page.waitForTimeout(450)
    expect(await purchases(page)).toBe(0)
    await expect(page).toHaveURL(album!)
    expect(await target()).toBe(scene)
    await tap()
    await expect(page).toHaveURL(scene!)
    await expect(page.locator('.reader-stage img')).toBeVisible()
    await expect(page.getByTestId('confirm-scene')).toHaveCount(0)
    expect(await purchases(page)).toBe(1)
    expect(catalog.outside).toEqual([])
  })
})
