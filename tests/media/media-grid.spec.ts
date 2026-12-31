import { expect, test, type Page } from '@playwright/test'
import { prepareCatalog } from './app-catalog'
import { catalogModule, serveCatalog, sourcePath } from './catalog-fixture'
import { albumCid, albumPath, confirmScene, fixtureCid, fixtureModule, holdAccount, ordinaryScene, purchases, scenePath } from './reader-actions'
import { fixtureAccountKey } from './personal-fixture'

const dimensions = [[90, 120], [140, 90], [120, 120], [90, 130], [120, 90], [105, 130], [192, 72], [90, 115]]

async function useFixture(page: Page, body: string) {
  await page.route('**/src/app/runtime.ts*', route => route.fulfill({ contentType: 'text/javascript', body }))
  await page.addInitScript(() => localStorage.setItem('otakuroom-language', 'en'))
}

async function openScenes(page: Page, count = 8) {
  const frames = Array.from({ length: count }, (_, i) => {
    const [width, height] = dimensions[i % dimensions.length]
    const bookmark = i === 2 ? 'Scene 003' : i === 5 ? '' : (i % 2 ? 'Lagoon ' : 'Sunset ') + (i + 1)
    return { identity: 'frame-' + i, bookmark, index: i, ipfsHash: fixtureCid('frame-' + i),
      thumbnailSize: { width, height }, version: 1, kind: 0, actionNum: 1 }
  })
  const body = fixtureModule.replace('loadSceneThumbnail=image', 'loadSceneThumbnail=thumbnail') + `
    const batches = [1, 2].map(n => new Promise(resolve => addEventListener('batch'+n, resolve, {once:true})))
    let thumbnailsStarted = 0
    addEventListener('reverse-scenes', () => scenes.reverse())
    scenes.splice(0, scenes.length, ...${JSON.stringify(frames)})
    album.sceneNum = scenes.length
    async function thumbnail(scene, signal) {
      // Release the first four actual loads together, regardless of observer order.
      await batches[thumbnailsStarted++ < 4 ? 0 : 1]
      signal.throwIfAborted()
      const canvas = document.createElement('canvas')
      canvas.width = scene.thumbnailSize.width
      canvas.height = scene.thumbnailSize.height
      const ctx = canvas.getContext('2d')
      const sky = ctx.createLinearGradient(0,0,canvas.width,canvas.height)
      sky.addColorStop(0, 'hsl('+ (210+scene.index*37)%360 +' 55% 32%)')
      sky.addColorStop(1, 'hsl('+ (240+scene.index*42)%360 +' 75% 75%)')
      ctx.fillStyle = sky
      ctx.fillRect(0,0,canvas.width,canvas.height)
      ctx.fillStyle = '#fff9'
      ctx.beginPath(); ctx.arc(canvas.width*.38,canvas.height*.46,17,0,Math.PI*2); ctx.fill()
      return new Promise(resolve => canvas.toBlob(resolve))
    }
  `
  await useFixture(page, body)
  await page.goto(albumPath)
  await expect(page.locator('.scene-grid > li')).toHaveCount(Math.min(count, 96))
}

test('reports a scene layout save failure and clears it after a successful change', async ({ page }) => {
  await page.addInitScript(() => {
    const key = 'otakuroom-scene-grid-density'
    const setItem = Storage.prototype.setItem
    let rejectSave = true
    window.addEventListener('allow-scene-density-save', () => { rejectSave = false })
    Storage.prototype.setItem = function (name, value) {
      if (this === localStorage && name === key && rejectSave) throw new DOMException('Full', 'QuotaExceededError')
      setItem.call(this, name, value)
    }
  })
  await openScenes(page, 2)
  const layout = page.getByRole('combobox', { name: 'Scene layout', exact: true })
  const warning = page.getByText('Scene layout could not be saved and may reset on reload.', { exact: true })
  const grid = page.locator('ul.scene-grid')
  await expect(layout).toHaveValue('default')
  await expect(warning).toHaveCount(0)
  await layout.selectOption('compact')
  await expect(grid).toHaveAttribute('data-density', 'compact')
  await expect(warning).toBeVisible()
  await expect(warning).toHaveAttribute('role', 'status')
  expect(await page.evaluate(() => localStorage.getItem('otakuroom-scene-grid-density'))).toBeNull()

  await page.evaluate(() => window.dispatchEvent(new Event('allow-scene-density-save')))
  await layout.selectOption('spacious')
  await expect(grid).toHaveAttribute('data-density', 'spacious')
  await expect(warning).toHaveCount(0)
  expect(await page.evaluate(() => localStorage.getItem('otakuroom-scene-grid-density'))).toBe('spacious')
  await page.reload()
  await expect(layout).toHaveValue('spacious')
  await expect(warning).toHaveCount(0)
})

async function measure(page: Page, selector = 'ul.scene-grid') {
  return page.locator(selector).evaluate(async grid => {
    await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)))
    const { left, top, width, height } = grid.getBoundingClientRect()
    const style = getComputedStyle(grid)
    const cards = [...grid.children].map(item => {
      const box = item.getBoundingClientRect()
      const art = item.querySelector('.card-artwork')!.getBoundingClientRect()
      const badge = item.querySelector('.badges, .artwork-badge')?.getBoundingClientRect()
      const link = item.querySelector('a')!
      for (const part of [art, badge, link.getBoundingClientRect()]) {
        if (part && (part.left < box.left - .1 || part.right > box.right + .1 ||
            part.top < box.top - .1 || part.bottom > box.bottom + .1)) throw Error('Clipped card: ' + JSON.stringify({ part, box, className: link.className, href: link.href }))
      }
      return { href: link.getAttribute('href'), id: Number(link.pathname.split('frame-')[1]),
        x: box.left - left, y: box.top - top, width: box.width, height: box.height, ratio: art.width / art.height }
    })
    return { width, height, cards, display: style.display, columns: style.gridTemplateColumns.split(' ').length,
      gap: parseFloat(style.columnGap), rowGap: parseFloat(style.rowGap) }
  })
}

// The App centers mixed-height thumbnails in rows. Reserve each row before bytes arrive.
function checkGrid(layout: Awaited<ReturnType<typeof measure>>, expectedColumns?: number) {
  const { columns, gap, rowGap, cards } = layout
  expect(layout.display).toBe('grid')
  expect(columns).toBeGreaterThanOrEqual(2)
  if (expectedColumns) expect(columns).toBe(expectedColumns)
  const width = (layout.width - (columns - 1) * gap) / columns
  let top = 0
  for (let start = 0; start < cards.length; start += columns) {
    const row = cards.slice(start, start + columns)
    const height = Math.max(...row.map(card => card.height))
    for (const [i, card] of row.entries()) {
      if (Math.abs(card.x - i * (width + gap)) > .1 || Math.abs(card.width - width) > .1 ||
          Math.abs(card.y - (top + (height - card.height) / 2)) > .1) throw Error('Incorrect placement: ' + card.href)
    }
    top += height + rowGap
  }
  expect(layout.height).toBeCloseTo(top - rowGap, 1)
}

test.use({ hasTouch: true })

test('album tiles preserve the App cover frame across decode, missing art, language changes and Back', async ({ page }) => {
  const roots = Array.from({ length: 6 }, (_, i) => fixtureCid('cover-' + i))
  const body = fixtureModule.replace('loadAlbumCover=image', 'loadAlbumCover=cover')
    .replace('loadSource=async()=>({source,albums:[album]})', 'loadSource=async()=>({source,albums:covers})')
    .replace('loadAlbum=async()=>({source,album,scenes})', 'loadAlbum=async cid=>({source,album:covers.find(a=>a.ipfsHash===cid),scenes})') + `
    const covers = ${JSON.stringify(roots)}.map((ipfsHash,i)=>({...album,identity:'item-'+i,ipfsHash,name:'Cover '+i}))
    const releases = [1,2].map(n=>new Promise(resolve=>addEventListener('covers-'+n,resolve,{once:true})))
    const visits = new Map()
    async function cover(item, signal) {
      const pass = visits.get(item.ipfsHash) ?? 0
      visits.set(item.ipfsHash,pass+1)
      // The album information page separately requests the first cover.
      if (location.pathname !== '/search') return image()
      await releases[Math.min(pass,1)]
      signal.throwIfAborted()
      const i = covers.indexOf(item)
      if (i===3 && pass===0) return undefined
      if (i===2) {
        const canvas=document.createElement('canvas')
        canvas.width=160; canvas.height=90
        const ctx=canvas.getContext('2d')
        ctx.fillStyle='#5473ad'; ctx.fillRect(0,0,160,90)
        return new Promise(resolve=>canvas.toBlob(resolve))
      }
      const file = i===5 || (i===0 && pass===0) ? 'cover.jpg' : 'crop-thumbnail.jpg'
      return (await fetch('/tests/media/fixtures/'+file,{signal})).blob()
    }
  `
  await useFixture(page, body)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/search')
  const grid = page.locator('.album-grid')
  const layout = () => measure(page, 'ul.album-grid')
  const release = async (pass: number) => {
    await page.evaluate(n => dispatchEvent(new Event('covers-' + n)), pass)
    await expect(grid.locator('[aria-busy="false"]')).toHaveCount(6)
  }
  await expect(grid.locator('li')).toHaveCount(6)
  const cold = await layout()
  checkGrid(cold, 3)
  cold.cards.forEach(card => expect(card.ratio).toBeCloseTo(.8))
  await expect(grid.locator('.skeleton')).toHaveCount(6)
  await release(1)
  await expect(grid.locator('img')).toHaveCount(5)
  await expect(grid.getByText('No public preview')).toBeVisible()
  await expect(grid.locator('img').nth(2)).toHaveJSProperty('naturalWidth', 160)
  expect(await layout()).toEqual(cold)
  const urls = () => grid.locator('img').evaluateAll(images => images.map(img => img.getAttribute('src')))
  const decoded = await urls()
  await page.locator('.language select').selectOption('ja')
  expect(await layout()).toEqual(cold)
  expect(await urls()).toEqual(decoded)
  await expect(grid.locator('a').first()).toHaveAttribute('href', albumPath.replace(albumCid, roots[0]))
  await grid.locator('a').first().click()
  await expect(page.locator('.scene-grid')).toBeVisible()
  await expect(page.locator('.album-info img')).toHaveCSS('object-fit', 'contain')
  await page.goBack()
  await expect(grid.locator('li')).toHaveCount(6)
  await expect(grid.locator('img')).toHaveCount(0)
  expect(await layout()).toEqual(cold)
  await release(2)
  await expect(grid.locator('img')).toHaveCount(6)
  expect(await layout()).toEqual(cold)
  await page.setViewportSize({ width: 320, height: 568 })
  checkGrid(await layout(), 2)
  await page.setViewportSize({ width: 1440, height: 900 })
  const desktop = await layout()
  checkGrid(desktop)
  desktop.cards.forEach(card => expect(card.ratio).toBeCloseTo(.8))
  await page.setViewportSize({ width: 390, height: 844 })
  await page.reload()
  await expect(grid.locator('li')).toHaveCount(6)
  expect(await layout()).toEqual(cold)
})

test('offscreen covers load near the viewport without moving visible links or decoding the whole list', async ({ page }) => {
  const roots = Array.from({ length: 48 }, (_, i) => fixtureCid('tile-' + i))
  const body = fixtureModule.replace('loadAlbumCover=image', 'loadAlbumCover=cover')
    .replace('loadSource=async()=>({source,albums:[album]})', 'loadSource=async()=>({source,albums:covers})') + `
    const covers=${JSON.stringify(roots)}.map((ipfsHash,i)=>({...album,identity:'item-'+i,ipfsHash,name:'Cover '+i}))
    const allow=new Promise(resolve=>addEventListener('allow',resolve,{once:true}))
    const last=new Promise(resolve=>addEventListener('last',resolve,{once:true}))
    async function cover(item) {
      if (item===covers.at(-1)) {
        window.lastRequested=true
        await last
      } else await allow
      return image()
    }`
  await useFixture(page, body)
  await page.setViewportSize({ width: 390, height: 720 })
  await page.goto('/search')
  const grid = page.locator('ul.album-grid')
  await expect(grid.locator('li')).toHaveCount(48)
  const before = await measure(page, 'ul.album-grid')
  const top = (await grid.boundingBox())!.y
  const below = before.cards.findIndex(card => top + card.y >= 720)
  expect(below).toBeGreaterThan(0)
  await page.evaluate(() => dispatchEvent(new Event('allow')))
  await expect(grid.locator('li').nth(below).locator('img')).toBeVisible()
  await expect(grid.locator('li').last().locator('img')).toHaveCount(0)
  const after = await measure(page, 'ul.album-grid')
  expect(after).toEqual(before)
  checkGrid(after, 3)
  expect(await page.evaluate(() => Reflect.get(window, 'lastRequested'))).toBeUndefined()
  await grid.locator('a').last().scrollIntoViewIfNeeded()
  await page.waitForFunction(() => Reflect.get(window, 'lastRequested'))
  const bottom = await measure(page, 'ul.album-grid')
  await page.evaluate(() => dispatchEvent(new Event('last')))
  await expect(grid.locator('li').last().locator('img')).toBeVisible()
  await expect(grid.locator('li').first().locator('img')).toHaveCount(0)
  expect(await measure(page, 'ul.album-grid')).toEqual(bottom)
  // Compare exact fractional DOMRects at the same viewport origin on both visits.
  await page.evaluate(() => scrollTo(0, 0))
  expect(await measure(page, 'ul.album-grid')).toEqual(before)
})

test('signed search results keep order across breakpoints and paginate every album exactly once', async ({ page }) => {
  const catalog = await prepareCatalog(page)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/search')
  const grid = page.locator('ul.album-grid')
  await expect(page.locator('.search-view')).toHaveAttribute('aria-busy', 'false')
  await expect(grid.locator('li')).toHaveCount(60)
  await expect(page.locator('main .source-grid, main .source-list, main .album-strip')).toHaveCount(0)
  await expect(page.locator('.grid-heading .muted')).toHaveText('85')
  const paths = () => grid.locator('a').evaluateAll(items => items.map(item => item.getAttribute('href')!))
  const first = await paths()
  expect(first[0]).toBe(catalog.album)
  for (const [width, height, columns] of [[320, 740, 2], [390, 844, 3], [620, 800, 4], [621, 800, 4],
    [768, 1024, 4], [844, 390, 4], [1024, 768, 5], [1280, 800, 6], [1440, 900, 7], [1920, 1080, 9], [2560, 1440, 9]]) {
    await page.setViewportSize({ width, height })
    const layout = await measure(page, 'ul.album-grid')
    checkGrid(layout, columns)
    if (width >= 1280) expect(layout.cards.every(card => card.width >= 150 && card.width <= 190)).toBe(true)
    expect(layout.width).toBeLessThanOrEqual(1600)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
    expect(layout.cards.map(card => card.href)).toEqual(first)
    expect(layout.cards.every(card => Math.abs(card.ratio - .8) < .001)).toBe(true)
  }
  await page.setViewportSize({ width: 844, height: 390 })
  const next = page.getByRole('button', { name: '下一页' })
  const previous = page.getByRole('button', { name: '上一页' })
  await expect(previous).toBeDisabled()
  await next.tap()
  await expect(page).toHaveURL('/search?page=2')
  await expect(grid.locator('li')).toHaveCount(25)
  await expect(next).toBeDisabled()
  await expect(page.locator('.grid-heading')).toBeFocused()
  const second = await paths()
  const all = [...first, ...second]
  expect(new Set(all).size).toBe(85)
  expect(all.every(path => /^\/album\/view\/[a-z0-9]+\?source=k[a-z0-9]+$/.test(path))).toBe(true)
  expect(catalog.names.map(key => all.filter(path => path.endsWith('?source=' + key)).length))
    .toEqual([24, 18, 21, 5, 4, 4, 3, 3, 3])
  await previous.tap()
  await expect(grid.locator('li')).toHaveCount(60)
  expect(await paths()).toEqual(first)
  await next.tap()
  await expect(grid.locator('li')).toHaveCount(25)
  const last = grid.locator('.gallery-link').last()
  await last.focus()
  await expect(last).toBeInViewport()
  await last.tap()
  await expect(page).toHaveURL(second.at(-1)!)
  await expect(page.locator('.scene-grid a').first()).toBeVisible()
  await page.goBack()
  await expect(page).toHaveURL('/search?page=2')
  await expect(page.locator('.search-view')).toHaveAttribute('aria-busy', 'false')
  await expect(grid.locator('li')).toHaveCount(25)
  await expect(last).toBeFocused()
  await expect(last).toBeInViewport()
  expect(await paths()).toEqual(second)
  expect(await purchases(page)).toBe(0)
  expect(catalog.outside).toEqual([])
})

test('Back waits for page two to settle unless the user starts browsing the partial results', async ({ page }) => {
  const body = await catalogModule([
    { name: 'Slow', albums: ['First'] },
    { name: 'Fast', albums: Array.from({ length: 61 }, (_, i) => 'Volume ' + i) },
  ], `
    if (label === 'Slow' && window.visited) await new Promise(resolve => window.finishSlow = resolve)
    if (label === 'Slow') window.visited = true
    return view
  `)
  await serveCatalog(page, body)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/search?page=2')
  const cards = page.locator('.album-grid a')
  const search = page.getByRole('searchbox', { name: 'Search albums' })
  await expect(cards).toHaveText(['Volume 59', 'Volume 60'])
  for (const interact of [false, true]) {
    await cards.last().press('Enter')
    await expect(page.locator('.scene-grid')).toBeVisible()
    await page.goBack()
    await expect(cards).toHaveText(['Volume 60'])
    await expect(cards.last()).not.toBeFocused()
    if (interact) await search.tap()
    await page.evaluate(() => Reflect.get(window, 'finishSlow')())
    await expect(page.locator('.search-view')).toHaveAttribute('aria-busy', 'false')
    if (interact) {
      await expect(search).toBeFocused()
      await expect(cards).toHaveText(['Volume 60'])
      await expect(page.getByRole('button', { name: 'Update list' })).toBeVisible()
    } else {
      await expect(cards).toHaveText(['Volume 59', 'Volume 60'])
      await expect(cards.last()).toBeFocused()
    }
  }
  expect(await purchases(page)).toBe(0)
})

test('compact galleries expose every scene type and the cost before the first card in four languages', async ({ page }) => {
  const other = ['file', 'video', 'text'].map((identity, i) => ({
    identity, kind: i + 1, ipfsHash: fixtureCid(identity), bookmark: identity, version: 1, actionNum: 1,
  }))
  await useFixture(page, fixtureModule + `\nscenes.push(...${JSON.stringify(other)});album.sceneNum=scenes.length`)
  for (const [path, selector] of [['/', '.source-grid'], ['/search', '.album-grid'], [albumPath, '.scene-grid']]) {
    await page.goto(path)
    const card = page.locator(selector + ' li').first()
    await expect(card).toBeVisible()
    if (path === '/') await expect(page.locator('.album-tile')).toHaveCount(0)
    if (path === '/search') await expect(page.locator('.source-grid')).toHaveCount(0)
    for (const [width, height] of [[320, 568], [390, 844], [568, 320], [667, 375], [844, 390]]) {
      await page.setViewportSize({ width, height })
      for (const [language, coin] of [['cn', '金币'], ['en', 'coins'], ['tw', '金幣'], ['ja', 'コイン']]) {
        await page.locator('.language select').selectOption(language)
        const label = path + ' at ' + width + ' / ' + language
        const top = (await card.boundingBox())!.y
        expect(top, label).toBeLessThanOrEqual(path === albumPath ? Math.min(440, height - 60) : 230)
        expect(await page.evaluate(() => document.documentElement.scrollWidth), label).toBeLessThanOrEqual(width)
        if (path !== albumPath) continue
        const types = page.locator('.scene-types button')
        await expect(types).toHaveCount(5)
        expect(await types.evaluateAll(chips => chips.every(chip => {
          const { x, y, width, height } = chip.getBoundingClientRect()
          return width >= 44 && height >= 44 && chip.contains(document.elementFromPoint(x + width - 2, y + height / 2))
        })), label).toBe(true)
        const cost = page.locator('#reading-cost')
        await expect(cost).toContainText(coin)
        const box = (await cost.boundingBox())!
        expect(box.y + box.height, label).toBeLessThanOrEqual(top)
      }
    }
  }
  await page.setViewportSize({ width: 320, height: 568 })
  const types = page.locator('.scene-types button')
  await types.nth(3).tap()
  await expect(page.locator('.scene-grid .gallery-link')).toHaveAttribute('href', scenePath('video'))
  await page.keyboard.press('Tab')
  await expect(types.last()).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.locator('.scene-grid .gallery-link')).toHaveAttribute('href', scenePath('text'))
  expect(await purchases(page)).toBe(0)
})

test('scene rows reserve portrait and landscape bounds before decoding and keep keyboard order', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 1900 })
  await openScenes(page)
  const initial = await measure(page)
  checkGrid(initial, 2)
  await expect(page.locator('.scene-types')).toHaveCount(0)
  expect(initial.cards.map(card => card.id)).toEqual([0, 1, 2, 3, 4, 5, 6, 7])
  initial.cards.forEach((card, i) => {
    const ratio = dimensions[i][0] / dimensions[i][1]
    expect(card.ratio).toBeCloseTo(Math.max(4 / 3 / 1.3, Math.min(4 / 3 * 1.3, ratio)), 2)
  })
  await expect(page.locator('.scene-grid img')).toHaveCount(0)
  for (const batch of [1, 2]) {
    await page.evaluate(n => dispatchEvent(new Event('batch' + n)), batch)
    await expect(page.locator('.scene-grid [aria-busy="false"] img')).toHaveCount(batch * 4)
    expect(await measure(page)).toEqual(initial)
  }
  const images = page.locator('.scene-grid img')
  expect(await images.evaluateAll(nodes => nodes.map(el => {
    const img = el as HTMLImageElement
    return [img.naturalWidth, img.naturalHeight, getComputedStyle(img).objectFit]
  }))).toEqual(dimensions.map(size => [...size, 'contain']))
  const links = page.locator('.scene-grid .gallery-link')
  await expect(page.locator('.scene-grid .gallery-link:empty')).toHaveCount(2)
  await expect(links.nth(2)).toHaveAccessibleName('Scene 3')
  await expect(links.nth(5)).toHaveAccessibleName('Scene 6')
  for (const [width, height] of [[320, 568], [390, 844]]) {
    await page.setViewportSize({ width, height })
    await links.first().focus()
    for (let i = 1; i < 8; i++) {
      await page.keyboard.press('Tab')
      await expect(links.nth(i)).toBeFocused()
      expect(await links.nth(i).evaluate(el => {
        const box = el.getBoundingClientRect()
        return box.height >= 44 && getComputedStyle(el, '::after').outlineStyle === 'solid' &&
          el.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2))
      }), 'visible focus at width ' + width + ', index ' + i).toBe(true)
    }
  }
  const art = page.locator('.scene-grid .card-artwork').nth(5)
  await art.evaluate(el => el.scrollIntoView({ block: 'center' }))
  const box = (await art.boundingBox())!
  expect(await purchases(page)).toBe(0)
  await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2)
  await expect(page).toHaveURL(scenePath('frame-5'))
  await ordinaryScene(page, 0)
  await expect(page.locator('.reader-stage img')).toBeVisible()
  expect(await purchases(page)).toBe(1)
})

test('filtering, long titles and resizing preserve a bounded row grid in publication order', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await openScenes(page)
  const filter = page.locator('.list-filter')
  await filter.fill('Lagoon')
  const subset = await measure(page)
  expect(subset.cards.map(card => card.id)).toEqual([1, 3, 7])
  checkGrid(subset, 2)
  await filter.clear()
  const before = await measure(page)
  const title = page.locator('.scene-grid strong').first()
  await title.evaluate(el => { el.textContent = 'Wide sunset over a very long horizon '.repeat(10) })
  expect(await title.evaluate(el => el.scrollHeight > el.clientHeight)).toBe(true)
  expect(await measure(page)).toEqual(before)
  await page.evaluate(() => dispatchEvent(new Event('reverse-scenes')))
  await filter.fill(' ')
  const reversed = await measure(page)
  expect(reversed.cards.map(card => card.id)).toEqual([7, 6, 5, 4, 3, 2, 1, 0])
  checkGrid(reversed, 2)
  for (const width of [620, 621, 1280, 568, 320]) {
    await page.setViewportSize({ width, height: width === 568 ? 320 : 800 })
    const layout = await measure(page)
    checkGrid(layout)
    expect(layout.cards.map(card => card.href)).toEqual(reversed.cards.map(card => card.href))
    expect(await page.locator('.scene-grid').evaluate(el => el.style.height)).toBe('')
  }
})

test('611 scenes stay reachable in batches of 96 without overlap or scroll drift', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', err => errors.push(err.message))
  await page.setViewportSize({ width: 390, height: 844 })
  await openScenes(page, 611)
  await page.evaluate(() => { dispatchEvent(new Event('batch1')); dispatchEvent(new Event('batch2')) })
  const pager = page.getByRole('combobox', { name: 'Scene pages' })
  await expect(pager.locator('option')).toHaveCount(7)
  const ids: number[] = []
  const cards = page.locator('.scene-grid li')
  for (let n = 0; n < 7; n++) {
    if (n > 0) {
      await pager.selectOption(String(n))
      await expect(cards.first()).toBeFocused()
    }
    await expect(cards).toHaveCount(n === 6 ? 35 : 96)
    await expect(cards.first()).toHaveAttribute('aria-posinset', String(96 * n + 1))
    await expect(cards.first()).toHaveAttribute('aria-setsize', '611')
    const layout = await measure(page)
    checkGrid(layout, 2)
    ids.push(...layout.cards.map(card => card.id))
  }
  expect(ids).toEqual(Array.from({ length: 611 }, (_, i) => i))
  const last = cards.last()
  await expect(last.getByRole('link')).toHaveAttribute('href', scenePath('frame-610'))
  await last.evaluate(el => el.scrollIntoView({ block: 'end' }))
  const scroll = await page.evaluate(() => scrollY)
  await expect(last.locator('[aria-busy="false"] img')).toBeVisible()
  checkGrid(await measure(page), 2)
  expect(await page.evaluate(() => scrollY)).toBe(scroll)
  const release = await holdAccount(page)
  await last.getByRole('link').tap()
  await expect(page).toHaveURL(scenePath('frame-610'))
  await page.getByRole('button', { name: 'Back to album' }).click()
  await release()
  await expect(pager).toHaveValue('6')
  await expect(last).toBeFocused()
  await expect(last).toBeInViewport()
  await page.setViewportSize({ width: 320, height: 568 })
  checkGrid(await measure(page), 2)
  await page.goto(albumPath + '&scene=frame-610')
  await expect(pager).toHaveValue('6')
  await expect(last).toBeFocused()
  await expect(last.getByRole('link')).toHaveAttribute('aria-current', 'location')
  expect(await purchases(page)).toBe(0)
  expect(errors).toEqual([])
})

for (const [language, width, preview, publisher, tags] of [
  ['cn', 390, '相册预览', '来源发布者', '来源标签 · 相册 · 视频'],
  ['tw', 1024, '相簿預覽', '來源發布者', '來源標籤 · 相簿 · 影片'],
  ['en', 320, 'Album preview', 'Source publisher', 'Source tags · Album · Video'],
  ['ja', 320, 'アルバムのプレビュー', 'ソースの公開者', 'ソースのタグ · アルバム · 動画'],
] as const) test(`source details distinguish preview order, declared tags and publisher in ${language}`, async ({ page }) => {
  await page.setViewportSize({ width, height: 844 })
  const albums = Array.from({ length: 9 }, (_, i) => ({
    name: 'Issue ' + i, publishedTimestamp: 1700000000 + i, systemTagIds: [2], customTagKeys: ['c/Travel'],
  }))
  const body = await catalogModule([{
    name: 'Harbor', tagIds: [0, 1001], tags: { 'c/Travel': { l10nName: { 0: 'Travel' } } }, albums,
  }], 'window.reads = (window.reads ?? 0) + 1; return view')
  await serveCatalog(page, body, language)
  await page.goto('/explore')
  await page.locator('.source-list .details').press('Enter')
  const panel = page.locator('.source-preview')
  await expect(panel.locator('h3')).toHaveText(preview)
  await expect(panel.locator('.album-tile a')).toHaveText(albums.slice(0, 8).map(album => album.name))
  await expect(panel.locator('.source-tags')).toHaveText(tags)
  expect(await page.evaluate(() => Reflect.get(window, 'reads'))).toBe(1)
  await panel.locator('[data-place="open-preview"]').click()
  await expect(page).toHaveURL(sourcePath)
  await expect(page.locator('.source-info .source-tags')).toHaveText(tags)
  const link = page.locator('.album-tile a').first()
  await link.hover()
  await expect(page.getByRole('tooltip')).toContainText(publisher + ' · Test publisher')
  expect(await page.evaluate(() => Reflect.get(window, 'reads'))).toBe(2)
  await page.keyboard.press('Escape')
  await link.click()
  await page.locator('[data-place="album-detail"]').click()
  const detail = page.locator('.album-detail')
  await expect(detail.getByText(publisher, { exact: true })).toBeVisible()
  await expect(detail.locator('dd').filter({ hasText: 'Test publisher' })).toBeVisible()
  await expect(detail.getByRole('link', { name: 'Harbor' })).toHaveAttribute('href', sourcePath)
  expect(await purchases(page)).toBe(0)
})

test('source details wrap all declared tags and omit absent tags and blank album attribution', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 })
  await serveCatalog(page, await catalogModule([
    { name: 'Harbor', tagIds: [0, 1, 2, 3, 4, 5, 6, 200, 201, 1000, 1001], albums: ['Field notes'] },
    { name: 'Forest', publisherName: '  ', albums: [{ name: 'Trail', systemTagIds: [2] }] },
  ]))
  await page.goto('/')
  const sources = page.locator('.source-grid a')
  await expect(sources).toHaveCount(2)
  await expect(page.locator('.source-grid .source-tags')).toHaveCount(0)
  await sources.first().click()
  const tags = page.locator('.source-info .source-tags')
  await expect(tags).toHaveText('Source tags · Album · Galgame · Manga · Webtoon · Game · Anime · Movie · English · Chinese · Attachment · Video')
  expect(await tags.evaluate(el => el.scrollWidth <= el.clientWidth && el.getBoundingClientRect().right <= innerWidth)).toBe(true)
  await page.goBack()
  await sources.last().click()
  await expect(page.locator('.source-info h2')).toHaveText('Forest')
  await expect(tags).toHaveCount(0)
  const link = page.locator('.album-tile a').first()
  await link.hover()
  const tip = page.getByRole('tooltip')
  await expect(tip).toContainText('Manga')
  await expect(tip).not.toContainText(/publisher/i)
  await page.keyboard.press('Escape')
  await link.click()
  await page.locator('[data-place="album-detail"]').click()
  await expect(page.locator('.album-detail dl')).toBeVisible()
  await expect(page.locator('.album-detail dt').filter({ hasText: /publisher/i })).toHaveCount(0)
  expect(await purchases(page)).toBe(0)
})

test('hover and keyboard preview signed metadata without changing navigation or charging', async ({ page }) => {
  const catalog = await prepareCatalog(page)
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/')
  const tip = page.getByRole('tooltip')
  const source = page.locator('.source-grid a').first()
  const icon = page.locator('.source-icon img').first()
  await expect(icon).toBeVisible()
  const box = (await icon.boundingBox())!
  const x = box.x + box.width / 2, y = box.y + box.height / 2
  expect(await source.evaluate((el, [x, y]) => el.contains(document.elementFromPoint(x, y)), [x, y])).toBe(true)
  const history = () => page.evaluate(key => localStorage.getItem(key), fixtureAccountKey('otakuroom-history'))
  await page.mouse.move(x, y)
  expect(await tip.count()).toBe(0)
  await expect(tip).toContainText(catalog.sourceTitle)
  await expect(tip).toContainText('南风出版部')
  await expect(tip.locator('p').first()).toHaveText('发布者 · 南风出版部')
  await expect(tip).toContainText('沿着海岸慢慢走')
  await expect(source).toHaveAttribute('aria-describedby', (await tip.getAttribute('id'))!)
  await tip.hover()
  await expect(tip).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(tip).toHaveCount(0)
  expect(await history()).toBeNull()
  await page.mouse.click(x, y)
  await expect(page).toHaveURL(catalog.source)
  await expect(page.locator('.album-grid a')).toHaveCount(24)
  const before = await history()
  const links = page.locator('.album-grid a')
  const first = links.first()
  await first.scrollIntoViewIfNeeded()
  await expect(first).toBeInViewport({ ratio: 1 })
  await first.hover()
  expect(await tip.count()).toBe(0)
  await expect(tip).toContainText(catalog.albumTitle)
  await expect(tip).toContainText(catalog.sourceTitle)
  await expect(tip).toContainText('场景 36')
  await page.mouse.move(0, 0)
  await expect(tip).toHaveCount(0)
  await first.press('Tab')
  await expect(page.locator('.album-grid button.album-more').first()).toBeFocused()
  await page.keyboard.press('Tab')
  const second = links.nth(1)
  await expect(second).toBeFocused()
  await expect(tip).toContainText('穿过风之谷地的列车')
  await expect(tip).toContainText('来源发布者 · 南风出版部')
  await expect(second).toHaveAttribute('aria-describedby', (await tip.getAttribute('id'))!)
  await page.keyboard.press('Escape')
  await expect(tip).toHaveCount(0)
  await expect(second).toBeFocused()
  await expect(page).toHaveURL(catalog.source)
  expect(await history()).toBe(before)
  expect(await purchases(page)).toBe(0)
  expect(catalog.outside).toEqual([])
})

for (const delayed of [false, true]) test('keyboard preview follows Tab into the next row and closes on a subsequent scroll' +
  (delayed ? ' after multi-frame focus scrolling' : ''), async ({ page }) => {
  const catalog = await prepareCatalog(page)
  await page.setViewportSize({ width: 844, height: 390 })
  await page.goto('/search')
  await expect(page.locator('.search-view')).toHaveAttribute('aria-busy', 'false')
  const cards = page.locator('.album-grid a')
  // WebKit can finish scrolling the focused card a frame after focus.
  if (delayed) await cards.nth(4).evaluate(link => {
    link.addEventListener('focus', () => requestAnimationFrame(() => {
      link.scrollIntoView({ block: 'center', behavior: 'instant' })
    }), { once: true })
  })
  await cards.nth(3).focus()
  await page.keyboard.press('Tab')
  await expect(page.locator('.album-grid button.album-more').nth(3)).toBeFocused()
  const before = await page.evaluate(() => scrollY)
  await page.keyboard.press('Tab')
  await expect(cards.nth(4)).toBeFocused()
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(before)
  const tip = page.getByRole('tooltip')
  await expect(tip).toContainText('橘子灯塔')
  await expect(tip).toBeInViewport({ ratio: 1 })
  await page.evaluate(() => scrollBy(0, 100))
  await expect(tip).toHaveCount(0)
  await expect(cards.nth(4)).toBeFocused()
  await expect(page).toHaveURL('/search')
  expect(await purchases(page)).toBe(0)
  expect(catalog.outside).toEqual([])
})

test('touch and hold previews an album and releasing the finger does not open it', async ({ page, browserName, context }) => {
  const catalog = await prepareCatalog(page)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/search')
  const first = page.locator('.album-grid a').first()
  await expect(page.locator('.search-view')).toHaveAttribute('aria-busy', 'false')
  await expect(first).toHaveAttribute('href', catalog.album)
  const box = (await first.boundingBox())!
  const x = box.x + box.width / 2, y = box.y + box.height / 2
  // Only Chromium exposes native touch start/end. Other engines exercise
  // the pointer sequence and the compatibility mouse click before a real tap.
  const cdp = browserName === 'chromium' ? await context.newCDPSession(page) : undefined
  const pointer = { pointerType: 'touch', clientX: x, clientY: y, isPrimary: true }
  if (cdp) await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] })
  else await first.dispatchEvent('pointerdown', pointer)
  const tip = page.getByRole('tooltip')
  await expect(tip).toContainText(catalog.albumTitle)
  await expect(tip).toContainText('来源发布者 · 南风出版部')
  await expect(tip).toBeInViewport({ ratio: 1 })
  if (cdp) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await cdp.detach()
  } else {
    await first.dispatchEvent('pointerup', pointer)
    await first.dispatchEvent('mouseenter')
    await first.dispatchEvent('click', { detail: 1 })
  }
  await page.keyboard.press('Escape')
  await expect(tip).toHaveCount(0)
  await expect(page).toHaveURL('/search')
  expect(await page.evaluate(key => localStorage.getItem(key), fixtureAccountKey('otakuroom-history'))).toBeNull()
  await first.tap()
  await expect(page).toHaveURL(catalog.album)
  await expect(page.locator('.scene-grid li')).toHaveCount(36)
  expect(await purchases(page)).toBe(0)
  expect(catalog.outside).toEqual([])
})
