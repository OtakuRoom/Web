import { expect, test, type Page } from '@playwright/test'
import { generateKeyPairFromSeed } from '@libp2p/crypto/keys'
import { base36 } from 'multiformats/bases/base36'
import { CID } from 'multiformats/cid'
import { holdVisit } from './visit-lock'
import { expectAccountWithoutResume, openReaderHistory, albumPath, fixtureCid, fixtureModule, purchases, scenePath, sourceName } from './reader-actions'
import { fixtureAccountKey } from './personal-fixture'

const key = 'otakuroom-last-read-v1:"test-user"'
const signer = CID.parse(sourceName, base36).toString()
const progress = (page: Page) => page.evaluate(key => JSON.parse(localStorage.getItem(key) ?? 'null'), key)
const image = (page: Page, n: number) => page.locator('.reader-stage [data-page="' + n + '"] img')

async function waterfallCounter(page: Page) {
  // Only the actual scroll endpoints may display 0% or 100%.
  await expect.poll(async () => {
    const percent = await page.locator('.reader-stage').evaluate(el =>
      100 * el.scrollTop / (el.scrollHeight - el.clientHeight))
    const text = await page.locator('.reader-counter span').innerText()
    return Math.abs(Number(text.trim().match(/^(\d+)%$/)?.[1]) - percent)
  }).toBeLessThan(1)
}

// The wallet survives a document reload. The real AccountSession, locks and
// display receipts still govern each call to the synthetic purchase channel.
async function open(
  page: Page, mode: 'single' | 'cascade' | 'left' | 'right' = 'single', heights?: number[],
  options: { delayFirst?: boolean; repairPage?: number } = {},
) {
  const other = (await generateKeyPairFromSeed('Ed25519', new Uint8Array(32).fill(78))).publicKey.toCID().toString()
  const ledger: string[] = []
  await page.context().exposeFunction('wallet', () => 9 - ledger.length)
  await page.context().exposeFunction('debit', (method: string) => 9 - ledger.push(method))
  const body = fixtureModule
    .replace("if(new TextDecoder().decode(body.sceneEncryptionData??body.attachmentEncryptionData)==='two')throw Error('fake response lost');", '')
    .replace('coinInfo:{coin:7}', 'coinInfo:{coin:await window.wallet()}')
    .replace('coinInfo:{coin:9}', 'coinInfo:{coin:await window.wallet()}')
    .replace('coinInfo:{coin:8}', 'coinInfo:{coin:await window.debit(method)}')
    .replace('export const previewSourceNames=()=>[name],loadSourceNames=async()=>[name],sourceCatalogRevision={value:0,__v_isRef:true},', `
      let state='original'
      export const sourceCatalogRevision=(await import('/node_modules/.vite/deps/vue.js')).shallowRef(0)
      export const previewSourceNames=()=>state==='revoked'?[]:[name],loadSourceNames=async()=>previewSourceNames()
      window.updateCatalog=next=>{
        state=next
        if(state==='revoked') accountSession.revokeReadingGrants(name)
        sourceCatalogRevision.value++
      }
      export const `)
    .replace('loadAlbum=async()=>({source,album,scenes})', `loadAlbum=async()=>({
      source:state==='path'||state==='version'?{...source,signedPath:'/ipfs/${fixtureCid('updated-directory')}'}:source,
      album,scenes:state==='version'?[{...scenes[0],version:2},scenes[1]]:scenes
    })`)
    .replace('const image=async', `
      const change=sessionStorage.getItem('change')
      album.signer=change==='signer'?'${other}':'${signer}'
      scenes[0].actionNum=scenes[1].actionNum=${heights?.length ?? 4}
      if(change==='publication') source.signedPath='/ipfs/${fixtureCid('new-directory')}'
      if(change==='edition') album.version++
      if(change==='scene') scenes[0].ipfsHash='${fixtureCid('new-scene')}'
      if(change==='version') scenes[0].version++
      if(change==='kind') scenes[0].kind=1
      const image=async`)
    .replace("return {layout:'stack',actions:[{id:'one',media:await image()}]}", `
      window.contentReads=(window.contentReads??0)+1
      window.grant=()=>accountSession.readingGrants({sourceAddress:name,sceneIdentity:scene.identity,
        sceneIpfsHash:scene.ipfsHash,edition:readingEdition(album,scene)})?.scene
      // Encode these small fixtures synchronously. Waiting for idle time to
      // finish even one PNG can stall the entire scene before any page appears.
      const art=document.createElement('canvas')
      art.width=${heights ? 240 : 180}
      const ctx=art.getContext('2d')
      const actions=${JSON.stringify(heights ?? [320,1080,420,680])}.map((height,n)=>{
        const id=change==='action'&&n===1?'other':'sheet_'+n
        art.height=height
        ctx.fillStyle=['#1b628e','#ac5418','#c84769','#329178'][n%4]
        ctx.fillRect(0,0,art.width,height)
        const broken=(${!heights}&&n===2)||(n===${options.repairPage ?? -1}&&intent!=='reload')
        const bytes=broken?'bad png':Uint8Array.from(atob(art.toDataURL('image/png').split(',')[1]),c=>c.charCodeAt(0))
        const media=new Blob([bytes],{type:'image/png'})
        return {id,media,label:'private-label-'+n,path:['private-folder',n+'.png']}
      })
      return {layout:'tileLeft',actions}`)
  await page.context().route('**/*', route => {
    const url = new URL(route.request().url())
    if (url.protocol === 'blob:' && url.origin === new URL(page.url()).origin) return route.continue()
    if (!['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname)) return route.abort()
    return url.pathname === '/src/app/runtime.ts' ? route.fulfill({ contentType: 'text/javascript', body }) : route.continue()
  })
  await page.addInitScript(() => localStorage.setItem('otakuroom-language', 'cn'))
  await page.goto(scenePath())

  async function unlocked(before: number, priorReads = 0) {
    await page.waitForFunction(reads => Reflect.get(window, 'contentReads') === reads + 1 &&
      Reflect.get(window, 'grant')?.() === 'displayed', priorReads, { timeout: 5000 })
    await expect(page.getByTestId('confirm-scene')).toHaveCount(0)
    await expect(page.locator('.reader-balance')).toHaveText(String(8 - before))
    expect(await purchases(page)).toBe(before + 1)
    expect(ledger).toEqual(Array(before + 1).fill('buy_scene'))
  }
  async function authorize(before: number, priorReads = 0) {
    await expect(page.getByTestId('confirm-scene')).toBeEnabled()
    await expect(page.locator('.access-body')).toContainText('费用由服务器结算，购买前无法预估')
    await expect(page.locator('.access-body')).toContainText('可能需要重新付费')
    await expect(page.locator('.reader-stage')).toHaveCount(0)
    expect(await page.evaluate(() => Reflect.get(window, 'contentReads') ?? 0)).toBe(priorReads)
    expect(await purchases(page)).toBe(before)
    expect(ledger).toEqual(Array(before).fill('buy_scene'))
    await page.getByTestId('confirm-scene').click()
    await unlocked(before, priorReads)
  }

  await expect(page.getByTestId('confirm-scene')).toBeEnabled()
  const held = options.delayFirst ? await holdVisit(page) : undefined
  await authorize(0)
  await page.locator('.reader-options').click()
  await page.getByLabel('阅读方向').selectOption(mode)
  await page.keyboard.press('Escape')
  await page.locator('[data-intent=next-page]').click()
  await expect(image(page, 1)).toBeInViewport()
  await image(page, 1).evaluate((el: HTMLImageElement) => el.decode())
  if (mode === 'cascade' && page.viewportSize()!.width < 1024) {
    await expect.poll(async () => (await progress(page))?.viewport?.hint.action).toBe('sheet_1')
    await waterfallCounter(page)
  } else await expect(page.locator('.reader-progress')).toHaveText('2 / ' + (heights?.length ?? 4))
  return { authorize, unlocked, ledger, held }
}

async function reload(page: Page) {
  await Promise.all([page.waitForEvent('load'), page.evaluate(() => location.reload())])
  await expect(page.getByTestId('confirm-scene')).toBeEnabled()
  expect(await purchases(page)).toBe(1)
}

async function committed(page: Page, direction = 'single', zoom = 1, y?: number) {
  await expect.poll(async () => (await progress(page))?.viewport?.hint ?? {}).toMatchObject({
    action: 'sheet_1', direction, zoom, ...(y === undefined ? {} : { y: expect.closeTo(y, 2) }),
  })
  const saved = await progress(page)
  expect(saved).toMatchObject({ path: scenePath(), edition: { signer, identity: 'fixture', version: 1 },
    viewport: { version: 1, signedPath: '/ipfs/' + fixtureCid('reader-source'), sceneCID: fixtureCid('reader-one'), sceneVersion: 1, kind: 0 } })
  expect(JSON.stringify(saved)).not.toMatch(/private-label|private-folder|0123456789abcdef|blob:/)
  return saved
}

// Measure what is under the reader's center, independently of its progress label.
async function center(page: Page) {
  return page.locator('.reader-stage').evaluate(stage => {
    const box = stage.getBoundingClientRect()
    const x = box.left + box.width / 2, y = box.top + box.height / 2
    const img = document.elementFromPoint(x, y)
    if (!(img instanceof HTMLImageElement) || !img.naturalWidth) return
    const rect = img.getBoundingClientRect()
    // Hit testing a contained image also hits the empty space on its sides.
    const scale = Math.min(rect.width / img.naturalWidth, rect.height / img.naturalHeight)
    return { page: img.closest<HTMLElement>('[data-page]')?.dataset.page,
      x: .5 + (x - rect.left - rect.width / 2) / (img.naturalWidth * scale),
      y: .5 + (y - rect.top - rect.height / 2) / (img.naturalHeight * scale) }
  })
}

test('a waterfall jump stays on the visible page when two neighbors trade height', async ({ page }) => {
  await page.setViewportSize({ width: 844, height: 390 })
  const { ledger } = await open(page, 'cascade', [
    240, 240, 240, 240, 240, 240, 360, 240, 120, 240, 240, 240, 240, 240,
  ])
  // Defer the actual src assignments. Intrinsic sizes can change before load.
  await page.evaluate(() => {
    const proto = HTMLImageElement.prototype
    const src = Object.getOwnPropertyDescriptor(proto, 'src')!
    const pending = new Map<HTMLImageElement, string>()
    Object.defineProperty(proto, 'src', {
      ...src,
      set(this: HTMLImageElement, value: string) {
        queueMicrotask(() => {
          const n = this.closest<HTMLElement>('.reader-stage [data-page]')?.dataset.page
          if (n === '6' || n === '8') pending.set(this, value)
          else src.set!.call(this, value)
        })
      },
    })
    Reflect.set(window, 'releaseNeighbors', () => {
      Object.defineProperty(proto, 'src', src)
      for (const [img, value] of pending) img.src = value
    })
  })
  await page.locator('.reader-counter').click()
  await page.locator('.reader-thumb').nth(7).click()
  await expect.poll(async () => (await progress(page))?.viewport?.hint?.action).toBe('sheet_7')
  await expect(image(page, 6)).toHaveJSProperty('naturalHeight', 0)
  await expect(image(page, 8)).toHaveJSProperty('naturalHeight', 0)
  const before = await center(page)
  expect(before?.page).toBe('7')
  await page.evaluate(() => Reflect.get(window, 'releaseNeighbors')())
  await expect(image(page, 6)).toHaveJSProperty('naturalHeight', 360)
  await expect(image(page, 8)).toHaveJSProperty('naturalHeight', 120)
  await expect(page.locator('.reader-stage .spinner')).toHaveCount(0)
  await expect.poll(() => center(page)).toMatchObject({ page: '7', y: expect.closeTo(before!.y, 2) })
  await expect.poll(async () => (await progress(page))?.viewport?.hint).toMatchObject({
    action: 'sheet_7', y: expect.closeTo(before!.y, 2),
  })
  await waterfallCounter(page)
  expect(ledger).toEqual(['buy_scene'])
})

test('a transient earlier reflow cannot strand the chosen waterfall page', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.route('**/*', route => {
    const url = new URL(route.request().url())
    return ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname) ? route.continue() : route.abort()
  })
  await page.goto('/tests/media/fixtures/red.png')
  const result = await page.evaluate(async () => {
    const modulePath = '/src/reader/viewport.ts'
    const { followPage } = await import(modulePath) as typeof import('../../src/reader/viewport')
    const stage = document.createElement('div')
    stage.style.cssText = 'position:fixed;top:53px;left:0;width:390px;height:738px;overflow:auto;overflow-anchor:none;scroll-behavior:auto'
    const content = document.createElement('div')
    const spacer = document.createElement('div')
    spacer.style.height = '8905px'
    const selected = document.createElement('div')
    selected.dataset.page = '12'
    selected.style.cssText = 'height:1397.5px;background:#1b628e'
    const neighbor = document.createElement('div')
    neighbor.dataset.page = '13'
    neighbor.style.cssText = 'height:1267.5px;background:#ac5418'
    content.append(spacer, selected, neighbor)
    stage.append(content)
    document.body.replaceChildren(stage)
    const center = () => {
      const box = stage.getBoundingClientRect()
      return document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2)
        ?.closest<HTMLElement>('[data-page]')?.dataset.page ?? null
    }
    const frames = () => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))
    const alignment = followPage(stage, selected)
    try {
      // Establish the actual observer's initial dimensions and a valid displayed point.
      await frames()
      alignment.displayed()
      const initialPage = center()
      const initialHeight = stage.scrollHeight
      const initialTop = stage.scrollTop
      // A preceding page group grows, is aligned, and collapses to the previous
      // size in the same task, before ResizeObserver can see the intermediate size.
      spacer.style.height = '10156.25px'
      alignment.align()
      const expandedPage = center()
      const expandedHeight = stage.scrollHeight
      const expandedTop = stage.scrollTop
      spacer.style.height = '8905px'
      const restoredHeight = stage.scrollHeight
      const transientPage = center()
      await frames()
      const finalPage = center()
      const finalTop = stage.scrollTop
      // A genuine subsequent pan must still own the scroll point.
      alignment.align()
      stage.scrollBy(0, 200)
      const panned = alignment.scrolled()
      const panTop = stage.scrollTop
      await frames()
      return { initialPage, initialHeight, initialTop, expandedPage, expandedHeight,
        expandedTop, restoredHeight, transientPage, finalPage, finalTop,
        panned, panTop, finalPanTop: stage.scrollTop, finalPanPage: center() }
    } finally {
      alignment.stop()
      stage.remove()
    }
  })
  await test.info().attach('waterfall-roundtrip-geometry', { body: JSON.stringify(result), contentType: 'application/json' })
  expect(result.initialPage).toBe('12')
  expect(result.expandedPage).toBe('12')
  expect(result.expandedHeight - result.initialHeight).toBeCloseTo(1251, 0)
  expect(result.expandedTop - result.initialTop).toBeCloseTo(1251, 0)
  expect(result.restoredHeight).toBe(result.initialHeight)
  expect(result.finalPage, 'selected page after the same-frame layout roundtrip').toBe('12')
  expect(result.finalTop).toBeCloseTo(result.initialTop, 0)
  expect(result.panned).toBe(true)
  expect(result.finalPanTop).toBe(result.panTop)
  expect(result.finalPanPage).toBe('12')
})

test('a queued pan cannot replace a newly selected page while its image is loading', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 844 })
  const { ledger } = await open(page, 'cascade', [320,1080,420,680,900,480,590,1280,550,950,300,900,860,780])
  const queued = await page.evaluate(() => {
    const stage = document.querySelector<HTMLElement>('.reader-stage')!
    const proto = HTMLImageElement.prototype
    const src = Object.getOwnPropertyDescriptor(proto, 'src')!
    const pending = new Map<HTMLImageElement, string>()
    Object.defineProperty(proto, 'src', {
      ...src,
      set(this: HTMLImageElement, value: string) {
        queueMicrotask(() => {
          if (this.closest<HTMLElement>('.reader-stage [data-page]')?.dataset.page === '13') pending.set(this, value)
          else src.set!.call(this, value)
        })
      },
    })
    Reflect.set(window, 'releaseTarget', () => {
      Object.defineProperty(proto, 'src', src)
      for (const [img, value] of pending) if (img.isConnected) src.set!.call(img, value)
    })
    // Run the scroll event now, but let its scheduled sample arrive after
    // the next user selection. Keep cancellation available to the reader.
    const raf = window.requestAnimationFrame.bind(window)
    const cancel = window.cancelAnimationFrame.bind(window)
    const held = new Map<number, FrameRequestCallback>()
    window.requestAnimationFrame = callback => {
      const id = raf(() => {})
      cancel(id)
      held.set(id, callback)
      return id
    }
    window.cancelAnimationFrame = id => { if (!held.delete(id)) cancel(id) }
    stage.scrollBy(0, 80)
    stage.dispatchEvent(new Event('scroll'))
    window.requestAnimationFrame = raf
    Reflect.set(window, 'releaseOldPan', () => {
      window.cancelAnimationFrame = cancel
      for (const callback of held.values()) raf(callback)
      held.clear()
    })
    return held.size
  })
  expect(queued).toBeGreaterThan(0)
  await page.locator('.reader-counter').click()
  await page.locator('.reader-thumb').nth(13).click()
  await expect(page.locator('dialog[open]')).toHaveCount(0)
  await expect(image(page, 13)).toHaveJSProperty('naturalHeight', 0)
  // The temporary last-page placeholder is shorter than half the viewport;
  // the scroll limit puts the center over the previous page until it grows.
  await expect.poll(() => center(page)).toMatchObject({ page: '12' })
  await page.evaluate(() => Reflect.get(window, 'releaseOldPan')())
  await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))))
  await page.evaluate(() => Reflect.get(window, 'releaseTarget')())
  await expect.poll(() => center(page)).toMatchObject({ page: '13' })
  await expect.poll(async () => (await progress(page))?.viewport?.hint.action).toBe('sheet_13')
  // A real subsequent scroll may still change the selection.
  await image(page, 12).evaluate(img => {
    const stage = img.closest('.reader-stage')!
    const rect = img.getBoundingClientRect(), box = stage.getBoundingClientRect()
    stage.scrollBy(0, rect.top + rect.height / 2 - box.top - box.height / 2)
  })
  await expect.poll(() => center(page)).toMatchObject({ page: '12' })
  await expect.poll(async () => (await progress(page))?.viewport?.hint.action).toBe('sheet_12')
  expect(ledger).toEqual(['buy_scene'])
})

for (const width of [390, 1440]) {
  test('continuous reading keeps the chosen page through delayed sizes and a width change at ' + width, async ({ page }) => {
    const phone = width === 390
    await page.setViewportSize({ width, height: phone ? 844 : 900 })
    const { ledger } = await open(page, 'single', [320,1080,420,680,900,480,590,1280,550,950,300,900,860,780])
    const select = async (n: number) => {
      if (phone) await page.locator('.reader-counter').click()
      await page.locator('.reader-thumb').nth(n - 1).click()
    }
    const visible = async (n: number) => {
      await expect.poll(async () => (await center(page))?.page).toBe(String(n - 1))
      await expect.poll(async () => (await progress(page))?.viewport?.hint).toMatchObject({
        direction: 'cascade', action: 'sheet_' + (n - 1),
      })
      if (phone) await waterfallCounter(page)
      else await expect(page.locator('.reader-progress')).toHaveText(n + ' / 14')
    }
    await select(8)
    await expect(page.locator('.reader-progress')).toHaveText('8 / 14')
    await expect(image(page, 7)).toBeInViewport()
    await page.locator('.reader-options').click()
    await page.getByLabel('阅读方向').selectOption('cascade')
    await page.keyboard.press('Escape')
    // The image just above the target is much taller than its placeholder.
    // Check the actual center after it has been decoded, not the counter alone.
    await expect(image(page, 6)).toHaveJSProperty('naturalHeight', 590)
    await visible(8)
    await select(13)
    await expect(image(page, 11)).toHaveJSProperty('naturalHeight', 900)
    await visible(13)
    await image(page, 12).evaluate(img => {
      const stage = img.closest('.reader-stage')!
      const rect = img.getBoundingClientRect()
      const box = stage.getBoundingClientRect()
      stage.scrollBy(0, rect.top + rect.height * .6 - box.top - box.height / 2)
    })
    await expect.poll(async () => (await progress(page))?.viewport?.hint.y).toBeCloseTo(.6, 2)
    if (phone) await page.setViewportSize({ width: 844, height: 390 })
    else {
      await page.locator('.reader-aside .spread button').click()
      await expect(page.locator('.reader-adjust button').first()).toBeFocused()
    }
    await expect.poll(() => center(page)).toMatchObject({ page: '12', y: expect.closeTo(.6, 2) })
    await visible(13)
    // Scrolling on purpose takes over from restoration.
    await page.locator('.reader-stage').evaluate(stage => stage.scrollTo(0, 0))
    await visible(1)
    expect(ledger).toEqual(['buy_scene'])
  })
}

for (const mode of ['single', 'cascade'] as const) {
  test(mode + ' restores a visible point only after fresh consent, including a change of screen size', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    const { authorize, ledger } = await open(page, mode)
    const single = mode === 'single'
    if (single) for (let i = 0; i < 2; i++) await page.locator('.scene-reader').press('=')
    await image(page, 1).evaluate((img: HTMLImageElement) => {
      const box = img.getBoundingClientRect()
      const stage = img.closest('.reader-stage')!
      const clip = stage.getBoundingClientRect()
      const width = Math.min(box.width, box.height * img.naturalWidth / img.naturalHeight)
      stage.scrollBy(box.left + box.width / 2 - width * .05 - clip.left - clip.width / 2,
        box.top + box.height * .61 - clip.top - clip.height / 2)
    })
    await expect.poll(() => center(page)).toMatchObject({ page: '1', y: expect.closeTo(.61, 2),
      ...(single ? { x: expect.closeTo(.45, 2) } : {}) })
    const saved = await committed(page, mode, single ? 1.5 : 1, .61)
    // The source and destination can round scroll offsets to different
    // integer pixels. Compare against the actual point before navigation.
    const before = (await center(page))!
    const point = expect.objectContaining({ page: before.page, y: expect.closeTo(before.y, 2),
      ...(single ? { x: expect.closeTo(before.x, 2) } : {}) })
    await reload(page)
    await page.setViewportSize({ width: 1440, height: 900 })
    expect(await progress(page)).toEqual(saved)
    await authorize(1)
    await expect(page.locator('.reader-actions-view')).toHaveClass(new RegExp(mode))
    await expect(page.locator('.reader-progress')).toHaveText('2 / 4')
    await expect.poll(() => center(page)).toEqual(point)
    await expect(page.locator('.reader-scale')).toHaveText(single ? '150%' : '100%')
    await page.locator('.reader-balance').click()
    await expectAccountWithoutResume(page, scenePath())
    await page.goBack()
    await expect.poll(() => center(page)).toEqual(point)
    expect(ledger).toEqual(['buy_scene', 'buy_scene'])
  })
}

for (const change of ['publication', 'signer', 'edition', 'scene', 'version', 'kind', 'action', 'account']) {
  test('a changed ' + change + ' cannot inherit the old viewport', async ({ page }) => {
    const { authorize } = await open(page)
    const saved = await committed(page)
    await page.evaluate(change => sessionStorage.setItem('change', change), change)
    await reload(page)
    if (change === 'account') {
      expect(await page.evaluate(async () => {
        const { accountSession } = await import('/src/account/browser.ts' as string)
        return accountSession.signIn('z'.repeat(32))
      })).toBe(true)
    }
    expect(await progress(page)).toEqual(saved)
    await authorize(1)
    await expect(page.locator('.reader-progress')).toHaveText('1 / 4')
    await expect(page.locator('.reader-actions-view')).toHaveClass(/multiply/)
    if (change === 'account') {
      const second = key.replace('test-user', 'test-second-user')
      await expect.poll(() => page.evaluate(k => JSON.parse(localStorage.getItem(k) ?? '{}').path, second)).toBe(scenePath())
      expect(await progress(page)).toEqual(saved)
    }
  })
}

for (const width of [390, 1440]) {
  test('signed account omits a reading shortcut and preserves the reader on Back at ' + width, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 })
    const { ledger } = await open(page, 'single', [320, 1080, 420, 680])
    await page.locator('.scene-reader').press('=')
    const saved = await committed(page, 'single', 1.25)
    await expect.poll(() => center(page)).toMatchObject({ page: '1' })
    const point = (await center(page))!
    const balance = page.locator('.reader-balance')
    await balance.press('Enter')
    await expect(page).toHaveURL(/\/account(?:[?#]|$)/)
    await expect(page.locator('.account-links .profile')).toContainText('test-user')
    for (const place of ['security', 'invitations', 'gifts', 'switch-user']) {
      await expect(page.locator('.account-links [data-place="' + place + '"]')).toBeVisible()
    }
    await expect(page.locator('.resume-link')).toHaveCount(0)
    expect(await progress(page)).toMatchObject({ path: saved.path, viewport: { hint: saved.viewport.hint } })
    expect(ledger).toEqual(['buy_scene'])
    await page.goBack()
    await expect(page).toHaveURL(scenePath())
    await expect(balance).toBeVisible()
    await expect.poll(() => center(page)).toMatchObject({
      page: point.page, x: expect.closeTo(point.x, 2), y: expect.closeTo(point.y, 2),
    })
    await expect.poll(() => progress(page)).toMatchObject({ path: scenePath(), viewport: { hint: saved.viewport.hint } })
    expect(ledger).toEqual(['buy_scene'])
    // The original explicit History entry is still available in the same account.
    await page.locator('.reader-options').click()
    await page.getByRole('dialog').locator('a[href="/history"]').click()
    const resume = page.locator('.resume-link a')
    await expect(resume).toHaveAttribute('href', scenePath())
    await resume.press('Enter')
    await expect(page).toHaveURL(scenePath())
    await expect.poll(() => center(page)).toMatchObject({
      page: point.page, x: expect.closeTo(point.x, 2), y: expect.closeTo(point.y, 2),
    })
    expect(ledger).toEqual(['buy_scene'])
  })
}

test('a live reader drops its paid page and reading mode when a second tab changes the account', async ({ page, context }) => {
  const { authorize } = await open(page)
  await page.locator('.scene-reader').press('=')
  const saved = await committed(page, 'single', 1.25)
  const peer = await context.newPage()
  await peer.goto('/account')
  await expectAccountWithoutResume(peer, scenePath())
  expect(await peer.evaluate(async () => {
    const { accountSession } = await import('/src/account/browser.ts' as string)
    return accountSession.signIn('z'.repeat(32))
  })).toBe(true)
  await page.bringToFront()
  await expect(page.locator('.access-actions a[href^="/account"]')).toBeVisible()
  await peer.close()
  await expect(page.locator('.reader-stage, [data-intent=confirm-scene]')).toHaveCount(0)
  expect(await purchases(page)).toBe(1)

  // Explicitly reconnect the original document to the newly saved account.
  expect(await page.evaluate(async () => {
    const { accountSession, accountState } = await import('/src/account/browser.ts' as string)
    await accountSession.start()
    return accountState.value.userId
  })).toBe('test-second-user')
  const second = key.replace('test-user', 'test-second-user')
  expect(await page.evaluate(k => localStorage.getItem(k), second)).toBeNull()
  await authorize(1, 1)
  await expect(page.locator('.reader-progress')).toHaveText('1 / 4')
  await expect(page.locator('.reader-scale')).toHaveText('100%')
  await expect(page.locator('.reader-actions-view')).toHaveClass(/multiply/)
  await expect.poll(() => page.evaluate(k => JSON.parse(localStorage.getItem(k) ?? '{}').viewport?.hint, second))
    .toMatchObject({ action: 'sheet_0', direction: 'auto', zoom: 1 })
  expect(await progress(page)).toEqual(saved)
})

for (const replacement of ['original', 'path', 'version']) {
  test('same-document catalog change requires consent before reading the ' + replacement + ' publication', async ({ page }) => {
    const { authorize } = await open(page)
    const saved = await committed(page)
    const update = async (state: string) => {
      const visible = await page.evaluate(async value => {
        Reflect.get(window, 'updateCatalog')(value)
        await new Promise(requestAnimationFrame)
        return !!document.querySelector('.reader-stage')
      }, state)
      expect(visible, 'withdraw the previous paid page before the next paint').toBe(false)
    }
    // Re-adding a removed source must not revive a grant. A new scene
    // version must also stand on its own when the source stayed allowed.
    if (replacement !== 'version') {
      await update('revoked')
      await expect(page.locator('main .empty-state [role=alert]')).toBeVisible()
      await expect(page.locator('.scene-reader')).toHaveCount(0)
      expect(await page.evaluate(() => Reflect.get(window, 'grant')())).toBeUndefined()
    }
    await update(replacement)
    await expect(page).toHaveURL(scenePath())
    await expect(page.getByTestId('confirm-scene')).toBeEnabled()
    expect(await progress(page)).toEqual(saved)
    await authorize(1, 1)
    const same = replacement === 'original'
    await expect(page.locator('.reader-progress')).toHaveText(same ? '2 / 4' : '1 / 4')
    await expect(page.locator('.reader-actions-view')).toHaveClass(same ? /single/ : /multiply/)
    await expect.poll(async () => (await progress(page))?.viewport).toMatchObject({
      signedPath: same ? saved.viewport.signedPath : '/ipfs/' + fixtureCid('updated-directory'),
      sceneVersion: replacement === 'version' ? 2 : 1, hint: { action: same ? 'sheet_1' : 'sheet_0' },
    })
  })
}

test('a broken page never replaces the last displayed page', async ({ page }) => {
  const { authorize } = await open(page)
  const saved = await committed(page)
  await page.locator('[data-intent=next-page]').click()
  await expect(page.locator('.reader-message button')).toBeVisible()
  await page.locator('.reader-message button').click()
  await page.waitForFunction(() => Reflect.get(window, 'contentReads') === 2)
  await expect(page.locator('.reader-message button')).toHaveAttribute('aria-disabled', 'false')
  await reload(page)
  expect(await progress(page)).toEqual(saved)
  await authorize(1)
  await expect(page.locator('.reader-progress')).toHaveText('2 / 4')
  await expect(image(page, 1)).toBeInViewport()
})

test('clearing in another tab supports Undo and stops later turns from recreating progress', async ({ page, context }) => {
  const { authorize } = await open(page)
  const saved = await committed(page)
  const peer = await context.newPage()
  await peer.goto('/history')
  const clear = async () => {
    await expect(peer.locator('.resume-link a')).toHaveAttribute('href', scenePath())
    await peer.locator('[data-intent=clear-history]').click()
    await peer.locator('[data-intent=confirm-history]').click()
    await expect.poll(() => progress(page)).toBeNull()
    await expect(peer.locator('.resume-link')).toHaveCount(0)
  }
  await clear()
  await peer.locator('[data-intent=undo-history]').click()
  await expect.poll(() => progress(page)).toEqual({
    ...saved, viewport: { ...saved.viewport, token: expect.any(String) },
  })
  expect((await progress(page)).viewport.token).not.toBe(saved.viewport.token)
  await clear()
  await peer.close()
  await page.bringToFront()
  await page.clock.install()
  await page.locator('.scene-reader').press('End')
  await expect(image(page, 3)).toBeInViewport()
  await image(page, 3).evaluate((el: HTMLImageElement) => el.decode())
  await page.clock.runFor(1500)
  expect(await progress(page)).toBeNull()
  await page.locator('.reader-balance').click()
  await expectAccountWithoutResume(page)
  expect(await progress(page)).toBeNull()
  await page.goto(scenePath())
  await expect(page.getByTestId('confirm-scene')).toBeEnabled()
  expect(await progress(page)).toBeNull()
  await authorize(1)
  await expect(page.locator('.reader-progress')).toHaveText('1 / 4')
})

test('Scene History is isolated from ordinary reading, including Back', async ({ page }) => {
  const { ledger } = await open(page)
  const saved = await committed(page)
  await page.locator('.reader-options').click()
  await page.getByRole('dialog').locator('a[href="/history"]').click()
  await page.getByRole('button', { name: '场景历史记录' }).click()
  const visit = page.locator('.saved-list .record a').first()
  await visit.press('Enter')
  await expect(page.locator('.history-reader .reader-progress')).toHaveText('1 / 4')
  await page.locator('.scene-reader').press('End')
  await expect(image(page, 3)).toBeInViewport()
  await page.goBack()
  await expect(visit).toBeFocused()
  expect(await progress(page)).toEqual(saved)
  await page.goBack()
  await expect(page.locator('.reader-progress')).toHaveText('2 / 4')
  await expect(image(page, 1)).toBeInViewport()
  expect(ledger).toEqual(['buy_scene'])
})

// Open the real options sheet as soon as the next authorized stage mounts,
// before its first paint. The browser still decodes the underlying image.
async function coverNextStage(page: Page) {
  await page.evaluate(() => {
    const previous = document.querySelector('.reader-stage')
    const observer = new MutationObserver(() => {
      const stage = document.querySelector('.reader-stage')
      if (!stage || stage === previous) return
      observer.disconnect()
      document.querySelector<HTMLButtonElement>('.reader-options')!.click()
    })
    observer.observe(document.body, { childList: true, subtree: true })
  })
}

async function removeFirstScene(page: Page, undo: boolean) {
  await page.getByRole('button', { name: '场景历史记录' }).click()
  const forget = page.locator('[data-intent="forget:' + scenePath() + '"]')
  await forget.click()
  await page.locator('[data-intent=confirm-history]').click()
  await expect(forget).toHaveCount(0)
  if (undo) {
    await page.locator('[data-intent=undo-history]').click()
    await expect(forget).toBeVisible()
  }
}

for (const undo of [false, true]) {
  test('an obscured first frame respects a later ' + (undo ? 'Undo' : 'clear') + ' in another tab', async ({ page, context }) => {
    const { ledger } = await open(page)
    const saved = await committed(page)
    await reload(page)
    await coverNextStage(page)
    await page.getByTestId('confirm-scene').click()
    await expect(page.getByRole('dialog')).toBeVisible()
    await image(page, 1).evaluate((el: HTMLImageElement) => el.decode())
    const grant = () => page.evaluate(() => Reflect.get(window, 'grant')())
    expect(await grant()).toBe('unseen')
    expect(await progress(page)).toEqual(saved)

    const peer = await context.newPage()
    await peer.goto('/history')
    await expect(peer.locator('.resume-link a')).toHaveAttribute('href', scenePath())
    await peer.locator('[data-intent=clear-history]').click()
    await peer.locator('[data-intent=confirm-history]').click()
    await expect.poll(() => progress(page)).toBeNull()
    const history = () => page.evaluate(key => localStorage.getItem(key), fixtureAccountKey('otakuroom-history'))
    expect(await history()).toBeNull()
    if (undo) {
      await peer.locator('[data-intent=undo-history]').click()
      await expect.poll(() => progress(page)).toEqual({
        ...saved, viewport: { ...saved.viewport, token: expect.any(String) },
      })
      expect((await progress(page)).viewport.token).not.toBe(saved.viewport.token)
    }
    const latest = await progress(page), visits = await history()
    await peer.close()
    await page.bringToFront()
    expect(await grant()).toBe('unseen')
    await page.keyboard.press('Escape')
    await expect.poll(grant).toBe('displayed')
    await expect.poll(async () => (await center(page))?.page).toBe('1')
    const settled = () => page.evaluate(key => navigator.locks.request(key, () => {}), fixtureAccountKey('otakuroom-history'))
    await settled()
    expect.soft(await progress(page)).toEqual(latest)

    await page.clock.install()
    await page.locator('.scene-reader').press('End')
    await image(page, 3).evaluate((el: HTMLImageElement) => el.decode())
    await expect.poll(async () => (await center(page))?.page).toBe('3')
    await page.clock.runFor(500)
    await settled()
    expect(ledger).toEqual(['buy_scene', 'buy_scene'])
    expect(await purchases(page)).toBe(2)
    expect(await history()).toBe(visits)
    expect(await progress(page)).toEqual(latest)
  })
}

for (const action of ['ordinary reading', 'Scene History', 'album removal', 'removal and Undo',
  'earlier scene removal', 'peer scene removal', 'peer scene removal and Undo']) {
  const removed = action.includes('removal')
  test('Previous scene ' + (removed ? 'resets' : 'restores') + ' the paid page and zoom after ' + action, async ({ page, context }) => {
    await page.setViewportSize(action === 'ordinary reading' || action === 'album removal'
      ? { width: 390, height: 844 } : { width: 1440, height: 900 })
    const { authorize, unlocked, ledger } = await open(page, 'single', [320,1080,420,680])
    await page.locator('.scene-reader').press('=')
    await committed(page, 'single', 1.25)

    await page.locator('[data-intent=next-scene]').click()
    await expect(page).toHaveURL(scenePath('two'))
    await unlocked(1, 1)
    await expect.poll(() => center(page)).toMatchObject({ page: '0' })
    await expect.poll(() => progress(page)).toMatchObject({
      path: scenePath('two'), viewport: { sceneCID: fixtureCid('reader-two'), hint: { action: 'sheet_0', zoom: 1 } },
    })
    const second = await progress(page)
    if (action === 'Scene History') {
      await page.locator('.reader-options').click()
      await page.getByRole('dialog').locator('a[href="/history"]').click()
      await page.getByRole('button', { name: '场景历史记录' }).click()
      const earlier = page.locator('.saved-list .record a[href="' + scenePath() + '"]')
      await earlier.press('Enter')
      await expect(page.locator('.history-reader .reader-progress')).toHaveText('1 / 4')
      await expect(page.locator('.reader-scale')).toHaveText('100%')
      await page.locator('.scene-reader').press('End')
      await expect(image(page, 3)).toBeInViewport()
      await page.goBack()
      await expect(earlier).toBeFocused()
      expect(await progress(page)).toEqual(second)
      await page.goBack()
      await expect(page).toHaveURL(scenePath('two'))
      await expect.poll(() => center(page)).toMatchObject({ page: '0' })
    }
    if (action.includes('scene removal')) {
      const peer = action.startsWith('peer') ? await context.newPage() : page
      if (peer === page) {
        await page.locator('.reader-options').click()
        await page.getByRole('dialog').locator('a[href="/history"]').click()
      } else await peer.goto('/history')
      await removeFirstScene(peer, action.endsWith('Undo'))
      expect(await progress(page)).toEqual(second)
      if (peer === page) {
        await page.goBack()
        await expect(page).toHaveURL(scenePath('two'))
        await expect.poll(() => center(page)).toMatchObject({ page: '0' })
      } else {
        await peer.close()
        await page.bringToFront()
      }
    } else if (removed) {
      const peer = await context.newPage()
      await peer.goto('/history')
      await expect(peer.locator('.resume-link a')).toHaveAttribute('href', scenePath('two'))
      await peer.locator('[data-intent="forget:' + albumPath + '"]').click()
      await peer.locator('[data-intent=confirm-history]').click()
      await expect.poll(() => progress(page)).toBeNull()
      if (action === 'removal and Undo') {
        await peer.locator('[data-intent=undo-history]').click()
        await expect.poll(() => progress(page)).toEqual({
          ...second, viewport: { ...second.viewport, token: expect.any(String) },
        })
        expect((await progress(page)).viewport.token).not.toBe(second.viewport.token)
      }
      await peer.close()
      await page.bringToFront()
    }

    await page.locator('[data-intent=previous-scene]').click()
    await expect(page).toHaveURL(scenePath())
    await expect.poll(async () => (await progress(page))?.path).toBe(scenePath())
    await expect(page.getByTestId('confirm-scene')).toHaveCount(0)
    await expect(page.locator('.reader-balance')).toHaveText('7')
    expect(ledger).toEqual(['buy_scene', 'buy_scene'])
    expect(await purchases(page)).toBe(2)
    await expect.poll(async () => ({
      number: await page.locator('.reader-progress').textContent(),
      zoom: await page.locator('.reader-scale').textContent(),
      visible: (await center(page))?.page,
    })).toEqual(removed ? { number: '1 / 4', zoom: '100%', visible: '0' } : { number: '2 / 4', zoom: '125%', visible: '1' })
  })
}

test('the previous scene can finish saving before the next unlocked scene is displayed', async ({ page }) => {
  const { unlocked, ledger, held } = await open(page, 'single', undefined, { delayFirst: true })
  await held!.queued()
  await coverNextStage(page)
  await page.locator('[data-intent=next-scene]').click()
  await expect(page.getByRole('dialog')).toBeVisible()
  expect(await progress(page)).toBeNull()
  await held!.finish()
  await expect.poll(async () => (await progress(page))?.path).toBe(scenePath())
  await page.keyboard.press('Escape')
  await unlocked(1, 1)
  await page.locator('[data-intent=next-page]').click()
  await expect(image(page, 1)).toBeInViewport()
  await expect.poll(() => progress(page)).toMatchObject({
    path: scenePath('two'), viewport: { sceneCID: fixtureCid('reader-two'), hint: { action: 'sheet_1' } },
  })
  expect(ledger).toEqual(['buy_scene', 'buy_scene'])
})

test('a peer removes the active tab’s memory-only position after a quota failure', async ({ page, context }) => {
  await page.addInitScript(key => {
    const write = Storage.prototype.setItem
    Storage.prototype.setItem = function (name, value) {
      if (name === key) throw new DOMException('Full', 'QuotaExceededError')
      write.call(this, name, value)
    }
  }, key)
  const { ledger } = await open(page, 'single', [320, 1080, 420, 680])
  await openReaderHistory(page)
  await expect(page.locator('.resume-link a')).toHaveAttribute('href', scenePath())
  expect(await progress(page)).toBeNull()
  const peer = await context.newPage()
  await peer.goto('/history')
  await peer.locator('[data-intent=clear-history]').click()
  await peer.locator('[data-intent=confirm-history]').click()
  await expect(peer.locator('[data-intent=undo-history]')).toBeVisible()
  await peer.close()
  await page.bringToFront()
  await expect(page.locator('.resume-link')).toHaveCount(0)
  await page.goBack()
  await expect(page.locator('.reader-progress')).toHaveText('1 / 4')
  // Without the cleared preference this scene opens in its native spread.
  await expect(image(page, 0)).toBeInViewport()
  await expect(page.locator('[data-intent=previous-page]')).toBeDisabled()
  expect(ledger).toEqual(['buy_scene'])
})

for (const undo of [false, true]) {
  test('removing a displaced scene before it reappears cannot replace the current bookmark' +
    (undo ? ' after Undo' : ''), async ({ page, context }) => {
    const { authorize, unlocked, ledger } = await open(page, 'single', [320, 1080, 420, 680])
    await page.locator('.scene-reader').press('=')
    await committed(page, 'single', 1.25)
    await page.locator('[data-intent=next-scene]').click()
    await unlocked(1, 1)
    await expect.poll(async () => (await progress(page))?.path).toBe(scenePath('two'))
    const saved = await progress(page)

    await coverNextStage(page)
    await page.locator('[data-intent=previous-scene]').click()
    await expect(page.getByRole('dialog')).toBeVisible()
    await image(page, 1).evaluate((el: HTMLImageElement) => el.decode())
    expect(await progress(page)).toEqual(saved)
    const peer = await context.newPage()
    await peer.goto('/history')
    await removeFirstScene(peer, undo)
    await peer.close()
    await page.bringToFront()
    await page.keyboard.press('Escape')
    await expect.poll(async () => (await center(page))?.page).toBe('1')
    await page.locator('.scene-reader').press('End')
    await expect(image(page, 3)).toBeInViewport()
    await page.evaluate(async key => {
      for (let n = 0; n < 5; n++) await new Promise(requestAnimationFrame)
      await navigator.locks.request(key, () => {})
    }, fixtureAccountKey('otakuroom-history'))
    expect(await progress(page)).toEqual(saved)
    expect(ledger).toEqual(['buy_scene', 'buy_scene'])
  })
}

for (const transition of ['rotation', 'Back', 'covered Back', 'reload']) {
  test('a zoomed image keeps its painted point in landscape after ' + transition, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    const { authorize, ledger } = await open(page, 'single', [320, 360, 420, 680])
    for (let n = 0; n < 12; n++) await page.locator('.scene-reader').press('=')
    await page.locator('.reader-stage').evaluate(stage =>
      stage.scrollTo(stage.scrollWidth * .2 - stage.clientWidth / 2, (stage.scrollHeight - stage.clientHeight) / 2))
    const point = { x: expect.closeTo(.2, 2), y: expect.closeTo(.5, 2) }
    await expect.poll(async () => (await progress(page))?.viewport?.hint)
      .toMatchObject({ action: 'sheet_1', zoom: 4, ...point })

    if (transition.endsWith('Back')) {
      await page.locator('.reader-balance').click()
      await expectAccountWithoutResume(page, scenePath())
    } else if (transition === 'reload') await reload(page)
    await page.setViewportSize({ width: 844, height: 390 })
    if (transition === 'covered Back') await coverNextStage(page)
    if (transition.endsWith('Back')) await page.goBack()
    else if (transition === 'reload') await authorize(1)
    if (transition === 'covered Back') {
      // The observer covers the newly mounted stage, not the pending access screen.
      await page.locator('.reader-stage').waitFor({ state: 'attached' })
      await expect(page.getByRole('dialog')).toBeVisible()
      await image(page, 1).evaluate((el: HTMLImageElement) => el.decode())
      await page.keyboard.press('Escape')
    }

    if (transition === 'Back') {
      // Sample the current DOM without waiting for ReaderStage to mount.
      // A missing stage must distinguish admission/loading from wrong geometry.
      const started = Date.now()
      const states: unknown[] = []
      try {
        await expect.poll(async () => {
          const state = await page.evaluate(expected => {
            const stage = document.querySelector('.reader-stage')
            const has = (selector: string) => !!document.querySelector(selector)
            let position
            if (stage) {
              const box = stage.getBoundingClientRect()
              const x = box.left + box.width / 2, y = box.top + box.height / 2
              const img = document.elementFromPoint(x, y)
              if (img instanceof HTMLImageElement && img.naturalWidth) {
                const rect = img.getBoundingClientRect()
                const scale = Math.min(rect.width / img.naturalWidth, rect.height / img.naturalHeight)
                position = { page: img.closest<HTMLElement>('[data-page]')?.dataset.page,
                  x: .5 + (x - rect.left - rect.width / 2) / (img.naturalWidth * scale),
                  y: .5 + (y - rect.top - rect.height / 2) / (img.naturalHeight * scale) }
              }
            }
            return {
              routeRestored: location.pathname + location.search === expected,
              albumLoading: has('.album-view[data-loading="true"], .history-reader [data-loading="true"]'),
              reader: has('.scene-reader'), stage: !!stage, loading: has('.loading-reader'),
              access: has('.reader-access'), confirmation: has('[data-testid="confirm-scene"]'),
              accessAction: has('.access-actions button.primary:not([data-testid])'),
              accessAlert: has('.reader-access [role="alert"]'),
              policyPending: has('.reader-policy'),
              contentReads: Reflect.get(window, 'contentReads') ?? 0,
              grantDisplayed: Reflect.get(window, 'grant')?.() === 'displayed',
              decodedImages: Array.from(stage?.querySelectorAll('img') ?? []).filter(img => img.naturalWidth > 0).length,
              position,
            }
          }, scenePath())
          if (states.length < 20) states.push({ elapsed: Date.now() - started, ...state })
          return state.position
        }).toMatchObject({ page: '1', ...point })
      } finally {
        await test.info().attach('landscape-back-states', {
          contentType: 'application/json',
          body: JSON.stringify({ states, ledger }),
        })
      }
    } else await expect.poll(() => center(page)).toMatchObject({ page: '1', ...point })
    await expect(page.locator('.reader-scale')).toHaveText('400%')

    // A new page keeps 4x magnification, but the old scroll offsets can
    // now point entirely into the empty margins of a narrower image.
    if (transition === 'rotation') {
      for (const [control, index] of [['next-page', 2], ['previous-page', 1], ['End', 3]] as const) {
        if (control === 'End') await page.locator('.scene-reader').press(control)
        else await page.locator('[data-intent=' + control + ']').click()
        await expect.poll(() => center(page)).toMatchObject({ page: String(index), x: expect.closeTo(.5, 2) })
        await expect.poll(async () => (await progress(page))?.viewport?.hint)
          .toMatchObject({ action: 'sheet_' + index, zoom: 4 })
      }
    }
    expect(ledger).toEqual(transition === 'reload' ? ['buy_scene', 'buy_scene'] : ['buy_scene'])
  })
}

test('returning to the top of a long page before resizing keeps that point', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 680 })
  const { ledger } = await open(page, 'cascade', [1800, 360])
  await page.locator('[data-intent=previous-page]').click()
  const stage = page.locator('.reader-stage')
  const top = () => stage.evaluate(el => el.scrollTop)
  const savedY = async () => (await progress(page))?.viewport?.hint.y
  await expect.poll(top).toBe(0)
  await expect.poll(savedY).toBeLessThan(.15)
  await stage.evaluate(el => { el.scrollTop = 900 })
  await expect.poll(savedY).toBeGreaterThan(.3)
  await stage.evaluate(el => { el.scrollTop = 0 })
  await expect.poll(savedY).toBeLessThan(.15)
  await page.setViewportSize({ width: 390, height: 844 })
  await expect.poll(() => stage.evaluate(el => el.clientHeight)).toBeGreaterThan(700)
  await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))))
  expect(await top()).toBe(0)
  expect(ledger).toEqual(['buy_scene'])
})

for (const mode of ['left', 'right'] as const) {
  for (const action of ['restore', 'tap', 'pan']) {
    test(mode + ' retains the selected picture after neighboring images move during ' + action, async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 })
      const { ledger } = await open(page, mode, [
        240, 240, 240, 240, 240, 240, 240, 120, 120, 480, 480, 480, 480, 480, 240, 240, 240, 240,
      ])
      if (action !== 'pan') {
        await page.locator('.reader-counter').click()
        await page.locator('.reader-thumb').nth(9).click()
        await expect.poll(async () => (await progress(page))?.viewport?.hint?.action).toBe('sheet_9')
        await openReaderHistory(page)
        await expect(page.locator('.resume-link a')).toHaveAttribute('href', scenePath())
      }

      // Let the selected picture paint before six neighbors report their
      // sizes together. The row's total aspect ratio does not change.
      await page.evaluate(() => {
        const pending = new Map<number, HTMLImageElement>()
        const hold = (e: Event) => {
          const target = e.target
          if (!(target instanceof HTMLImageElement)) return
          const index = Number(target.closest<HTMLElement>('.reader-stage [data-page]')?.dataset.page)
          if (![7, 8, 10, 11, 12, 13].includes(index)) return
          e.stopImmediatePropagation()
          pending.set(index, target)
        }
        document.addEventListener('load', hold, true)
        Reflect.set(window, 'releasePictures', () => {
          if (pending.size !== 6) return false
          document.removeEventListener('load', hold, true)
          for (const img of pending.values()) img.dispatchEvent(new Event('load'))
          return true
        })
      })
      if (action === 'pan') {
        await page.locator('.reader-stage [data-page="9"]').evaluate(el =>
          el.scrollIntoView({ block: 'nearest', inline: 'center' }))
        await expect(page.locator('.reader-progress')).toHaveText('10 / 18')
        await expect.poll(async () => (await progress(page))?.viewport?.hint?.action).toBe('sheet_9')
      } else await page.locator('.resume-link a').click()
      await expect(image(page, 9)).toBeInViewport({ ratio: .95 })
      if (action === 'tap') await image(page, 9).click()
      if (action === 'pan') {
        await page.locator('.reader-stage').evaluate(el => el.scrollBy(17, 0))
        await expect.poll(async () => (await progress(page))?.viewport?.hint.x).toBeGreaterThan(.6)
      }
      const before = await center(page)
      await page.waitForFunction(() => Reflect.get(window, 'releasePictures')(), undefined, { timeout: 5000 })
      await expect(page.locator('.reader-stage .spinner')).toHaveCount(0)
      await expect(image(page, 9)).toBeInViewport({ ratio: .95 })
      if (action === 'pan') {
        await expect.poll(() => center(page)).toMatchObject({ page: '9', x: expect.closeTo(before!.x, 1) })
        await expect.poll(async () => (await progress(page))?.viewport?.hint.x).toBeCloseTo(before!.x, 1)
      }
      await expect(page.locator('.reader-progress')).toHaveText('10 / 18')
      await expect.poll(async () => (await progress(page))?.viewport?.hint?.action).toBe('sheet_9')
      expect(ledger).toEqual(['buy_scene'])
    })
  }

  for (const repair of [false, true]) {
    test(mode + ' spread keeps a distant selection during ' + (repair ? 'retry' : 'decode'), async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 })
      const { ledger } = await open(page, mode, [
        240, 240, 240, 240, 240, 240, 120, 120, 120, 480, 480, 480, 480, 480, 240, 240, 240, 240,
      ], repair ? { repairPage: 9 } : {})
      await committed(page, mode)
      await page.locator('.reader-counter').click()
      await page.locator('.reader-thumb').nth(9).click()
      await expect(image(page, 8)).toHaveJSProperty('naturalHeight', 120)
      if (repair) {
        const retry = page.locator('.reader-message button')
        await expect(retry).toBeInViewport()
        await committed(page, mode)
        await retry.click()
      }
      await expect(image(page, 9)).toHaveJSProperty('naturalHeight', 480)
      await expect(page.locator('.reader-progress')).toHaveText('10 / 18')
      await expect(image(page, 9)).toBeInViewport({ ratio: .95 })
      await expect.poll(async () => (await center(page))?.page).toBe('9')
      await expect.poll(async () => (await progress(page))?.viewport?.hint)
        .toMatchObject({ action: 'sheet_9', direction: mode, zoom: 1 })
      expect(ledger).toEqual(['buy_scene'])
    })
  }

  test(mode + ' spread lets a native wheel pan finish while nearby images load', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    const { ledger } = await open(page, mode, [
      240, 240, 240, 240, 240, 240, 120, 120, 120, 480, 480, 480, 480, 480, 240, 240, 240, 240,
    ])
    await committed(page, mode)
    await page.locator('.reader-thumb').nth(9).click()
    await expect(image(page, 8)).toHaveJSProperty('naturalHeight', 120)
    await expect.poll(async () => (await progress(page))?.viewport?.hint?.action).toBe('sheet_9')
    const target = await image(page, 11).evaluate(img => {
      const clip = img.closest('.reader-stage')!.getBoundingClientRect()
      const box = img.getBoundingClientRect()
      const x = clip.left + clip.width / 2
      return { x, y: clip.top + clip.height / 2, dx: Math.round(box.left + box.width / 2 - x) }
    })
    await page.mouse.move(target.x, target.y)
    await page.mouse.wheel(target.dx, 0)
    await expect.poll(() => center(page)).toMatchObject({ page: '11', x: expect.closeTo(.5, 1) })
    await expect(page.locator('.reader-progress')).toHaveText('12 / 18')
    await expect.poll(async () => (await progress(page))?.viewport?.hint?.action).toBe('sheet_11')
    expect(ledger).toEqual(['buy_scene'])
  })

  test(mode + ' spread keeps the fifth image and its reading record through rotation', async ({ page }) => {
    const wide = { width: 844, height: 390 }
    await page.setViewportSize(wide)
    const { ledger } = await open(page, mode, Array(6).fill(360))
    for (let n = 0; n < 12; n++) await page.locator('.scene-reader').press('=')
    for (let n = 0; n < 3; n++) await page.locator('[data-intent=next-page]').click()
    const check = async () => {
      await expect.poll(() => center(page)).toMatchObject({ page: '4', x: expect.closeTo(.5, 2) })
      await expect(page.locator('.reader-progress')).toHaveText('5 / 6')
      await expect.poll(async () => (await progress(page))?.viewport?.hint)
        .toMatchObject({ action: 'sheet_4', direction: mode, zoom: 4 })
    }
    await check()
    await page.setViewportSize({ width: 390, height: 844 })
    await check()
    await page.setViewportSize(wide)
    await check()
    expect(ledger).toEqual(['buy_scene'])
  })

  for (const rotation of [true, false]) {
    test(mode + (rotation ? ' tall spread stays painted after rotation' : ' spread zoom avoids the gutter'), async ({ page }) => {
      const wide = { width: 844, height: 390 }
      await page.setViewportSize(rotation ? { width: 390, height: 844 } : wide)
      const { ledger } = await open(page, mode, rotation ? [1800, 1800] : [480, 480])
      const reader = page.locator('.scene-reader')
      for (let n = 0; n < 12; n++) await reader.press('=')
      if (rotation) {
        await reader.press('Home')
        await reader.press('End')
        await committed(page, mode, 4)
        await page.setViewportSize(wide)
      }
      await expect.poll(async () => {
        const target = await center(page)
        return target?.page === '1' && target.x >= 0 && target.x <= 1 && target.y >= 0 && target.y <= 1
      }).toBe(true)
      await committed(page, mode, 4)
      await expect(page.locator('.reader-progress')).toHaveText('2 / 2')
      expect(ledger).toEqual(['buy_scene'])
    })
  }
}

async function panAndLeave(page: Page, exit: 'account' | 'reload' | 'away' | 'persisted' | 'covered') {
  const load = exit === 'reload' || exit === 'away' || exit === 'covered' ? page.waitForEvent('load') : undefined
  await image(page, 1).evaluate(async (img, exit) => {
    const stage = img.closest('.reader-stage')!
    const box = img.getBoundingClientRect(), clip = stage.getBoundingClientRect()
    if (exit === 'covered') {
      const cover = document.createElement('div')
      cover.style.cssText = 'position:fixed;inset:0;z-index:999999;background:black'
      document.body.appendChild(cover)
    }
    stage.scrollBy(0, box.top + box.height * .65 - clip.top - clip.height / 2)
    // Leave after paint, before the normal pan debounce.
    await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))
    if (exit === 'account') document.querySelector<HTMLElement>('.reader-balance')!.click()
    else if (exit === 'away') location.href = '/account'
    else if (exit === 'persisted') {
      window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true }))
      window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }))
    } else location.reload()
  }, exit)
  await load
}

for (const exit of ['account', 'reload', 'away', 'persisted', 'covered'] as const) {
  test('leaving during a pan preserves the last visible point via ' + exit, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    const { authorize, ledger } = await open(page, 'cascade', [320, 1800, 240])
    const before = await committed(page, 'cascade')
    await panAndLeave(page, exit)
    if (exit === 'account' || exit === 'away') {
      await expectAccountWithoutResume(page, scenePath())
      await page.goBack()
      await expect(page).toHaveURL(scenePath())
    }
    await expect(page.locator('[data-testid="confirm-scene"], .reader-stage').first()).toBeVisible()
    expect(ledger).toEqual(['buy_scene'])
    if (exit === 'account' || exit === 'persisted') await expect(page.locator('.reader-stage')).toBeVisible()
    else if (await page.getByTestId('confirm-scene').count()) await authorize(1)
    const y = exit === 'covered' ? before.viewport.hint.y : .65
    await expect.poll(() => center(page)).toMatchObject({ page: '1', y: expect.closeTo(y, 2) })
    await committed(page, 'cascade', 1, y)
  })
}

test('a tab leaving during a pan never overwrites a locked visit or overrides a later visit in another tab', async ({ page, context }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const { authorize } = await open(page, 'cascade', [320, 1800, 240])
  const before = await committed(page, 'cascade')
  const peer = await context.newPage()
  await peer.setViewportSize(page.viewportSize()!)
  await peer.goto('/account')
  await expectAccountWithoutResume(peer, scenePath())
  await page.bringToFront()
  const held = await holdVisit(peer)
  await panAndLeave(page, 'reload')
  await expect(page.getByTestId('confirm-scene')).toBeEnabled()
  expect(await progress(peer)).toEqual(before)
  await held.finish()
  await peer.bringToFront()
  await peer.goto(scenePath())
  await peer.getByTestId('confirm-scene').click()
  await expect.poll(() => center(peer)).toMatchObject({ page: '1', y: expect.closeTo(before.viewport.hint.y, 2) })
  await image(peer, 1).evaluate(img => {
    const stage = img.closest('.reader-stage')!
    const box = img.getBoundingClientRect(), clip = stage.getBoundingClientRect()
    stage.scrollBy(0, box.top + box.height * .45 - clip.top - clip.height / 2)
  })
  const after = await committed(peer, 'cascade', 1, .45)
  expect(after.viewport.token).not.toBe(before.viewport.token)
  await peer.close()
  await page.bringToFront()
  await page.reload()
  await authorize(2)
  await expect.poll(() => center(page)).toMatchObject({ page: '1', y: expect.closeTo(.45, 2) })
})

test('Back with a delayed history edit restores a fast pan', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const { ledger } = await open(page, 'cascade', [320, 1800, 240])
  const before = await committed(page, 'cascade')
  const held = await holdVisit(page)
  await panAndLeave(page, 'account')
  await expectAccountWithoutResume(page, scenePath())
  await held.queued()
  expect(await progress(page)).toEqual(before)
  await page.goBack()
  await expect(image(page, 1)).toBeInViewport()
  await expect.poll(() => center(page), { timeout: 2500 }).toMatchObject({ page: '1', y: expect.closeTo(.65, 2) })
  await held.finish()
  await committed(page, 'cascade', 1, .65)
  expect(ledger).toEqual(['buy_scene'])
})

test('reader tab return preserves a zoomed Scene History visit and its filter without changing normal progress', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const { ledger } = await open(page, 'single', [320, 360, 420, 680])
  const normal = await committed(page)
  const more = page.getByRole('button', { name: '更多', exact: true })
  const sheet = page.getByRole('dialog', { name: '更多' })
  await more.click()
  await sheet.getByRole('link', { name: '历史记录' }).click()
  const scenes = page.getByRole('button', { name: '场景历史记录' })
  await scenes.click()
  const filter = page.locator('.list-filter')
  await filter.fill('Scene one')
  const visit = page.locator('.saved-list .record a')
  await expect(visit).toHaveAttribute('href', scenePath())
  await visit.press('Enter')
  const reader = page.locator('.history-reader .scene-reader')
  await expect(reader.locator('.reader-progress')).toHaveText('1 / 4')
  await more.click()
  await sheet.getByLabel('阅读方向').selectOption('single')
  await page.keyboard.press('Escape')
  await reader.press('End')
  await expect(image(page, 3)).toBeInViewport()
  await reader.press('=')
  await reader.press('=')
  await page.locator('.reader-stage').evaluate(stage =>
    stage.scrollTo((stage.scrollWidth - stage.clientWidth) / 2, stage.scrollHeight * .6 - stage.clientHeight / 2))
  const point = { page: '3', y: expect.closeTo(.6, 2) }
  await expect.poll(() => center(page)).toMatchObject(point)
  await more.click()
  const settings = sheet.getByRole('link', { name: '设置', exact: true })
  await expect(sheet).toBeVisible()
  await expect(settings).toBeInViewport()
  await settings.click()
  await expect(page).toHaveURL('/settings')
  await expect(reader).toHaveCount(0)
  await page.locator('.site-nav').getByRole('link', { name: '创意工坊' }).click()
  await expect(page).toHaveURL(scenePath())
  await expect(reader.locator('.reader-progress')).toHaveText('4 / 4')
  await expect(reader.locator('.reader-actions-view')).toHaveClass(/single/)
  await expect(reader.locator('.reader-scale')).toHaveText('150%')
  await expect.poll(() => center(page)).toMatchObject(point)
  await reader.getByRole('button', { name: '历史记录', exact: true }).click()
  await expect(page).toHaveURL('/history')
  await expect(scenes).toHaveAttribute('aria-pressed', 'true')
  await expect(filter).toHaveValue('Scene one')
  await expect(visit).toBeFocused()
  expect(await progress(page)).toEqual(normal)
  expect(ledger).toEqual(['buy_scene'])
})
