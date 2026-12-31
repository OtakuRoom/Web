import {expect,test,type Page} from '@playwright/test'
import { CID } from 'multiformats/cid'
import { sha256 } from 'multiformats/hashes/sha2'

import { albumCid, albumPath, confirmScene, fixtureCid, fixtureModule, holdAccount, ordinaryScene, purchases, readerLanguage, scenePath, sourceName, startSlides } from './reader-actions'
import { swipeReader } from './reader-touch'
import { holdVisit } from './visit-lock'
import { fixtureAccountKey } from './personal-fixture'

async function historyFromReader(page: Page) {
  await page.locator('.reader-options').click()
  await page.getByRole('dialog').getByRole('link', { name: 'History', exact: true }).click()
  await expect(page).toHaveURL('/history')
}

async function setDirection(page: Page, choice: string) {
  await page.locator('.reader-options').click()
  const select = page.getByLabel('Reading direction')
  await select.selectOption(choice)
  await expect(select).toHaveValue(choice)
  await page.keyboard.press('Escape')
}

async function zoom(page: Page, times: number) {
  const compact = page.viewportSize()!.width <= 756
  if (compact) await page.locator('.reader-options').click()
  const control = page.getByRole('button',{name:times ? 'Zoom in' : 'Reset zoom'})
  for (let i=0; i<Math.max(times,1); i++) await control.click()
  if (compact) await page.keyboard.press('Escape')
}

test('page controls never spend and explicit scene changes unlock once', async ({page}) => {
  const fixture=fixtureModule.replaceAll('actionNum:1','actionNum:2')
    .replace("actions:[{id:'one',media:await image()}]", "actions:[{id:'one',media:await image()},{id:'two',media:await image()}]")
    .replace("if(new TextDecoder().decode(body.sceneEncryptionData??body.attachmentEncryptionData)==='two')throw Error('fake response lost');", '')
  await page.route('**/src/app/runtime.ts*', route=>route.fulfill({contentType:'text/javascript',body:fixture}))
  await page.addInitScript(()=>localStorage.setItem('otakuroom-language','en'))
  await page.goto(scenePath())
  await confirmScene(page,0)
  await expect(page.locator('.reader-stage img')).toBeVisible()
  const next=page.getByRole('button',{name:'Next image'})
  await next.click()
  await expect(page.locator('.reader-progress')).toHaveText('2 / 2')
  await expect(next).toBeDisabled()
  await expect(page.locator('.reader-stage img')).toHaveAttribute('alt','Page 2')
  await page.locator('.reader-stage img').evaluate((image:HTMLImageElement)=>image.decode())
  expect(await purchases(page)).toBe(1)
  await page.locator('.scene-reader').press('ArrowRight')
  await expect(page).toHaveURL(scenePath('two'))
  await ordinaryScene(page,1)
  await page.getByRole('button',{name:'Previous scene'}).press('Enter')
  await expect(page).toHaveURL(scenePath())
  await expect(page.locator('.reader-progress')).toHaveText('2 / 2')
  expect(await purchases(page)).toBe(2)
  await page.getByRole('button',{name:'Next scene'}).press('Enter')
  await expect(page).toHaveURL(scenePath('two'))
  await expect(page.locator('.reader-stage img')).toBeVisible()
  expect(await purchases(page)).toBe(2)
})

for (const delay of ['visible sample', 'history write'] as const) {
  test('returning to a visible page preserves it before the ' + delay, async ({ page }) => {
    const fixture = fixtureModule.replaceAll('actionNum:1', 'actionNum:2')
      .replace("actions:[{id:'one',media:await image()}]", "actions:[{id:'one',media:await image()},{id:'two',media:await image()}]")
      .replace("if(new TextDecoder().decode(body.sceneEncryptionData??body.attachmentEncryptionData)==='two')throw Error('fake response lost');", '')
    await page.route('**/*', route => {
      const url = new URL(route.request().url())
      if (url.origin === 'http://127.0.0.1:4179' || url.protocol === 'blob:') return route.continue()
      return route.abort()
    })
    await page.route('**/src/app/runtime.ts*', route => route.fulfill({ contentType: 'text/javascript', body: fixture }))
    await page.addInitScript(() => localStorage.setItem('otakuroom-language', 'en'))
    await page.goto(scenePath())
    await confirmScene(page, 0)
    const stage = page.locator('.reader-stage img')
    const stored = () => page.evaluate(() => {
      const row = JSON.parse(localStorage.getItem('otakuroom-last-read-v1:"test-user"') ?? 'null')
      return row?.viewport?.hint?.action ?? null
    })
    await expect(stage).toHaveAttribute('alt', 'Page 1')
    await expect.poll(stored).toBe('one')

    const lock = delay === 'history write' ? await holdVisit(page) : undefined
    if (delay === 'visible sample') {
      // Keep the app's queued callbacks pending, but let the browser actually
      // paint the new image using the original frame scheduler.
      await page.evaluate(() => {
        const request = window.requestAnimationFrame.bind(window)
        const cancel = window.cancelAnimationFrame.bind(window)
        const pending = new Map<number, FrameRequestCallback>()
        const released = new Map<number, number>()
        let holding = true, id = 1_000_000_000
        window.requestAnimationFrame = callback => {
          if (!holding) return request(callback)
          pending.set(++id, callback)
          return id
        }
        window.cancelAnimationFrame = ticket => {
          if (pending.delete(ticket)) return
          const actual = released.get(ticket)
          released.delete(ticket)
          cancel(actual ?? ticket)
        }
        Reflect.set(window, 'readerNavFrames', {
          paint: () => new Promise<void>(resolve => request(() => request(() => resolve()))),
          queued: () => pending.size,
          release() {
            holding = false
            for (const [key, callback] of pending) {
              released.set(key, request(time => { released.delete(key); callback(time) }))
            }
            pending.clear()
          },
        })
      })
    }
    const timeline: unknown[] = []
    let lockReleased = false
    let releaseAccount: (() => Promise<void>) | undefined
    try {
      const next = page.getByRole('button', { name: 'Next image' })
      await next.click()
      await expect(page.locator('.reader-progress')).toHaveText('2 / 2')
      await expect(next).toBeDisabled()
      await expect(stage).toHaveAttribute('alt', 'Page 2')
      await stage.evaluate((image: HTMLImageElement) => image.decode())
      if (lock) await lock.queued()
      else await page.evaluate(() => Reflect.get(window, 'readerNavFrames').paint())
      const geometry = await stage.evaluate((image: HTMLImageElement) => {
        const rect = image.getBoundingClientRect()
        const clip = image.closest('.reader-stage')!.getBoundingClientRect()
        const left = Math.max(rect.left, clip.left), right = Math.min(rect.right, clip.right)
        const top = Math.max(rect.top, clip.top), bottom = Math.min(rect.bottom, clip.bottom)
        return {
          visible: image.complete && image.naturalWidth > 0 &&
            right - left >= 1 && bottom - top >= 1 &&
            document.elementFromPoint((left + right) / 2, (top + bottom) / 2) === image,
          queuedFrame: Reflect.get(window, 'readerNavFrames')?.queued() ?? 0,
        }
      })
      expect(geometry.visible).toBe(true)
      if (!lock) expect(geometry.queuedFrame).toBeGreaterThan(0)
      expect(await stored()).toBe('one')
      const waiting = await page.evaluate(async key => (await navigator.locks.query()).pending?.some(item => item.name === key), fixtureAccountKey('otakuroom-history'))
      expect(waiting).toBe(!!lock)
      timeline.push({ before: 'scene change', ...geometry, lockQueued: waiting, diskAction: await stored() })
      releaseAccount = await holdAccount(page)
      await page.locator('.scene-reader').press('ArrowRight')
      await expect(page).toHaveURL(scenePath('two'))
      if (!lock) await page.evaluate(() => Reflect.get(window, 'readerNavFrames').release())
      await expect(page.locator('.loading-reader')).toBeVisible()
      await expect.poll(() => page.evaluate(async () => (await navigator.locks.query()).pending?.some(item => item.name === 'otakuroom-account-v1'))).toBe(true)
      expect(await purchases(page)).toBe(1)
      await page.getByRole('button', { name: 'Previous scene' }).press('Enter')
      await expect(page).toHaveURL(scenePath())
      await releaseAccount()
      releaseAccount = undefined
      await expect(page.locator('.reader-stage img')).toBeVisible()
      timeline.push({ before: 'restored progress', diskAction: await stored(),
        progress: await page.locator('.reader-progress').innerText(), purchases: await purchases(page) })
      await expect(page.locator('.reader-progress')).toHaveText('2 / 2')
      await expect(stage).toHaveAttribute('alt', 'Page 2')
      expect(await purchases(page)).toBe(1)
      if (lock) {
        await lock.finish()
        lockReleased = true
      }
      await expect.poll(stored).toBe('two')
      expect(await purchases(page)).toBe(1)
    } finally {
      if (releaseAccount) await releaseAccount()
      if (lock && !lockReleased) await lock.finish()
      if (!lock) await page.evaluate(() => Reflect.get(window, 'readerNavFrames')?.release())
      await test.info().attach('scene-return-timeline', { body: JSON.stringify(timeline), contentType: 'application/json' })
    }
  })
}

test('RTL page keys and an actual touch tap followed by a native or simulated swipe reach only a purchase prompt', async ({browser, browserName})=>{
  const context=await browser.newContext({hasTouch:true,viewport:{width:390,height:844}})
  try {
    const page=await context.newPage()
    const fixture=fixtureModule.replaceAll('actionNum:1','actionNum:2')
      .replace("layout:'stack',actions:[{id:'one',media:await image()}]", "layout:'tileRight',actions:[{id:'one',media:await image()},{id:'two',media:await image()}]")
      .replace("if(new TextDecoder().decode(body.sceneEncryptionData??body.attachmentEncryptionData)==='two')throw Error('fake response lost');", '')
    await page.route('**/src/app/runtime.ts*',route=>route.fulfill({contentType:'text/javascript',body:fixture}))
    await page.addInitScript(()=>localStorage.setItem('otakuroom-language','en'))
    await page.goto(scenePath())
    await page.getByRole('button',{name:'Read using coins'}).tap()
    const reader=page.locator('.scene-reader'),stage=page.locator('.reader-stage')
    await expect(stage.locator('img')).toHaveCount(2)
    await expect(page.getByRole('button',{name:'Previous image'})).toBeDisabled()
    await reader.focus();await page.keyboard.press('ArrowRight')
    await expect(page.locator('.reader-progress')).toHaveText('1 / 2')
    await page.keyboard.press('ArrowLeft')
    await expect(page.locator('.reader-progress')).toHaveText('2 / 2')
    await expect(page.getByRole('button',{name:'Next image'})).toBeDisabled()
    await expect(stage.locator('img').last()).toBeInViewport()
    await page.keyboard.press('ArrowLeft')
    await expect(page).toHaveURL(scenePath('two'))
    await ordinaryScene(page,1)
    await page.getByRole('button',{name:'Previous scene'}).press('Enter')
    await expect(page).toHaveURL(scenePath())
    await expect(page.locator('.reader-progress')).toHaveText('2 / 2')
    await expect(stage.locator('img').last()).toBeInViewport()
    const rect=(await stage.boundingBox())!,y=rect.y+rect.height/2,x=rect.x+rect.width/4
    await swipeReader(page, browserName, [{x,y}, {x:x+120,y}])
    await expect(page).toHaveURL(scenePath('two'))
    await expect(stage.locator('img')).toHaveCount(2)
    expect(await page.evaluate(()=>localStorage.getItem('test-purchases'))).toBe('2')
    await page.getByRole('button',{name:'Previous scene'}).click()
    await expect(page).toHaveURL(scenePath('one'))
    await expect(stage.locator('img')).toHaveCount(2)
    expect(await page.evaluate(()=>localStorage.getItem('test-purchases'))).toBe('2')
  }finally{await context.close()}
})

test('only fresh reading gestures consume coins; history, reload and unknown targets do not replay',async({page})=>{
  await page.route('**/src/app/runtime.ts*',route=>route.fulfill({contentType:'text/javascript',body:fixtureModule}))
  await page.addInitScript(()=>localStorage.setItem('otakuroom-language','en'))
  const count=()=>page.evaluate(()=>Number(localStorage.getItem('test-purchases')??0))
  const read=page.getByRole('button',{name:'Read using coins'})

  await page.goto(scenePath())
  await expect(read).toBeVisible()
  expect(await count()).toBe(0)
  await page.goto(albumPath)
  await expect(page.locator('.account-enter')).toHaveAttribute('title','test-user')
  await page.locator('a[href*="/scene/one"]').click()
  await ordinaryScene(page,0)
  await expect(page.locator('.reader-stage img')).toBeVisible()
  await expect(page.locator('.reader-stage img')).toHaveAttribute('alt','Page 1')
  await expect.poll(()=>page.evaluate(()=>Object.keys(localStorage).some(k=>k.startsWith('otakuroom-last-read-v1:')))).toBe(true)
  await page.locator('.reader-options').click()
  await expect(page.getByRole('dialog').getByRole('link',{name:/Account/})).toContainText('Last purchase 1 Coins')
  expect(await count()).toBe(1)
  // Use the page's native reload. Firefox's remote reload command can append
  // another entry, hiding the actual Back path between the album and scene.
  await Promise.all([page.waitForEvent('load'), page.evaluate(() => location.reload())])
  await expect(read).toBeVisible()
  expect(await count()).toBe(1)
  await page.goBack()
  await expect(page.locator('a[href*="/scene/one"]')).toBeVisible()
  await page.goForward()
  await expect(read).toBeVisible()
  expect(await count()).toBe(1)
  await page.goBack()
  await page.locator('a[href*="/scene/two"]').click()
  await expect(page.getByText('The previous purchase could not be confirmed. It will not be repeated automatically.')).toBeVisible()
  expect(await count()).toBe(2)
  await expect(read).toHaveCount(0)
  await page.getByRole('button',{name:'Check balance'}).click()
  await page.reload()
  await expect(page.getByText('The previous purchase could not be confirmed. It will not be repeated automatically.')).toBeVisible()
  expect(await count()).toBe(2)
  await page.evaluate(async({sourceAddress,sceneIpfsHash})=>{
    const {accountSession}=await import('/src/account/browser.ts' as string) as typeof import('../../src/account/browser')
    const before=accountSession.authorizer()
    await accountSession.signIn('z'.repeat(32))
    await before({kind:'attachment',sourceAddress,packet:btoa('attachment'),sceneIdentity:'one',sceneIpfsHash,edition:'first'}).then(()=>{throw Error('Old reader unexpectedly authorized')},()=>{})
  }, {sourceAddress:sourceName,sceneIpfsHash:fixtureCid('reader-one')})
  expect(await count()).toBe(2)
})


test('foreground expiry recovers the same wallet; a rejected purchase waits for a new gesture',async({page})=>{
  await page.route('**/src/app/runtime.ts*',route=>route.fulfill({contentType:'text/javascript',body:fixtureModule}))
  await page.addInitScript(()=>localStorage.setItem('otakuroom-language','en'))
  const count=(key:string)=>page.evaluate(key=>Number(localStorage.getItem(key)??0),key)
  await page.goto(scenePath())
  const read=page.getByRole('button',{name:'Read using coins'})
  await expect(read).toBeVisible()
  await page.evaluate(()=>{localStorage.setItem('test-expired','yes');localStorage.setItem('test-denied','yes')})
  await read.click()
  await expect(read).toBeVisible()
  await expect.poll(()=>count('test-existing-sign-ins')).toBe(1)
  expect(await count('test-creations')).toBe(1)
  expect(await count('test-logouts')).toBe(0)
  expect(await count('test-purchases')).toBe(0)
  await read.click()
  await expect(page.locator('.reader-stage img')).toBeVisible()
  expect(await count('test-purchases')).toBe(1)
})

async function expectMissingReader(page: Page) {
  const reader = page.locator('.scene-reader')
  await expect(reader).toContainText('The reader for this version is unavailable.')
  await expect(reader).toContainText('A new tab can’t restore access granted here.')
  await expect(reader).toContainText('Don’t refresh or close this tab or switch accounts.')
  await expect(reader.locator('.reader-access, .reader-message').getByRole('link')).toHaveCount(0)
}

test('missing pinned reader resources are not reloaded or repurchased by the old page',async({page})=>{
  const missing=fixtureModule.replace(
    "import {accountSession,installAccountAdapter}",
    "import {NativeAssetUnavailableError} from '/src/media/native-assets.ts';import {accountSession,installAccountAdapter}",
  ).replace(
    "return {layout:'stack',actions:[{id:'one',media:await image()}]}",
    "throw new NativeAssetUnavailableError()",
  )
  await page.route('**/src/app/runtime.ts*',route=>route.fulfill({contentType:'text/javascript',body:missing}))
  await page.addInitScript(()=>{
    localStorage.setItem('otakuroom-language','en')
    localStorage.setItem('test-page-loads',String(Number(localStorage.getItem('test-page-loads')??0)+1))
  })
  await page.goto(scenePath())
  await page.getByRole('button',{name:'Read using coins'}).click()
  await expectMissingReader(page)
  await expect(page.getByRole('button',{name:'Read using coins'})).toHaveCount(0)
  await expect(page.getByRole('button',{name:'Reload content'})).toHaveCount(0)
  const releaseAccount = await holdAccount(page)
  try {
    await page.getByRole('button',{name:'Next scene'}).press('Enter')
    await expect(page).toHaveURL(scenePath('two'))
    await expect(page.locator('.loading-reader')).toBeVisible()
    await expect.poll(() => page.evaluate(async () => (await navigator.locks.query()).pending?.some(item => item.name === 'otakuroom-account-v1'))).toBe(true)
    expect(await purchases(page)).toBe(1)
    await page.getByRole('button',{name:'Previous scene'}).press('Enter')
    await expect(page).toHaveURL(scenePath())
  } finally { await releaseAccount() }
  await expectMissingReader(page)
  await expect(page.getByRole('button',{name:'Read using coins'})).toHaveCount(0)
  await expect(page.getByRole('button',{name:'Reload content'})).toHaveCount(0)
  expect(await page.evaluate(()=>[localStorage.getItem('test-purchases'),localStorage.getItem('test-page-loads')])).toEqual(['1','1'])
})

test('missing lazy canvas after authorization stops the old reader instead of replaying purchase',async({page})=>{
  const canvas=fixtureModule.replace(
    "return {layout:'stack',actions:[{id:'one',media:await image()}]}",
    "return {layout:'stack',actions:[{id:'one',canvas:{config:{},textures:[]}}]}",
  )
  await page.route('**/src/app/runtime.ts*',route=>route.fulfill({contentType:'text/javascript',body:canvas}))
  await page.route('**/src/reader/CanvasLayer.vue*',route=>route.abort())
  await page.addInitScript(()=>{
    localStorage.setItem('otakuroom-language','en')
    localStorage.setItem('test-page-loads',String(Number(localStorage.getItem('test-page-loads')??0)+1))
  })
  await page.goto(scenePath())
  await page.getByRole('button',{name:'Read using coins'}).click()
  await expectMissingReader(page)
  await expect(page.getByRole('button',{name:'Read using coins'})).toHaveCount(0)
  expect(await page.evaluate(()=>[localStorage.getItem('test-purchases'),localStorage.getItem('test-page-loads')])).toEqual(['1','1'])
})


for(const outcome of ['success','partial','denied','unknown']){
  test(`slideshow warns before automatically opening a paid scene; ${outcome} is not replayed`,async({page})=>{
    const fixture=fixtureModule
      .replaceAll('actionNum:1','actionNum:2')
      .replace('const image=async',outcome==='partial'
        ? "scenes.push({...scenes[1],identity:'three',ipfsHash:'"+fixtureCid('reader-three')+"'});const image=async" : 'const image=async')
      .replace("coinInfo:{coin:7}","coinInfo:{coin:Number(localStorage.getItem('test-wallet')??9)}")
      .replace("if(new TextDecoder().decode(body.sceneEncryptionData??body.attachmentEncryptionData)==='two')throw Error('fake response lost');",
        `const second=new TextDecoder().decode(body.sceneEncryptionData??body.attachmentEncryptionData)==='two';
         if(second && '${outcome}'==='denied')return response({buyResourceResponse:{errorNotEnoughCoin:true}});
         const balance=Number(localStorage.getItem('test-wallet')??9)-1;localStorage.setItem('test-wallet',String(balance));
         if(second && '${outcome}'==='unknown')throw Error('fake response lost');`)
      .replace("coinInfo:{coin:8},costCoin:1","coinInfo:{coin:balance},costCoin:1")
      .replace("actions:[{id:'one',media:await image()}]",`actions:[scene.identity==='two' && '${outcome}'==='partial' && intent!=='reload'
        ? {id:'one',problem:'read'} : {id:'one',media:await image()},{id:'two',media:await image()}]`)
    await page.route('**/src/app/runtime.ts*',route=>route.fulfill({contentType:'text/javascript',body:fixture}))
    await page.addInitScript(()=>localStorage.setItem('otakuroom-language','en'))
    await page.goto(scenePath())
    await page.getByRole('button',{name:'Read using coins'}).click()
    await expect(page.locator('.reader-stage img')).toBeVisible()
    const warning=page.getByText(/Each scene is charged separately/)
    await expect(warning).toHaveCount(0)
    await page.clock.install()
    if(outcome==='success')await page.getByRole('button',{name:/Full screen/i}).click()
    await startSlides(page,outcome==='partial'?2:1)
    await expect(page.locator('.reader-end [aria-pressed]')).toHaveAttribute('aria-pressed','true')
    if(outcome==='success'){
      await page.clock.runFor(3000)
      await expect(page.locator('.scene-reader')).toHaveClass(/tools-hidden/)
      await page.clock.runFor(1000)
    }else{
      await page.clock.runFor(4000)
    }
    await expect(page.locator('.reader-progress')).toHaveText('2 / 2')
    expect(await purchases(page)).toBe(1)
    await expect(page.locator('.reader-stage img')).toHaveAttribute('alt','Page 2')
    await page.clock.runFor(4400)
    await expect(page).toHaveURL(scenePath('two'))
    if(outcome==='success'){
      await expect(page.locator('.reader-stage img')).toBeVisible()
      await expect(page.locator('.reader-end [aria-pressed]')).toHaveAttribute('aria-pressed','true')
      await page.clock.runFor(4400)
      await expect(page.locator('.reader-progress')).toHaveText('2 / 2')
      await expect(page.locator('.reader-end [aria-pressed=true]')).toHaveCount(0)
    }else if(outcome==='partial'){
      const play=page.getByRole('button',{name:'Slideshow'})
      await expect(play).toHaveAttribute('aria-pressed','false')
      await expect(warning).toHaveCount(0)
      await page.getByRole('button',{name:'Reload content'}).click()
      await expect(page.locator('.reader-stage img')).toBeVisible()
      await page.clock.runFor(9000)
      await expect(page).toHaveURL(scenePath('two'))
      await expect(page.locator('.reader-progress')).toHaveText('1 / 2')
      await expect(play).toHaveAttribute('aria-pressed','false')
    }else{
      await expect(page.getByText(outcome==='denied'?'Not enough coins.':'The previous purchase could not be confirmed. It will not be repeated automatically.',{exact:true})).toBeVisible()
      if (outcome==='denied') {
        await expect(page.getByRole('button',{name:/Check balance/})).toBeVisible()
        await expect(page.getByRole('button',{name:'Back to album'})).toBeVisible()
      }
    }
    await page.clock.runFor(12000)
    expect(await page.evaluate(()=>[localStorage.getItem('test-purchases'),localStorage.getItem('test-wallet')])).toEqual(['2',outcome==='denied'?'8':'7'])
    if(outcome==='unknown'){
      await expect(page.getByRole('button',{name:'Read using coins'})).toHaveCount(0)
      await page.getByRole('button',{name:'Check balance'}).click()
      expect(await page.evaluate(()=>localStorage.getItem('test-purchases'))).toBe('2')
    }
  })
}

test('short landscape fullscreen keeps reader controls and the slideshow warning reachable', async ({ page, browserName }) => {
  const twoActions = fixtureModule.replaceAll('actionNum:1', 'actionNum:2')
    .replace("layout:'stack',actions:[{id:'one',media:await image()}]", "layout:'tileLeft',actions:[{id:'one',media:await image()},{id:'two',media:await image()}]")
  await page.route('**/src/app/runtime.ts*', route => route.fulfill({ contentType:'text/javascript', body:twoActions }))
  await page.addInitScript(() => localStorage.setItem('otakuroom-language', 'en'))
  await page.goto(scenePath())
  await page.getByRole('button', { name:'Read using coins' }).click()
  await expect(page.locator('.reader-stage img').first()).toBeVisible()
  await page.clock.install()
  const reader = page.locator('.scene-reader')
  const warning = page.getByText(/Each scene is charged separately/)
  const cdp = browserName === 'chromium' ? await page.context().newCDPSession(page) : undefined
  const windowId = (await cdp?.send('Browser.getWindowForTarget'))?.windowId
  async function expectWindowRestored() {
    await expect.poll(() => page.evaluate(() => document.fullscreenElement)).toBeNull()
    // Chromium headless shell cannot resize an OS-fullscreen window.
    if (cdp) await expect.poll(async () => (await cdp.send('Browser.getWindowBounds', { windowId: windowId! })).bounds.windowState).toBe('normal')
  }
  // Firefox switches to the host screen size in native fullscreen. Run the
  // same controls there and in the reader's in-page fallback at both sizes.
  const modes = browserName === 'firefox' ? ['native', 'in-page'] : ['native']
  for (const mode of modes) for (const width of [568, 667]) {
    await expectWindowRestored()
    await page.setViewportSize({ width, height:320 })
    if (mode === 'in-page') {
      await reader.evaluate(element => Object.defineProperty(element, 'requestFullscreen', { value: undefined, configurable: true }))
    }
    await page.getByRole('button', { name:'Full Screen' }).click()
    await expect(reader).toHaveClass(/\bfull\b/)
    const nativeFullscreen = () => reader.evaluate(element => document.fullscreenElement === element)
    await expect.poll(nativeFullscreen).toBe(mode === 'native')
    await reader.focus()
    await page.keyboard.press('Tab')
    const back = reader.getByRole('button', {name:'Back to album'})
    await expect(back).toBeFocused()
    await page.clock.runFor(2800)
    await expect(back).toBeFocused()
    await expect(back).toBeVisible()
    await expect(reader.getByRole('button', {name:'Next scene'})).toBeVisible()
    // Escape can be consumed by the browser to exit fullscreen before the
    // dialog sees it. Close the options explicitly and stay in fullscreen.
    await page.locator('.reader-options').click()
    const options = page.getByRole('dialog', { name: 'More' })
    const direction = options.getByLabel('Reading direction')
    await direction.selectOption('left')
    await expect(direction).toHaveValue('left')
    await options.getByRole('button', { name: 'Close' }).click()
    await expect(options).toHaveCount(0)
    await expect.poll(nativeFullscreen).toBe(mode === 'native')
    await page.getByRole('button', { name:'Slideshow',exact:true }).click()
    const sheet = page.getByRole('dialog',{name:'Slideshow'})
    await expect(sheet.getByRole('checkbox')).not.toBeChecked()
    await sheet.getByRole('checkbox').check()
    await warning.scrollIntoViewIfNeeded()
    await expect(warning).toBeInViewport({ratio:1})
    await sheet.getByRole('button',{name:'Start slideshow'}).scrollIntoViewIfNeeded()
    await expect(sheet.getByRole('button',{name:'Start slideshow'})).toBeInViewport({ratio:1})
    await expect(warning).toBeInViewport({ratio:1})
    await page.clock.runFor(3000)
    await expect(warning).toBeVisible()
    await sheet.getByRole('button',{name:'Start slideshow'}).click()
    const geometry = await reader.evaluate(element => {
      const top = element.querySelector('.reader-toolbar')!.getBoundingClientRect()
      const bottom = element.querySelector('.reader-controls')!.getBoundingClientRect()
      const stage = element.querySelector('.reader-stage')!.getBoundingClientRect()
      return {
        width: window.innerWidth, height: window.innerHeight,
        fits: top.top >= 0 && bottom.bottom <= window.innerHeight && stage.height > 0,
      }
    })
    const viewport = browserName === 'firefox' && mode === 'native'
      ? await page.evaluate(() => ({ width: screen.width, height: screen.height }))
      : { width, height: 320 }
    expect(geometry).toEqual({ ...viewport, fits: true })
    await page.clock.runFor(3000)
    await expect(reader).toHaveClass(/tools-hidden/)
    await reader.press('Tab')
    await expect(page.locator('.reader-controls')).toBeVisible()
    await page.getByRole('button', { name:'Stop slideshow' }).click()
    await expect(warning).toHaveCount(0)
    await reader.focus()
    await page.keyboard.press('Escape')
    await expect(reader).not.toHaveClass(/\bfull\b/)
    await expectWindowRestored()
    expect(await page.evaluate(() => localStorage.getItem('test-purchases'))).toBe('1')
  }
  await cdp?.detach()
})

const groupedFixture = fixtureModule
  .replace("const source={", "const otherName='k51qzi5uqu5diawzktwy3wpi6urg11uya4ykceva88yde9j44fzcalo4nspjga';const source={")
  .replace("export const previewSourceNames=()=>[name],loadSourceNames=async()=>[name],", `export const previewSourceNames=(group='all')=>{
    const official=localStorage.getItem('test-source-revoked')==='yes'?[]:[name]
    return group==='official'?official:group==='great'?[otherName]:[...official,otherName]
  },loadSourceNames=async()=>previewSourceNames(),`)
  .replace("isProductionReading=()=>false", "isProductionReading=()=>true")
  .replace('currentPolicy={__v_isRef:true,value:undefined}', 'currentPolicy={__v_isRef:true,value:{official:[name],great:[otherName],blockedAdd:[],blockedViewAndAdd:[],regionAccessPolicies:[]}}')
  .replace("export const loadSourceSummary=async()=>source,loadSource=async()=>({source,albums:[album]}),", `const featured={...source,sourceName:otherName,name:'Featured test source'}
    export const loadSourceSummary=async address=>address===otherName?featured:source,
      loadSource=async address=>address===otherName?{source:featured,albums:[{...album,identity:'featured',ipfsHash:'${fixtureCid('featured')}',sourceName:otherName,name:'Featured test album'}]}:{source,albums:[album]},`)

test('home limits itself to official sources and subscriptions while search includes featured sources',async({page})=>{
  await page.route('**/src/app/runtime.ts*',route=>route.fulfill({contentType:'text/javascript',body:groupedFixture}))
  await page.addInitScript(()=>localStorage.setItem('otakuroom-language','en'))
  await page.goto('/')
  const cards=page.locator('.source-grid .source-name')
  await expect(cards).toHaveText(['Test source'])
  await expect(page.locator('.album-tile')).toHaveCount(0)
  await expect(page.getByText('Official sources')).toHaveCount(0)
  await page.getByRole('link',{name:'Explore',exact:true}).click()
  await expect(page.locator('.source-list strong')).toHaveText(['Featured test source'])
  await expect(page.locator('.source-list .album-tile')).toHaveCount(0)
  await page.getByRole('link',{name:'Global Search',exact:true}).click()
  const albums=page.locator('.album-grid .card-meta strong')
  await expect(albums).toHaveText(['Test album','Featured test album'])
  await expect(page.locator('.source-list,.source-grid')).toHaveCount(0)
  for (const [name,title] of [['Featured test source','Featured test album'],['Test source','Test album']]) {
    await page.getByRole('button',{name:'Advanced Search'}).click()
    const dialog=page.getByRole('dialog')
    await dialog.getByRole('button',{name:'Reset'}).click()
    await dialog.getByRole('checkbox',{name,exact:true}).check()
    await dialog.getByRole('button',{name:'Apply'}).click()
    await expect(albums).toHaveText([title])
  }
})

test('catalog retry preserves the current filter and does not confuse failure with an empty result', async ({page}) => {
  const fixture = groupedFixture.replace('loadSource=async address=>address===otherName?',
    "loadSource=async address=>address===otherName && localStorage.getItem('test-catalog-fail')==='yes'?Promise.reject(Error('Fixture source unavailable')):address===otherName?")
  await page.route('**/src/app/runtime.ts*',route=>route.fulfill({contentType:'text/javascript',body:fixture}))
  await page.addInitScript(()=>{localStorage.setItem('otakuroom-language','en');localStorage.setItem('test-catalog-fail','yes')})
  await page.goto('/search')
  const filter = page.getByRole('searchbox',{name:'Search albums'})
  const missing = page.getByText('Some sources could not be loaded.')
  const empty = page.getByText('No matching results.')
  await expect(missing).toBeVisible()
  await filter.fill('zzzzzz')
  await expect(empty).toHaveCount(0)
  await page.evaluate(()=>localStorage.removeItem('test-catalog-fail'))
  await page.getByRole('button',{name:'Retry',exact:true}).click()
  await expect(filter).toHaveValue('zzzzzz')
  await expect(missing).toHaveCount(0)
  await expect(empty).toBeVisible()
  await filter.fill('')
  await expect(page.locator('.album-grid .gallery-card')).toHaveCount(2)
})

test('compact scene actions retain precise favorites, App links and unobstructed thumbnail retries', async ({page}) => {
  const fixture = groupedFixture.replace('loadSceneThumbnail=image', "loadSceneThumbnail=async()=>{throw Error('offline')}")
    .replace('coinInfo:{coin:9}', 'coinInfo:{coin:101}').replace('coinInfo:{coin:8}', 'coinInfo:{coin:100}')
    .replace("layout:'stack',actions:[{id:'one',media:await image()}]", "layout:'tileLeft',actions:[{id:'one',media:await image()},{id:'two',media:await image()}]")
  await page.route('**/src/app/runtime.ts*',route=>route.fulfill({contentType:'text/javascript',body:fixture}))
  await page.addInitScript(()=>localStorage.setItem('otakuroom-language','en'))
  const scene=scenePath()
  const count=()=>page.evaluate(()=>Number(localStorage.getItem('test-purchases')??0))
  const save=page.getByRole('button',{name:'Add to watchlist'})
  const remove=page.getByRole('button',{name:'Remove from watchlist'})
  const app=page.getByRole('link',{name:'Open in OtakuRoom'})
  await page.setViewportSize({width:320,height:800})
  await page.goto(scene)
  const options=page.locator('.reader-options')
  await options.click()
  await expect(save).toBeVisible()
  await expect(app).toHaveAttribute('href','https://go.otakuroom.net/album/view/'+albumCid+'?scene=one')
  await save.click()
  await expect(remove).toHaveAttribute('aria-pressed','true')
  expect(await page.evaluate(key=>JSON.parse(localStorage.getItem(key)!),fixtureAccountKey('otakuroom-favorites'))).toEqual([{path:scene,title:'Test album · Scene one'}])
  expect(await count()).toBe(0)
  await page.keyboard.press('Escape')
  await confirmScene(page,0)
  await expect(page.locator('.reader-stage img').first()).toBeVisible()
  await options.click()
  await expect(app).toHaveAttribute('href','https://go.otakuroom.net/album/view/'+albumCid+'?scene=one')
  await expect(remove).toBeVisible()
  await page.keyboard.press('Escape')
  for (const locale of ['en','ja']) {
    await readerLanguage(page,locale)
    for (const width of [320,390]) {
      await page.setViewportSize({width,height:800})
      await page.evaluate(()=>window.scrollTo(0,0))
      const geometry=await page.locator('.scene-reader').evaluate(root=>{
        const bounds=(selector:string)=>root.querySelector(selector)!.getBoundingClientRect()
        const title=root.querySelector('.reader-title h1')!
        const progress=root.querySelector('.reader-title p')!
        const position=root.querySelector('.reader-title .scene-position')!
        const tools=[...root.querySelectorAll('.reader-controls button:not(:disabled),.reader-controls input,.reader-controls select')]
        return {
          stageY:bounds('.reader-stage').top, stageHeight:bounds('.reader-stage').height,
          footerVisible:bounds('.reader-controls').bottom<=innerHeight+1,
          titleVisible:title.scrollWidth<=title.clientWidth+1 && title.clientWidth>=(innerWidth<355?96:120),
          progressSingleLine:progress.getBoundingClientRect().height<=parseFloat(getComputedStyle(progress).fontSize)*1.6 &&
            position.getBoundingClientRect().right<=progress.getBoundingClientRect().right+1 && position.textContent?.includes('1 / 2'),
          toolsReachable:tools.every(tool=>{
            const rect=tool.getBoundingClientRect()
            return !tool.getClientRects().length || tool.contains(document.elementFromPoint(rect.x+rect.width/2,rect.y+rect.height/2))
          })
        }
      })
      expect(geometry.stageY).toBeLessThan(240)
      expect(geometry.stageHeight).toBeGreaterThan(200)
      expect(geometry).toMatchObject({footerVisible:true,titleVisible:true,progressSingleLine:true,toolsReachable:true})
    }
  }
  await readerLanguage(page,'en')
  await options.click()
  await remove.click()
  await expect(save).toHaveAttribute('aria-pressed','false')
  expect(await page.evaluate(key=>JSON.parse(localStorage.getItem(key)!),fixtureAccountKey('otakuroom-favorites'))).toEqual([])
  await save.press('Enter')
  await expect(remove).toHaveAttribute('aria-pressed','true')
  await page.keyboard.press('Escape')
  await historyFromReader(page)
  await page.getByRole('link',{name:'Watchlist',exact:true}).click()
  await page.getByRole('link',{name:'Test album · Scene one'}).click()
  await expect(page).toHaveURL(scene)
  await expect(page.locator('.reader-stage img').first()).toBeInViewport()
  await expect(page.getByTestId('confirm-scene')).toHaveCount(0)
  expect(await count()).toBe(1)
  await page.goto(albumPath)
  const artwork=page.locator('.scene-grid .card-artwork').first()
  await expect(artwork.getByRole('button',{name:/Retry/})).toBeVisible()
  for (const width of [320,390]) {
    await page.setViewportSize({width,height:800})
    const geometry=await artwork.evaluate(element=>{
      const label=element.querySelector(':scope > span')!.getBoundingClientRect()
      const retry=element.querySelector('button')!.getBoundingClientRect()
      const card=element.getBoundingClientRect()
      return {separated:label.bottom<=retry.top || getComputedStyle(element.querySelector(':scope > span')!).clipPath !== 'none',
        usable:retry.height>=44&&retry.top>=card.top&&retry.bottom<=card.bottom &&
          element.querySelector('button')!.contains(document.elementFromPoint(retry.x+retry.width/2,retry.y+retry.height/2))}
    })
    expect(geometry).toEqual({separated:true,usable:true})
  }
})

test('continue reading saves only a successful scene for its account and reopens an existing grant without another debit',async({page})=>{
  await page.route('**/src/app/runtime.ts*',route=>route.fulfill({contentType:'text/javascript',body:groupedFixture}))
  await page.addInitScript(()=>localStorage.setItem('otakuroom-language','en'))
  const count=()=>page.evaluate(()=>Number(localStorage.getItem('test-purchases')??0))
  const continuation=page.getByRole('heading',{name:'Continue reading'})
  const read=page.getByRole('button',{name:'Read using coins'})

  await page.goto(scenePath())
  await expect(read).toBeVisible()
  await historyFromReader(page)
  await expect(continuation).toHaveCount(0)
  expect(await count()).toBe(0)
  await page.goto(scenePath())
  await expect(read).toBeVisible()
  await page.evaluate(()=>localStorage.setItem('test-denied','yes'))
  await read.click()
  await expect(page.getByText('Purchase declined.',{exact:false})).toBeVisible()
  await historyFromReader(page)
  await expect(continuation).toHaveCount(0)
  expect(await count()).toBe(0)

  await page.goto(scenePath())
  await read.click()
  await expect(page.locator('.reader-stage img')).toBeVisible()
  expect(await count()).toBe(1)
  await historyFromReader(page)
  await expect(continuation).toBeVisible()
  await page.getByRole('link',{name:'Test album · Scene one',exact:true}).click()
  await expect(page.locator('.reader-stage img').first()).toBeInViewport()
  await expect(page.getByTestId('confirm-scene')).toHaveCount(0)
  expect(await count()).toBe(1)

  await page.goto(scenePath('two'))
  await read.click()
  await expect(page.getByText('The previous purchase could not be confirmed. It will not be repeated automatically.')).toBeVisible()
  await historyFromReader(page)
  await expect(page.getByRole('link',{name:'Test album · Scene one',exact:true})).toBeVisible()
  await expect(page.getByRole('link',{name:'Test album · Scene two',exact:true})).toHaveCount(0)
  expect(await count()).toBe(2)

  await page.evaluate(async()=>{
    const {accountSession}=await import('/src/account/browser.ts' as string) as typeof import('../../src/account/browser')
    await accountSession.signIn('z'.repeat(32))
  })
  await expect(continuation).toHaveCount(0)
  await page.evaluate(async()=>{
    const {accountSession}=await import('/src/account/browser.ts' as string) as typeof import('../../src/account/browser')
    await accountSession.signIn('x'.repeat(32))
  })
  await expect(continuation).toBeVisible()

  await page.evaluate(()=>localStorage.setItem('test-source-revoked','yes'))
  await page.reload()
  await expect(page.getByRole('group',{name:'History'})).toBeVisible()
  await expect(continuation).toHaveCount(0)
  await page.evaluate(()=>localStorage.removeItem('test-source-revoked'))
  await page.reload()
  await expect(continuation).toBeVisible()
  await page.getByRole('button',{name:'Clear history',exact:true}).click()
  await page.getByRole('dialog').getByRole('button',{name:'Clear all'}).click()
  await expect(continuation).toHaveCount(0)
  expect(await count()).toBe(2)
})


for(const outcome of ['failed','cancelled']){
  test(`a ${outcome} scene decode cannot create a reading position`,async({page})=>{
    const fixture=groupedFixture.replace(
      "return {layout:'stack',actions:[{id:'one',media:await image()}]}",
      outcome==='failed' ? "throw Error('synthetic decode failure')" :
        "await new Promise(resolve=>{window.addEventListener('fixture-decode',resolve,{once:true});window.fixtureDecodeStarted=true});const media=await image();window.fixtureDecodeFinished=true;return {layout:'stack',actions:[{id:'one',media}]}",
    )
    await page.route('**/src/app/runtime.ts*',route=>route.fulfill({contentType:'text/javascript',body:fixture}))
    await page.addInitScript(()=>localStorage.setItem('otakuroom-language','en'))
    await page.goto(scenePath())
    await page.getByRole('button',{name:'Read using coins'}).click()
    if(outcome==='failed'){
      await expect(page.getByRole('button',{name:'Reload content'})).toBeVisible()
    }else{
      await page.waitForFunction(()=>Reflect.get(window,'fixtureDecodeStarted')===true)
    }
    await historyFromReader(page)
    if(outcome==='cancelled'){
      await page.evaluate(()=>window.dispatchEvent(new Event('fixture-decode')))
      await page.waitForFunction(()=>Reflect.get(window,'fixtureDecodeFinished')===true)
    }
    expect(await page.evaluate(()=>localStorage.getItem('test-purchases'))).toBe('1')
    await expect(page.getByRole('heading',{name:'Continue reading'})).toHaveCount(0)
    expect(await page.evaluate(()=>Object.keys(localStorage).filter(key=>key.startsWith('otakuroom-last-read-v1:')).length)).toBe(0)
  })
}

test('clear active album filters without opening advanced and explain an inconsistent scene range',async({page})=>{
  await page.route('**/src/app/runtime.ts*',route=>route.fulfill({contentType:'text/javascript',body:fixtureModule}))
  await page.addInitScript(()=>localStorage.setItem('otakuroom-language','en'))
  await page.goto('/search')
  await expect(page.getByRole('link',{name:/Test album/})).toBeVisible()
  const search=page.locator('.catalog-search input')
  const clear=page.getByRole('button',{name:'Clear filters'})
  await search.fill('zzzzzzzzzzzz')
  await expect(page.getByText('No matching results.')).toBeVisible()
  await expect(page.getByRole('button',{name:'Advanced Search'})).toHaveAttribute('aria-expanded','false')
  await expect(clear).toBeVisible()
  await clear.click()
  await expect(page.getByRole('link',{name:/Test album/})).toBeVisible()
  await page.getByRole('button',{name:'Advanced Search',exact:true}).click()
  const minimum=page.getByRole('spinbutton',{name:'Minimum scenes'})
  const maximum=page.getByRole('spinbutton',{name:'Maximum scenes'})
  await minimum.fill('10')
  await maximum.fill('2')
  await expect(page.getByRole('alert')).toHaveText('Check the scene count range.')
  await expect(minimum).toHaveAttribute('aria-invalid','true')
  await expect(maximum).toHaveAttribute('aria-invalid','true')
  await expect(page.getByRole('button',{name:'Apply',exact:true})).toBeDisabled()
  await expect(minimum).toHaveAccessibleDescription('Check the scene count range.')
  await expect(maximum).toHaveAccessibleDescription('Check the scene count range.')
  await page.getByRole('dialog').getByRole('button',{name:'Reset'}).click()
  await expect(page.getByRole('alert')).toHaveCount(0)
  await page.getByRole('button',{name:'Apply',exact:true}).click()
  await expect(page.getByRole('link',{name:/Test album/})).toBeVisible()
})

test('return from reading to the same album scene filters without carrying them to another album',async({page})=>{
  const fixture=fixtureModule.replace('albums:[album]','albums:[album,{...album,identity:"other",ipfsHash:"'+fixtureCid('second-album')+'",name:"Second album"}]')
    .replace("ipfsHash:'"+fixtureCid('reader-two')+"',version:1,kind:0", "ipfsHash:'"+fixtureCid('reader-two')+"',version:1,kind:2")
    .replace('loadAlbum=async()=>({source,album,scenes})','loadAlbum=async(cid)=>({source,album:cid==="'+fixtureCid('second-album')+'"?{...album,identity:"other",ipfsHash:"'+fixtureCid('second-album')+'",name:"Second album"}:album,scenes})')
  await page.route('**/src/app/runtime.ts*',route=>route.fulfill({contentType:'text/javascript',body:fixture}))
  await page.addInitScript(()=>localStorage.setItem('otakuroom-language','en'))
  await page.goto(albumPath)
  await page.getByRole('button',{name:'Image',exact:true}).click()
  const query=page.locator('.list-filter[type=search]')
  await query.fill('Scene one')
  await expect(page.locator('.scene-grid li')).toHaveCount(1)
  await expect(page.locator('.account-enter')).toHaveAttribute('title','test-user')
  await page.getByRole('link',{name:/Scene one/}).click()
  await ordinaryScene(page,0)
  await expect(page.locator('.reader-stage img')).toBeVisible()
  await page.getByRole('button',{name:'Back to album'}).click()
  await expect(query).toHaveValue('Scene one')
  await expect(page.getByRole('button',{name:'Image',exact:true})).toHaveAttribute('aria-pressed','true')
  await expect(page.locator('.scene-grid li')).toHaveCount(1)
  await page.locator('.breadcrumbs').getByRole('link',{name:'Test source'}).click()
  await page.getByRole('link',{name:/Second album/}).click()
  await expect(query).toHaveValue('')
  await expect(page.getByRole('button',{name:'All',exact:true})).toHaveAttribute('aria-pressed','true')
  await expect(page.locator('.scene-grid li')).toHaveCount(2)
})

test('global search presents fast sources while preserving catalog order and ignoring a late old search',async({page})=>{
  const sources = [
    'k51qzi5uqu5dij1qf2jk33702v1xrudb9dd6mwe08dnmhghqe08au1ixy4dbjd',
    'k51qzi5uqu5dgrxtmc7jbgf1z478idtyjq2eqvskbvxnkoj926mm97j730itam',
    'k51qzi5uqu5dm1lpt143ibinkep0y032m9kpfg8r2y42i2n0fvifzm9oxjibfn',
  ]
  const ids = Object.fromEntries(['old','new'].map(generation=>[generation,
    ['slow','alpha','beta'].map(title=>fixtureCid(title+generation))]))
  const fixture=fixtureModule
    .replace('previewSourceNames=()=>[name],loadSourceNames=async()=>[name]', 'previewSourceNames=()=>'+JSON.stringify(sources)+',loadSourceNames=async()=>previewSourceNames()')
    .replace('loadSource=async()=>({source,albums:[album]})', `loadSource=async(address)=>{
      const [slow,fast,fail]=previewSourceNames()
      const generation=localStorage.getItem("fixture-generation")??"old"
      if(address===slow) await new Promise(resolve=>{window.fixtureRelease??={};window.fixtureRelease[generation]=resolve})
      if(address===fail) throw Error("Synthetic source failure")
      const names=address===fast?["Alpha "+generation,"Beta "+generation]:["Slow "+generation]
      const ids=${JSON.stringify(ids)}
      return {source:{...source,sourceName:address,name:address},albums:names.map((name,i)=>({...album,identity:address+generation+i,ipfsHash:ids[generation][address===fast?i+1:0],sourceName:address,name}))}
    }`)
  await page.route('**/src/app/runtime.ts*',route=>route.fulfill({contentType:'text/javascript',body:fixture}))
  await page.addInitScript(()=>localStorage.setItem('otakuroom-language','en'))
  await page.goto('/search')
  const cards=page.locator('.album-grid .card-meta strong')
  const query=page.locator('.catalog-search input')
  await expect(cards).toHaveText(['Alpha old','Beta old'])
  await expect(page.locator('.loading-panel')).toBeVisible()
  await query.fill('Beta old')
  await expect(cards.first()).toHaveText('Beta old')
  await expect(query).toBeFocused()
  await page.getByRole('link',{name:'Workshop',exact:true}).first().click()
  // The workshop module loads lazily. Clicking Search while it is pending
  // cancels the navigation and leaves the original search mounted.
  await expect(page).toHaveURL('/')
  await expect(query).toHaveCount(0)
  await page.evaluate(()=>localStorage.setItem('fixture-generation','new'))
  await page.getByRole('link',{name:'Global Search',exact:true}).click()
  await query.fill('')
  await expect(cards).toHaveText(['Alpha new','Beta new'])
  const release=(which:string)=>page.evaluate(which=>{
    (window as unknown as {fixtureRelease:Record<string,()=>void>}).fixtureRelease[which]()
  },which)
  await release('old')
  await expect(cards).toHaveText(['Alpha new','Beta new'])
  await release('new')
  await expect(page.getByRole('button',{name:'Update list'})).toBeVisible()
  await expect(cards).toHaveText(['Alpha new','Beta new'])
  await page.getByRole('button',{name:'Update list'}).click()
  await expect(cards).toHaveText(['Slow new','Alpha new','Beta new'])
  await expect(page.getByText('Some sources could not be loaded.')).toBeVisible()
})

test('focused short reader retains accessible controls and shares only the visible public scene',async({page})=>{
  const cid=CID.createV1(0x55,await sha256.digest(new TextEncoder().encode('synthetic public album'))).toString()
  const fixture=groupedFixture.replace("ipfsHash:'"+albumCid+"'","ipfsHash:'"+cid+"'")
    .replaceAll('actionNum:1','actionNum:2')
    .replace("actions:[{id:'one',media:await image()}]","actions:[{id:'one',media:await image()},{id:'two',media:await image()}]")
  await page.route('**/src/app/runtime.ts*',route=>route.fulfill({contentType:'text/javascript',body:fixture}))
  await page.addInitScript(()=>{
    localStorage.setItem('otakuroom-language','en')
    Object.defineProperty(navigator,'clipboard',{value:{writeText:async(value:string)=>localStorage.setItem('test-copy',value)}})
  })
  await page.setViewportSize({width:667,height:375})
  await page.goto('/album/view/'+cid+'/scene/one?source='+sourceName)
  await expect(page.locator('.reader-toolbar')).toBeVisible()
  await expect(page.locator('.site-header')).toBeHidden()
  await confirmScene(page,0)
  const reader=page.locator('.scene-reader')
  await expect(reader).toBeFocused()
  await page.keyboard.press('ArrowRight')
  await expect(reader.locator('.reader-progress')).toHaveText('2 / 2')
  for(const [width,height] of [[320,700],[390,844],[667,375],[844,390]]) {
    await page.setViewportSize({width,height})
    if(height<=480) {
      await expect(page.locator('.site-header')).toBeHidden()
      await expect(page.locator('.site-nav')).toBeHidden()
    }
    const geometry=await reader.evaluate(root=>{
      const controls=[...root.querySelectorAll('.reader-toolbar > button,.reader-balance,.reader-thumb,.reader-controls button:not(:disabled),.reader-controls input,.reader-controls select')].filter(e=>e.getClientRects().length)
      if(controls.length < 6) throw Error('Missing toolbar controls')
      return {stage:root.querySelector('.reader-stage')!.getBoundingClientRect().height,
        reachable:controls.every(e=>{const r=e.getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight&&
          r.left>=0&&r.right<=innerWidth&&e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))}),
        touch:controls.every(e=>{const r=e.getBoundingClientRect();return r.height>=44&&r.width>=44})}
    })
    console.log('Short reader stage:',width,height,geometry.stage)
    expect(geometry.stage).toBeGreaterThan(150)
    expect(geometry).toMatchObject({reachable:true,touch:true})
  }
  const priorFrame=await page.locator('.reader-stage img').getAttribute('src')
  for(const [width,height] of [[768,1024],[1024,768],[1280,800],[1440,900],[1920,1080],[2560,1440]]) {
    await page.setViewportSize({width,height})
    await expect(reader.locator('.reader-progress')).toHaveText('2 / 2')
    if (width === 1024) {
      const details=reader.getByRole('button',{name:'Detail',exact:true})
      await expect(details).toBeVisible()
      await expect(details).toHaveAttribute('aria-expanded','true')
      await expect(reader.locator('.reader-aside')).toHaveCSS('width','280px')
      await details.click()
      await expect(details).toHaveAttribute('aria-expanded','false')
      await expect(reader.locator('.reader-aside')).toHaveCount(0)
      await details.click()
      await expect(details).toHaveAttribute('aria-expanded','true')
      await expect(reader.locator('.reader-aside')).toHaveCSS('width','280px')
    }
    await expect(page.locator('.reader-stage img')).toHaveAttribute('src',priorFrame!)
    const geometry=await reader.locator('.reader-stage').evaluate(el=>({width:el.clientWidth,height:el.clientHeight,document:document.documentElement.scrollWidth}))
    expect(geometry.height).toBeGreaterThan(150)
    // The full-window reader reserves a 280px details column on wide displays.
    await expect.poll(() => reader.locator('.reader-stage').evaluate(el=>el.clientWidth)).toBe(width >= 1024 ? width-280 : width)
    expect(geometry.width).toBeLessThanOrEqual(width)
    expect(geometry.document).toBeLessThanOrEqual(width)
    expect(await page.evaluate(()=>localStorage.getItem('test-purchases'))).toBe('1')
  }
  await page.setViewportSize({width:844,height:390})
  const share=reader.locator('button.publication-share')
  await share.click()
  const expected='https://web.otakuroom.net/album/view/'+cid+'/scene/one?source='+sourceName
  await page.getByRole('button',{name:'Copy link'}).click()
  expect(await page.evaluate(()=>localStorage.getItem('test-copy'))).toBe(expected)
  const x=await page.getByRole('link',{name:'X',exact:true}).getAttribute('href')
  expect(new URL(x!).searchParams.get('url')).toBe(expected)
  await expect(page.getByRole('dialog',{name:'Share'})).toBeVisible()
  await page.keyboard.press('ArrowRight')
  await expect(reader.locator('.reader-progress')).toHaveText('2 / 2')
  await page.keyboard.press('Escape')
  await expect(share).toBeFocused()
  expect(await page.evaluate(()=>localStorage.getItem('test-purchases'))).toBe('1')
  await page.getByRole('button',{name:'Back to album'}).click()
  await expect(page.locator('.site-header')).toBeVisible()
  await expect(page.locator('.site-nav')).toBeVisible()
  await expect(page.getByRole('link',{name:'Workshop',exact:true}).first()).toHaveAttribute('aria-current','location')
})

// The album and reader reuse the same verified directory. Delay its scene packet
// after confirmation and before the authorizer, while the real tab lock is held.
const pendingScene = fixtureModule.replace('await accountSession.authorizer(',
  "await new Promise(resolve=>window.releaseScene=resolve);await accountSession.authorizer(")

test('changing accounts during navigation cannot spend from the replacement wallet', async ({page}) => {
  await page.route('**/src/app/runtime.ts*',route=>route.fulfill({contentType:'text/javascript',body:pendingScene}))
  await page.addInitScript(()=>localStorage.setItem('otakuroom-language','en'))
  await page.goto(albumPath)
  await expect(page.locator('.account-enter')).toHaveAccessibleDescription('9 Coins')
  await page.locator('a[href*="/scene/one"]').click()
  await page.waitForFunction(()=>!!Reflect.get(window,'releaseScene'))
  expect(await purchases(page)).toBe(0)
  await page.evaluate(async()=>{
    const {accountSession} = await import('/src/account/browser.ts' as string)
    await accountSession.signIn('z'.repeat(32))
    Reflect.get(window,'releaseScene')()
  })
  await expect(page.getByRole('button',{name:'Read using coins'})).toBeVisible()
  expect(await page.evaluate(()=>localStorage.getItem('test-purchases'))).toBeNull()
})

test('a second tab cannot queue an overlapping debit before the first reader sends', async ({context,page}) => {
  await context.route('**/src/app/runtime.ts*',route=>route.fulfill({contentType:'text/javascript',body:pendingScene}))
  await context.addInitScript(()=>localStorage.setItem('otakuroom-language','en'))
  const path=scenePath()
  await page.goto(path)
  await expect(page.getByRole('button',{name:'Read using coins'})).toBeVisible()
  const other=await context.newPage()
  await other.goto(path)
  await expect(other.getByRole('button',{name:'Read using coins'})).toBeVisible()
  await page.getByRole('button',{name:'Read using coins'}).click()
  await page.waitForFunction(()=>!!Reflect.get(window,'releaseScene'))
  await other.getByRole('button',{name:'Read using coins'}).click()
  await expect(other.getByText(/open in another tab/)).toBeVisible()
  await page.evaluate(()=>Reflect.get(window,'releaseScene')())
  await expect(page.locator('.reader-stage img')).toBeVisible()
  await expect(other.getByRole('button',{name:'Read using coins'})).toHaveCount(0)
  expect(await page.evaluate(()=>localStorage.getItem('test-purchases'))).toBe('1')
})

test('the first confirmation reserves a scene while its authorization packet is still pending', async ({context,page}) => {
  await context.route('**/src/app/runtime.ts*',route=>route.fulfill({contentType:'text/javascript',body:pendingScene}))
  await context.addInitScript(()=>localStorage.setItem('otakuroom-language','en'))
  const other = await context.newPage()
  for (const tab of [page,other]) {
    await tab.goto(albumPath)
    await expect(tab.locator('.account-enter')).toHaveAccessibleDescription('9 Coins')
    await tab.locator('a[href*="/scene/one"]').click()
    if (tab===page) await tab.waitForFunction(()=>!!Reflect.get(window,'releaseScene'))
    expect(await purchases(tab)).toBe(0)
  }
  await expect(other.getByText(/open in another tab/)).toBeVisible()
  await page.evaluate(()=>Reflect.get(window,'releaseScene')())
  await expect(page.locator('.reader-stage img')).toBeVisible()
  await page.getByRole('button',{name:'Back to album'}).click()
  await expect(page.locator('.scene-grid')).toBeVisible()
  await other.getByRole('button',{name:'Retry'}).click()
  await expect(other.getByRole('button',{name:'Read using coins'})).toBeVisible()
  expect(await page.evaluate(()=>localStorage.getItem('test-purchases'))).toBe('1')
})

test('opening and closing the gift panel during a delayed scene transition cancels consent', async ({page}) => {
  await page.route('**/src/app/runtime.ts*',route=>route.fulfill({contentType:'text/javascript',body:pendingScene}))
  await page.addInitScript(()=>localStorage.setItem('otakuroom-language','en'))
  await page.goto(albumPath)
  await expect(page.getByRole('link',{name:'Gift',exact:true})).toBeVisible()
  await expect(page.locator('.account-enter')).toHaveAccessibleDescription('9 Coins')
  await page.locator('a[href*="/scene/one"]').click()
  await page.waitForFunction(()=>!!Reflect.get(window,'releaseScene'))
  expect(await purchases(page)).toBe(0)
  await page.getByRole('button',{name:'Gift',exact:true}).click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.keyboard.press('Escape')
  await page.evaluate(()=>Reflect.get(window,'releaseScene')())
  await expect(page.getByRole('button',{name:'Read using coins'})).toBeVisible()
  expect(await page.evaluate(()=>localStorage.getItem('test-purchases'))).toBeNull()
})

for (const sameTask of [true,false]) test('a background transition before an attachment cannot reuse scene consent, same task: '+sameTask, async ({page}) => {
  const paused = fixtureModule.replace('kind:0','kind:1').replace('return {layout:', `
    if(intent==='scene')await new Promise(resolve=>window.releaseAttachment=resolve)
    await accountSession.authorizer(beforeSend,intent)({kind:'attachment',sourceAddress:name,packet:btoa('file'),sceneIdentity:scene.identity,sceneIpfsHash:scene.ipfsHash,edition:readingEdition(album,scene)},signal)
    return {layout:`)
  await page.route('**/src/app/runtime.ts*',route=>route.fulfill({contentType:'text/javascript',body:paused}))
  await page.addInitScript(()=>localStorage.setItem('otakuroom-language','en'))
  await page.goto(scenePath())
  await page.getByRole('button',{name:'Read using coins'}).click()
  await page.waitForFunction(()=>!!Reflect.get(window,'releaseAttachment'))
  await page.evaluate(async sameTask=>{
    window.dispatchEvent(new PageTransitionEvent('pagehide',{persisted:true}))
    if (!sameTask) await new Promise(resolve=>setTimeout(resolve,0))
    window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true}))
    Reflect.get(window,'releaseAttachment')()
  },sameTask)
  await expect(page.getByRole('button',{name:'Buy attachment using coins'})).toBeVisible()
  expect(await page.evaluate(()=>localStorage.getItem('test-purchases'))).toBe('1')
})

test('zooming a panoramic page keeps its center visible and a wheel gesture preserves the pointer target', async ({ page }) => {
  await page.setViewportSize({ width:320, height:740 })
  const panorama = fixtureModule.replace('media:await image()', 'media:await panorama()') + `
    function panorama(){
      const canvas=new OffscreenCanvas(1200,150)
      const context=canvas.getContext('2d')
      context.fillStyle='#357e8c'
      context.fillRect(0,0,1200,150)
      return canvas.convertToBlob()
    }`
  await page.route('**/src/app/runtime.ts*',route=>route.fulfill({contentType:'text/javascript',body:panorama}))
  await page.addInitScript(()=>localStorage.setItem('otakuroom-language','en'))
  await page.goto(scenePath())
  await page.getByRole('button',{name:'Read using coins'}).click()
  const image = page.locator('.reader-stage img')
  const stage = page.locator('.reader-stage')
  await expect(image).toHaveJSProperty('naturalWidth',1200)
  const {x,y,width,height} = (await stage.boundingBox())!
  const centerY = y + height / 2
  const centerX = x + width / 2
  await zoom(page,8)
  const large = (await image.boundingBox())!
  expect(Math.abs(large.y+large.height/2 - centerY)).toBeLessThan(2)
  expect(Math.abs(large.x+large.width/2 - centerX)).toBeLessThan(2)
  await zoom(page,0)
  const target = Math.round(x + width * .75)
  const before = (await image.boundingBox())!
  await page.mouse.move(target, centerY)
  await page.keyboard.down('Control')
  await page.mouse.wheel(0, -60)
  await page.keyboard.up('Control')
  await expect(page.locator('.reader-adjust .reader-scale')).toHaveText('125%')
  const after = (await image.boundingBox())!
  expect((target-after.x)/after.width).toBeCloseTo((target-before.x)/before.width,2)
  expect(await page.evaluate(()=>localStorage.getItem('test-purchases'))).toBe('1')
})

test('an unseen image keeps its original tab guidance only until the first visible frame', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const body = fixtureModule.replace("media:await image()", `media:localStorage.getItem('bad-image')
    ? new Blob(['bad'], {type:'image/png'}) : await image()`)
  await page.route('**/src/app/runtime.ts*', route => route.fulfill({ contentType: 'text/javascript', body }))
  await page.addInitScript(() => {
    localStorage.setItem('otakuroom-language', 'en')
    localStorage.setItem('bad-image', '1')
  })
  await page.goto(scenePath())
  await confirmScene(page, 0)
  const note = page.locator('.receipt-warning[role=status]')
  const retry = page.getByRole('button', { name: 'Reload content' })
  const reopen = async () => {
    await page.getByRole('button', { name: 'Back to album' }).click()
    await page.locator('a[href*="/scene/one"]').click()
    await expect(page.locator('.reader-message')).toContainText('This page could not be decoded.')
  }
  await expect(page.locator('.reader-message')).toContainText('This page could not be decoded.')
  await expect(page.locator('.reader-access')).toHaveCount(0)
  await expect(note).toContainText('Don’t refresh or close this tab or switch accounts.')
  await reopen()
  await expect(page.locator('.scene-reader')).toHaveAccessibleDescription(/Reload content.*without another charge/)
  const shown = () => page.evaluate(() => Object.keys(localStorage).some(k => k.startsWith('otakuroom-last-read-v1:')))
  expect(await shown()).toBe(false)
  await page.evaluate(() => localStorage.removeItem('bad-image'))
  await retry.press('Enter')
  await expect(page.locator('.reader-stage img')).toHaveJSProperty('naturalWidth', 16)
  await expect.poll(shown).toBe(true)
  await expect(note).toHaveCount(0)
  await page.evaluate(() => localStorage.setItem('bad-image', '1'))
  await reopen()
  await expect(retry).toBeVisible()
  await expect(note).toHaveCount(0)
  expect(await purchases(page)).toBe(1)
})

for (const layout of ['tileTop', 'tileLeft', 'tileRight']) test(`${layout} keeps a zoomed retry visible and reuses the grant`, async ({page}) => {
  await page.setViewportSize({width:320,height:740})
  const partial = fixtureModule.replace("return {layout:'stack',actions:[{id:'one',media:await image()}]}",`
    const invalid=new Blob(['bad'],{type:'image/png'})
    return {layout:'${layout}',actions:[{id:'one',media:intent==='reload'?await image():invalid},{id:'two',media:await image()}]}`)
  await page.route('**/src/app/runtime.ts*',route=>route.fulfill({contentType:'text/javascript',body:partial}))
  await page.addInitScript(()=>localStorage.setItem('otakuroom-language','en'))
  await page.goto(scenePath())
  await page.getByRole('button',{name:'Read using coins'}).click()
  const retry=page.getByRole('button',{name:'Reload content'})
  await expect(retry).toBeVisible()
  await expect(page.locator('.reader-message')).toContainText('This page could not be decoded.')
  await expect(page.locator('.reader-stage img')).toBeVisible()
  const progress=()=>page.evaluate(()=>Object.keys(localStorage).filter(k=>k.startsWith('otakuroom-last-read-v1')).length)
  expect(await progress()).toBe(0)
  const sibling = await page.locator('.reader-stage img').getAttribute('src')
  const stage = page.locator('.reader-stage')
  for (const [width,height] of [[320,568],[568,320],[320,740]]) {
    await page.setViewportSize({width,height})
    await expect(retry).toBeInViewport({ratio:1})
    expect(await page.locator('.reader-navigation button').evaluateAll(buttons =>
      new Set(buttons.map(button=>button.getBoundingClientRect().top)).size)).toBe(1)
  }
  await zoom(page,8)
  await expect(page.locator('.reader-adjust .reader-scale')).toHaveText('300%')
  for (const offset of [0, 900]) {
    await stage.evaluate((el, {layout, offset}) => {
      if (layout === 'tileTop') el.scrollLeft = offset
      else el.scrollTop = offset
    }, {layout, offset})
    await expect(page.locator('.reader-message')).toBeInViewport({ratio:1})
  }
  expect(await progress()).toBe(0)
  await retry.press('Enter')
  await expect(page.locator('.scene-reader')).toBeFocused()
  await page.locator('.reader-counter').click()
  await expect(page.locator('.reader-thumb img').first()).toBeVisible()
  await expect(page.locator('.reader-thumb').first()).toHaveAttribute('aria-current','true')
  await page.keyboard.press('Escape')
  await expect(page.locator('.reader-stage img')).toHaveCount(2)
  await expect(page.locator('.reader-stage img').nth(1)).toHaveAttribute('src',sibling!)
  await expect(stage.locator('[data-page="0"] img')).toBeInViewport()
  await expect(page.locator('.reader-counter')).toHaveText(layout === 'tileTop' ? '0%' : '1 / 2')
  await expect.poll(progress).toBe(1)
  expect(await page.evaluate(()=>localStorage.getItem('test-purchases'))).toBe('1')
})

test('repairing the second page keeps the chosen page, zoom, first image and existing grant',async({page})=>{
  await page.setViewportSize({width:390,height:844})
  await page.addInitScript(()=>{
    const original=URL.createObjectURL.bind(URL)
    const objects=new Map<string,Blob|MediaSource>()
    URL.createObjectURL=(object:Blob|MediaSource)=>{
      const url=original(object)
      objects.set(url,object)
      return url
    }
    Reflect.set(window,'fixtureImages',objects)
  })
  const partial = fixtureModule.replace('scene,signal,intent,beforeSend)', 'scene,signal,intent,beforeSend,retryId)')
    .replace("return {layout:'stack',actions:[{id:'one',media:await image()}]}",`
      if (intent === 'reload') {
        if (retryId !== 'two') throw Error('Expected one page')
        return {layout:'stack',actions:[{id:'two',media:await image()}]}
      }
      return {layout:'stack',actions:[{id:'one',media:await image()},{id:'two',problem:'read'}]}`)
  await page.route('**/src/app/runtime.ts*',route=>route.fulfill({contentType:'text/javascript',body:partial}))
  await page.addInitScript(()=>localStorage.setItem('otakuroom-language','en'))
  await page.goto(scenePath())
  await page.getByRole('button',{name:'Read using coins'}).click()
  // A compact list revokes its thumbnail URLs on close. Check the underlying
  // Blob identity rather than requiring the browser to leak a detached URL.
  const first=page.locator('.reader-stage img')
  await first.evaluate((img:HTMLImageElement)=>img.decode())
  const firstURL=await first.getAttribute('src')
  await page.locator('.reader-counter').click()
  const thumb=page.locator('.reader-thumb').first().locator('img')
  await expect(thumb).toHaveJSProperty('naturalWidth',16)
  await page.locator('.reader-thumb').nth(1).click()
  await zoom(page,1)
  await expect(page.locator('.reader-message')).toBeInViewport({ratio:1})
  expect(await page.locator('.reader-stage').evaluate(el=>el.scrollWidth-el.clientWidth)).toBe(0)
  await page.getByRole('button',{name:'Reload content'}).click()
  await expect(page.locator('.reader-stage img')).toBeVisible()
  await expect(page.locator('.reader-progress')).toHaveText('2 / 2')
  await expect(page.locator('.reader-adjust .reader-scale')).toHaveText('125%')
  await page.locator('.reader-counter').click()
  await expect(thumb).toHaveJSProperty('naturalWidth',16)
  expect(await thumb.evaluate((img:HTMLImageElement,url)=>{
    const objects = Reflect.get(window,'fixtureImages')
    return objects.has(url) && objects.get(img.src)===objects.get(url)
  },firstURL)).toBe(true)
  await page.keyboard.press('Escape')
  const stage=page.locator('.reader-stage')
  await zoom(page,7)
  const pan=()=>stage.evaluate(el=>[el.scrollLeft,el.scrollTop])
  await stage.evaluate(el=>new Promise<void>(resolve=>{
    el.addEventListener('scroll',()=>resolve(),{once:true})
    el.scrollTo(350,420)
  }))
  await expect.poll(pan).toEqual([350,420])
  await stage.locator('img').evaluate((image:HTMLImageElement)=>{ image.src='data:image/png;base64,AA==' })
  await expect(page.locator('.reader-message')).toBeInViewport({ratio:1})
  await page.getByRole('button',{name:'Reload content'}).click()
  await expect(stage.locator('img')).toBeVisible()
  await expect.poll(pan).toEqual([350,420])
  expect(await page.evaluate(()=>localStorage.getItem('test-purchases'))).toBe('1')
})

test('RTL reader recovery links allow pointer and keyboard activation without trapping the gesture',async({browser})=>{
  const context=await browser.newContext({hasTouch:true,viewport:{width:900,height:700}})
  try {
    const page=await context.newPage()
    const fixture=fixtureModule.replace('scene,signal,intent,beforeSend)','scene,signal,intent,beforeSend,retryId)')
      .replace("return {layout:'stack',actions:[{id:'one',media:await image()}]}",`if(intent==='reload')return {layout:'tileRight',actions:[{id:retryId,media:await image()}]};
        return {layout:'tileRight',actions:[{id:'one',problem:'unsupported'},{id:'two',problem:'read'}]}`)
    await page.route('**/src/app/runtime.ts*',route=>route.fulfill({contentType:'text/javascript',body:fixture}))
    await page.addInitScript(()=>localStorage.setItem('otakuroom-language','en'))
    await page.goto(scenePath())
    await page.getByRole('button',{name:'Read using coins'}).click()
    const stage=page.locator('.reader-stage'),link=stage.getByRole('link',{name:'Open in OtakuRoom'}),retry=stage.getByRole('button',{name:'Reload content'})
    await expect(stage.locator('.reader-actions-view')).toHaveClass(/rtl/)
    await expect(link).toBeVisible();await expect(retry).toBeVisible()
    await stage.evaluate(el=>{
      const counts={links:0,captures:0};Reflect.set(window,'recoveryGestures',counts)
      el.addEventListener('gotpointercapture',event=>{if(event.target===el)counts.captures++})
      // Do not open the real App or navigate to its download page during a test.
      el.addEventListener('click',event=>{
        if((event.target as Element)?.closest('.reader-message a[href]')){counts.links++;event.preventDefault()}
      },true)
      for(const control of el.querySelectorAll('.reader-message a[href], .reader-message button')){
        // Keep the live retry icon in place so Vue can swap it for a spinner.
        const label=control.lastChild!
        const content=document.createElement('span')
        label.replaceWith(content)
        content.append(label)
      }
    })
    const counts=()=>page.evaluate(()=>Reflect.get(window,'recoveryGestures'))
    await link.locator('span').click()
    await expect.poll(counts).toEqual({links:1,captures:0})
    await link.locator('span').tap()
    await expect.poll(counts).toEqual({links:2,captures:0})
    await link.focus()
    await page.keyboard.press('Tab')
    await expect(retry).toBeFocused()
    await page.keyboard.press('Shift+Tab')
    await expect(link).toBeFocused()
    await link.press('Enter')
    await expect.poll(counts).toEqual({links:3,captures:0})
    await retry.locator('span').click()
    await expect(stage.locator('img')).toBeVisible()
    await expect(page).toHaveURL(scenePath('one'))
    expect(await page.evaluate(()=>localStorage.getItem('test-purchases'))).toBe('1')
    expect(await counts()).toEqual({links:3,captures:0})
    expect(await page.pageErrors()).toEqual([])
  }finally{await context.close()}
})

test('four reader failure categories remain distinct and actionable in every language',async({page})=>{
  await page.setViewportSize({width:320,height:740})
  // The native-adapter tests establish read/corrupt results from actual failed
  // reads and byte validation. Here the real Vue reader consumes that contract;
  // the invalid PNG additionally exercises Chromium's own decode failure.
  const mixed=fixtureModule.replace("layout:'stack',actions:[{id:'one',media:await image()}]",`layout:'stack',actions:[
    {id:'one',problem:'read'},{id:'two',media:new Blob(['bad'],{type:'image/png'})},
    {id:'three',problem:'corrupt'},{id:'four',media:new Blob(['inert'],{type:'application/octet-stream'})}]`)
  await page.route('**/src/app/runtime.ts*',route=>route.fulfill({contentType:'text/javascript',body:mixed}))
  await page.addInitScript(()=>localStorage.setItem('otakuroom-language','en'))
  await page.goto(scenePath())
  await page.getByRole('button',{name:'Read using coins'}).click()
  const message=page.locator('.reader-message')
  await expect(message).toContainText('Network read failed.')
  for(const [lang,labels] of [
    ['en',['Network read failed.','This page could not be decoded.','This content is damaged.','This browser cannot display this format.']],
    ['cn',['网络读取失败。','此页解码失败。','内容已损坏','当前浏览器不支持此格式。']],
    ['tw',['網路讀取失敗。','此頁解碼失敗。','內容已損壞','目前的瀏覽器不支援此格式。']],
    ['ja',['ネットワークの読み込みに失敗しました。','このページをデコードできません。','コンテンツが破損','この形式はブラウザーで表示できません。']],
  ] as const){
    await readerLanguage(page,lang)
    for(const [index,label] of labels.entries()){
      await page.locator('.reader-counter').click()
      await page.locator('.reader-thumb').nth(index).click()
      await expect(message).toContainText(label)
      await expect(message.locator('button')).toHaveCount(index<2?1:0)
      await expect(message.locator('a')).toHaveCount(index<2?0:1)
      expect(await message.evaluate(el=>el.scrollWidth<=el.clientWidth && el.getBoundingClientRect().width<=innerWidth)).toBe(true)
    }
  }
  expect(await page.evaluate(()=>localStorage.getItem('test-purchases'))).toBe('1')
  expect(await page.evaluate(()=>Object.keys(localStorage).some(k=>k.startsWith('otakuroom-last-read-v1')))).toBe(false)
})

test('a slideshow stops on an unsupported page without skipping it or unlocking a later scene',async({page})=>{
  const mixed=fixtureModule.replace("layout:'stack',actions:[{id:'one',media:await image()}]",
    "layout:'stack',actions:[{id:'one',media:await image()},{id:'two',problem:'unsupported'},{id:'three',media:await image()}]")
  await page.route('**/src/app/runtime.ts*',route=>route.fulfill({contentType:'text/javascript',body:mixed}))
  await page.addInitScript(()=>localStorage.setItem('otakuroom-language','en'))
  await page.goto(scenePath())
  await page.getByRole('button',{name:'Read using coins'}).click()
  await expect(page.locator('.reader-stage img')).toBeVisible()
  await page.clock.install()
  const play=page.getByRole('button',{name:'Slideshow'})
  await startSlides(page,1)
  await page.clock.runFor(12000)
  await expect(play).toHaveAttribute('aria-pressed','false')
  await expect(play).toBeDisabled()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.locator('.reader-progress')).toHaveText('2 / 3')
  await expect(page.locator('.scene-reader')).toBeFocused()
  await page.keyboard.press('ArrowRight')
  await expect(page.locator('.reader-progress')).toHaveText('3 / 3')
  expect(await page.evaluate(()=>localStorage.getItem('test-purchases'))).toBe('1')
})

test('a verified frame waits for the same catalog to return before saving progress', async ({page}) => {
  const temporary = fixtureModule
    .replace('export const pendingPolicy={__v_isRef:true,value:false}', "export const pendingPolicy=(await import('/node_modules/.vite/deps/vue.js')).ref(false)")
    .replace('export const currentPolicy={__v_isRef:true,value:undefined}', `
      const policy = { official: [name], great: [] }
      export const currentPolicy = (await import('/node_modules/.vite/deps/vue.js')).ref(policy)
      window.reads = 0
    `)
    .replace('loadAlbum=async()=>({source,album,scenes})', `loadAlbum=async()=>{
      if (window.reads++) throw new DOMException('Directory is offline','TimeoutError')
      return {source,album,scenes}
    }`)
    .replace('return {layout:', `
      pendingPolicy.value=true
      currentPolicy.value=undefined
      window.restoreCatalog=()=>{currentPolicy.value=policy;pendingPolicy.value=false}
      return {layout:`)
  await page.route('**/src/app/runtime.ts*',route=>route.fulfill({contentType:'text/javascript',body:temporary}))
  await page.addInitScript(()=>localStorage.setItem('otakuroom-language','en'))
  await page.goto(scenePath())
  await page.getByRole('button',{name:'Read using coins'}).click()
  await page.locator('.reader-stage img').evaluate((img:HTMLImageElement)=>img.decode())
  await expect(page.locator('.reader-stage img')).toBeHidden()
  const progress=()=>page.evaluate(()=>Object.keys(localStorage).filter(k=>k.startsWith('otakuroom-last-read-v1')).length)
  expect(await progress()).toBe(0)
  await page.evaluate(()=>Reflect.get(window,'restoreCatalog')())
  await expect(page.locator('.reader-stage img')).toBeInViewport()
  await expect.poll(progress).toBe(1)
  expect(await page.evaluate(()=>Reflect.get(window,'reads'))).toBe(1)
  expect(await page.evaluate(()=>localStorage.getItem('test-purchases'))).toBe('1')
})

const sequentialScenes = fixtureModule.replace('loadAlbum=async()=>({source,album,scenes})',
    `loadAlbum=async()=>({source,album:{...album,sceneNum:9},scenes:Array.from({length:9},(_,i)=>({
      ...scenes[0],identity:'p'+i,ipfsHash:${JSON.stringify(Array.from({length:9},(_,i)=>fixtureCid('page-'+i)))}[i],bookmark:'Frame '+i
    }))})`)

function separateAttachment(fixture: string) {
  return fixture.replace('kind:0','kind:1').replace("return {layout:'attachment'", `
    await accountSession.authorizer(beforeSend,intent)({
      kind:'attachment',sourceAddress:name,packet:btoa('file-'+scene.identity),sceneIdentity:scene.identity,sceneIpfsHash:scene.ipfsHash,edition:readingEdition(album,scene)
    },signal)
    return {layout:'attachment'`)
}

async function buyAttachment(page: Page, before: number) {
  await expect(page.locator('.access-body')).toContainText('Attachments are charged separately.')
  await expect(page.getByTestId('confirm-scene')).toHaveCount(0)
  expect(await purchases(page)).toBe(before)
  await page.getByRole('button',{name:'Buy attachment using coins'}).press('Enter')
}

for (const layout of ['text','attachment']) test(`page keys scroll a long ${layout} without buying another scene`, async ({page}) => {
  let fixture=sequentialScenes.replace("layout:'stack',actions:[{id:'one',media:await image()}]",
    `layout:'${layout}',actions:[{id:'one',media:new Blob(['Long paragraph.\\n'.repeat(180)],{type:'text/plain'})}]`)
  fixture=layout==='attachment'?separateAttachment(fixture):fixture.replace('kind:0','kind:3')
  await page.route('**/src/app/runtime.ts*', route=>route.fulfill({contentType:'text/javascript',body:fixture}))
  await page.addInitScript(()=>localStorage.setItem('otakuroom-language','en'))
  if (layout==='text') await page.setViewportSize({width:390,height:844})
  await page.goto(scenePath('p3'))
  await confirmScene(page,0)
  if(layout==='attachment') await buyAttachment(page,1)
  const stage=page.locator('.reader-stage')
  await expect(stage.locator('.reader-text')).toBeVisible()
  await page.locator('.scene-reader').focus()
  await page.keyboard.press('PageDown')
  await expect(page).toHaveURL(scenePath('p3'))
  const fraction=await stage.evaluate(el=>el.scrollTop/el.clientHeight)
  expect(fraction).toBeGreaterThan(.8)
  expect(fraction).toBeLessThan(1)
  await page.keyboard.press('PageUp')
  await page.keyboard.press('PageUp')
  expect(await stage.evaluate(el=>el.scrollTop)).toBe(0)
  const reader = page.locator('.scene-reader')
  const more = page.locator('.reader-options')
  const atEnd = () => stage.evaluate(el => el.scrollTop > 0 && Math.abs(el.scrollHeight - el.clientHeight - el.scrollTop) <= 1)
  await page.keyboard.press('End')
  if (layout === 'text') {
    expect(await atEnd()).toBe(true)
    await page.keyboard.press('Home')
    expect(await stage.evaluate(el => el.scrollTop)).toBe(0)
    expect(await reader.evaluate(el => {
      const end = (shiftKey: boolean) => el.dispatchEvent(new KeyboardEvent('keydown', {
        key: 'End', shiftKey, cancelable: true, bubbles: true,
      }))
      const modified = end(true)
      const selection = document.getSelection()!
      const text = el.querySelector('.reader-text')!.firstChild!
      selection.setBaseAndExtent(text, 0, text, 4)
      const selected = end(false)
      selection.removeAllRanges()
      return modified && selected
    })).toBe(true)
    expect(await stage.evaluate(el => el.scrollTop)).toBe(0)
    await more.click()
    await page.getByRole('button', { name: 'End of text' }).click()
    await expect(reader).toBeFocused()
    expect(await atEnd()).toBe(true)
    await more.click()
    await page.getByRole('button', { name: 'Start of text' }).click()
    await expect(reader).toBeFocused()
    expect(await stage.evaluate(el => el.scrollTop)).toBe(0)
  } else {
    expect(await stage.evaluate(el => el.scrollTop)).toBe(0)
    await more.click()
    await expect(page.getByRole('dialog')).toBeVisible()
    await expect(page.getByRole('button', { name: 'End of text' })).toHaveCount(0)
    await page.keyboard.press('Escape')
    await reader.focus()
  }
  await stage.evaluate(el=>el.scrollTop=el.scrollHeight)
  await page.keyboard.down('PageDown')
  await page.keyboard.down('PageDown')
  await page.keyboard.up('PageDown')
  await expect(page).toHaveURL(scenePath('p3'))
  expect(await purchases(page)).toBe(layout==='attachment'?2:1)
})

test('portrait pages fit the reading area, keep RTL in single mode and scroll inside long views', async ({page, browserName}) => {
  const fixture=sequentialScenes.replace("return {layout:'stack',actions:[{id:'one',media:await image()}]}",`
    const art=new OffscreenCanvas(600,1600)
    art.getContext('2d').fillRect(0,0,600,1600)
    const media=await art.convertToBlob()
    return {layout:'tileRight',actions:[{id:'one',media},{id:'two',media}]}`)
  await page.route('**/src/app/runtime.ts*', route=>route.fulfill({contentType:'text/javascript',body:fixture}))
  await page.addInitScript(()=>localStorage.setItem('otakuroom-language','en'))
  await page.goto(scenePath('p3'))
  await page.getByRole('button',{name:'Read using coins'}).click()
  const direction=page.getByLabel('Reading direction')
  const stage=page.locator('.reader-stage')
  const reader=page.locator('.scene-reader')
  await expect(stage.locator('img').first()).toBeVisible()
  await setDirection(page,'single')
  await expect(stage.locator('img')).toHaveCount(1)
  await stage.locator('img').evaluate((image:HTMLImageElement)=>image.decode())
  for (const [width,height] of [[390,844],[320,568],[844,390]]) {
    await page.setViewportSize({width,height})
    expect(await stage.evaluate(el=>el.scrollHeight-el.clientHeight)).toBeLessThanOrEqual(1)
  }
  await reader.press('ArrowLeft')
  await expect(page.locator('.reader-progress')).toHaveText('2 / 2')
  // Simulate a browser without container sizing. A vertical pan ending
  // diagonally at the last page must not become a paid RTL swipe.
  const image=stage.locator('img')
  await image.evaluate(async (el:HTMLImageElement)=>{
    await el.decode()
    el.style.maxHeight='none'
  })
  await stage.scrollIntoViewIfNeeded()
  expect(await stage.evaluate(el=>el.scrollHeight-el.clientHeight)).toBeGreaterThan(55)
  const box=(await stage.boundingBox())!, x=box.x+box.width/4, y=box.y+box.height*.7
  // Sample both legs of the pan. With only two moves Chromium can fling
  // back to the top on release, even in a plain scrollable element.
  await swipeReader(page, browserName, [
    {x,y}, {x,y:y-18}, {x,y:y-35},
    {x:x+30,y:y-40}, {x:x+60,y:y-45}, {x:x+90,y:y-50}, {x:x+120,y:y-55},
  ])
  await expect.poll(()=>stage.evaluate(el=>el.scrollTop)).toBeGreaterThan(0)
  await expect(page).toHaveURL(scenePath('p3'))
  expect(await purchases(page)).toBe(1)
  await image.evaluate((el:HTMLImageElement)=>el.style.removeProperty('max-height'))
  await zoom(page,1)
  await stage.evaluate(el=>el.scrollTop=0)
  await reader.press('PageDown')
  expect(await stage.evaluate(el=>el.scrollTop)).toBeGreaterThan(0)
  await setDirection(page,'cascade')
  await stage.evaluate(el=>el.scrollTop=el.scrollHeight)
  await reader.press('PageDown')
  await expect(page).toHaveURL(scenePath('p3'))
  expect(await page.evaluate(()=>localStorage.getItem('test-purchases'))).toBe('1')
  await setDirection(page,'single')
  await page.getByRole('button',{name:'Next scene'}).click()
  await expect(page).toHaveURL(scenePath('p4'))
  await ordinaryScene(page,1)
  await expect(stage.locator('img')).toHaveCount(1)
  await page.locator('.reader-options').click()
  await expect(direction).toHaveValue('single')
  await page.keyboard.press('Escape')
  expect(await page.evaluate(()=>localStorage.getItem('test-purchases'))).toBe('2')
})

test('shortcuts and swipes cannot purchase from an unreadable page but explicit navigation remains available',async({page,browserName})=>{
  const fixture=sequentialScenes.replace("actions:[{id:'one',media:await image()}]",
    "actions:[scene.identity==='p3'?{id:'one',problem:'read'}:{id:'one',media:await image()}]")
  await page.route('**/src/app/runtime.ts*', route=>route.fulfill({contentType:'text/javascript',body:fixture}))
  await page.addInitScript(()=>localStorage.setItem('otakuroom-language','en'))
  await page.setViewportSize({width:390,height:844})
  await page.goto(scenePath('p3'))
  await page.getByRole('button',{name:'Read using coins'}).click()
  await expect(page.locator('.reader-message')).toBeVisible()
  for(const key of ['PageDown','ArrowRight','PageUp','ArrowLeft']){
    await page.locator('.scene-reader').press(key)
    await expect(page).toHaveURL(scenePath('p3'),{timeout:1200})
  }
  const stage=await page.locator('.reader-stage').boundingBox()
  const y=stage!.y+50
  for(const [start,end] of [[280,90],[90,280]]){
    await swipeReader(page, browserName, [{x:start,y}, {x:end,y}])
    await expect(page).toHaveURL(scenePath('p3'))
  }
  expect(await page.evaluate(()=>localStorage.getItem('test-purchases'))).toBe('1')
  await page.getByRole('button',{name:'Next scene'}).click()
  await expect(page).toHaveURL(scenePath('p4'))
  await ordinaryScene(page,1)
  await expect(page.locator('.reader-stage img')).toBeVisible()
  expect(await page.evaluate(()=>localStorage.getItem('test-purchases'))).toBe('2')
})

test('a swipe started while recovering a page cannot turn into a purchase when the image arrives', async ({page, browserName})=>{
  const fixture=sequentialScenes.replace("return {layout:'stack',actions:[{id:'one',media:await image()}]}",`
    if(scene.identity==='p3' && intent!=='reload') return {layout:'stack',actions:[{id:'one',problem:'read'}]}
    if(intent==='reload') await new Promise(resolve=>window.finishRead=resolve)
    return {layout:'stack',actions:[{id:'one',media:await image()}]}`)
  await page.route('**/src/app/runtime.ts*', route=>route.fulfill({contentType:'text/javascript',body:fixture}))
  await page.addInitScript(()=>localStorage.setItem('otakuroom-language','en'))
  await page.setViewportSize({width:390,height:844})
  await page.goto(scenePath('p3'))
  await page.getByRole('button',{name:'Read using coins'}).click()
  await page.getByRole('button',{name:'Reload content'}).click()
  await page.waitForFunction(()=>Reflect.has(window,'finishRead'))
  const y=(await page.locator('.reader-stage').boundingBox())!.y+50
  await swipeReader(page, browserName, [{x:285,y}, {x:86,y}], async () => {
    await page.evaluate(()=>Reflect.get(window,'finishRead')())
    await expect(page.locator('.reader-stage img')).toBeVisible()
    await page.waitForFunction(()=>Object.keys(localStorage).some(key=>key.startsWith('otakuroom-last-read-v1:')))
  })
  await page.waitForTimeout(300)
  await expect(page).toHaveURL(scenePath('p3'),{timeout:1000})
  expect(await page.evaluate(()=>localStorage.getItem('test-purchases'))).toBe('1')
})

test('a held navigation key cannot spend its way through successive scenes', async ({page}) => {
  await page.route('**/src/app/runtime.ts*', route=>route.fulfill({contentType:'text/javascript',body:sequentialScenes}))
  await page.addInitScript(()=>localStorage.setItem('otakuroom-language','en'))
  await page.goto(scenePath('p3'))
  await page.getByRole('button',{name:'Read using coins'}).click()
  const stage = page.locator('.reader-stage img')
  await expect(stage).toBeVisible()
  for (const [key,index,before] of [['PageDown',4,1],['ArrowRight',5,2],['ArrowLeft',4,3],['PageUp',3,3]] as const) {
    await stage.evaluate((img:HTMLImageElement)=>img.decode())
    await page.keyboard.down(key)
    await expect(page).toHaveURL(scenePath('p'+index))
    if(before<3) await ordinaryScene(page,before)
    else expect(await purchases(page)).toBe(3)
    await expect(stage).toBeVisible()
    await expect(page.locator('.scene-reader')).toBeFocused()
    for(let repeat=0; repeat<4; repeat++) await page.keyboard.down(key)
    await page.keyboard.up(key)
    await expect(page).toHaveURL(scenePath('p'+index))
    await expect(stage).toBeVisible()
  }
  expect(await page.evaluate(()=>localStorage.getItem('test-purchases'))).toBe('3')
})

for (const close of [true,false]) {
  test('a first frame behind the gift dialog stays protected until visible, '+(close?'close':'reload'), async ({page}) => {
    const slow = fixtureModule.replace('return {layout:', 'await new Promise(resolve=>window.deliver=resolve);return {layout:')
    await page.route('**/src/app/runtime.ts*',route=>route.fulfill({contentType:'text/javascript',body:slow}))
    await page.addInitScript(()=>localStorage.setItem('otakuroom-language','en'))
    await page.setViewportSize({width:390,height:486})
    await page.goto(scenePath())
    await page.getByRole('button',{name:'Read using coins'}).click()
    await page.waitForFunction(()=>!!Reflect.get(window,'deliver'))
    await page.getByRole('button',{name:'Gift',exact:true}).click()
    await page.evaluate(()=>Reflect.get(window,'deliver')())
    await expect(page.locator('.reader-stage img')).toHaveJSProperty('complete',true)
    await expect(page.getByRole('dialog')).toBeVisible()
    const progress=()=>page.evaluate(()=>Object.keys(localStorage).some(k=>k.startsWith('otakuroom-last-read-v1')))
    expect(await progress()).toBe(false)
    if(close) {
      await page.keyboard.press('Escape')
      await expect.poll(progress).toBe(true)
    } else {
      await page.reload()
      await expect(page.getByText(/Access was granted in a different session/)).toBeVisible()
      await expect(page.getByRole('button',{name:'Read using coins'})).toHaveCount(0)
    }
    expect(await page.evaluate(()=>localStorage.getItem('test-purchases'))).toBe('1')
  })
}

test('a second click landing on a newly mounted Next button cannot unlock another scene', async ({page}) => {
  const delayed = sequentialScenes.replace('return {layout:',
    "if(scene.identity==='p4' && intent!=='reload') await new Promise(resolve=>window.releaseNextFrame=resolve);return {layout:")
  await page.route('**/src/app/runtime.ts*',route=>route.fulfill({contentType:'text/javascript',body:delayed}))
  await page.addInitScript(()=>localStorage.setItem('otakuroom-language','en'))
  await page.setViewportSize({width:390,height:844})
  await page.goto(scenePath('p3'))
  await page.getByRole('button',{name:'Read using coins'}).click()
  const next = page.getByRole('button',{name:'Next scene'})
  await expect(page.locator('.reader-stage img')).toBeInViewport()
  await expect(next).toBeEnabled()
  await page.clock.install()
  await page.clock.pauseAt(new Date(await page.evaluate(()=>Date.now()+1000)))
  // An admitted but still-loading scene has no slideshow or fullscreen
  // buttons. Hit the shifted Next at the same point while its frame is held.
  const before=(await next.boundingBox())!
  const x=before.x+before.width-2, y=before.y+before.height/2
  const onNext = (point: number) => next.evaluate((button, [x,y]) =>
    button.contains(document.elementFromPoint(x,y)), [point,y])
  expect(await onNext(x)).toBe(true)
  await page.mouse.click(x,y)
  await expect(page).toHaveURL(scenePath('p4'))
  await page.waitForFunction(()=>typeof Reflect.get(window,'releaseNextFrame')==='function')
  expect(await purchases(page)).toBe(2)
  await expect(page.locator('.reader-stage')).toHaveCount(0)
  const after=(await next.boundingBox())!
  const nextX=Math.max(x,after.x+2)
  expect(nextX).toBeLessThan(after.x+after.width)
  expect(Math.abs(nextX-x)).toBeLessThan(16)
  // Cross the old generic 400ms barrier, while the selected destination
  // still has not presented its first frame.
  await page.clock.fastForward(450)
  expect(await onNext(nextX)).toBe(true)
  await page.mouse.click(nextX,y)
  await expect(page).toHaveURL(scenePath('p4'))
  expect(await purchases(page)).toBe(2)
  await page.evaluate(()=>Reflect.get(window,'releaseNextFrame')())
  await expect(page.locator('.reader-stage img')).toBeVisible()
  await page.clock.fastForward(450)
  await next.click()
  await expect(page).toHaveURL(scenePath('p5'))
  await ordinaryScene(page,2)
  await expect(page.locator('.reader-stage img')).toBeVisible()
  expect(await page.evaluate(()=>localStorage.getItem('test-purchases'))).toBe('3')
})

for (const mode of ['toolbar','attachment','text','zoom','tall image']) test('navigation keys cannot buy a scene while using '+mode,async({page})=>{
  let fixture = sequentialScenes
  if (mode === 'text') fixture = fixture.replace('kind:0','kind:3').replace("layout:'stack',actions:[{id:'one',media:await image()}]",
    "layout:'text',actions:[{id:'one',media:new Blob(['A short note.'],{type:'text/plain'})}]")
  if (mode === 'attachment') fixture = separateAttachment(fixture.replace("layout:'stack'", "layout:'attachment'"))
  if (mode === 'tall image') {
    await page.setViewportSize({width:390,height:844})
    fixture = fixture.replace("return {layout:'stack',actions:[{id:'one',media:await image()}]}", `
      const canvas=new OffscreenCanvas(320,1800)
      canvas.getContext('2d').fillRect(0,0,320,1800)
      return {layout:'stack',actions:[{id:'one',media:await canvas.convertToBlob()}]}`)
  }
  await page.route('**/src/app/runtime.ts*', route=>route.fulfill({contentType:'text/javascript',body:fixture}))
  await page.addInitScript(()=>localStorage.setItem('otakuroom-language','en'))
  await page.goto(scenePath('p3'))
  await confirmScene(page,0)
  if (mode === 'attachment') await buyAttachment(page,1)
  const spent=mode==='attachment'?2:1
  await expect.poll(()=>page.evaluate(()=>Object.keys(localStorage).some(key=>key.startsWith('otakuroom-last-read-v1')))).toBe(true)
  const reader=page.locator('.scene-reader')
  const next=page.getByRole('button',{name:'Next scene'})
  if (mode === 'zoom') await page.getByRole('button',{name:'Zoom in'}).click()
  const image=reader.locator('.reader-stage img')
  if (mode === 'tall image') {
    // Simulate an older browser without container-relative height units.
    await image.evaluate(el=>el.style.maxHeight='none')
    expect(await reader.locator('.reader-stage').evaluate(el=>el.scrollHeight>el.clientHeight+1)).toBe(true)
  }
  const targets=mode === 'toolbar' ? [next, page.getByRole('button',{name:'Back to album'})] :
    mode === 'attachment' ? [page.locator('.reader-list .file'),reader] : [reader]
  for (const target of targets) {
    await target.focus()
    for (const key of ['PageDown','ArrowRight','ArrowLeft','PageUp']) await page.keyboard.press(key)
    await expect(target).toBeFocused()
    await expect(page).toHaveURL(scenePath('p3'))
  }
  expect(await purchases(page)).toBe(spent)
  if (mode === 'tall image') {
    const box=(await reader.locator('.reader-stage').boundingBox())!
    await page.mouse.move(box.x+box.width*.84,box.y+box.height*.4)
    await page.mouse.down()
    await page.mouse.move(box.x+box.width*.2,box.y+box.height*.4-40,{steps:6})
    await page.mouse.up()
    await expect(page).toHaveURL(scenePath('p3'))
    expect(await purchases(page)).toBe(spent)
    await image.evaluate(el=>el.style.removeProperty('max-height'))
    await reader.press('ArrowRight')
  } else await next.press('Enter')
  await expect(page).toHaveURL(scenePath('p4'))
  if (mode === 'attachment') {
    await confirmScene(page,spent)
    await buyAttachment(page,spent+1)
  } else await ordinaryScene(page,spent)
  await expect.poll(()=>purchases(page)).toBe(spent*2)
})

test('a swipe starting on a failed tile cannot spend on behalf of the visible page',async({page})=>{
  const fixture=sequentialScenes.replace("layout:'stack',actions:[{id:'one',media:await image()}]",
    "layout:'tileLeft',actions:[{id:'first',problem:'read'},{id:'second',media:await image()}]")
  await page.route('**/src/app/runtime.ts*',route=>route.fulfill({contentType:'text/javascript',body:fixture}))
  await page.addInitScript(()=>localStorage.setItem('otakuroom-language','en'))
  await page.setViewportSize({width:390,height:844})
  await page.goto(scenePath('p3'))
  await page.getByRole('button',{name:'Read using coins'}).click()
  await page.getByRole('button',{name:'Next image'}).click()
  await expect(page.locator('.reader-progress')).toHaveText('2 / 2')
  await expect.poll(()=>page.evaluate(()=>Object.keys(localStorage).some(key=>key.startsWith('otakuroom-last-read-v1')))).toBe(true)
  for (const [selector,scene,count] of [['.reader-message p','p3','1'],['.reader-stage img','p4','2']]) {
    const box=(await page.locator(selector).boundingBox())!
    await page.mouse.move(box.x+box.width*.9,box.y+box.height*.7)
    await page.mouse.down()
    await page.mouse.move(box.x+3,box.y+box.height*.7,{steps:5})
    await page.mouse.up()
    await expect(page).toHaveURL(scenePath(scene))
    if(scene==='p4') await ordinaryScene(page,1)
    await expect.poll(()=>page.evaluate(()=>localStorage.getItem('test-purchases'))).toBe(count)
  }
})

test('the default slideshow stops at a locked scene, including after an earlier paid run', async ({page}) => {
  await page.route('**/src/app/runtime.ts*', route=>route.fulfill({contentType:'text/javascript',body:sequentialScenes}))
  await page.addInitScript(()=>localStorage.setItem('otakuroom-language','en'))
  await page.goto(scenePath('p3'))
  await confirmScene(page,0)
  await expect(page.locator('.reader-stage img')).toBeInViewport()
  await page.clock.install()
  await startSlides(page,5)
  await page.getByRole('button',{name:'Stop slideshow'}).click()
  await startSlides(page,0)
  await page.clock.runFor(4400)
  await expect(page).toHaveURL(scenePath('p4'))
  await expect(page.getByTestId('confirm-scene')).toBeEnabled()
  await page.clock.runFor(12000)
  await expect(page.locator('.reader-end [aria-pressed=true]')).toHaveCount(0)
  expect(await purchases(page)).toBe(1)
})
