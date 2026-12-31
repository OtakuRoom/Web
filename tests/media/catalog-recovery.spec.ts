import { expect, test, type Locator, type Page } from '@playwright/test'
import { catalogModule, serveCatalog, sourcePath } from './catalog-fixture'
import { albumPath, confirmScene, fixtureCid, fixtureModule, holdAccount, ordinaryScene, purchases, scenePath, sourceName } from './reader-actions'
import { fixtureAccountKey, waitForFixtureOwner } from './personal-fixture'

const phone = { width: 390, height: 844 }
const cards = (page: Page) => page.locator('.album-grid .gallery-link')
const albumQuery = (page: Page) => page.getByRole('searchbox', { name: 'Search albums' })

async function release(page: Page, name: string) {
  await page.waitForFunction(key => typeof Reflect.get(window, key) === 'function', name)
  await page.evaluate(key => Reflect.get(window, key)(), name)
}

async function reachable(control: Locator) {
  await expect(control).toBeVisible()
  expect(await control.evaluate(el => {
    const r = el.getBoundingClientRect()
    return r.width >= 44 && r.height >= 44 && r.left >= 0 && r.right <= innerWidth && r.top >= 0 &&
      r.bottom <= innerHeight && el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))
  })).toBe(true)
}

test('a delayed first directory cannot block the fifth, and recovery only reads the failed one', async ({ page }) => {
  const directories = ['first', 'second', 'third', 'fourth', 'fifth'].map(name => ({ name, albums: [name] }))
  // Each source has one manifest. Exercise the same per-read retries as the production reader.
  const body = await catalogModule(directories, `
    return retryRead(async () => {
      const log = window.log ??= { calls: {}, running: 0, peak: 0 }
      log.calls[label] = (log.calls[label] ?? 0) + 1
      log.peak = Math.max(++log.running, log.peak)
      try {
        if (label === 'first') await new Promise(resolve => window.finishFirst = resolve)
        if (label === 'second' && log.calls.second === 1) throw new DOMException('read timed out', 'TimeoutError')
        if (label === 'third' && log.calls.third === 1) throw Error('Unavailable directory')
        return view
      } finally { --log.running }
    }, signal)
  `)
  await serveCatalog(page, body)
  await page.setViewportSize(phone)
  await page.goto('/search')
  const titles = cards(page).locator('strong')
  const search = albumQuery(page)
  await expect(titles).toHaveText(['second', 'fourth', 'fifth'])
  await expect(page.locator('.loading-panel')).toBeVisible()
  await release(page, 'finishFirst')
  await expect(titles).toHaveText(['first', 'second', 'fourth', 'fifth'])
  const retry = page.getByRole('button', { name: 'Retry', exact: true })
  await expect(retry).toBeVisible()
  const first = await titles.first().elementHandle()
  await search.fill('i')
  await retry.click()
  const update = page.getByRole('button', { name: 'Update list' })
  await expect(update).toBeVisible()
  await expect(titles).toHaveText(['first', 'fifth'])
  await update.click()
  await expect(titles).toHaveText(['first', 'third', 'fifth'])
  await expect(search).toHaveValue('i')
  expect(await first?.evaluate(node => node.isConnected)).toBe(true)
  const log = await page.evaluate(() => Reflect.get(window, 'log'))
  expect(log.peak).toBeLessThanOrEqual(4)
  expect(log.calls).toEqual({ first: 1, second: 2, third: 2, fourth: 1, fifth: 1 })
  expect(await purchases(page)).toBe(0)
})

async function delayedSources(page: Page) {
  const module = await catalogModule(['failed', 'waiting', 'ready'].map(name => ({ name, albums: [name] })))
  const body = module.replace('loadSourceSummary=async address=>directory(address).source', `loadSourceSummary=async (address,signal)=>{
    const {source}=directory(address), label=source.name
    const log=window.sourceRetryLog ??= {calls:{},aborted:0,running:0,peak:0}
    log.calls[label]=(log.calls[label]??0)+1
    log.peak=Math.max(++log.running,log.peak)
    try {
      if (label==='failed' && log.calls[label]===1) throw Error('Synthetic unavailable source')
      if (label==='failed') await new Promise(resolve=>window.releaseRetry=resolve)
      if (label==='waiting') await new Promise((resolve,reject)=>{
        const abort=()=>{log.aborted++;reject(signal.reason)}
        window.releaseWaitingSource=()=>{signal.removeEventListener('abort',abort);resolve()}
        if (signal.aborted) abort()
        else signal.addEventListener('abort',abort,{once:true})
      })
      return source
    } finally { --log.running }
  }`)
  await serveCatalog(page, body)
}

test('retrying one source does not restart another in-flight source', async ({ page }) => {
  await delayedSources(page)
  await page.setViewportSize(phone)
  await page.goto('/')
  const grid = page.locator('.source-grid')
  const retry = grid.getByRole('button', { name: 'Retry · ' + sourceName, exact: true })
  await expect(grid.locator('a')).toHaveText(['ready'])
  await expect(retry).toBeVisible()
  await page.waitForFunction(() => typeof Reflect.get(window, 'releaseWaitingSource') === 'function')
  const ready = await grid.getByRole('link', { name: 'ready' }).elementHandle()
  await retry.click()
  await release(page, 'releaseRetry')
  await expect(grid.locator('a')).toHaveText(['failed', 'ready'])
  const during = await page.evaluate(() => Reflect.get(window, 'sourceRetryLog'))
  expect(during.calls).toEqual({ failed: 2, waiting: 1, ready: 1 })
  expect(during.aborted).toBe(0)
  expect(during.peak).toBeLessThanOrEqual(4)
  expect(await ready?.evaluate(node => node.isConnected)).toBe(true)
  await release(page, 'releaseWaitingSource')
  await expect(grid.locator('a')).toHaveText(['failed', 'waiting', 'ready'])
  expect(await purchases(page)).toBe(0)
})

for (const [path, move] of [['/', false], ['/', true], ['/explore', true]] as const) {
  test('keyboard retry preserves focus on ' + path + (move ? ' after switching rows' : ' until Tab'), async ({ page }) => {
    await delayedSources(page)
    await page.setViewportSize({ width: 390, height: 510 })
    await page.goto(path)
    const rows = page.locator('.source-grid > li, .source-list > li')
    const row = rows.first()
    const retry = row.getByRole('button', { name: path === '/' ? 'Retry · ' + sourceName : 'Retry', exact: true })
    const target = path === '/' ? 'a' : '.details'
    const ready = rows.last().locator(target)
    await expect(ready).toContainText('ready')
    await retry.focus()
    if (path === '/') await page.evaluate(() => scrollTo(0, 20))
    const before = await page.evaluate(() => scrollY)
    await page.keyboard.press('Enter')
    await expect(row).toBeFocused()
    expect(await page.evaluate(() => scrollY)).toBe(before)
    await expect(page.getByRole('status').filter({ hasText: 'Loading sources' })).toBeAttached()
    expect(await row.evaluate(el => el.matches(':focus-visible') && getComputedStyle(el).outlineStyle !== 'none')).toBe(true)
    if (move) {
      await page.keyboard.press('Tab')
      await expect(ready).toBeFocused()
    }
    const top = await page.evaluate(() => scrollY)
    if (move && path === '/') expect(top).toBeGreaterThan(before)
    await release(page, 'releaseRetry')
    await expect(row.locator(target)).toContainText('failed')
    await expect(page.getByRole('status').filter({ hasText: 'Loading sources' })).toHaveCount(0)
    await expect(move ? ready : row).toBeFocused()
    expect(await page.evaluate(() => scrollY)).toBe(top)
    if (!move) await page.keyboard.press('Tab')
    await release(page, 'releaseWaitingSource')
    await expect(rows.nth(1).locator(target)).toContainText('waiting')
    await expect(move ? ready : row.locator(target)).toBeFocused()
    if (move) expect(await page.evaluate(() => scrollY)).toBe(top)
    expect(await page.evaluate(() => Reflect.get(window, 'sourceRetryLog').calls)).toEqual({ failed: 2, waiting: 1, ready: 1 })
    await expect(page).toHaveURL(path)
    expect(await purchases(page)).toBe(0)
  })
}

test('a saved subscription survives a cold failure without restoring old source details', async ({ page, context }) => {
  const body = fixtureModule
    .replace('isProductionReading=()=>false', 'isProductionReading=()=>true')
    .replace('sourceCatalogRevision={value:0,__v_isRef:true}', 'sourceCatalogRevision=shallowRef(0)')
    .replace('currentPolicy={__v_isRef:true,value:undefined}', `currentPolicy={__v_isRef:true,value:{
      official:[], great:[], blockedViewAndAdd:sessionStorage.blocked?[name]:[], blockedAdd:[], regionAccessPolicies:[]
    }}`)
    .replace('previewSourceNames=()=>[name],loadSourceNames=async()=>[name]', `previewSourceNames=group=>buildCatalog(currentPolicy.value,'Unknown')[group ?? 'all'],
      loadSourceNames=async()=>previewSourceNames()`)
    .replace('loadSourceSummary=async()=>source', `loadSourceSummary=async()=>{
      if (sessionStorage.failed) {
        delete sessionStorage.failed
        throw Error('Source unavailable')
      }
      if (window.delayRefresh) await new Promise(resolve=>window.finishRefresh=resolve)
      return window.recovered ? {...source,name:'New title',signedPath:'/ipfs/${fixtureCid('updated source')}'} : source
    }`) + `
      import {buildCatalog} from '/src/catalog/subscriptions.ts'
      import {shallowRef,watch} from '/node_modules/.vite/deps/vue.js'
      watch(() => previewSourceNames().join(','), () => sourceCatalogRevision.value++, {flush:'sync'})
    `
  await serveCatalog(page, body)
  await page.setViewportSize({ width: 320, height: 568 })
  await page.goto('/')
  await page.evaluate(({ key, id }) => localStorage.setItem(key, JSON.stringify([id])),
    { key: fixtureAccountKey('otakuroom-custom-sources-v1'), id: sourceName })
  await page.reload()
  const row = page.locator('.source-grid li')
  await expect(row.getByRole('link')).toHaveText('Test source')
  await page.evaluate(() => { sessionStorage.failed = 'yes' })
  await page.reload()
  await expect(row).toContainText('Your subscription is still saved.')
  await expect(row).not.toContainText('Test source')
  await expect(row.getByRole('link')).toHaveCount(0)
  const id = row.locator('code')
  await expect(id).toHaveText(sourceName)
  expect(await id.evaluate(el => el.scrollWidth <= el.clientWidth && document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  const retry = row.getByRole('button', { name: 'Retry · ' + sourceName, exact: true })
  await page.evaluate(() => { sessionStorage.failed = 'yes' })
  await retry.press('Enter')
  await expect(row).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(retry).toBeFocused()
  await page.evaluate(() => Reflect.set(window, 'recovered', true))
  await retry.click()
  await expect(row.getByRole('link')).toHaveText('New title')
  await page.evaluate(() => Reflect.set(window, 'delayRefresh', true))
  await page.getByRole('button', { name: 'Refresh', exact: true }).click()
  await page.waitForFunction(() => Reflect.has(window, 'finishRefresh'))
  await context.setOffline(true)
  await expect(row.getByRole('button', { name: 'Retry · New title' })).toBeDisabled()
  await expect(row.getByRole('link')).toHaveText('New title')
  await release(page, 'finishRefresh')
  await page.evaluate(() => { sessionStorage.blocked = 'yes' })
  await context.setOffline(false)
  await page.reload()
  await expect(page.getByText('No subscriptions yet')).toBeVisible()
  await expect(row).toHaveCount(0)
  await expect(page.locator('main')).not.toContainText(sourceName)
  expect(await page.evaluate(key => localStorage.getItem(key), fixtureAccountKey('otakuroom-custom-sources-v1'))).toBe(JSON.stringify([sourceName]))
  expect(await purchases(page)).toBe(0)
})

test('only empty recommendations and unfiltered categories offer a way to subscriptions', async ({ page, context }) => {
  const module = await catalogModule([{ name: 'Empty source', albums: [] }])
  await serveCatalog(page, module.replace('previewSourceNames=()=>addresses', "previewSourceNames=group=>group==='great'?[]:addresses"))
  await page.setViewportSize(phone)
  const subscriptions = page.locator('.empty-state').getByRole('link', { name: 'View subscriptions' })
  for (const path of ['/explore', '/categories']) {
    await page.goto(path)
    await expect(page.getByText(path === '/explore' ? 'No sources available' : 'No albums yet')).toBeVisible()
    await expect(subscriptions).toHaveAttribute('href', '/')
    await context.setOffline(true)
    await expect(subscriptions).toHaveCount(0)
    await expect(page.getByText(path === '/explore' ? 'No sources available' : 'No albums yet', { exact: true })).toHaveCount(0)
    await context.setOffline(false)
    await subscriptions.click()
    await expect(page).toHaveURL('/')
    await expect(page.locator('.source-grid a')).toHaveText('Empty source')
  }
  for (const path of ['/categories?q=absent', '/categories?section=popular', '/search', sourcePath]) {
    await page.goto(path)
    await expect(page.locator('.search-view .empty-state')).toBeVisible()
    await expect(subscriptions).toHaveCount(0)
  }
  await page.route('**/config.json', route => route.fulfill({ json: { sources: [sourceName] } }))
  await page.goto('/categories')
  await expect(page.getByText('No albums yet')).toBeVisible()
  await expect(subscriptions).toHaveCount(0)
  expect(await purchases(page)).toBe(0)
})

for (const interaction of ['scroll', 'focus', 'touch', 'search', 'sort', 'early-focus', 'early-touch']) {
  test.describe('late source after ' + interaction, () => {
    test.use({ viewport: phone, hasTouch: interaction.endsWith('touch') })
    test('waits for acceptance without moving browsed cards', async ({ page, context, browserName }) => {
      const slow = ['First', 'First', 'Second'].map((name, i) => ({
        name, identity: name.toLowerCase(), publishedTimestamp: 200 + i,
      }))
      const fast = Array.from({ length: 18 }, (_, i) => ({ name: 'Fast ' + i, publishedTimestamp: 100 + i }))
      const body = await catalogModule([{ name: 'slow', albums: slow }, { name: 'fast', albums: fast }], `
        if (label === 'slow') await new Promise(resolve => window.releaseLate = resolve)
        if (label === 'fast' && ${interaction.startsWith('early')}) await new Promise(resolve => window.releaseFast = resolve)
        return view
      `)
      await serveCatalog(page, body)
      await page.goto('/search')
      const links = cards(page)
      const search = albumQuery(page)
      const sort = page.getByRole('combobox', { name: 'Sort by' })
      let cdp: Awaited<ReturnType<typeof context.newCDPSession>> | undefined
      async function touch(target: Locator) {
        if (browserName !== 'chromium') return target.dispatchEvent('touchstart')
        const box = (await target.boundingBox())!
        cdp = await context.newCDPSession(page)
        await cdp.send('Input.dispatchTouchEvent', {
          type: 'touchStart', touchPoints: [{ x: box.x + box.width / 2, y: box.y + box.height / 2 }],
        })
      }
      if (interaction.startsWith('early')) {
        await page.waitForFunction(() => !!Reflect.get(window, 'releaseFast'))
        await expect(links).toHaveCount(0)
        if (interaction === 'early-focus') await search.focus()
        else await touch(search)
        await release(page, 'releaseFast')
      }
      await expect(links).toHaveCount(18)
      if (interaction === 'scroll') {
        await page.evaluate(() => new Promise<void>(resolve => {
          addEventListener('scroll', () => resolve(), { once: true })
          scrollTo(0, 680)
        }))
      } else if (interaction === 'focus') await links.nth(5).focus()
      else if (interaction === 'search') await search.focus()
      else if (interaction === 'sort') await sort.focus()
      else if (interaction === 'touch') await touch(links.first())
      const layout = () => links.evaluateAll(async elements => {
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
        return { scroll: scrollY, focus: document.activeElement?.getAttribute('href'), cards: elements.map(a => {
          const { x, y, width, height } = a.getBoundingClientRect()
          return [a.getAttribute('href'), x, y, width, height]
        }) }
      })
      const before = await layout()
      await release(page, 'releaseLate')
      const notice = page.getByRole('button', { name: 'Update list' })
      await expect(notice).toBeVisible()
      expect(await layout()).toEqual(before)
      if (cdp) await cdp.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] })
      expect(await purchases(page)).toBe(0)
      if (interaction === 'focus') {
        for (const [language, label] of [['cn', '更新列表'], ['tw', '更新清單'], ['ja', '一覧を更新'], ['en', 'Update list']]) {
          await page.locator('.language select').selectOption(language)
          await reachable(page.getByRole('button', { name: label }))
          expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
        }
      }
      if (interaction === 'search' || interaction === 'early-focus') {
        await expect(search).toBeFocused()
        await search.fill('First')
        await expect(links.first()).toHaveText('First')
        await expect(notice).toHaveCount(0)
        await search.clear()
      } else if (interaction === 'sort') {
        await expect(sort).toBeFocused()
        await sort.selectOption('published')
      } else await notice.click()
      await expect(links).toHaveCount(20)
      const order = interaction === 'sort' ? ['Second', 'First', 'Fast 17'] : ['First', 'Second', 'Fast 0']
      for (const [i, title] of order.entries()) await expect(links.nth(i)).toHaveText(title)
      await expect(notice).toHaveCount(0)
      expect(await purchases(page)).toBe(0)
    })
  })
}

for (const change of ['verification failure', 'new signed path']) {
  test('a ' + change + ' does not accept a different late source', async ({ page }) => {
    const stable = Array.from({ length: 24 }, (_, i) => 'Volume ' + i)
    // Exercise asynchronous filtering too, without changing the visible grid.
    const extra = change === 'new signed path' ? Array<string>(520).fill('000') : []
    const body = await catalogModule([
      { name: 'Late', albums: ['Volume late'] },
      { name: 'Stable', albums: [...stable, ...extra] },
      { name: 'Changing', albums: ['Volume provisional', 'Volume replacement'] },
    ], `
      if (label === 'Late') await new Promise(resolve => window.finishLate = resolve)
      if (label !== 'Changing') return view
      progress({ ...view, albums: [view.albums[0]], partial: true })
      await new Promise(resolve => window.finishManifest = resolve)
      if ('${change}' === 'verification failure') throw Error('Synthetic manifest verification failure')
      return { source: { ...view.source, signedPath: '/ipfs/${fixtureCid('new edition')}' }, albums: [view.albums[1]] }
    `)
    await serveCatalog(page, body)
    await page.setViewportSize(phone)
    await page.goto('/search?q=Volume')
    const links = cards(page)
    const update = page.getByRole('button', { name: 'Update list' })
    await expect(links).toHaveText([...stable, 'Volume provisional'])
    const anchor = links.filter({ hasText: 'Volume 12' })
    await anchor.evaluate(el => el.scrollIntoView({ block: 'center' }))
    await anchor.focus()
    const position = await anchor.boundingBox()
    const scroll = await page.evaluate(() => scrollY)
    expect(scroll).toBeGreaterThan(0)
    await release(page, 'finishLate')
    await expect(update).toBeVisible()
    await release(page, 'finishManifest')
    await expect(page.locator('.search-view')).toHaveAttribute('aria-busy', 'false')
    const remaining = change === 'new signed path' ? [...stable, 'Volume replacement'] : stable
    await expect(links).toHaveText(remaining)
    await expect(anchor).toBeFocused()
    expect(await anchor.boundingBox()).toEqual(position)
    expect(await page.evaluate(() => scrollY)).toBe(scroll)
    await update.click()
    await expect(links).toHaveText(['Volume late', ...remaining])
    await expect(update).toHaveCount(0)
    expect(await purchases(page)).toBe(0)
  })
}

const survivingTitles = Array.from({ length: 120 }, (_, i) => 'B' + i)

async function openProvisionalPage(page: Page, section = false) {
  const body = await catalogModule([
    { name: 'A', albums: Array.from({ length: 20 }, (_, i) => ({ name: 'A' + i, publishedTimestamp: 200 })) },
    { name: 'B', albums: survivingTitles.map(name => ({ name, publishedTimestamp: 100 })) },
  ], `
    if (label === 'B') return view
    progress({ ...view, partial: true })
    await new Promise(resolve => window.finishManifest = resolve)
    throw Error('Synthetic manifest verification failure')
  `)
  await serveCatalog(page, body)
  await page.setViewportSize(section ? { width: 1440, height: 900 } : phone)
  await page.goto(section ? '/categories/all?section=published&page=2#results' : '/search?page=2')
  await expect(page.locator('.grid-heading .muted')).toHaveText('140')
  await expect(cards(page).first()).toHaveText('B40')
}

async function withdrawFirstSource(page: Page) {
  await release(page, 'finishManifest')
  await expect(page.locator('.catalog-warning')).toBeVisible()
  await expect(page.locator('.grid-heading .muted')).toHaveText('120')
}

for (const browsing of ['keyboard', 'scroll', 'section menu']) {
  test('withdrawing an earlier source keeps the ' + browsing + ' anchor across pages', async ({ page }) => {
    const section = browsing === 'section menu'
    await openProvisionalPage(page, section)
    const links = cards(page)
    const link = links.filter({ hasText: browsing === 'scroll' ? /^B49$/ : /^B40$/ })
    const anchor = section ? page.getByRole('button', { name: / · B40$/ }) : link
    if (browsing === 'scroll') await anchor.evaluate(el => el.scrollIntoView({ block: 'center' }))
    else await anchor.focus()
    const before = (await anchor.boundingBox())!.y
    const historySize = await page.evaluate(() => history.length)
    await withdrawFirstSource(page)
    await expect(page).toHaveURL(section ? '/categories/all?section=published#results' : '/search')
    expect(await page.evaluate(() => history.length)).toBe(historySize)
    await expect(links).toHaveText(survivingTitles.slice(0, 60))
    if (browsing === 'scroll') await expect(anchor).not.toBeFocused()
    else await expect(anchor).toBeFocused()
    await expect.poll(async () => Math.abs((await anchor.boundingBox())!.y - before)).toBeLessThanOrEqual(2)
    await page.getByRole('button', { name: 'Next page' }).click()
    await expect(page).toHaveURL(section ? '/categories/all?section=published&page=2' : '/search?page=2')
    await expect(links.first()).toHaveText('B60')
    expect(await purchases(page)).toBe(0)
  })
}

test('a withdrawal leaves active search controls on the requested page', async ({ page }) => {
  await openProvisionalPage(page)
  await albumQuery(page).focus()
  await withdrawFirstSource(page)
  await expect(albumQuery(page)).toBeFocused()
  await expect(page).toHaveURL('/search?page=2')
  await expect(cards(page)).toHaveText(survivingTitles.slice(60))
  expect(await purchases(page)).toBe(0)
})

test('a withdrawal cannot cancel a pending album navigation', async ({ page }) => {
  await openProvisionalPage(page)
  const module = '**/src/workshop/AlbumPage.vue*'
  let resume!: () => void
  const gate = new Promise<void>(resolve => { resume = resolve })
  await page.route(module, async route => { await gate; await route.fallback() })
  const pending = page.waitForRequest(module)
  const first = cards(page).first()
  const path = await first.getAttribute('href')
  try {
    await first.press('Enter')
    await pending
    await withdrawFirstSource(page)
  } finally { resume() }
  await expect(page).toHaveURL(path!)
  await expect(page.locator('.album-info h2')).toHaveText('B40')
  expect(await purchases(page)).toBe(0)
})

test('a late matching source fills an empty active search without requiring acceptance', async ({ page }) => {
  const title = 'Quartz zzzzzzzzzzzzzzz'
  const body = await catalogModule([{ name: 'fast', albums: ['Alpha'] }, { name: 'slow', albums: [title] }], `
    if (label === 'slow') await new Promise(resolve => window.releaseMatching = resolve)
    return view
  `)
  await serveCatalog(page, body)
  await page.goto('/search')
  const query = albumQuery(page)
  await expect(cards(page)).toHaveText('Alpha')
  await query.fill(title)
  await expect(cards(page)).toHaveCount(0)
  await release(page, 'releaseMatching')
  await expect(cards(page)).toHaveText(title)
  await expect(page.getByRole('button', { name: 'Update list' })).toHaveCount(0)
  await expect(query).toHaveValue(title)
  await expect(query).toBeFocused()
  expect(await purchases(page)).toBe(0)
})

test('late nonmatching sources describe loading and failure without promising search matches', async ({ page }) => {
  const module = await catalogModule([
    { name: 'fast', albums: ['Keep'] }, { name: 'late', albums: ['ZZZZ'] }, { name: 'tail', albums: [] },
  ], `
    if (label === 'late') await new Promise(resolve => window.releaseLate = resolve)
    if (label === 'tail') {
      await new Promise(resolve => window.releaseTail = resolve)
      throw Error('Synthetic unavailable directory')
    }
    return view
  `)
  const body = module.replace('loadSourceSummary=async address=>directory(address).source', `loadSourceSummary=async address=>{
    const {source}=directory(address)
    if (source.name === 'tail' && !window.retried) {
      window.retried=true
      throw Error('Synthetic unavailable directory')
    }
    return source
  }`)
  await serveCatalog(page, body)
  await page.setViewportSize({ width: 320, height: 740 })
  await page.goto('/search')
  const links = cards(page)
  const query = albumQuery(page)
  await expect(links).toHaveText('Keep')
  await query.fill('Keep')
  const before = await links.boundingBox()
  await release(page, 'releaseLate')
  const notice = page.locator('.catalog-new-results')
  const update = notice.getByRole('button', { name: 'Update list' })
  await expect(notice).toContainText('More sources have loaded.')
  await expect(notice).toContainText('Other sources are still loading.')
  await expect(links).toHaveText('Keep')
  await expect(query).toBeFocused()
  expect(await links.boundingBox()).toEqual(before)
  await release(page, 'releaseTail')
  await expect(notice).toContainText('Some sources could not be loaded.')
  await expect(notice).not.toContainText('Other sources are still loading.')
  await reachable(update)
  expect(await links.boundingBox()).toEqual(before)
  await update.press('Enter')
  await expect(notice).toHaveCount(0)
  await expect(page.locator('.search-view')).toBeFocused()
  await expect(query).toHaveValue('Keep')
  await expect(links).toHaveText('Keep')
  await reachable(page.getByRole('button', { name: 'Retry', exact: true }))
  await page.getByRole('link', { name: 'Subscribed' }).click()
  const tailAddress = await page.evaluate(async () => {
    const { previewSourceNames } = await import('/src/app/runtime.ts' as string) as typeof import('../../src/app/runtime')
    return previewSourceNames()[2]!
  })
  await expect(page.locator('.source-grid > li').last().locator('code')).toHaveText(tailAddress)
  const homeRetry = page.locator('.source-grid').getByRole('button', { name: 'Retry · ' + tailAddress, exact: true })
  const search = page.getByRole('link', { name: 'Global Search' })
  await expect(homeRetry).toBeVisible()
  await expect(page.locator('.source-grid a')).toHaveText(['fast', 'late'])
  await expect(page.locator('.album-tile')).toHaveCount(0)
  for (const [width, height] of [[320, 740], [390, 844], [844, 390]]) {
    await page.setViewportSize({ width, height })
    await homeRetry.evaluate(el => el.scrollIntoView({ block: 'center' }))
    await reachable(search)
    await reachable(homeRetry)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
  }
  await homeRetry.click()
  await expect(page.locator('.source-grid a')).toHaveText(['fast', 'late', 'tail'])
  expect(await purchases(page)).toBe(0)
})

for (const failure of ['timeout', 'verification']) {
  test('progressive delivery handles a later manifest ' + failure + ' failure', async ({ page }) => {
    const body = await catalogModule([{ name: 'Tides', albums: ['First chapter', 'Last chapter'] }], `
      if (previous) {
        if (previous !== window.snapshot) throw Error('Dropped the original partial directory')
        return view
      }
      window.snapshot = { ...view, albums: [view.albums[0]], partial: true }
      progress(window.snapshot)
      await new Promise(resolve => window.finishRead = resolve)
      if ('${failure}' === 'timeout') throw new DOMException('Slow manifest', 'TimeoutError')
      throw Error('Synthetic publisher verification failure')
    `)
    await serveCatalog(page, body)
    await page.setViewportSize(phone)
    await page.goto('/search')
    const links = cards(page)
    await expect(links).toHaveText('First chapter')
    await expect(page.locator('.search-view')).toHaveAttribute('aria-busy', 'true')
    await links.focus()
    await release(page, 'finishRead')
    const retry = page.getByRole('button', { name: 'Retry', exact: true })
    await expect(retry).toBeVisible()
    if (failure === 'timeout') {
      await expect(links).toHaveText('First chapter')
      await expect(links).toBeFocused()
      await retry.click()
      await page.getByRole('button', { name: 'Update list' }).click()
      await expect(links).toHaveText(['First chapter', 'Last chapter'])
    } else {
      await expect(links).toHaveCount(0)
      await expect(page.getByRole('button', { name: 'Update list' })).toHaveCount(0)
      await expect(page.getByText('No albums yet')).toHaveCount(0)
    }
    expect(await purchases(page)).toBe(0)
  })
}

test('going offline during backoff retains the directory, then reconnects without purchasing', async ({ page }) => {
  const body = fixtureModule.replace('loadAlbum=async()=>({source,album,scenes})', `loadAlbum=(cid,hint,signal)=>retryRead(async()=>{
    if (cid !== album.ipfsHash || hint !== name) throw Error('Unexpected album request')
    if (!window.calls) {
      window.calls = 1
      setTimeout(() => {
        Object.defineProperty(navigator,'onLine',{value:false,configurable:true})
        dispatchEvent(new Event('offline'))
      }, 20)
      throw new DOMException('offline','TimeoutError')
    }
    ++window.calls
    return {source,album,scenes}
  },signal)`) + `
import {retryRead} from '/src/network/read-retry.ts'`
  await serveCatalog(page, body)
  await page.goto(scenePath())
  await expect(page.getByText(/You’re offline/)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Retry', exact: true })).toBeDisabled()
  expect(await page.evaluate(() => Reflect.get(window, 'calls'))).toBe(1)
  await page.evaluate(() => {
    Reflect.deleteProperty(navigator, 'onLine')
    dispatchEvent(new Event('online'))
  })
  await expect(page.getByRole('button', { name: 'Read using coins' })).toBeEnabled()
  await expect(page).toHaveURL(scenePath())
  expect(await page.evaluate(() => Reflect.get(window, 'calls'))).toBe(2)
  expect(await purchases(page)).toBe(0)
})

test('a long directory load offers readable feedback and keeps its shape', async ({ page }) => {
  const body = fixtureModule.replace('loadSourceNames=async()=>[name]', `loadSourceNames=async()=>{
    await new Promise(resolve=>window.resume=resolve)
    return [name]
  }`)
  await serveCatalog(page, body)
  await page.setViewportSize(phone)
  await page.clock.install()
  await page.goto('/search')
  const placeholder = page.locator('.placeholders .skeleton')
  await expect(placeholder).toHaveCount(12)
  const position = await placeholder.first().boundingBox()
  await page.clock.fastForward(6500)
  await expect(page.getByText('Still loading.', { exact: false })).toBeVisible()
  expect(await placeholder.first().boundingBox()).toEqual(position)
  await release(page, 'resume')
  await expect(cards(page)).toHaveText('Test album')
  await expect(placeholder).toHaveCount(0)
  expect(await cards(page).boundingBox()).toEqual(position)
  expect(await purchases(page)).toBe(0)
})

function albumDirectory(count: number) {
  const scenes = Array.from({ length: count }, (_, i) => ({
    identity: 's' + i, ipfsHash: fixtureCid('frame-' + i), bookmark: 'View ' + i, version: 1, kind: 0, actionNum: 1,
    thumbnailSize: { width: 240, height: 170 + i % 4 * 60 },
  }))
  return fixtureModule + `
    scenes.splice(0, scenes.length, ...${JSON.stringify(scenes)})
    album.sceneNum=scenes.length
  `
}

test('returning to a long album restores the same page, card, focus and scroll without charging twice', async ({ page }) => {
  await serveCatalog(page, albumDirectory(630))
  await page.setViewportSize(phone)
  await page.goto(albumPath)
  const list = page.locator('ul.scene-grid li')
  const pages = page.getByRole('combobox', { name: 'Scene pages' })
  await expect(list).toHaveCount(96)
  await expect(pages.locator('option')).toHaveCount(7)
  await pages.selectOption('5')
  const card = list.nth(50)
  const link = card.getByRole('link')
  await expect(link).toHaveAttribute('href', scenePath('s530'))
  await expect(card).toHaveAttribute('aria-posinset', '531')
  await expect(card).toHaveAttribute('aria-setsize', '630')
  await card.evaluate(node => node.scrollIntoView({ block: 'center' }))
  const top = () => card.evaluate(node => node.getBoundingClientRect().top)
  const before = await top()
  await link.evaluate(el => (el as HTMLElement).focus({ preventScroll: true }))
  expect(await purchases(page)).toBe(0)
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(scenePath('s530'))
  await ordinaryScene(page, 0)
  const displayed = page.locator('.reader-stage img')
  await expect(displayed).toBeVisible()
  await expect.poll(() => purchases(page)).toBe(1)
  await page.getByRole('button', { name: 'Back to album' }).click()
  await expect(pages).toHaveValue('5')
  await expect(card).toBeFocused()
  await expect.poll(async () => Math.abs(await top() - before)).toBeLessThan(1)
  await page.keyboard.press('Enter')
  await expect(card).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(link).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(displayed).toBeVisible()
  expect(await purchases(page)).toBe(1)
})

test('a deep scene selects its page without opening a reader or buying', async ({ page }) => {
  await serveCatalog(page, albumDirectory(630))
  await page.setViewportSize(phone)
  await page.goto(albumPath + '&scene=s627')
  const list = page.locator('.scene-grid li')
  await expect(list).toHaveCount(54)
  const link = list.locator('a[aria-current="location"]')
  await expect(link).toHaveAttribute('href', scenePath('s627'))
  await expect(link).toBeInViewport()
  await expect(list.nth(51)).toBeFocused()
  const query = page.getByRole('searchbox', { name: 'Bookmark or scene number' })
  await query.fill('View 216')
  await expect(list).toHaveCount(1)
  await expect(list.locator('a')).toHaveAttribute('href', scenePath('s216'))
  await expect(page.locator('.scene-reader')).toHaveCount(0)
  expect(await purchases(page)).toBe(0)
})

const slowSource = `
  if (label === 'slow') await new Promise(resolve => window.unblock = resolve)
  return view
`

// Locator.click can scroll even an already visible sticky button before pointerdown.
// Use its current hit target so the test measures the viewport the user left.
async function clickInPlace(page: Page, target: Locator) {
  await reachable(target)
  const box = (await target.boundingBox())!
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
}

async function visitAndReturn(page: Page, link: Locator) {
  await link.evaluate(async el => {
    el.scrollIntoView({ block: 'center' })
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
  })
  const before = await link.boundingBox()
  const path = await link.getAttribute('href')
  await clickInPlace(page, link)
  await expect(page).toHaveURL(path!)
  await expect(page.locator('.scene-grid a').first()).toBeVisible()
  await page.goBack()
  await expect(link).toBeFocused()
  await expect.poll(async () => Math.abs((await link.boundingBox())!.y - before!.y)).toBeLessThanOrEqual(2)
  return link.boundingBox()
}

test('large search results find unmounted albums and resume a deep card before a slow source', async ({ page }) => {
  const albums = Array.from({ length: 340 }, (_, i) => i === 306 ? '漫步星河' : '精选集 ' + i)
  const body = await catalogModule([{ name: 'slow', albums: ['迟到的相册'] }, { name: '合集', albums }], slowSource)
  await serveCatalog(page, body.replace('loadAlbumCover=image', 'loadAlbumCover=async()=>undefined'), 'cn')
  await page.setViewportSize(phone)
  await page.goto('/')
  await expect(page.locator('.source-grid a')).toHaveText(['slow', '合集'])
  await expect(page.locator('.album-tile')).toHaveCount(0)
  await page.getByRole('link', { name: '全局搜索' }).click()
  const links = cards(page)
  const count = page.locator('.grid-heading .muted')
  const search = page.getByRole('searchbox', { name: '搜索相册' })
  const link = links.filter({ hasText: '漫步星河' })
  await expect(count).toHaveText('340')
  await expect(links).toHaveCount(60)
  await expect(link).toHaveCount(0)
  await search.fill('漫步星河')
  await expect(count).toHaveText('1')
  await expect(link).toBeVisible()
  await search.fill('无匹配记录')
  await expect(links).toHaveCount(0)
  await search.clear()
  await expect(count).toHaveText('340')
  await expect(links).toHaveCount(60)
  const edge = links.nth(59)
  await expect(edge).toHaveText('精选集 59')
  await visitAndReturn(page, edge)
  const next = page.getByRole('button', { name: '下一页' })
  for (let current = 2; current <= 6; current++) {
    await next.click()
    await expect(page).toHaveURL('/search?page=' + current)
    await expect(links).toHaveCount(current === 6 ? 40 : 60)
    await expect(links.first()).toHaveText('精选集 ' + (current - 1) * 60)
  }
  await expect(next).toBeDisabled()
  const position = await visitAndReturn(page, link)
  await expect(page).toHaveURL('/search?page=6')
  await release(page, 'unblock')
  await expect(page.locator('.catalog-new-results')).toBeVisible()
  await expect(link).toBeFocused()
  expect(await link.boundingBox()).toEqual(position)
  expect(await purchases(page)).toBe(0)
})

test('return to the selected search result before the slow source finishes', async ({ page }) => {
  const body = await catalogModule([
    { name: 'slow', albums: Array.from({ length: 20 }, (_, i) => 'Late ' + i) },
    { name: 'fast', albums: Array.from({ length: 20 }, (_, i) => 'Album ' + i) },
  ], slowSource)
  await serveCatalog(page, body)
  await page.setViewportSize(phone)
  await page.goto('/search')
  const link = page.getByRole('link', { name: /^Album 12 / })
  const position = await visitAndReturn(page, link)
  const title = await link.locator('strong').boundingBox()
  await release(page, 'unblock')
  await expect(page.locator('.catalog-new-results')).toBeVisible()
  expect(await link.boundingBox()).toEqual(position)
  expect(await link.locator('strong').boundingBox()).toEqual(title)
  expect(await purchases(page)).toBe(0)
})

test('leaving a filtered video for another kind returns to the matching card', async ({ page }) => {
  const body = fixtureModule + `
    scenes[0].bookmark = 'Video A'
    scenes[0].kind = 2
  `
  await serveCatalog(page, body)
  await page.goto(albumPath)
  const filter = page.getByRole('button', { name: 'Video', exact: true })
  await filter.click()
  const card = page.locator('.scene-grid a')
  await expect(card).toHaveCount(1)
  await expect(card).toHaveText('Video A')
  await card.click()
  await confirmScene(page, 0)
  await expect(page.locator('.reader-stage img')).toBeVisible()
  const releaseAccount = await holdAccount(page)
  await page.locator('.scene-reader').press('PageDown')
  await expect(page).toHaveURL(scenePath('two'))
  await expect(page.locator('.loading-reader')).toBeVisible()
  await expect(page.locator('.reader-stage')).toHaveCount(0)
  expect(await purchases(page)).toBe(1)
  await page.getByRole('button', { name: 'Back to album' }).click()
  await releaseAccount()
  await expect(filter).toHaveAttribute('aria-pressed', 'true')
  await expect(card).toHaveCount(1)
  await expect(card).toHaveText('Video A')
  await expect(page.locator('.scene-grid li')).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(card).toBeFocused()
  expect(await purchases(page)).toBe(1)
})

test('opening an account preserves a partially scrolled album', async ({ page }) => {
  await serveCatalog(page, albumDirectory(40))
  await page.setViewportSize(phone)
  await page.goto(albumPath)
  const card = page.locator('.scene-grid li').nth(4)
  await card.scrollIntoViewIfNeeded()
  await card.evaluate(el => scrollBy(0, el.getBoundingClientRect().top + 90))
  const y = (await card.boundingBox())!.y
  const account = page.getByRole('button', { name: 'Account', exact: true })
  await clickInPlace(page, account)
  await expect(page).toHaveURL('/account?source=' + sourceName)
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await expect(page).toHaveURL(albumPath)
  await expect(account).toBeFocused()
  await expect.poll(async () => Math.abs((await card.boundingBox())!.y - y)).toBeLessThanOrEqual(2)
  expect(await purchases(page)).toBe(0)
})

for (const url of ['/search', sourcePath]) {
  test('retrying a partial source keeps the selected list stable on ' + url, async ({ page }) => {
    const body = await catalogModule([{ name: 'Test source', albums: ['Earlier album', 'Test album'] }], `
      if (!window.initialView) {
        window.initialView = {source: view.source, albums: [view.albums[1]], partial:true}
        return window.initialView
      }
      if (previous !== window.initialView) throw Error('Dropped the partial view')
      await new Promise(resolve => window.finishManifest = resolve)
      return {...view, partial: false}
    `)
    await serveCatalog(page, body)
    await page.setViewportSize(phone)
    await page.goto(url)
    const links = cards(page)
    await expect(links).toHaveText(['Test album'])
    if (url === sourcePath) await expect(page.locator('.source-heading h2')).toHaveText('Test source')
    await expect(page.getByText('Some albums could not be loaded.')).toBeVisible()
    const link = links.first()
    const before = await link.boundingBox()
    await page.getByRole('button', { name: 'Retry', exact: true }).click()
    await page.waitForFunction(() => Reflect.has(window, 'finishManifest'))
    await expect(links).toHaveText(['Test album'])
    await link.focus()
    const stable = await link.boundingBox()
    expect(stable).toEqual(before)
    await release(page, 'finishManifest')
    const update = page.getByRole('button', { name: 'Update list' })
    await expect(update).toBeVisible()
    await expect(link).toBeFocused()
    expect(await link.boundingBox()).toEqual(stable)
    await expect(links).toHaveText(['Test album'])
    await update.click()
    await expect(links).toHaveText(['Earlier album', 'Test album'])
    await expect(page.locator('.catalog-warning')).toHaveCount(0)
    expect(await purchases(page)).toBe(0)
  })
}

for (const change of ['account', 'policy', 'catalog']) {
  test('offline search preserves position and drops the previous list on ' + change + ' change', async ({ page, context }) => {
    const albums = Array.from({ length: 30 }, (_, i) => 'Volume ' + i)
    const module = await catalogModule([{ name: 'Test source', albums }], `
      window.visits = (window.visits || 0) + 1
      return view
    `)
    const body = module
      .replace('currentPolicy={__v_isRef:true,value:undefined}', 'currentPolicy=shallowRef({})')
      .replace('sourceCatalogRevision={value:0,__v_isRef:true}', 'sourceCatalogRevision=shallowRef(0)')
      .replace('loadAlbumCover=image', 'loadAlbumCover=async()=>undefined') + `
      import {shallowRef} from '/node_modules/.vite/deps/vue.js'
      import {accountRevision} from '/src/account/browser.ts'
      window.invalidate = change => {
        if (change === 'account') accountRevision.value++
        else if (change === 'catalog') sourceCatalogRevision.value++
        else currentPolicy.value = undefined
      }
    `
    await serveCatalog(page, body)
    await page.setViewportSize(phone)
    await page.goto('/search')
    await waitForFixtureOwner(page)
    const query = albumQuery(page)
    await query.fill('Volume')
    const link = page.getByRole('link', { name: /^Volume 20 / })
    async function searchHint() {
      try {
        return await page.evaluate(async () => {
          const { personalScope, personalViewMatches } = await import('/src/account/personalScope.ts' as string) as typeof import('../../src/account/personalScope')
          const { viewRevision, viewState } = await import('/src/app/navigation.ts' as string) as typeof import('../../src/app/navigation')
          const saved = viewState().gallery
          return { confirmed: !!personalScope.value, revision: history.state?.viewRevision === viewRevision.value,
            rawDraft: history.state?.gallery?.name === 'Volume', owner: personalViewMatches(saved?.viewOwner), query: saved?.name === 'Volume' }
        })
      } catch { return { unavailable: true } }
    }
    await link.evaluate(el => el.scrollIntoView({ block: 'center' }))
    const before = await link.boundingBox()
    const beforeHint = change === 'account' ? await searchHint() : undefined
    await clickInPlace(page, link)
    await expect(page.locator('.scene-grid')).toBeVisible()
    // Chromium may update navigator before dispatching its window event.
    if (change === 'policy') {
      await page.evaluate(() => Object.defineProperty(navigator, 'onLine', { value: false, configurable: true }))
    } else await context.setOffline(true)
    await page.waitForFunction(() => !navigator.onLine)
    await page.goBack()
    await expect(page.locator('.offline-list')).toContainText('Offline. Showing the last loaded list.')
    if (change === 'account') {
      const afterHint = await searchHint()
      await expect(query, JSON.stringify({ beforeHint, afterHint })).toHaveValue('Volume')
    } else await expect(query).toHaveValue('Volume')
    await expect(link).toBeFocused()
    expect(Math.abs((await link.boundingBox())!.y - before!.y)).toBeLessThanOrEqual(2)
    await page.evaluate(reason => Reflect.get(window, 'invalidate')(reason), change)
    await expect(page.locator('.album-grid')).toHaveCount(0)
    expect(await page.evaluate(() => Reflect.get(window, 'visits'))).toBe(1)
    expect(await purchases(page)).toBe(0)
  })
}

for (const read of [true, false]) {
  test('crossing a 96-scene page boundary returns to the last displayed scene, next read=' + read, async ({ page }) => {
    await serveCatalog(page, albumDirectory(193))
    await page.setViewportSize(phone)
    await page.goto(albumPath)
    const card = (i: number) => page.locator('[data-place="scene-s' + i + '"]')
    await expect(page.locator('[data-place=account-enter]')).toHaveAttribute('title', 'test-user')
    const lastRead = () => page.evaluate(() =>
      JSON.parse(localStorage.getItem('otakuroom-last-read-v1:"test-user"') ?? '{}').path)
    expect(await purchases(page)).toBe(0)
    await card(95).locator('a').click()
    await ordinaryScene(page, 0)
    await expect(page.locator('.reader-stage img')).toBeVisible()
    await expect.poll(lastRead).toBe(scenePath('s95'))
    const releaseAccount = read ? undefined : await holdAccount(page)
    await page.locator('.scene-reader').press('PageDown')
    await expect(page).toHaveURL(scenePath('s96'))
    if (read) {
      await ordinaryScene(page, 1)
      await expect(page.locator('.reader-stage img')).toBeVisible()
      await expect.poll(lastRead).toBe(scenePath('s96'))
    } else {
      await expect(page.locator('.loading-reader')).toBeVisible()
      await expect(page.locator('.reader-stage')).toHaveCount(0)
      expect(await lastRead()).toBe(scenePath('s95'))
      expect(await purchases(page)).toBe(1)
    }
    await page.goBack()
    if (releaseAccount) await releaseAccount()
    await expect(page.getByRole('combobox', { name: 'Scene pages' })).toHaveValue(read ? '1' : '0')
    const target = card(read ? 96 : 95)
    await expect(target).toBeFocused()
    await expect(target).toBeInViewport()
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL(albumPath)
    expect(await purchases(page)).toBe(read ? 2 : 1)
  })
}
