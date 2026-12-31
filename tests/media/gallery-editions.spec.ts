import { generateKeyPairFromSeed, publicKeyToProtobuf } from '@libp2p/crypto/keys'
import { expect, test, type Page } from '@playwright/test'
import { base36 } from 'multiformats/bases/base36'
import { CID } from 'multiformats/cid'
import { album, p2p } from '../../src/content/schema/publication.static.js'
import { prepareCatalog } from './app-catalog'
import { catalogModule, serveCatalog, sourcePath } from './catalog-fixture'
import { fixtureCid, purchases, sourceName } from './reader-actions'
import { fixtureAccountKey, waitForFixtureOwner } from './personal-fixture'

const phone = { width: 390, height: 844 }
const positionKey = 'otakuroom-last-read-v1:"test-user"'
const pathFor = (name: string, data: string) => '/album/view/' + fixtureCid(data) + '?source=' + name
const saved = (page: Page) => page.evaluate(key => JSON.parse(localStorage.getItem(key)!), fixtureAccountKey('otakuroom-favorites'))

function firstEdition(name: string, identity: string) {
  return {
    path: pathFor(name, identity + '/1'), title: '初版',
    album: { signer: CID.parse(name, base36).toString(), identity, version: 1 },
  }
}

async function signedGallery(page: Page) {
  const catalog = await prepareCatalog(page)
  const old = firstEdition(catalog.sourceName, 'edition-1')
  const path = pathFor(catalog.sourceName, 'edition-1/2')
  const title = '穿过风之谷地的列车'
  const position = { path: old.path.replace('?', '/scene/edition-1-3?'), title: '第三话', edition: old.album }
  const entries = [
    { path: pathFor(catalog.sourceName, 'edition-2/3'), title: '星星',
      album: { ...firstEdition(catalog.sourceName, 'edition-2').album, version: 3 } },
    { ...firstEdition(catalog.sourceName, 'edition-0'), title: catalog.albumTitle },
    old,
  ]
  await page.addInitScript(({ entries, positionKey, position, favoriteKey, historyKey }) => {
    localStorage.setItem(favoriteKey, JSON.stringify(entries))
    localStorage.setItem(positionKey, JSON.stringify(position))
    localStorage.setItem(historyKey, JSON.stringify([{ path: position.path, title: position.title }]))
  }, { entries, positionKey, position, favoriteKey: fixtureAccountKey('otakuroom-favorites'), historyKey: fixtureAccountKey('otakuroom-history') })

  // Count actual name lookups and signed manifests separately from lazy cover reads.
  await page.route('**/tests/media/app-art/network.ts', route => route.fulfill({
    contentType: 'text/javascript',
    body: `
      import { localClient as fixture } from '/tests/media/app-art/network.ts?fixture'
      window.reads = { names: 0, manifests: 0, scenes: 0 }
      export const localClient = issues => class extends fixture(issues) {
        resolveName(name) {
          window.reads.names++
          return super.resolveName(name)
        }
        readFile(path, options) {
          if (issues.some(row => row.manifest.metaIpfsHash === path)) window.reads.manifests++
          if (path.endsWith('/scene_meta_list')) window.reads.scenes++
          return super.readFile(path, options)
        }
      }
    `,
  }))
  const reads = () => page.evaluate(() => Reflect.get(window, 'reads'))
  const visits = () => page.evaluate(key => JSON.parse(localStorage.getItem(key)!)
    .map((entry: { path: string }) => entry.path).filter((path: string) => path.startsWith('/album/')), fixtureAccountKey('otakuroom-history'))
  return { catalog, path, title, position, entries, reads, visits }
}

test.afterEach(async ({ page }) => {
  expect(await purchases(page)).toBe(0)
})

test.describe('touch gallery', () => {
  test.use({ hasTouch: true, viewport: phone })

  test('a signed successor stays in saved order, opens only public details and restores the scrolled shelf', async ({ page }) => {
    const { catalog, path, title, position, entries, reads, visits } = await signedGallery(page)
    await page.goto(catalog.source)
    await waitForFixtureOwner(page)
    await expect(page.locator('.search-view')).toHaveAttribute('aria-busy', 'false')
    const shelf = page.locator('[data-shelf=watchlist]')
    const link = shelf.locator('.gallery-link').filter({ hasText: title })
    const order = [entries[0].path, catalog.album, path]
    const links = (selector: string) => page.locator(selector).evaluateAll(rows => rows.map(row => row.getAttribute('href')))
    expect(await reads()).toEqual({ names: 1, manifests: 1, scenes: 0 })
    await expect(shelf.locator('a')).toHaveCount(3)
    expect(await reads()).toEqual({ names: 1, manifests: 1, scenes: 0 })
    expect(await links('[data-shelf=watchlist] a')).toEqual(order)
    await expect(page.locator('.edition-note')).toHaveCount(1)
    await expect(link).toHaveAccessibleName(/有新版/)
    await expect(link).toHaveAccessibleName(/查看相册/)
    await expect(link).not.toContainText(/\bNEW\b/i)
    const note = link.locator('.edition-note')
    await expect(note).toContainText('有新版')
    await shelf.evaluate(el => el.scrollLeft = el.scrollWidth)
    await expect(note).toBeInViewport({ ratio: .99 })
    const offset = () => shelf.evaluate(el => el.scrollLeft)
    const before = await offset()
    expect(before).toBeGreaterThan(0)
    expect(await visits()).toEqual([position.path])
    const box = (await note.boundingBox())!
    await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2)
    await expect(page).toHaveURL(path)
    await expect(page.locator('.album-info h2')).toHaveText(title)
    await expect(page.locator('[data-place=album-open]')).toHaveText('打开')
    await expect(page.locator('.scene-reader, .scene-grid [aria-current]')).toHaveCount(0)
    await expect.poll(visits).toEqual([path, position.path])
    await page.goBack()
    await expect(link).toBeFocused()
    await expect.poll(offset).toBeCloseTo(before, 0)
    const readBack = await reads()
    await page.locator('[data-place=all-watchlist]').tap()
    await expect(page).toHaveURL(catalog.source + '?section=watchlist')
    await expect(page.locator('.album-grid .edition-note')).toHaveCount(1)
    expect(await links('.album-grid a')).toEqual(order)
    expect(await reads()).toEqual(readBack)
    expect(await saved(page)).toEqual(entries)
    expect(await page.evaluate(key => JSON.parse(localStorage.getItem(key)!), positionKey)).toEqual(position)
    expect(catalog.outside).toEqual([])
  })
})

test('watchlist search follows the new title and reacts to removal and undo in a second tab', async ({ page, context }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  const { catalog, path, title, entries, reads, visits, position } = await signedGallery(page)
  await page.goto('/search')
  await waitForFixtureOwner(page)
  const complete = { names: catalog.names.length, manifests: catalog.names.length, scenes: 0 }
  await expect.poll(reads).toEqual(complete)
  await expect(page.locator('.search-view')).toHaveAttribute('aria-busy', 'false')
  const initial = await reads()
  expect(initial).toEqual(complete)
  const input = page.getByRole('searchbox')
  await input.fill('列车')
  await page.getByRole('button', { name: '进阶搜索' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: '关注', exact: true }).click()
  await dialog.getByRole('button', { name: '应用', exact: true }).click()
  const link = page.locator('.album-grid .gallery-link')
  await expect(link).toHaveAttribute('href', path)
  await expect(link.locator('strong')).toHaveText(title)
  await expect(link.locator('.edition-note')).toContainText('有新版')

  const other = await context.newPage()
  const second = await prepareCatalog(other)
  await other.goto('/favorites')
  await waitForFixtureOwner(other)
  await other.getByRole('button', { name: '取消关注 · 初版', exact: true }).click()
  await expect(page.getByText('没有匹配的相册')).toBeVisible()
  await expect(link).toHaveCount(0)
  await other.getByRole('button', { name: '撤销' }).click()
  await expect(link).toHaveAttribute('href', path)
  await expect(link.locator('.edition-note')).toContainText('有新版')
  await expect(input).toHaveValue('列车')
  await expect(page.locator('.filter-summary')).toContainText('关注')
  expect(await reads()).toEqual(initial)
  expect(await visits()).toEqual([position.path])
  expect(await saved(page)).toEqual(entries)
  expect([...catalog.outside, ...second.outside]).toEqual([])
  await other.close()
})

test('a small catalog keeps the offer until confirmation finishes a fresh source read', async ({ page }) => {
  await page.setViewportSize(phone)
  const old = firstEdition(sourceName, 'rain')
  const body = await catalogModule([
    { name: '山城', albums: [{ name: '雨夜', ...old.album, version: 2 }, '小镇'] },
  ], `
    window.reads = (window.reads ?? 0) + 1
    if (window.reads > 1) await new Promise(resolve => window.finishCheck = resolve)
    return view
  `)
  await serveCatalog(page, body, 'cn')
  await page.addInitScript(({ key, row }) => localStorage.setItem(key, JSON.stringify([row])),
    { key: fixtureAccountKey('otakuroom-favorites'), row: old })
  await page.goto(sourcePath)
  const grid = page.locator('.album-grid')
  await expect(grid.locator('strong')).toHaveText(['雨夜', '小镇'])
  await expect(page.locator('.shelf')).toHaveCount(0)
  const note = grid.locator('.gallery-link .edition-note')
  await expect(note).toContainText('有新版')
  const dialog = page.getByRole('dialog')
  const review = async () => {
    await grid.getByRole('button', { name: '更多 · 雨夜' }).click()
    await dialog.getByRole('button', { name: '更新关注' }).click()
    await expect(dialog.locator('.edition span')).toHaveText(['v1', 'v2'])
  }
  const reads = () => page.evaluate(() => Reflect.get(window, 'reads'))
  await review()
  await dialog.getByRole('button', { name: '取消' }).click()
  await expect(note).toBeVisible()
  await review()
  expect(await reads()).toBe(1)
  await dialog.getByRole('button', { name: '更新关注' }).click()
  await page.waitForFunction(() => Reflect.has(window, 'finishCheck'))
  expect(await saved(page)).toEqual([old])
  await expect(note).toBeVisible()
  await page.evaluate(() => Reflect.get(window, 'finishCheck')())
  await expect(page.locator('.favorite-notice')).toContainText('已更新关注')
  await expect(note).toHaveCount(0)
  expect(await reads()).toBe(2)
  expect(await saved(page)).toEqual([{
    path: pathFor(sourceName, sourceName + '/rain'), title: '雨夜', album: { ...old.album, version: 2 },
  }])
})

test('a partial or failed catalog and a duplicate hidden by search cannot produce an offer', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  const old = firstEdition(sourceName, 'rain')
  const body = await catalogModule([
    { name: '山城', albums: [{ name: '雨夜', ...old.album, version: 2 }, '晴天'] },
  ], `
    if (previous) {
      const [candidate, other] = view.albums
      return { ...view, albums: [candidate, { ...candidate, name: other.name, ipfsHash: other.ipfsHash }] }
    }
    progress({ ...view, albums: [view.albums[0]], partial: true })
    await new Promise(resolve => window.finishManifest = resolve)
    throw new DOMException('Slow manifest', 'TimeoutError')
  `)
  await serveCatalog(page, body, 'cn')
  await page.addInitScript(({ key, row }) => localStorage.setItem(key, JSON.stringify([row])),
    { key: fixtureAccountKey('otakuroom-favorites'), row: old })
  await page.goto('/categories/all?q=雨夜')
  const titles = page.locator('.album-grid .gallery-link strong')
  const note = page.locator('.edition-note')
  await expect(titles).toHaveText(['雨夜'])
  await expect(page.locator('.search-view')).toHaveAttribute('aria-busy', 'true')
  await expect(note).toHaveCount(0)
  await page.evaluate(() => Reflect.get(window, 'finishManifest')())
  const retry = page.getByRole('button', { name: '重试', exact: true })
  await expect(retry).toBeVisible()
  await expect(titles).toHaveText(['雨夜'])
  await expect(note).toHaveCount(0)
  await retry.click()
  await expect(page.locator('.search-view')).toHaveAttribute('aria-busy', 'false')
  await expect(retry).toHaveCount(0)
  // Accept the recovered directory while the second identity is still filtered out.
  const input = page.getByRole('searchbox')
  await input.fill('雨')
  await expect(page.locator('.catalog-new-results')).toHaveCount(0)
  await expect(titles).toHaveText(['雨夜'])
  await expect(note).toHaveCount(0)
  await input.fill('')
  await expect(titles).toHaveText(['雨夜', '晴天'])
  await expect(note).toHaveCount(0)
  expect(await saved(page)).toEqual([old])
})

// Second synthetic publisher in catalogModule.
const otherSource = 'k51qzi5uqu5diqrzu27b6zk6gqde2vn8tsju6ek0dgh07o05s5pmk9qpms0px6'

for (const rejection of ['a changed signed path', 'a rejected album signature', 'a restricted publisher']) {
  test(`${rejection} at confirmation withdraws only that publisher until retry`, async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    const entries = [firstEdition(sourceName, 'rain'), firstEdition(otherSource, 'snow')]
    const body = await catalogModule(entries.map(({ album }, i) => ({
      name: ['山城', '北地'][i],
      albums: [{ name: ['夜雨', '初雪'][i], ...album, version: 2, systemTagIds: [2] }],
      filters: [{ identity: 'day', name: ['雨季', '雪国'][i], code: '#t/manga, @scene(2-0)' }],
    })), `
      window.reads ??= []
      window.reads.push(label)
      if (label !== '山城' || window.reads.filter(name => name === label).length !== 2) return view
      if ('${rejection}' === 'a rejected album signature') throw Error('Invalid album publication signature.')
      if ('${rejection}' === 'a restricted publisher') throw Error('Source is restricted.')
      return { ...view, source: { ...view.source, signedPath: '/ipfs/${fixtureCid('changed publication')}' } }
    `)
    await serveCatalog(page, body, 'cn')
    await page.addInitScript(({ key, rows }) => localStorage.setItem(key, JSON.stringify(rows)),
    { key: fixtureAccountKey('otakuroom-favorites'), rows: entries })
    await page.goto('/categories/manga')
    const offers = page.locator('.gallery-link').filter({ has: page.locator('.edition-note') }).locator('strong')
    const dialog = page.getByRole('dialog')
    const update = dialog.getByRole('button', { name: '更新关注' })
    const presets = async (expected: string[]) => {
      await page.getByRole('button', { name: '编辑过滤项' }).click()
      await expect(dialog.getByRole('checkbox')).toHaveCount(expected.length)
      for (const name of expected) await expect(dialog.getByRole('checkbox', { name })).toBeVisible()
      await page.keyboard.press('Escape')
      await expect(dialog).toHaveCount(0)
    }
    await expect(offers).toHaveText(['夜雨', '初雪'])
    await presets(['雨季', '雪国'])
    await page.locator('.album-tile').filter({ hasText: '夜雨' }).hover()
    await page.getByRole('button', { name: '更多 · 夜雨' }).click()
    await update.click()
    await expect(dialog.locator('.edition span')).toHaveText(['v1', 'v2'])
    await update.click()
    await expect(offers).toHaveText(['初雪'])
    await expect(page.locator('.album-grid .gallery-link strong')).toHaveText(['初雪'])
    expect(await saved(page)).toEqual(entries)
    await presets(['雪国'])
    await page.getByRole('button', { name: '重试', exact: true }).click()
    await page.getByRole('button', { name: '更新列表' }).click()
    await expect(offers).toHaveText(['夜雨', '初雪'])
    await presets(['雨季', '雪国'])
    expect(await page.evaluate(() => Reflect.get(window, 'reads'))).toEqual(['山城', '北地', '山城', '山城'])
    expect(await saved(page)).toEqual(entries)
  })
}

test('same-CID conflicts stay out of watchlist search offline and during a partial read or timeout', async ({ page, context }) => {
  await page.setViewportSize(phone)
  const albums = ['雨夜', '落雪', '晚风'].map(name => ({ name, ...firstEdition(sourceName, name).album }))
  const entries = albums.map(({ name, ...album }) => ({
    title: name, path: pathFor(sourceName, sourceName + '/' + name), album,
  }))
  entries[0].album.identity = 'another-album'
  entries[1].album.signer = CID.parse(otherSource, base36).toString()
  entries[2].album.version++
  const body = await catalogModule([{ name: '山城', albums }], `
    if (!sessionStorage.getItem('partial')) return view
    progress({ ...view, partial: true })
    await new Promise(resolve => window.finishManifest = resolve)
    throw new DOMException('Slow manifest', 'TimeoutError')
  `)
  await serveCatalog(page, body, 'cn')
  await page.addInitScript(({ key, rows }) => localStorage.setItem(key, JSON.stringify(rows)),
    { key: fixtureAccountKey('otakuroom-favorites'), rows: entries })
  await page.goto('/search')
  const links = page.locator('.album-grid .gallery-link')
  await expect(links).toHaveCount(3)
  await page.getByRole('button', { name: '进阶搜索' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: '关注', exact: true }).click()
  await dialog.getByRole('button', { name: '应用', exact: true }).click()
  await expect(page.getByText('没有匹配的相册')).toBeVisible()
  await expect(links).toHaveCount(0)
  await context.setOffline(true)
  await expect(page.locator('.offline-list')).toBeVisible()
  await expect(links).toHaveCount(0)
  await context.setOffline(false)
  await expect(page.locator('.offline-list')).toHaveCount(0)
  await Promise.all([page.waitForEvent('domcontentloaded'), page.evaluate(() => location.reload())])
  await expect(page.locator('.filter-summary')).toContainText('关注')
  await expect(page.getByText('没有匹配的相册')).toBeVisible()
  await expect(links).toHaveCount(0)
  await page.evaluate(() => sessionStorage.setItem('partial', 'yes'))
  await page.goto('/categories/all?section=watchlist')
  await page.waitForFunction(() => Reflect.has(window, 'finishManifest'))
  await expect(page.locator('.grid-heading h2')).toHaveText('关注')
  await expect(links).toHaveCount(0)
  await page.evaluate(() => Reflect.get(window, 'finishManifest')())
  await expect(page.getByRole('button', { name: '重试', exact: true })).toBeVisible()
  await expect(links).toHaveCount(0)
  expect(await saved(page)).toEqual(entries)
})

test('a late conflict stays out of the watchlist through offline Back and a partial reconnect', async ({ page, context }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  const catalog = await prepareCatalog(page)
  const publisher = catalog.sourceName
  // The fixture's first publisher signs two different identities for the first CID.
  const key = await generateKeyPairFromSeed('Ed25519', new Uint8Array(32).fill(1))
  const albums = await Promise.all(['雨夜', '落雪', '晚风', '异名'].map(async (name, i) => {
    const identity = 'edition-' + i
    const version = i === 3 ? 1 : i + 1
    const ipfsHash = fixtureCid(i === 3 ? 'edition-0/1' : identity + '/' + version)
    return {
      name, identity, version, ipfsHash, sceneNum: 2, publicKey: publicKeyToProtobuf(key.publicKey),
      signature: await key.sign(Buffer.from(identity)),
      ipfsHashSignature: await key.sign(Buffer.from(ipfsHash + '@' + version)),
    }
  }))
  const entries = albums.slice(0, 3).map(({ name, identity, version, ipfsHash }) => ({
    title: name, path: '/album/view/' + ipfsHash + '?source=' + publisher,
    album: { signer: key.publicKey.toCID().toString(), identity, version },
  }))
  const files: Record<string, string> = {}
  function store(bytes: Uint8Array) {
    const hash = fixtureCid(bytes)
    files[hash] = Buffer.from(bytes).toString('base64')
    return hash
  }
  const manifests = [albums.slice(0, 2), [albums[3]], [albums[2]]].map(rows => ({
    sourceAddress: publisher, metaIpfsHash: store(album.AlbumMetaList.encode({ albums: rows }).finish()),
  }))
  const source = store(p2p.Source.encode({ name: '山城', manifests }).finish())
  await page.route('**/tests/media/app-art/network.ts', route => route.fulfill({
    contentType: 'text/javascript',
    body: `
      import { localClient as fixture } from '/tests/media/app-art/network.ts?fixture'
      const files = ${JSON.stringify(files)}
      export const localClient = issues => class extends fixture(issues) {
        async resolveName(name) {
          const original = await super.resolveName(name)
          return name === '${publisher}' ? '/ipfs/${source}' : original
        }
        async readFile(path, options) {
          if (path === '${manifests[1].metaIpfsHash}') {
            window.heldConflictManifest ??= new Promise(resolve => window.finishManifest = resolve)
            await window.heldConflictManifest
            if (window.conflictUnavailable) throw new DOMException('Slow manifest', 'TimeoutError')
          }
          const file = files[path.replace('/ipfs/', '')]
          return file ? Uint8Array.from(atob(file), c => c.charCodeAt(0)) : super.readFile(path, options)
        }
      }
    `,
  }))
  await page.addInitScript(({ key, rows }) => localStorage.setItem(key, JSON.stringify(rows)),
    { key: fixtureAccountKey('otakuroom-favorites'), rows: entries })
  // Establish the synthetic owner before the first held publication read.
  // A real startup catalog change retires the previous attempt by design.
  await page.goto('/settings')
  await waitForFixtureOwner(page)
  await page.evaluate(async () => {
    const { openPage } = await import('/src/app/navigation.ts' as string)
    openPage('/categories/all?section=watchlist', true)
  })
  await expect(page).toHaveURL('/categories/all?section=watchlist')
  const links = page.locator('.album-grid .gallery-link')
  const titles = links.locator('strong')
  await expect(titles).toHaveText(['雨夜', '落雪'])
  const stable = links.filter({ hasText: '落雪' })
  await stable.focus()
  await page.evaluate(() => Reflect.get(window, 'finishManifest')())
  await expect(page.locator('.search-view')).toHaveAttribute('aria-busy', 'false')
  const update = page.getByRole('button', { name: '更新列表' })
  await expect(update).toBeVisible()
  await expect(titles).toHaveText(['落雪'])
  await expect(stable).toBeFocused()
  await page.locator('a[href="/favorites"]').click()
  await expect(page.locator('.saved-list')).toBeVisible()
  await context.setOffline(true)
  await page.waitForFunction(() => !navigator.onLine)
  await page.goBack()
  await expect(page.locator('.offline-list')).toBeVisible()
  await expect(titles).toHaveText(['落雪'])

  await stable.focus()
  await page.evaluate(() => Reflect.set(window, 'conflictUnavailable', true))
  await context.setOffline(false)
  await expect(page.locator('.catalog-warning.catalog-new-results')).toBeVisible()
  await update.click()
  await expect(titles).toHaveText(['落雪', '晚风'])
  const retry = page.getByRole('button', { name: '重试', exact: true })
  await expect(retry).toBeVisible()
  await expect(page.locator('.edition-note')).toHaveCount(0)
  expect(await saved(page)).toEqual(entries)

  await page.evaluate(() => Reflect.set(window, 'conflictUnavailable', false))
  await retry.click()
  await update.click()
  await expect(retry).toHaveCount(0)
  await expect(titles).toHaveText(['落雪', '晚风'])
  await stable.click()
  await expect(page).toHaveURL(entries[1].path)
  await expect(page.locator('.album-info h2')).toHaveText('落雪')
  expect(await saved(page)).toEqual(entries)
  expect(catalog.outside).toEqual([])
})

for (const stage of ['menu', 'confirmation', 'queued write']) {
  test('a late same-path conflict cancels only the affected gallery ' + stage, async ({ page }) => {
    await page.setViewportSize(phone)
    const old = firstEdition(sourceName, 'rain')
    const other = firstEdition(otherSource, 'rain')
    const body = await catalogModule([
      { name: '山城', albums: [{ name: '雨夜', ...old.album, version: 2 }, '落雪', '晚风'] },
      { name: '北地', albums: [{ name: '小雨', ...other.album, version: 2 }] },
    ], `
      if (label !== '山城' || !progress) return view
      progress({ ...view, albums: view.albums.slice(0, 2), partial: true })
      await new Promise(resolve => window.finishManifest = resolve)
      return { ...view, conflictingIdentities: new Set(['rain', 'another-album']) }
    `)
    await serveCatalog(page, body, 'cn')
    await page.addInitScript(({ key, rows }) => localStorage.setItem(key, JSON.stringify(rows)),
      { key: fixtureAccountKey('otakuroom-favorites'), rows: [old, other] })
    await page.goto('/search')
    const grid = page.locator('.album-grid')
    const titles = grid.locator('.gallery-link strong')
    await expect(titles).toHaveText(['雨夜', '落雪', '小雨'])
    const dialog = page.getByRole('dialog')
    const update = dialog.getByRole('button', { name: '更新关注' })
    const more = (title: string) => grid.getByRole('button', { name: '更多 · ' + title })
    await more('雨夜').click()
    await expect(update).toBeEnabled()
    if (stage !== 'menu') {
      await update.click()
      await expect(dialog.locator('.edition span')).toHaveText(['v1', 'v2'])
    }
    const pending = () => page.evaluate(async key =>
      (await navigator.locks.query()).pending?.some(lock => lock.name === key), fixtureAccountKey('otakuroom-favorites'))
    if (stage === 'queued write') {
      await page.evaluate(key => new Promise<void>(held => {
        void navigator.locks.request(key, () => new Promise<void>(release => {
          addEventListener('release-edit', () => release(), { once: true })
          held()
        }))
      }), fixtureAccountKey('otakuroom-favorites'))
      await update.click()
      await expect.poll(pending).toBe(true)
    }

    await page.evaluate(() => Reflect.get(window, 'finishManifest')())
    await expect(page.locator('.search-view')).toHaveAttribute('aria-busy', 'false')
    if (stage === 'queued write') {
      await expect.configure({ soft: true }).poll(pending, { timeout: 1_500 }).toBe(false)
      await page.evaluate(async key => {
        dispatchEvent(new Event('release-edit'))
        await navigator.locks.request(key, () => {})
      }, fixtureAccountKey('otakuroom-favorites'))
    }
    expect(await saved(page)).toEqual([old, other])
    await expect(dialog).toHaveCount(0)
    await expect(more('雨夜')).toHaveCount(0)
    await expect(titles).toHaveText(['雨夜', '落雪', '小雨'])
    await expect(more('落雪')).toBeEnabled()
    await more('小雨').click()
    await expect(update).toBeEnabled()
    await update.click()
    await expect(dialog.locator('.edition span')).toHaveText(['v1', 'v2'])
    await expect(dialog).toContainText(other.album.signer)
    await update.click()
    await expect(page.locator('.favorite-notice')).toContainText('已更新关注')
    expect(await saved(page)).toEqual([old, {
      path: pathFor(otherSource, otherSource + '/rain'), title: '小雨', album: { ...other.album, version: 2 },
    }])
  })
}

for (const control of ['link', 'More']) {
  test('a late same-path conflict keeps the surviving watchlist ' + control + ' across pages', async ({ page }) => {
    await page.setViewportSize(control === 'link' ? phone : { width: 1440, height: 900 })
    const albums = Array.from({ length: 62 }, (_, i) => {
      const name = '选集 ' + (i + 1)
      return { name, ...firstEdition(sourceName, name).album }
    })
    const entries = albums.map(({ name, ...album }) => ({
      title: name, path: pathFor(sourceName, sourceName + '/' + name), album,
    }))
    const body = await catalogModule([{ name: '山城', albums }], `
      progress({ ...view, partial: true })
      await new Promise(resolve => window.finishManifest = resolve)
      return { ...view, conflictingIdentities: new Set(['选集 1', 'another-album']) }
    `)
    await serveCatalog(page, body, 'cn')
    await page.addInitScript(({ key, rows }) => localStorage.setItem(key, JSON.stringify(rows)),
    { key: fixtureAccountKey('otakuroom-favorites'), rows: entries })
    await page.goto('/categories/all?section=watchlist&page=2#results')
    const titles = page.locator('.album-grid .gallery-link strong')
    await expect(titles).toHaveText(['选集 61', '选集 62'])
    const card = page.locator('.album-grid .album-tile').filter({ hasText: '选集 61' })
    const focus = card.locator(control === 'link' ? '.gallery-link' : '.album-more')
    await focus.focus()
    const length = await page.evaluate(() => history.length)
    await page.evaluate(() => Reflect.get(window, 'finishManifest')())
    await expect(page.locator('.grid-heading .muted')).toHaveText('61')
    await expect(page).toHaveURL('/categories/all?section=watchlist#results')
    await expect(titles).toHaveText(entries.slice(1, 61).map(entry => entry.title))
    await expect(focus).toBeFocused()
    await expect(focus).toBeInViewport()
    expect(await page.evaluate(() => history.length)).toBe(length)
    expect(await saved(page)).toEqual(entries)
  })
}

for (const at of ['album', 'watchlist', 'check', 'timeout']) {
  test(`offline Back after rechecking a publication in ${at} respects the last verdict`, async ({ page, context }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    const entries = [firstEdition(sourceName, 'rain'), firstEdition(otherSource, 'snow')]
    const body = await catalogModule(entries.map(({ album }, i) => ({
      name: ['山城', '北地'][i],
      albums: [{ name: ['夜雨', '初雪'][i], ...album, version: 2, systemTagIds: [2] }],
    })), `
      if (label !== '山城') return view
      window.reads = (window.reads ?? 0) + 1
      if (window.reads !== ${at === 'watchlist' ? 3 : 2}) return view
      if ('${at}' === 'timeout') throw new DOMException('Loading', 'TimeoutError')
      throw Error('Source is restricted.')
    `)
    await serveCatalog(page, body, 'cn')
    await page.addInitScript(({ key, rows }) => localStorage.setItem(key, JSON.stringify(rows)),
    { key: fixtureAccountKey('otakuroom-favorites'), rows: entries })
    await page.goto('/categories/manga')
    const titles = page.locator('.album-grid .gallery-link strong')
    await expect(titles).toHaveText(['夜雨', '初雪'])
    const confirm = page.getByRole('dialog').getByRole('button', { name: '更新关注' })
    if (at === 'album' || at === 'timeout') {
      await titles.first().click()
      const controls = page.locator('.album-actions')
      await controls.getByRole('button', { name: '更新关注' }).click()
      await confirm.click()
      if (at === 'timeout') {
        await expect(page.locator('.favorite-notice').getByRole('button', { name: '重试' })).toBeVisible()
        await expect(controls).toBeVisible()
      } else {
        await expect(controls).toHaveCount(0)
        await expect(page.getByRole('button', { name: '重试' })).toBeVisible()
      }
    } else {
      await page.locator('a[href="/favorites"]').click()
      await page.getByRole('button', { name: '检查新版' }).click()
      const offers = page.locator('.saved-list').getByRole('button', { name: /^有新版/ })
      if (at === 'watchlist') {
        await expect(offers).toHaveCount(2)
        await offers.first().click()
        await confirm.click()
      }
      await expect(page.getByRole('button', { name: '重试未完成项' })).toBeVisible()
      await expect(offers).toHaveCount(1)
    }
    await context.setOffline(true)
    await page.waitForFunction(() => !navigator.onLine)
    await page.goBack()
    await expect(page).toHaveURL('/categories/manga')
    await expect(titles).toHaveText(at === 'timeout' ? ['夜雨', '初雪'] : ['初雪'])
    expect(await saved(page)).toEqual(entries)
    expect(await purchases(page)).toBe(0)
  })
}

for (const change of ['refusal', 'new empty directory', 'timeout']) {
  test(`offline Back from another gallery after ${change}`, async ({ page, context }) => {
    const body = await catalogModule([{ name: '山城', albums: [{ name: '夜雨', systemTagIds: [2] }] }], `
      if (!window.loaded) { window.loaded = true; return view }
      if ('${change}' === 'refusal') throw Error('Source is restricted.')
      if ('${change}' === 'timeout') throw new DOMException('Slow read', 'TimeoutError')
      return { ...view, albums: [], source: { ...view.source, signedPath: '/ipfs/${fixtureCid('different')}' } }
    `)
    await serveCatalog(page, body, 'cn')
    await page.goto('/categories/manga')
    const titles = page.locator('.album-grid .gallery-link strong')
    await expect(titles).toHaveText(['夜雨'])
    await page.locator('a[href="/search"]').click()
    await expect(page).toHaveURL('/search')
    await expect(page.locator('.search-view')).toHaveAttribute('aria-busy', 'false')
    await expect(titles).toHaveCount(0)
    await context.setOffline(true)
    await page.waitForFunction(() => !navigator.onLine)
    await page.goBack()
    await expect(page).toHaveURL('/categories/manga')
    await expect(page.locator('.search-view')).toHaveAttribute('aria-busy', 'false')
    if (change === 'timeout') await expect(titles).toHaveText(['夜雨'])
    else await expect(titles).toHaveCount(0)
    expect(await purchases(page)).toBe(0)
  })
}

test('a same-path manifest timeout keeps the gallery and retries only the confirmed update', async ({ page }) => {
  await page.setViewportSize(phone)
  const snow = firstEdition(sourceName, 'snow')
  const rain = firstEdition(sourceName, 'rain')
  const body = await catalogModule([{ name: '山城', albums: [
    { name: '雨夜', ...rain.album, version: 25 }, { name: '初雪', ...snow.album, version: 2 },
  ] }], `
    window.reads = (window.reads ?? 0) + 1
    const manifests = [...view.source.manifests, { metaIpfsHash: '${fixtureCid('second manifest')}' }]
    const source = { ...view.source, manifests }
    if (window.reads === 2) {
      const interruption = new DOMException('Second manifest timed out', 'TimeoutError')
      return { source, albums: [view.albums[0]], partial: true, interruption }
    }
    if (window.reads === 3) await new Promise(resolve => window.finishRetry = resolve)
    return { ...view, source, partial: false }
  `)
  await serveCatalog(page, body, 'cn')
  await page.addInitScript(({ key, rows }) => localStorage.setItem(key, JSON.stringify(rows)),
    { key: fixtureAccountKey('otakuroom-favorites'), rows: [snow, rain] })
  await page.goto(sourcePath)
  const links = page.locator('.album-grid .gallery-link')
  const offers = links.filter({ has: page.locator('.edition-note') }).locator('strong')
  await expect(offers).toHaveText(['雨夜', '初雪'])
  const dialog = page.getByRole('dialog')
  const update = dialog.getByRole('button', { name: '更新关注' })
  await page.getByRole('button', { name: '更多 · 雨夜' }).click()
  await update.click()
  await expect(dialog.locator('.edition span')).toHaveText(['v1', 'v25'])
  await update.click()

  const notice = page.locator('.favorite-notice')
  await expect(notice).toContainText('已保留原关注')
  await expect(offers).toHaveText(['雨夜', '初雪'])
  expect(await saved(page)).toEqual([snow, rain])
  expect(await page.evaluate(() => Reflect.get(window, 'reads'))).toBe(2)
  await notice.getByRole('button', { name: '重试' }).click()
  await page.waitForFunction(() => Reflect.has(window, 'finishRetry'))
  await expect(offers).toHaveText(['雨夜', '初雪'])
  expect(await saved(page)).toEqual([snow, rain])

  await page.evaluate(() => Reflect.get(window, 'finishRetry')())
  await expect(notice).toContainText('已更新关注')
  await expect(links.locator('strong')).toHaveText(['雨夜', '初雪'])
  await expect(offers).toHaveText(['初雪'])
  expect(await saved(page)).toEqual([snow, {
    path: pathFor(sourceName, sourceName + '/rain'), title: '雨夜', album: { ...rain.album, version: 25 },
  }])
  expect(await page.evaluate(() => Reflect.get(window, 'reads'))).toBe(3)
})
