import { expect, test, type Page } from '@playwright/test'
import { prepareCatalog } from './app-catalog'
import { confirmScene, fixtureCid, fixtureModule, holdAccount, ordinaryScene, purchases, scenePath } from './reader-actions'
import { fixtureAccountKey, waitForFixtureOwner } from './personal-fixture'

async function prepare(page: Page, width: 390 | 1440) {
  await page.setViewportSize({ width, height: width === 390 ? 844 : 900 })
  const catalog = await prepareCatalog(page)
  const a = (n: number) => catalog.scene.replace(catalog.sceneId, 'edition-0-' + n)
  const b = (n: number) => '/album/view/' + fixtureCid('edition-100/1') + '/scene/edition-100-' + n + '?source=' + catalog.names[1]
  const consent = page.getByTestId('confirm-scene')
  const next = page.locator('[data-intent=next-scene]')
  const previous = page.locator('[data-intent=previous-scene]')
  return { a, b, consent, next, previous, outside: catalog.outside }
}

async function sceneHistory(page: Page, entries?: { path: string; title: string }[]) {
  if (entries) await page.addInitScript(({ key, rows }) => localStorage.setItem(key, JSON.stringify(rows)),
    { key: fixtureAccountKey('otakuroom-history'), rows: entries })
  await page.goto('/history')
  await expect(page.locator('.account-enter')).toHaveAttribute('title', 'test-user')
  await page.getByRole('button', { name: '场景历史记录' }).click()
  return page.locator('.saved-list .record a')
}

for (const width of [390, 1440] as const) {
  test('scene details follow the verified visit without loading or buying the attachment at ' + width, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 })
    const runtime = fixtureModule + `
      Object.assign(scenes[0], { kind: 1, actionNum: 0 })
      Object.assign(scenes[1], { kind: 1, actionNum: 2, materialNum: 7, sizeBytes: 2048, attachmentSizeBytes: 3145728 })
      const read = loadSceneContent
      loadSceneContent = (...args) => {
        localStorage.setItem('test-history-content', args[0].identity)
        return read(...args)
      }
    `
    await page.route('**/src/app/runtime.ts*', route => route.fulfill({ contentType: 'text/javascript', body: runtime }))
    await page.addInitScript(() => localStorage.setItem('otakuroom-language', 'cn'))
    const rows = await sceneHistory(page, [
      { path: scenePath('two'), title: 'Second' }, { path: scenePath(), title: 'First' },
    ])
    await rows.first().click()
    await expect(page).toHaveURL(scenePath('two'))
    const consent = page.getByTestId('confirm-scene')
    await expect(consent).toBeEnabled()
    // The public preview can start after consent is enabled. Let it load before measuring the details sheet.
    await expect(page.locator('.video-access-preview img')).toHaveJSProperty('naturalWidth', 16)
    const requests: string[] = []
    page.on('request', request => requests.push(request.url()))
    const options = page.locator('.reader-options')
    await options.click()
    const sheet = page.getByRole('dialog')
    const summary = sheet.getByText('场景详情', { exact: true })
    await expect(summary).toBeVisible()
    const facts = sheet.locator('dl')
    await expect(facts).toBeHidden()
    await summary.press('Enter')
    await expect(facts).toBeVisible()
    await expect(facts.locator('dt')).toHaveText(['动作数', '素材数', '场景大小（不含附件）', '附件大小'])
    await expect(facts.locator('dd')).toHaveText(['2', '7', '2 KiB', '3 MiB'])
    await sheet.locator('.language select').selectOption('ja')
    await expect(sheet.getByText('シーンの詳細')).toBeVisible()
    expect(await sheet.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
    await page.keyboard.press('Escape')
    await expect(consent).toBeEnabled()
    expect(requests).toEqual([])
    await page.locator('[data-intent=next-scene]').click()
    await expect(page).toHaveURL(scenePath())
    await expect(consent).toBeEnabled()
    await options.click()
    await expect(sheet).toBeVisible()
    await expect(sheet.locator('summary, dl')).toHaveCount(0)
    expect(await page.evaluate(() => localStorage.getItem('test-history-content'))).toBeNull()
    expect(await purchases(page)).toBe(0)
  })

  test('Scene History unlocks each explicit scene once and returns in one Back at ' + width, async ({ page }) => {
    const { a, b, consent, next, previous, outside } = await prepare(page, width)
    for (const path of [a(2), b(3), a(36)]) {
      await page.goto(path)
      await expect(consent).toBeEnabled()
    }
    const visits = await sceneHistory(page)
    await expect(visits).toHaveCount(3)
    expect(await visits.evaluateAll(links => links.map(link => link.getAttribute('href')))).toEqual([a(36), b(3), a(2)])
    await visits.first().press('Enter')
    await expect(page).toHaveURL(a(36))
    await ordinaryScene(page, 0)
    await expect(next).toBeEnabled()
    await expect(previous).toBeDisabled()
    await next.click()
    await expect(page).toHaveURL(b(3))
    await ordinaryScene(page, 1)
    const image = page.locator('.reader-stage img')
    await expect(image).toBeVisible()
    // The image element can appear before decode/pixel validation admits a
    // visible frame. Only the real ready reader accepts the boundary turn.
    await expect(page.locator('.reader-stage .reader-action .spinner')).toHaveCount(0)
    await page.locator('.scene-reader').press('ArrowRight')
    await expect(page).toHaveURL(a(2))
    await ordinaryScene(page, 2)
    await expect(next).toBeDisabled()
    await previous.click()
    await expect(page).toHaveURL(b(3))
    await expect(image).toBeVisible()
    expect(await purchases(page)).toBe(3)
    await page.goBack()
    await expect(page).toHaveURL('/history')
    await expect(page.locator('.saved-list a[href="' + a(36) + '"]')).toBeFocused()
    expect(outside).toEqual([])
  })
}

test('choosing Scene History while the current owner is being verified survives rebuilding the same visit', async ({ page }) => {
  const { a, b, outside } = await prepare(page, 390)
  const entries = [{ path: a(36), title: '第 36 话' }, { path: b(3), title: '等待风来' }]
  await page.addInitScript(({ key, rows }) => localStorage.setItem(key, JSON.stringify(rows)),
    { key: fixtureAccountKey('otakuroom-history'), rows: entries })
  await page.goto('/history')
  await waitForFixtureOwner(page)
  const mode = page.getByRole('button', { name: '场景历史记录' })
  const rows = page.locator('.saved-list .record a')
  const filter = page.getByRole('searchbox')
  await expect(rows).toHaveCount(2)
  await page.locator('.saved-list summary').first().click()
  await filter.fill('第 36 话')
  expect(await page.evaluate(async () => {
    const { personalViewMatches } = await import('/src/account/personalScope.ts' as string) as typeof import('../../src/account/personalScope')
    const hints = history.state.records
    return personalViewMatches(hints?.viewOwner) && hints?.query === '第 36 话' && hints?.expanded?.length === 1
  })).toBe(true)

  const release = await holdAccount(page)
  try {
    await page.evaluate(async () => {
      const { accountSession } = await import('/src/account/browser.ts' as string) as typeof import('../../src/account/browser')
      Reflect.set(window, 'historyModeRecheck', accountSession.storageChanged())
    })
    await page.waitForFunction(async () => {
      const { personalScope } = await import('/src/account/personalScope.ts' as string) as typeof import('../../src/account/personalScope')
      return personalScope.value === undefined
    }, undefined, { timeout: 2000 })
    await expect(rows).toHaveCount(0)
    await expect(filter).toHaveValue('')
    await mode.click()
    await expect(mode).toHaveAttribute('aria-pressed', 'true')
    await expect(rows).toHaveCount(0)
  } finally {
    await release()
  }
  await page.evaluate(() => Reflect.get(window, 'historyModeRecheck'))
  await waitForFixtureOwner(page)
  await expect(mode).toHaveAttribute('aria-pressed', 'true')
  await expect(rows).toHaveText(entries.map(row => row.title))
  expect(await page.evaluate(async () => {
    const { personalViewMatches } = await import('/src/account/personalScope.ts' as string) as typeof import('../../src/account/personalScope')
    const hints = history.state.records
    return {
      currentOwner: personalViewMatches(hints?.viewOwner), sceneMode: hints?.scenes,
      noOldQuery: hints?.query === undefined, noOldExpansion: hints?.expanded === undefined,
    }
  })).toEqual({ currentOwner: true, sceneMode: true, noOldQuery: true, noOldExpansion: true })

  await Promise.all([page.waitForEvent('load'), page.evaluate(() => location.reload())])
  await waitForFixtureOwner(page)
  await expect(mode).toHaveAttribute('aria-pressed', 'true')
  await expect(rows).toHaveText(entries.map(row => row.title))
  expect(await rows.evaluateAll(links => links.map(link => link.getAttribute('href')))).toEqual(entries.map(row => row.path))
  await expect(filter).toHaveValue('')
  expect(await purchases(page)).toBe(0)
  expect(outside).toEqual([])
})

test('Scene History opens the selected scene’s exact album without entering the reader', async ({ page }) => {
  const { a, b, outside } = await prepare(page, 390)
  const entries = [{ path: a(36), title: '第 36 话' }, { path: b(3), title: '等待风来' }]
  await page.addInitScript(({ key, rows }) => localStorage.setItem(key, JSON.stringify(rows)),
    { key: fixtureAccountKey('otakuroom-history'), rows: entries })
  await page.goto('/history')
  await waitForFixtureOwner(page)
  const mode = page.getByRole('button', { name: '场景历史记录' })
  const rows = page.locator('.saved-list .record a')
  await mode.click()
  await expect(rows).toHaveText(entries.map(row => row.title))
  expect(await rows.evaluateAll(links => links.map(link => link.getAttribute('href')))).toEqual(entries.map(row => row.path))

  const viewAlbum = page.getByRole('button', { name: '查看相册 · 等待风来', exact: true })
  await expect(viewAlbum).toBeVisible()
  expect(await viewAlbum.evaluate(button => button.getBoundingClientRect().height)).toBeGreaterThanOrEqual(44)
  await viewAlbum.focus()
  await viewAlbum.press('Enter')
  await expect(page).toHaveURL(b(3).replace('/scene/edition-100-3', ''))
  await expect(page.locator('.album-info h2')).toHaveText('午睡的猫店长')
  await expect(page.locator('.scene-reader')).toHaveCount(0)
  expect(await purchases(page)).toBe(0)

  await page.goBack()
  await expect(page).toHaveURL('/history')
  await expect(mode).toHaveAttribute('aria-pressed', 'true')
  await expect(rows).toHaveText(entries.map(row => row.title))
  expect(await rows.evaluateAll(links => links.map(link => link.getAttribute('href')))).toEqual(entries.map(row => row.path))
  await expect(viewAlbum).toBeFocused()
  expect(await purchases(page)).toBe(0)
  expect(outside).toEqual([])
})

test('only matching visits take part, and Back restores the selected row and filter', async ({ page }) => {
  const { a, b, consent, next, outside } = await prepare(page, 390)
  const entries = Array.from({ length: 28 }, (_, i) => ({ path: a(i + 7), title: '第 ' + (i + 7) + ' 话' }))
  entries.splice(17, 0, { path: a(2), title: '退潮的时间' }, { path: b(8), title: '第 8 话' })
  const visits = await sceneHistory(page, entries)
  await page.getByRole('button', { name: '列表视图' }).click()
  const filter = page.getByRole('searchbox')
  await filter.fill('话')
  await expect(visits).toHaveCount(29)
  const row = page.locator('.saved-list a[href="' + a(23) + '"]')
  await row.evaluate(el => el.scrollIntoView({ block: 'center' }))
  const top = () => row.evaluate(el => el.getBoundingClientRect().top)
  const before = await top()
  expect(await page.evaluate(() => scrollY)).toBeGreaterThan(0)
  await row.press('Enter')
  await ordinaryScene(page, 0)
  await next.click()
  await expect(page).toHaveURL(b(8))
  await ordinaryScene(page, 1)
  await page.goBack()
  await expect(filter).toHaveValue('话')
  await expect(row).toBeFocused()
  await expect.poll(async () => Math.abs(await top() - before)).toBeLessThan(3)
  expect(await purchases(page)).toBe(2)
  expect(outside).toEqual([])
})

test('a shared scene opens in album order in a fresh tab, with no private filter or automatic purchase', async ({ page, context }) => {
  const { a, b, consent, outside } = await prepare(page, 1440)
  const visits = await sceneHistory(page, [{ path: a(17), title: '第 17 话' }, { path: b(8), title: '第 8 话' }])
  await page.getByRole('searchbox').fill('话')
  await visits.first().click()
  await expect(page).toHaveURL(a(17))
  await ordinaryScene(page, 0)
  await page.locator('.publication-share').click()
  const telegram = page.getByRole('dialog').getByRole('link', { name: 'Telegram' })
  const shared = new URL((await telegram.getAttribute('href'))!).searchParams.get('url')
  expect(shared).toBe('https://web.otakuroom.net' + a(17))
  const tab = await context.newPage()
  const cold = await prepare(tab, 1440)
  await tab.goto(a(17))
  await expect(cold.consent).toBeEnabled()
  expect(await purchases(tab)).toBe(1)
  await cold.next.click()
  await expect(tab).toHaveURL(a(18))
  await ordinaryScene(tab, 1)
  expect([...outside, ...cold.outside]).toEqual([])
})

test('clearing history in another tab removes the next visit from the open reader', async ({ page, context }) => {
  const { a, b, next, consent, outside } = await prepare(page, 1440)
  const visits = await sceneHistory(page, [{ path: a(36), title: '第 36 话' }, { path: b(3), title: '等待风来' }])
  const release = await holdAccount(page)
  await visits.first().click()
  await expect(page).toHaveURL(a(36))
  await expect(next).toBeEnabled()
  await page.locator('.reader-options').click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await release()
  const tab = await context.newPage()
  const other = await prepareCatalog(tab)
  await tab.goto('/history')
  await tab.getByRole('button', { name: '清除历史' }).click()
  await tab.getByRole('dialog').getByRole('button', { name: '全部清除' }).click()
  await expect(tab.getByText('暂无历史记录')).toBeVisible()
  await page.bringToFront()
  await expect(page).toHaveURL('/history')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.locator('[data-intent=next-scene]:enabled')).toHaveCount(0)
  expect(await purchases(page)).toBe(0)
  expect([...outside, ...other.outside]).toEqual([])
})

test('a missing visit cannot spend and can be passed without leaving filtered history', async ({ page }) => {
  const { a, b, next, previous, consent, outside } = await prepare(page, 390)
  const rows = await sceneHistory(page, [
    { path: a(36), title: '第一卷' }, { path: b(99), title: '已下架' }, { path: a(2), title: '第二卷' },
  ])
  await rows.first().click()
  await ordinaryScene(page, 0)
  await next.click()
  await expect(page).toHaveURL(b(99))
  await expect(page.getByRole('alert')).toHaveText('在相册中找不到此场景。')
  await expect(consent).toHaveCount(0)
  expect(await purchases(page)).toBe(1)
  await expect(previous).toBeEnabled()
  await next.press('Enter')
  await expect(page).toHaveURL(a(2))
  await ordinaryScene(page, 1)
  await expect(next).toBeDisabled()
  await page.goBack()
  await expect(rows.first()).toBeFocused()
  expect(await purchases(page)).toBe(2)
  expect(outside).toEqual([])
})

test('scene history keeps full view across albums and never replaces normal progress', async ({ page }) => {
  const { a, b, next, consent, outside } = await prepare(page, 390)
  await page.setViewportSize({ width: 844, height: 390 })
  const rows = await sceneHistory(page, [
    { path: a(1), title: '海岸' }, { path: b(3), title: '庭院' },
  ])
  const reader = page.locator('.scene-reader')
  const image = page.locator('.reader-action img')
  await rows.first().press('Enter')
  await ordinaryScene(page, 0)
  await expect(image).toHaveJSProperty('naturalWidth', 864)
  await reader.press('f')
  await expect(reader).toHaveClass(/\bfull\b/)
  const native = await reader.evaluate(el => !!document.fullscreenElement?.contains(el))
  await next.press('Enter')
  await expect(page).toHaveURL(b(3))
  await ordinaryScene(page, 1)
  await expect(reader).toHaveClass(/\bfull\b/)
  if (native) expect(await reader.evaluate(el => document.fullscreenElement?.contains(el))).toBe(true)
  await expect(image).toHaveJSProperty('naturalWidth', 792)
  await reader.press('ArrowLeft')
  await expect(page).toHaveURL(a(1))
  await expect(image).toHaveJSProperty('naturalWidth', 864)
  await expect(reader).toHaveClass(/\bfull\b/)
  await reader.press('f')
  await expect(reader).not.toHaveClass(/\bfull\b/)
  await reader.locator('header button').first().press('Enter')
  await expect(rows.first()).toBeFocused()
  await expect(rows).toHaveText(['海岸', '庭院'])
  expect(await page.evaluate(() => localStorage.getItem('otakuroom-last-read-v1:"test-user"'))).toBeNull()
  expect(await purchases(page)).toBe(2)
  expect(outside).toEqual([])
})

for (const nested of [false, true]) {
  test('an expired history visit preserves normal progress after ' + (nested ? 'nested visits' : 'reload'), async ({ page }) => {
    const { a, consent, outside } = await prepare(page, 1440)
    const progress = () => page.evaluate(() => JSON.parse(localStorage.getItem('otakuroom-last-read-v1:"test-user"') ?? '{}').path)
    for (const n of [3, 7, 10]) {
      await page.goto(a(n))
      await expect(consent).toBeEnabled()
    }
    await consent.click()
    await expect.poll(progress).toBe(a(10))
    const rows = await sceneHistory(page)
    const saved = () => page.evaluate(key => localStorage.getItem(key), fixtureAccountKey('otakuroom-history'))
    await rows.nth(1).click()
    await expect(page).toHaveURL(a(7))
    await ordinaryScene(page, 1)
    if (nested) {
      await expect(page.locator('.reader-action img')).toBeVisible()
      await page.locator('.reader-options').click()
      await page.getByRole('link', { name: '查看相册' }).click()
      await page.locator('[data-place=album-history]').click()
      await page.getByRole('button', { name: '场景历史记录' }).click()
      await rows.last().click()
      await expect(page).toHaveURL(a(3))
      await ordinaryScene(page, 2)
      await page.goBack()
      await expect(rows.first()).toBeVisible()
      await page.goBack()
      await expect(page.locator('.album-info')).toBeVisible()
    }
    const before = await saved()
    if (nested) await page.goBack()
    // Firefox's automation reload can visit about:blank and push a new URL.
    // A window reload keeps the same history entry, including its visit key.
    else await Promise.all([page.waitForEvent('load'), page.evaluate(() => location.reload())])
    await expect(page).toHaveURL('/history')
    await expect(rows.nth(1)).toHaveAttribute('href', a(7))
    expect(await saved()).toBe(before)
    expect(await progress()).toBe(a(10))
    expect(await purchases(page)).toBe(nested ? 3 : 2)
    expect(outside).toEqual([])
  })
}

test('reviewing the same scene keeps the normal page, zoom and grant on resume', async ({ page }) => {
  const runtime = fixtureModule.replaceAll('actionNum:1', 'actionNum:2')
    .replace("actions:[{id:'one',media:await image()}]", "actions:[{id:'one',media:await image()},{id:'two',media:await image()}]")
  await page.route('**/src/app/runtime.ts*', route => route.fulfill({ contentType: 'text/javascript', body: runtime }))
  await page.addInitScript(() => localStorage.setItem('otakuroom-language', 'en'))
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto(scenePath())
  await confirmScene(page, 0)
  const counter = page.locator('.reader-progress')
  const zoom = page.getByRole('button', { name: 'Reset zoom' })
  await expect(counter).toHaveText('1 / 2')
  await page.locator('[data-intent=next-page]').click()
  await expect(counter).toHaveText('2 / 2')
  await page.getByRole('button', { name: 'Zoom in' }).click()
  await expect(zoom).not.toHaveText('100%')
  const value = await zoom.innerText()
  await page.locator('.reader-options').click()
  await page.getByRole('dialog').getByRole('link', { name: 'History', exact: true }).click()
  await page.getByRole('button', { name: 'Scene History' }).click()
  await page.locator('.saved-list a').first().click()
  await expect(counter).toHaveText('1 / 2')
  await expect(zoom).toHaveText('100%')
  await page.getByRole('button', { name: 'Zoom in' }).click()
  await page.getByRole('button', { name: 'Zoom in' }).click()
  await expect(zoom).not.toHaveText(value)
  await page.getByRole('button', { name: 'History', exact: true }).click()
  await page.getByRole('button', { name: 'Album History' }).click()
  await page.locator('.resume-link a').first().click()
  await expect(counter).toHaveText('2 / 2')
  await expect(zoom).toHaveText(value)
  expect(await purchases(page)).toBe(1)
})

test('an expired review after account invalidation replaces the route without reviving the old history scope', async ({ page, context }) => {
  const { a, b, consent, outside } = await prepare(page, 390)
  const visits = await sceneHistory(page, [{ path: a(36), title: '第 36 话' }, { path: b(3), title: '等待风来' }])
  const release = await holdAccount(page)
  await visits.first().click()
  await expect(page).toHaveURL(a(36))
  const reviewPosition = await page.evaluate(() => history.state.position)
  await page.locator('.reader-options').click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await release()
  const other = await context.newPage()
  const catalog = await prepareCatalog(other)
  await other.goto('/settings')
  await expect(other.locator('.account-enter')).toHaveAttribute('title', 'test-user')
  expect(await other.evaluate(async () => {
    const { accountSession } = await import('/src/account/browser.ts' as string) as typeof import('../../src/account/browser')
    return accountSession.signIn('z'.repeat(32))
  })).toBe(true)
  await page.bringToFront()
  await expect(page).toHaveURL('/history')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.locator('.scene-reader')).toHaveCount(0)
  expect(await page.evaluate(() => history.state.position)).toBe(reviewPosition)
  expect(await purchases(page)).toBe(0)
  expect([...outside, ...catalog.outside]).toEqual([])
})

test('a second Back during the requested native fullscreen exit returns to Scene History', async ({ page }, testInfo) => {
  const { a, b, consent, outside } = await prepare(page, 390)
  await page.setViewportSize({ width: 844, height: 390 })
  const rows = await sceneHistory(page, [
    { path: a(1), title: '海岸' }, { path: b(3), title: '庭院' },
  ])
  const reader = page.locator('.scene-reader')
  await rows.first().press('Enter')
  await ordinaryScene(page, 0)
  await expect(page.locator('.reader-action img')).toHaveJSProperty('naturalWidth', 864)
  expect(await purchases(page)).toBe(1)
  await reader.press('f')
  await expect(reader).toHaveClass(/\bfull\b/)
  await expect.poll(() => reader.evaluate(el => document.fullscreenElement === el.closest('.history-reader'))).toBe(true)

  // Delay only the real native exit, leaving the document fullscreen state
  // untouched until the synthetic user's independent second Back.
  type ExitGate = { calls: number; release: () => Promise<void>; restore: () => void }
  type GateWindow = Window & { sceneHistoryExitGate?: ExitGate }
  await page.evaluate(() => {
    const original = document.exitFullscreen
    let unblock!: () => void
    const waiting = new Promise<void>(resolve => { unblock = resolve })
    let exiting: Promise<void> | undefined
    const gate: ExitGate = {
      calls: 0,
      release: async () => {
        unblock()
        await exiting?.catch(() => {})
      },
      restore: () => { document.exitFullscreen = original },
    }
    document.exitFullscreen = () => {
      gate.calls++
      return exiting ??= waiting.then(() => original.call(document))
    }
    ;(window as GateWindow).sceneHistoryExitGate = gate
  })
  const marker = () => page.evaluate(() => ({
    calls: (window as GateWindow).sceneHistoryExitGate!.calls,
    native: !!document.fullscreenElement,
    full: !!document.querySelector('.scene-reader.full'),
    history: location.pathname === '/history',
    reader: !!document.querySelector('.scene-reader'),
  }))
  let requests = 0
  try {
    await reader.press('f')
    await expect(reader).not.toHaveClass(/\bfull\b/)
    await expect.poll(() => reader.evaluate(el => document.fullscreenElement === el.closest('.history-reader'))).toBe(true)
    const beforeBack = await marker()
    await testInfo.attach('native-exit-before-back', { body: JSON.stringify(beforeBack), contentType: 'application/json' })
    expect(beforeBack).toEqual({ calls: 1, native: true, full: false, history: false, reader: true })
    await reader.locator('header button').first().press('Enter')
    const afterBack = await marker()
    await testInfo.attach('native-exit-after-back', { body: JSON.stringify(afterBack), contentType: 'application/json' })
  } finally {
    requests = await page.evaluate(async () => {
      const gate = (window as GateWindow).sceneHistoryExitGate!
      try { await gate.release(); return gate.calls } finally {
        gate.restore()
        delete (window as GateWindow).sceneHistoryExitGate
      }
    })
  }
  await expect.poll(() => page.evaluate(() => !!document.fullscreenElement)).toBe(false)
  await expect(page).toHaveURL('/history')
  expect(requests).toBe(1)
  await expect(rows.first()).toBeFocused()
  await expect(rows).toHaveText(['海岸', '庭院'])
  expect(await page.evaluate(() => localStorage.getItem('otakuroom-last-read-v1:"test-user"'))).toBeNull()
  expect(await purchases(page)).toBe(1)
  expect(outside).toEqual([])
})
