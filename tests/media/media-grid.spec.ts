import { expect, test, type Page } from '@playwright/test'
import { fixtureModule } from './reader-fixture'

const dimensions = [[90, 120], [140, 90], [120, 120], [90, 130], [120, 90], [105, 130], [140, 100], [90, 115]]

async function openScenes(page: Page, count = 8) {
  // Generate the same dimensions as the publication metadata. No remote images.
  const body = fixtureModule.replace('loadSceneThumbnail=image', 'loadSceneThumbnail=thumbnail') + `
    const sizes = ${JSON.stringify(dimensions)}
    const batches = [1,2].map(n => new Promise(resolve => addEventListener('batch'+n, resolve, {once:true})))
    let thumbnailsStarted = 0
    addEventListener('reverse-scenes', () => scenes.reverse())
    scenes.length = 0
    album.sceneNum = ${count}
    for (let i = 0; i < album.sceneNum; i++) {
      const [width,height] = sizes[i % sizes.length]
      const bookmark = i===2 ? 'Scene 003' : i===5 ? '' : (i%2?'Lagoon ':'Sunset ')+(i+1)
      scenes.push({index:i,identity:'frame-'+i,bookmark,ipfsHash:'scene-'+i,
        thumbnailSize:{width,height},version:1,kind:0,actionNum:1})
    }
    async function thumbnail(scene, signal) {
      // Intersection observers may start in any order. Release the first
      // four actual loads together so later jobs cannot block their queue.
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
      return new Promise(resolve=>canvas.toBlob(resolve))
    }
  `
  await page.route('**/src/browse-content.ts*', route => route.fulfill({ contentType: 'text/javascript', body }))
  await page.addInitScript(() => localStorage.setItem('otakuroom-language', 'en'))
  await page.goto('/album/view/fixture')
  await expect(page.locator('.scene-grid > li')).toHaveCount(count)
}

async function measure(page: Page, selector = 'ul.scene-grid') {
  return page.locator(selector).evaluate(async grid => {
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
    const { left, top, width, height } = grid.getBoundingClientRect()
    const cards = [...grid.children].map(item => {
      const box = item.getBoundingClientRect()
      const art = item.querySelector('.card-artwork')!.getBoundingClientRect()
      const badge = item.querySelector('.artwork-badge')?.getBoundingClientRect()
      const path = item.querySelector('a')!.pathname
      if (art.right > box.right + .1 || (badge && badge.right > box.right + .1)) throw Error('Clipped artwork: ' + path)
      return { id: Number(path.split('frame-')[1]), x: box.left - left, y: box.top - top,
        width: box.width, height: box.height, ratio: art.width / art.height }
    })
    return { width, height, cards, display: getComputedStyle(grid).display }
  })
}

function checkColumns(layout: Awaited<ReturnType<typeof measure>>) {
  const bottom = [0, 0]
  const width = (layout.width - 10) / 2
  for (const card of layout.cards) {
    const side = bottom[0] <= bottom[1] ? 0 : 1
    if (Math.abs(card.x - side * (width + 10)) > .1 || Math.abs(card.width - width) > .1 ||
      Math.abs(card.y - bottom[side]) > .1) throw Error('Incorrect placement at card ' + card.id)
    bottom[side] += card.height + 10
  }
  expect(layout.height).toBeCloseTo(Math.max(...bottom) - 10, 1)
}

test.use({ hasTouch: true })

test('album covers use decoded proportions on return without moving this visit’s cards', async ({ page }) => {
  const body = fixtureModule.replace('loadAlbumCover=image', 'loadAlbumCover=cover')
    .replace('loadSource=async()=>({source,albums:[album]})', 'loadSource=async()=>({source,albums:covers})') + `
    const covers = Array.from({length:6}, (_,i)=>({...album,identity:'item-'+i,ipfsHash:'frame-'+i,name:'Cover '+i}))
    const releases = [1,2].map(n=>new Promise(resolve=>addEventListener('covers-'+n,resolve,{once:true})))
    const visits = new Map()
    async function cover(item, signal) {
      const pass = visits.get(item.ipfsHash) ?? 0
      visits.set(item.ipfsHash,pass+1)
      await releases[pass]
      signal.throwIfAborted()
      // Neither a missing first image nor a different crop on a later read
      // supplies dimensions for the current render.
      const i = Number(item.ipfsHash.slice('frame-'.length))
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
  await page.route('**/src/browse-content.ts*', route => route.fulfill({ contentType: 'text/javascript', body }))
  await page.setViewportSize({ width: 390, height: 1600 })
  await page.goto('/search')
  const grid = page.locator('.album-grid')
  const layout = () => measure(page, 'ul.album-grid')
  const release = async (pass: number) => {
    await page.evaluate(n => dispatchEvent(new Event('covers-' + n)), pass)
    await expect(grid.locator('[aria-busy="false"]')).toHaveCount(6)
  }
  await expect(grid.locator('li')).toHaveCount(6)
  const cold = await layout()
  checkColumns(cold)
  cold.cards.forEach(card => expect(card.ratio).toBeCloseTo(.8))
  await release(1)
  await expect(grid.locator('img')).toHaveCount(5)
  await expect(grid.locator('img').first()).toHaveCSS('object-fit', 'contain')
  expect(await layout()).toEqual(cold)
  // A parent rerender should neither consume the newly measured ratios nor reread covers.
  await page.locator('.language select').selectOption('ja')
  const translated = await layout()
  translated.cards.forEach(card => expect(card.ratio).toBeCloseTo(.8))
  await expect(grid.locator('img')).toHaveCount(5)
  await grid.locator('a').first().click()
  await expect(page.locator('.scene-grid')).toBeVisible()
  await page.goBack()
  await expect(grid.locator('li')).toHaveCount(6)
  await expect(grid.locator('img')).toHaveCount(0)
  const warm = await layout()
  checkColumns(warm)
  const ratios = [2 / 3, 1, 16 / 9, .8, 1, 2 / 3]
  warm.cards.forEach((card, i) => expect(card.ratio).toBeCloseTo(ratios[i]))
  await release(2)
  await expect(grid.locator('img')).toHaveCount(6)
  expect(await layout()).toEqual(warm)
  await page.setViewportSize({ width: 320, height: 568 })
  checkColumns(await layout())
  await page.setViewportSize({ width: 1280, height: 800 })
  const desktop = await layout()
  expect(desktop.display).toBe('grid')
  desktop.cards.forEach(card => expect(card.ratio).toBeCloseTo(.8))
  await page.setViewportSize({ width: 390, height: 844 })
  await page.reload()
  await expect(grid.locator('li')).toHaveCount(6)
  const fresh = await layout()
  fresh.cards.forEach(card => expect(card.ratio).toBeCloseTo(.8))
})

test('phone album covers below the fold use natural proportions on the first visit without moving visible links',async({page})=>{
  const body = fixtureModule.replace('loadAlbumCover=image', 'loadAlbumCover=async()=>{await allow;return image()}')
    .replace('loadSource=async()=>({source,albums:[album]})', 'loadSource=async()=>({source,albums:covers})') + `
    const covers=Array.from({length:12},(_,i)=>({...album,identity:'item-'+i,ipfsHash:'frame-'+i,name:'Cover '+i}))
    const allow=new Promise(resolve=>addEventListener('allow',resolve,{once:true}))`
  await page.route('**/src/browse-content.ts*', route => route.fulfill({contentType:'text/javascript',body}))
  await page.setViewportSize({width:390,height:720})
  await page.goto('/search')
  const grid=page.locator('ul.album-grid')
  await expect(grid.locator('li')).toHaveCount(12)
  const before=await measure(page,'ul.album-grid')
  const top=(await grid.boundingBox())!.y
  const below=before.cards.findIndex(card=>top+card.y>=720)
  expect(below).toBeGreaterThan(0)
  await page.evaluate(()=>dispatchEvent(new Event('allow')))
  await expect(grid.locator('li').nth(below).locator('[aria-busy="false"]')).toHaveCount(1)
  const after=await measure(page,'ul.album-grid')
  expect(after.cards.slice(0,below)).toEqual(before.cards.slice(0,below))
  expect(after.cards[below].ratio).toBeCloseTo(1)
  checkColumns(after)
})

test('album grids use the intended column count on phones, tablets and wide desktops',async({page})=>{
  const body=fixtureModule.replace('loadSource=async()=>({source,albums:[album]})','loadSource=async()=>({source,albums:covers})')+
    `const covers=Array.from({length:18},(_,i)=>({...album,identity:'item-'+i,ipfsHash:'frame-'+i,name:'Cover '+i}))`
  await page.route('**/src/browse-content.ts*',route=>route.fulfill({contentType:'text/javascript',body}))
  await page.addInitScript(()=>localStorage.setItem('otakuroom-language','en'))
  await page.goto('/search')
  const grid=page.locator('.album-grid')
  await expect(grid.locator('li')).toHaveCount(18)
  for(const [width,height,min,max] of [[320,740,2,2],[390,844,2,2],[620,800,2,2],[621,800,2,2],
    [768,1024,3,3],[844,390,3,3],[1024,768,4,4],[1280,800,5,5],[1440,900,6,6],[1920,1080,8,8],[2560,1440,9,9]]){
    await page.setViewportSize({width,height})
    const layout=await measure(page,'ul.album-grid')
    const xs:number[]=[]
    for(const card of layout.cards) if(!xs.some(x=>Math.abs(x-card.x)<1)) xs.push(card.x)
    expect(xs.length,`columns at ${width}x${height}`).toBeGreaterThanOrEqual(min)
    expect(xs.length,`columns at ${width}x${height}`).toBeLessThanOrEqual(max)
    if (width >= 1280) expect(layout.cards.every(card => card.width >= 180 && card.width <= 220)).toBe(true)
    expect(layout.width).toBeLessThanOrEqual(1920)
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
    expect(layout.cards.map(card=>card.id)).toEqual(Array.from({length:18},(_,i)=>i))
  }
  await page.setViewportSize({width:844,height:390})
  const last=grid.locator('.gallery-link').last()
  await last.focus();await expect(last).toBeInViewport()
  await last.tap()
  await expect(page).toHaveURL(/\/album\/view\/frame-17/)
  expect(await page.evaluate(()=>Number(localStorage.getItem('test-purchases')??0))).toBe(0)
})

test('compact galleries expose every scene type and the cost before the first card in all four languages', async ({ page }) => {
  const body = fixtureModule.replace('isProductionReading=()=>false', 'isProductionReading=()=>true')
    .replace('loadSource=async()=>({source,albums:[album]})', 'loadSource=async()=>({source,albums:[album,{...album,ipfsHash:"other"}]})') + `
    scenes.push({...scenes[0],identity:'file',kind:1},{...scenes[0],identity:'video',kind:2},{...scenes[0],identity:'text',kind:3})`
  await page.route('**/src/browse-content.ts*', route => route.fulfill({contentType:'text/javascript', body}))
  for (const path of ['/', '/search', '/album/view/fixture']) {
    await page.goto(path)
    const card = page.locator('ul.gallery-grid li').first()
    await expect(card).toBeVisible()
    for (const [width,height] of [[320,568],[390,844],[568,320],[667,375],[844,390]]) {
      await page.setViewportSize({width,height})
      for (const language of ['cn','en','tw','ja']) {
        await page.locator('.language select').selectOption(language)
        const label = path + ' at ' + width + ' / ' + language
        const top = (await card.boundingBox())!.y
        expect(top, label).toBeLessThanOrEqual(height < 480 ? 200 : 230)
        expect(await page.evaluate(() => document.documentElement.scrollWidth), label).toBeLessThanOrEqual(width)
        if (!path.startsWith('/album/')) continue
        const types = page.locator('.scene-types button')
        await expect(types).toHaveCount(5)
        expect(await types.evaluateAll(chips => chips.every(chip => {
          const {x,y,width,height} = chip.getBoundingClientRect()
          return width >= 44 && height >= 44 && chip.contains(document.elementFromPoint(x + width - 2,y + height / 2))
        })), label).toBe(true)
        const cost = await page.locator('#reading-cost').boundingBox()
        expect(cost!.y + cost!.height, label).toBeLessThanOrEqual(top)
      }
    }
  }
  await page.setViewportSize({width:320,height:568})
  const types = page.locator('.scene-types button')
  await types.nth(3).tap()
  await expect(page.locator('.scene-grid .gallery-link')).toHaveAttribute('href', /scene\/video$/)
  await page.keyboard.press('Tab')
  await expect(types.last()).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.locator('.scene-grid .gallery-link')).toHaveAttribute('href', /scene\/text$/)
  expect(await page.evaluate(() => localStorage.getItem('test-purchases'))).toBeNull()
})

test('scene cards reserve both columns before staggered image decoding and keep document order', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 1900 })
  await openScenes(page)
  const initial = await measure(page)
  checkColumns(initial)
  await expect(page.locator('.scene-types')).toHaveCount(0)
  expect(initial.cards.map(card => card.id)).toEqual([0, 1, 2, 3, 4, 5, 6, 7])
  initial.cards.forEach((card, i) => expect(card.ratio).toBeCloseTo(dimensions[i][0] / dimensions[i][1], 2))
  await expect(page.locator('.scene-grid img')).toHaveCount(0)
  for (const batch of [1, 2]) {
    await page.evaluate(n => dispatchEvent(new Event('batch' + n)), batch)
    await expect(page.locator('.scene-grid [aria-busy="false"] img')).toHaveCount(batch * 4)
    expect(await measure(page)).toEqual(initial)
  }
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
        return (!el.matches(':empty') || box.height >= 44) && getComputedStyle(el, '::after').outlineStyle === 'solid' &&
          el.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2))
      }), 'visible focus at width ' + width + ', index ' + i).toBe(true)
    }
  }
  const art = page.locator('.scene-grid .card-artwork').nth(5)
  await art.evaluate(el => el.scrollIntoView({ block: 'center' }))
  const box = (await art.boundingBox())!
  await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2)
  await expect(page).toHaveURL(/\/scene\/frame-5$/)
  await expect(page.locator('.reader-stage img')).toBeVisible()
  expect(await page.evaluate(() => localStorage.getItem('test-purchases'))).toBe('1')
})

test('filtering, taller titles and crossing the breakpoint repack without replacing the desktop grid', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await openScenes(page)
  const filter = page.locator('.list-filter')
  await filter.fill('Lagoon')
  const subset = await measure(page)
  expect(subset.cards.map(card => card.id)).toEqual([1, 3, 7])
  checkColumns(subset)
  await filter.clear()
  const before = await measure(page)
  await page.locator('.scene-grid strong').first().evaluate(el => { el.textContent = 'Wide sunset over a very long horizon' })
  const taller = await measure(page)
  expect(taller.cards[0].height).toBeGreaterThan(before.cards[0].height)
  checkColumns(taller)
  await page.evaluate(() => dispatchEvent(new Event('reverse-scenes')))
  await filter.fill(' ')
  const reversed = await measure(page)
  expect(reversed.cards.map(card => card.id)).toEqual([7, 6, 5, 4, 3, 2, 1, 0])
  checkColumns(reversed)
  for (const width of [620, 621, 1280, 568, 320]) {
    await page.setViewportSize({ width, height: width === 568 ? 320 : 800 })
    const layout = await measure(page)
    if (width <= 620) checkColumns(layout)
    else {
      expect(layout.display).toBe('grid')
      expect(layout.cards[0].y).toBe(layout.cards[1].y)
      expect(await page.locator('.scene-grid').evaluate(el => el.style.height)).toBe('')
    }
  }
})

test('611 scenes keep the final link in reach without overlap or scroll drift', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', err => errors.push(err.message))
  await page.setViewportSize({ width: 390, height: 844 })
  await openScenes(page, 611)
  await page.evaluate(() => { dispatchEvent(new Event('batch1')); dispatchEvent(new Event('batch2')) })
  checkColumns(await measure(page))
  const last = page.locator('.scene-grid li').last()
  await last.evaluate(el => el.scrollIntoView({ block: 'end' }))
  const scroll = await page.evaluate(() => scrollY)
  await expect(last.locator('[aria-busy="false"] img')).toBeVisible()
  const final = await measure(page)
  checkColumns(final)
  expect(final.cards.map(card => card.id)).toEqual(Array.from({ length: 611 }, (_, i) => i))
  expect(await page.evaluate(() => scrollY)).toBe(scroll)
  await page.setViewportSize({ width: 320, height: 568 })
  checkColumns(await measure(page))
  expect(errors).toEqual([])
})
