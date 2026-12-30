import { expect, test, type Page } from '@playwright/test'
import { serveCatalog } from './catalog-fixture'
import { albumPath, fixtureCid, fixtureModule, purchases, scenePath } from './reader-actions'
import { fixtureSigner } from './reader-fixture'

const densityKey = 'otakuroom-scene-grid-density'
const albumDensityKey = 'otakuroom-album-grid-ratio'
const positionKey = 'otakuroom-last-read-v1:"test-user"'
const total = 256
const lastScene = 'density-140'
const saved = {
  path: scenePath(lastScene), title: 'Prior reading',
  edition: { signer: fixtureSigner, identity: 'fixture', version: 1 },
}

// The existing synthetic account and publication remain in use. Count only
// live, cancellable thumbnail requests and attempts to enter the protected reader.
async function openDirectory(page: Page, locale: string, failRetry = false) {
  const scenes = Array.from({ length: total }, (_, index) => ({
    identity: 'density-' + index, ipfsHash: fixtureCid('density-frame-' + index),
    bookmark: 'Chapter ' + index + ' — a deliberately long scene title',
    version: 1, kind: index % 8 === 1 ? 2 : 0, actionNum: 1,
    thumbnailSize: { width: index % 2 ? 320 : 240, height: index % 2 ? 240 : 320 },
  }))
  const body = fixtureModule.replace('loadSceneThumbnail=image', 'loadSceneThumbnail=thumbnail') +
    '\nscenes.splice(0, scenes.length, ...' + JSON.stringify(scenes) + ')\n' +
    '\nalbum.sceneNum=scenes.length\n' +
    '\nwindow.densityMetrics={calls:0,active:0,peak:0,bodyAttempts:0,retryAttempts:0,retrySuccess:0,retryAllowed:'+(!failRetry)+',aborted:0,longTasks:0,longestTask:0,completed:{}}\n' +
    'if (PerformanceObserver.supportedEntryTypes.includes(\"longtask\")) new PerformanceObserver(list=>{for(const entry of list.getEntries()){window.densityMetrics.longTasks++;window.densityMetrics.longestTask=Math.max(window.densityMetrics.longestTask,entry.duration)}}).observe({type:\"longtask\"})\n' +
    '\nasync function thumbnail(scene, signal) {' +
    '\n  signal.throwIfAborted(); const stats=window.densityMetrics; stats.calls++; stats.peak=Math.max(stats.peak,++stats.active)' +
    '\n  let live=true; const release=()=>{if(live){live=false;stats.active--}}; const cancel=()=>{stats.aborted++;release()}; signal.addEventListener(\"abort\",cancel,{once:true})' +
    '\n  try { if(scene.identity===\"density-1\" && !stats.retryAllowed){stats.retryAttempts++;throw Error(\"synthetic thumbnail retry\")}; const result=await (await fetch(\"/tests/media/fixtures/red.png\", {signal})).blob(); signal.throwIfAborted(); stats.completed[scene.identity]=(stats.completed[scene.identity]||0)+1; if(scene.identity===\"density-1\")stats.retrySuccess++; return result }' +
    '\n  finally { signal.removeEventListener(\"abort\",cancel);release() }' +
    '\n}\n' +
    '\nconst content=loadSceneContent; loadSceneContent=(...args)=>{window.densityMetrics.bodyAttempts++;return content(...args)}\n'
  await serveCatalog(page, body, locale)
  await page.addInitScript(({ row, positionKey, albumDensityKey }) => {
    if (!localStorage.getItem(positionKey)) localStorage.setItem(positionKey, JSON.stringify(row))
    if (!localStorage.getItem(albumDensityKey)) localStorage.setItem(albumDensityKey, '0.7')
  }, { row: saved, positionKey, albumDensityKey })
  await page.goto(albumPath)
  await expect(page.locator('.account-enter')).toHaveAttribute('title', 'test-user')
}

const columns = (page: Page) => page.locator('.scene-grid').evaluate(grid =>
  getComputedStyle(grid).gridTemplateColumns.split(/\s+/).filter(value => value.endsWith('px')).length)
const metrics = (page: Page) => page.evaluate(() => Reflect.get(window, 'densityMetrics'))

for (const { width, locale, label, searchLabel, imageLabel, pagerLabel } of [
  { width: 390, locale: 'cn', label: '场景布局', searchLabel: '搜索书签或场景编号', imageLabel: '图片', pagerLabel: '场景分页' },
  { width: 1440, locale: 'en', label: 'Scene layout', searchLabel: 'Bookmark or scene number', imageLabel: 'Image', pagerLabel: 'Scene pages' },
]) {
  test('scene density commits once and preserves the active directory at ' + width, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 })
    await openDirectory(page, locale)
    const grid = page.locator('.scene-grid')
    const density = page.getByRole('combobox', { name: label, exact: true })
    const pager = page.getByRole('combobox', { name: pagerLabel, exact: true })
    const search = page.getByRole('searchbox', { name: searchLabel })
    const image = page.getByRole('button', { name: imageLabel, exact: true })
    const selected = grid.locator('[data-place="scene-' + lastScene + '"]')
    await expect(selected.locator('a')).toHaveAttribute('aria-current', 'location')
    await expect(selected.locator('.artwork-badge .last')).toBeVisible()
    // Establish a real filtered second page, not an artificial selected DOM row.
    await search.fill('Chapter')
    await image.click()
    await pager.selectOption('1')
    await expect(grid.locator('li')).toHaveCount(96)
    await expect(selected.locator('a')).toHaveAttribute('href', saved.path)
    const row = await selected.elementHandle()
    const order = () => grid.locator('a').evaluateAll(items => items.map(item => item.getAttribute('href')))
    const previous = await order()
    const persisted = await page.evaluate(key => localStorage.getItem(key), positionKey)
    const previousLedger = await purchases(page)
    const before = await metrics(page)

    await expect(density).toBeVisible()
    await expect(density).toHaveValue('default')
    const control = (await density.boundingBox())!
    expect(control.height).toBeGreaterThanOrEqual(44)
    const defaultColumns = await columns(page)
    if (width === 390) expect(defaultColumns).toBe(2)
    await grid.evaluate(el => {
      Reflect.set(window, 'densityLayoutChanges', 0)
      new MutationObserver(records => Reflect.set(window, 'densityLayoutChanges',
        Number(Reflect.get(window, 'densityLayoutChanges')) + records.length))
        .observe(el, { attributes: true, attributeFilter: ['data-density'] })
    })
    let layoutChanges = 0
    await density.focus()
    for (const value of ['compact', 'spacious'] as const) {
      const started = await page.evaluate(() => performance.now())
      await density.selectOption(value)
      await expect(density).toHaveValue(value)
      await expect(density).toBeFocused()
      await expect(pager).toHaveValue('1')
      await expect(search).toHaveValue('Chapter')
      await expect(image).toHaveAttribute('aria-pressed', 'true')
      expect(await order()).toEqual(previous)
      expect(await row!.evaluate(el => el === document.querySelector('[data-place="scene-density-140"]'))).toBe(true)
      await expect(selected.locator('.artwork-badge .last')).toBeVisible()
      await expect.poll(async () => value === 'compact' ? await columns(page) > defaultColumns : await columns(page) < defaultColumns).toBe(true)
      const current = await columns(page)
      if (width === 390) expect(current).toBe(value === 'compact' ? 3 : 1)
      await expect.poll(() => page.evaluate(() => Reflect.get(window, 'densityLayoutChanges'))).toBe(++layoutChanges)
      const geometry = await selected.evaluate(card => {
        const bounds = card.getBoundingClientRect()
        const link = card.querySelector('a')!.getBoundingClientRect()
        const badge = card.querySelector('.artwork-badge')!.getBoundingClientRect()
        const title = card.querySelector('strong')!.getBoundingClientRect()
        return { width: bounds.width, height: bounds.height,
          accessible: link.width >= 44 && link.height >= 44,
          within: [link, badge, title].every(part => part.left >= bounds.left - 1 && part.right <= bounds.right + 1 && part.top >= bounds.top - 1 && part.bottom <= bounds.bottom + 1),
          separate: badge.bottom <= title.top + 1 }
      })
      expect(geometry.width).toBeGreaterThanOrEqual(64)
      expect(geometry.height).toBeGreaterThanOrEqual(64)
      expect(geometry.accessible && geometry.within && geometry.separate).toBe(true)
      await test.info().attach('density-' + value, { body: JSON.stringify({
        width, columns: current, elapsed: await page.evaluate(start => performance.now() - start, started),
        synthetic: await metrics(page), baseline: before,
      }), contentType: 'application/json' })
      await expect(page).toHaveURL(albumPath)
      expect(await purchases(page)).toBe(previousLedger)
      expect(await page.evaluate(key => localStorage.getItem(key), positionKey)).toBe(persisted)
    }
    // The chosen card remains a single keyboard stop, and a real bookmark
    // jump still returns to that card in the same filtered page without opening it.
    await selected.locator('a').focus()
    const next = selected.locator('xpath=following-sibling::li[1]/a')
    await page.keyboard.press('Tab')
    await expect(next).toBeFocused()
    await page.locator('.bookmark-trigger').click()
    await page.getByRole('dialog').locator('.bookmark.recent').click()
    await expect(pager).toHaveValue('1')
    await expect(selected).toBeFocused()
    await expect(selected).toBeInViewport()
    await expect(page).toHaveURL(albumPath)
    await expect(page.locator('.reader-stage, [data-testid=confirm-scene]')).toHaveCount(0)
    const after = await metrics(page)
    expect(after.bodyAttempts).toBe(0)
    expect(after.peak).toBeLessThanOrEqual(4)
    expect(await purchases(page)).toBe(0)
    expect(await page.evaluate(key => localStorage.getItem(key), positionKey)).toBe(persisted)
    // Scene density persists without changing the independent album preference.
    await page.reload()
    await expect(density).toHaveValue('spacious')
    expect(await page.evaluate(key => localStorage.getItem(key), albumDensityKey)).toBe('0.7')
    await page.evaluate(key => localStorage.setItem(key, 'invalid'), densityKey)
    await page.reload()
    await expect(density).toHaveValue('default')
    expect(await page.evaluate(key => localStorage.getItem(key), albumDensityKey)).toBe('0.7')
    expect(await purchases(page)).toBe(0)
  })
}


test('compact scene cards keep Japanese markers and thumbnail retry usable on narrow screens', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await openDirectory(page, 'ja', true)
  const density = page.getByRole('combobox', { name: 'シーン表示', exact: true })
  await expect(density).toHaveValue('default')
  await page.getByRole('button', { name: '動画', exact: true }).click()
  const card = page.locator('.scene-grid [data-place="scene-density-1"]')
  const sizes = [{ width: 568, height: 320 }, { width: 320, height: 568 }, { width: 390, height: 844 }]
  const defaultHeights = new Map<number, number>()
  for (const size of sizes) {
    await page.setViewportSize(size)
    expect(await columns(page)).toBe(2)
    defaultHeights.set(size.width, (await card.boundingBox())!.height)
  }
  await density.selectOption('compact')
  await card.scrollIntoViewIfNeeded()
  await expect(card.locator('.artwork-badge .kind')).toBeVisible()
  const retry = card.locator('.thumbnail-retry')
  await expect(retry).toBeVisible()
  for (const size of sizes) {
    await page.setViewportSize(size)
    await expect(density).toHaveValue('compact')
    expect(await columns(page), 'compact columns at ' + size.width).toBe(size.width === 390 ? 3 : 2)
    const bounds = await card.evaluate(el => {
      const frame = el.getBoundingClientRect(), button = el.querySelector('button')!.getBoundingClientRect()
      const title = el.querySelector('strong')!.getBoundingClientRect(), badge = el.querySelector('.artwork-badge')!.getBoundingClientRect()
      return { width: frame.width, height: frame.height, target: button.width >= 44 && button.height >= 44,
        fits: [button, title, badge].every(box => box.left >= frame.left - 1 && box.right <= frame.right + 1 &&
          box.top >= frame.top - 1 && box.bottom <= frame.bottom + 1),
        clear: badge.bottom <= title.top + 1 && button.bottom <= title.top + 1 }
    })
    expect(bounds.width).toBeGreaterThanOrEqual(64)
    expect(bounds.height).toBeGreaterThanOrEqual(64)
    expect(bounds.height).toBeLessThanOrEqual(defaultHeights.get(size.width)!)
    expect(bounds.target && bounds.fits && bounds.clear).toBe(true)
  }
  expect(await purchases(page)).toBe(0)
  // A fixture read really fails until the explicit retry becomes available.
  const failed = await metrics(page)
  expect(failed.retryAttempts).toBeGreaterThanOrEqual(2)
  expect(failed.retrySuccess).toBe(0)
  await page.evaluate(() => { Reflect.get(window, 'densityMetrics').retryAllowed = true })
  await retry.click()
  await expect(card.locator('img')).toBeVisible()
  expect((await metrics(page)).retrySuccess).toBe(1)
  await expect(retry).toHaveCount(0)
  await page.setViewportSize({ width: 280, height: 844 })
  await expect(density).toHaveValue('compact')
  const narrow = await card.boundingBox()
  expect(narrow!.width).toBeGreaterThanOrEqual(64)
  expect(narrow!.height).toBeGreaterThanOrEqual(64)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  expect(await purchases(page)).toBe(0)
  expect((await metrics(page)).bodyAttempts).toBe(0)
})
