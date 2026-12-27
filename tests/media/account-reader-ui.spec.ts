import {expect,test} from '@playwright/test'
import { CID } from 'multiformats/cid'
import { sha256 } from 'multiformats/hashes/sha2'

import { fixtureModule } from './reader-fixture'

test('page controls stop at the scene boundary without spending on the next scene', async ({page}) => {
  const fixture=fixtureModule.replaceAll('actionNum:1','actionNum:2')
    .replace("actions:[{id:'one',media:await image()}]", "actions:[{id:'one',media:await image()},{id:'two',media:await image()}]")
    .replace("if(new TextDecoder().decode(body.sceneEncryptionData??body.attachmentEncryptionData)==='two')throw Error('fake response lost');", '')
  await page.route('**/src/browse-content.ts*', route=>route.fulfill({contentType:'text/javascript',body:fixture}))
  await page.addInitScript(()=>localStorage.setItem('otakuroom-language','en'))
  await page.goto('/album/view/fixture/scene/one')
  await page.getByRole('button',{name:'Read using coins'}).click()
  await expect(page.locator('.reader-stage img')).toBeVisible()
  const count=()=>page.evaluate(()=>Number(localStorage.getItem('test-purchases')??0))
  const next=page.getByRole('button',{name:'Next page'})
  await next.click()
  await expect(page.locator('.reader-progress')).toHaveText('2 / 2')
  await expect(next).toBeDisabled()
  await page.locator('.scene-reader').focus()
  await page.keyboard.press('ArrowRight')
  await expect(page).toHaveURL(/\/scene\/one$/)
  expect(await count()).toBe(1)
  await page.getByRole('button',{name:'Next scene'}).click()
  await expect(page).toHaveURL(/\/scene\/two$/)
  await expect(page.locator('.reader-stage img')).toBeVisible()
  expect(await count()).toBe(2)
})

test('RTL page keys stay within the scene while an actual touch swipe can cross it', async ({browser})=>{
  const context=await browser.newContext({hasTouch:true,viewport:{width:390,height:844}})
  try {
    const page=await context.newPage()
    const fixture=fixtureModule.replaceAll('actionNum:1','actionNum:2')
      .replace("layout:'stack',actions:[{id:'one',media:await image()}]", "layout:'tileRight',actions:[{id:'one',media:await image()},{id:'two',media:await image()}]")
      .replace("if(new TextDecoder().decode(body.sceneEncryptionData??body.attachmentEncryptionData)==='two')throw Error('fake response lost');", '')
    await page.route('**/src/browse-content.ts*',route=>route.fulfill({contentType:'text/javascript',body:fixture}))
    await page.addInitScript(()=>localStorage.setItem('otakuroom-language','en'))
    await page.goto('/album/view/fixture/scene/one')
    await page.getByRole('button',{name:'Read using coins'}).tap()
    const reader=page.locator('.scene-reader'),stage=page.locator('.reader-stage')
    await expect(stage.locator('img')).toHaveCount(2)
    await expect(page.getByRole('button',{name:'Previous page'})).toBeDisabled()
    await reader.focus();await page.keyboard.press('ArrowRight')
    await expect(page.locator('.reader-progress')).toHaveText('1 / 2')
    await page.keyboard.press('ArrowLeft')
    await expect(page.locator('.reader-progress')).toHaveText('2 / 2')
    await expect(page.getByRole('button',{name:'Next page'})).toBeDisabled()
    await page.keyboard.press('ArrowLeft')
    await expect(page).toHaveURL(/\/scene\/one$/)
    expect(await page.evaluate(()=>localStorage.getItem('test-purchases'))).toBe('1')
    const rect=(await stage.boundingBox())!,y=rect.y+rect.height/2,x=rect.x+rect.width/4
    const cdp=await context.newCDPSession(page)
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]})
    await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x+120,y}]})
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
    await expect(page).toHaveURL(/\/scene\/two$/)
    await expect(stage.locator('img')).toHaveCount(2)
    expect(await page.evaluate(()=>localStorage.getItem('test-purchases'))).toBe('2')
    await page.getByRole('button',{name:'Previous scene'}).click()
    await expect(page).toHaveURL(/\/scene\/one$/)
    await expect(stage.locator('img')).toHaveCount(2)
    expect(await page.evaluate(()=>localStorage.getItem('test-purchases'))).toBe('2')
  }finally{await context.close()}
})

test('only fresh reading gestures consume coins; history, reload and unknown targets do not replay',async({page})=>{
  await page.route('**/src/browse-content.ts*',route=>route.fulfill({contentType:'text/javascript',body:fixtureModule}))
  await page.addInitScript(()=>localStorage.setItem('otakuroom-language','en'))
  const count=()=>page.evaluate(()=>Number(localStorage.getItem('test-purchases')??0))
  const read=page.getByRole('button',{name:'Read using coins'})

  await page.goto('/album/view/fixture/scene/one')
  await expect(read).toBeVisible()
  expect(await count()).toBe(0)
  await page.goto('/album/view/fixture')
  await page.locator('a[href*="/scene/one"]').click()
  await expect(page.locator('.reader-stage img')).toBeVisible()
  await expect(page.locator('.reader-stage img')).toHaveAttribute('alt','Page 1')
  await page.locator('.account-panel > button').click()
  await expect(page.locator('.account-wallet p')).toHaveText('Last purchase: 1 Coin')
  expect(await count()).toBe(1)
  await page.reload()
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
  await page.evaluate(async()=>{
    const {accountSession}=await import('/src/account/browser.ts' as string) as typeof import('../../src/account/browser')
    const before=accountSession.authorizer()
    await accountSession.signIn('z'.repeat(32))
    await before({kind:'attachment',sourceAddress:'fixture',packet:'attachment',sceneIdentity:'one',sceneIpfsHash:'cid'}).then(()=>{throw Error('Old reader unexpectedly authorized')},()=>{})
  })
  expect(await count()).toBe(2)
})


test('foreground expiry recovers the same wallet; a rejected purchase waits for a new gesture',async({page})=>{
  await page.route('**/src/browse-content.ts*',route=>route.fulfill({contentType:'text/javascript',body:fixtureModule}))
  await page.addInitScript(()=>localStorage.setItem('otakuroom-language','en'))
  const count=(key:string)=>page.evaluate(key=>Number(localStorage.getItem(key)??0),key)
  await page.goto('/album/view/fixture/scene/one')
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

test('missing pinned reader resources are not reloaded or repurchased by the old page',async({page})=>{
  const missing=fixtureModule.replace(
    "import {accountSession,installAccountAdapter}",
    "import {NativeAssetUnavailableError} from '/src/media/native-assets.ts';import {accountSession,installAccountAdapter}",
  ).replace(
    "return {layout:'stack',actions:[{id:'one',media:await image()}]}",
    "throw new NativeAssetUnavailableError()",
  )
  await page.route('**/src/browse-content.ts*',route=>route.fulfill({contentType:'text/javascript',body:missing}))
  await page.addInitScript(()=>{
    localStorage.setItem('otakuroom-language','en')
    localStorage.setItem('test-page-loads',String(Number(localStorage.getItem('test-page-loads')??0)+1))
  })
  await page.goto('/album/view/fixture/scene/one')
  await page.getByRole('button',{name:'Read using coins'}).click()
  await expect(page.getByText('The reader resources for this page are unavailable.',{exact:false})).toBeVisible()
  await expect(page.getByRole('button',{name:'Read using coins'})).toHaveCount(0)
  await page.locator('.reader-pagination a').first().click()
  await expect(page.getByText('The reader resources for this page are unavailable.',{exact:false})).toBeVisible()
  expect(await page.evaluate(()=>[localStorage.getItem('test-purchases'),localStorage.getItem('test-page-loads')])).toEqual(['1','1'])
})

test('missing lazy canvas after authorization stops the old reader instead of replaying purchase',async({page})=>{
  const canvas=fixtureModule.replace(
    "return {layout:'stack',actions:[{id:'one',media:await image()}]}",
    "return {layout:'stack',actions:[{id:'one',canvas:{config:{},textures:[]}}]}",
  )
  await page.route('**/src/browse-content.ts*',route=>route.fulfill({contentType:'text/javascript',body:canvas}))
  await page.route('**/src/SharedCanvasReadOnly.vue*',route=>route.abort())
  await page.addInitScript(()=>{
    localStorage.setItem('otakuroom-language','en')
    localStorage.setItem('test-page-loads',String(Number(localStorage.getItem('test-page-loads')??0)+1))
  })
  await page.goto('/album/view/fixture/scene/one')
  await page.getByRole('button',{name:'Read using coins'}).click()
  await expect(page.getByText('The reader resources for this page are unavailable.',{exact:false})).toBeVisible()
  await expect(page.getByRole('button',{name:'Read using coins'})).toHaveCount(0)
  expect(await page.evaluate(()=>[localStorage.getItem('test-purchases'),localStorage.getItem('test-page-loads')])).toEqual(['1','1'])
})


for(const outcome of ['success','partial','denied','unknown']){
  test(`slideshow warns before automatically opening a paid scene; ${outcome} is not replayed`,async({page})=>{
    const fixture=fixtureModule
      .replaceAll('actionNum:1','actionNum:2')
      .replace('const image=async',outcome==='partial'
        ? "scenes.push({...scenes[1],identity:'three',ipfsHash:'scene-three'});const image=async" : 'const image=async')
      .replace("coinInfo:{coin:7}","coinInfo:{coin:Number(localStorage.getItem('test-wallet')??9)}")
      .replace("if(new TextDecoder().decode(body.sceneEncryptionData??body.attachmentEncryptionData)==='two')throw Error('fake response lost');",
        `const second=new TextDecoder().decode(body.sceneEncryptionData??body.attachmentEncryptionData)==='two';
         if(second && '${outcome}'==='denied')return response({buyResourceResponse:{errorNotEnoughCoin:true}});
         const balance=Number(localStorage.getItem('test-wallet')??9)-1;localStorage.setItem('test-wallet',String(balance));
         if(second && '${outcome}'==='unknown')throw Error('fake response lost');`)
      .replace("coinInfo:{coin:8},costCoin:1","coinInfo:{coin:balance},costCoin:1")
      .replace("actions:[{id:'one',media:await image()}]",`actions:[scene.identity==='two' && '${outcome}'==='partial' && intent!=='reload'
        ? {id:'one',problem:'read'} : {id:'one',media:await image()},{id:'two',media:await image()}]`)
    await page.route('**/src/browse-content.ts*',route=>route.fulfill({contentType:'text/javascript',body:fixture}))
    await page.addInitScript(()=>localStorage.setItem('otakuroom-language','en'))
    await page.goto('/album/view/fixture/scene/one')
    await page.getByRole('button',{name:'Read using coins'}).click()
    await expect(page.locator('.reader-stage img')).toBeVisible()
    const warning=page.getByText('Slideshow may spend coins to unlock subsequent scenes.')
    await expect(warning).toHaveCount(0)
    await page.clock.install()
    if(outcome==='success')await page.getByRole('button',{name:/Full screen/i}).click()
    await page.getByRole('button',{name:'Slideshow'}).click()
    await expect(warning).toBeVisible()
    if(outcome==='success'){
      await page.clock.runFor(3000)
      await expect(page.locator('.scene-reader')).toHaveClass(/tools-hidden/)
      await expect(warning).toBeVisible()
      await page.clock.runFor(1000)
    }else{
      await page.clock.runFor(4000)
    }
    await expect(page.locator('.reader-progress')).toHaveText('2 / 2')
    expect(await page.evaluate(()=>localStorage.getItem('test-purchases'))).toBe('1')
    await page.clock.runFor(4000)
    await expect(page).toHaveURL(/\/scene\/two$/)
    if(outcome==='success'){
      await expect(page.locator('.reader-stage img')).toBeVisible()
      await expect(page.getByRole('button',{name:'Slideshow'})).toHaveAttribute('aria-pressed','true')
      await page.clock.runFor(4000)
      await expect(page.locator('.reader-progress')).toHaveText('2 / 2')
      await expect(page.getByRole('button',{name:'Slideshow'})).toHaveAttribute('aria-pressed','false')
    }else if(outcome==='partial'){
      const play=page.getByRole('button',{name:'Slideshow'})
      await expect(play).toHaveAttribute('aria-pressed','false')
      await expect(warning).toHaveCount(0)
      await page.getByRole('button',{name:'Reload content'}).click()
      await expect(page.locator('.reader-stage img')).toBeVisible()
      await page.clock.runFor(9000)
      await expect(page).toHaveURL(/\/scene\/two$/)
      await expect(page.locator('.reader-progress')).toHaveText('1 / 2')
      await expect(play).toHaveAttribute('aria-pressed','false')
    }else{
      await expect(page.getByText(outcome==='denied'?'Not enough coins.':'The previous purchase could not be confirmed. It will not be repeated automatically.',{exact:true})).toBeVisible()
      if (outcome==='denied') {
        await expect(page.getByText('Check or refresh your balance in Account, or return to the album.')).toBeVisible()
        await expect(page.getByRole('link',{name:'Back to album'})).toBeVisible()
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

test('short landscape fullscreen keeps reader controls and the slideshow warning reachable', async ({ page }) => {
  const twoActions = fixtureModule.replaceAll('actionNum:1', 'actionNum:2')
    .replace("layout:'stack',actions:[{id:'one',media:await image()}]", "layout:'tileLeft',actions:[{id:'one',media:await image()},{id:'two',media:await image()}]")
  await page.route('**/src/browse-content.ts*', route => route.fulfill({ contentType:'text/javascript', body:twoActions }))
  await page.addInitScript(() => localStorage.setItem('otakuroom-language', 'en'))
  await page.goto('/album/view/fixture/scene/one')
  await page.getByRole('button', { name:'Read using coins' }).click()
  await expect(page.locator('.reader-stage img').first()).toBeVisible()
  await page.clock.install()
  const reader = page.locator('.scene-reader')
  const warning = page.getByText('Slideshow may spend coins to unlock subsequent scenes.')
  const cdp = await page.context().newCDPSession(page)
  const { windowId } = await cdp.send('Browser.getWindowForTarget')
  for (const width of [568, 667]) {
    // Chromium headless shell cannot resize an OS-fullscreen window.
    await expect.poll(async () => (await cdp.send('Browser.getWindowBounds', { windowId })).bounds.windowState).toBe('normal')
    await page.setViewportSize({ width, height:320 })
    await page.getByRole('button', { name:'Full screen' }).click()
    await expect(reader).toHaveClass(/\bfull\b/)
    await expect.poll(() => page.evaluate(() => document.fullscreenElement?.classList.contains('scene-reader'))).toBe(true)
    await reader.focus()
    await page.keyboard.press('Tab')
    const back = reader.getByRole('button', {name:'Back to album'})
    await expect(back).toBeFocused()
    await page.clock.runFor(2800)
    await expect(back).toBeFocused()
    await expect(back).toBeVisible()
    await expect(reader.getByRole('button', {name:'Next scene'})).toBeVisible()
    await page.getByLabel('Reading direction').selectOption('left')
    await page.getByRole('button', { name:'Slideshow' }).click()
    await expect(warning).toBeVisible()
    const geometry = await reader.evaluate(element => {
      const top = element.querySelector('.reader-head')!.getBoundingClientRect()
      const bottom = element.querySelector('.reader-footer')!.getBoundingClientRect()
      const stage = element.querySelector('.reader-stage')!.getBoundingClientRect()
      const warning = element.querySelector('.reader-slideshow-notice')!.getBoundingClientRect()
      return {
        width: window.innerWidth, height: window.innerHeight,
        fits: top.top >= 0 && bottom.bottom <= window.innerHeight && stage.height > 0 && warning.top >= 0 && warning.bottom <= window.innerHeight,
      }
    })
    expect(geometry).toEqual({ width, height: 320, fits: true })
    await page.clock.runFor(3000)
    await expect(reader).toHaveClass(/tools-hidden/)
    await expect(warning).toBeVisible()
    await expect(page.getByRole('button', { name:'Show controls' })).toBeVisible()
    await reader.focus()
    await expect(page.locator('.reader-footer')).toBeVisible()
    await page.getByRole('button', { name:'Slideshow' }).click()
    await expect(warning).toHaveCount(0)
    await reader.focus()
    await page.keyboard.press('Escape')
    await expect(reader).not.toHaveClass(/\bfull\b/)
    await expect.poll(() => page.evaluate(() => document.fullscreenElement)).toBeNull()
    await expect.poll(async () => (await cdp.send('Browser.getWindowBounds', { windowId })).bounds.windowState).toBe('normal')
    expect(await page.evaluate(() => localStorage.getItem('test-purchases'))).toBe('1')
  }
  await cdp.detach()
})

const groupedFixture = fixtureModule
  .replace("const source={", "const otherName='k51qzi5uqu5diawzktwy3wpi6urg11uya4ykceva88yde9j44fzcalo4nspjga';const source={")
  .replace("export const previewSourceNames=()=>[name],loadSourceNames=async()=>[name],", `export const previewSourceNames=(group='all')=>{
    const official=localStorage.getItem('test-source-revoked')==='yes'?[]:[name]
    return group==='official'?official:group==='great'?[otherName]:[...official,otherName]
  },loadSourceNames=async()=>previewSourceNames(),`)
  .replace("isProductionReading=()=>false", "isProductionReading=()=>true")
  .replace("export const loadSourceSummary=async()=>source,loadSource=async()=>({source,albums:[album]}),", `const featured={...source,sourceName:otherName,name:'Featured test source'}
    export const loadSourceSummary=async address=>address===otherName?featured:source,
      loadSource=async address=>address===otherName?{source:featured,albums:[{...album,identity:'featured',ipfsHash:'featured',sourceName:otherName,name:'Featured test album'}]}:{source,albums:[album]},`)

test('home limits itself to official sources and subscriptions while search includes featured sources',async({page})=>{
  await page.route('**/src/browse-content.ts*',route=>route.fulfill({contentType:'text/javascript',body:groupedFixture}))
  await page.addInitScript(()=>localStorage.setItem('otakuroom-language','en'))
  await page.goto('/')
  const tabs = page.getByRole('group',{name:'Sources'})
  const official = tabs.getByRole('button',{name:'Official sources'})
  const featured = tabs.getByRole('button',{name:'Featured sources'})
  const cards=page.locator('.source-grid .gallery-card')
  await expect(cards).toHaveCount(1)
  await official.click()
  await expect(cards).toContainText('Test source')
  await tabs.getByRole('button',{name:'Subscriptions'}).click()
  await expect(cards).toHaveCount(0)
  await expect(page.getByRole('link',{name:'Explore sources'})).toBeVisible()
  await tabs.getByRole('button',{name:'All',exact:true}).click()
  await expect(cards).toHaveCount(1)
  await page.getByRole('link',{name:'Search albums',exact:true}).click()
  const albums=page.locator('.album-grid .gallery-card')
  await expect(albums).toHaveCount(2)
  await featured.click()
  await expect(albums).toHaveCount(1)
  await expect(albums).toContainText('Featured test album')
  await official.click()
  await expect(albums).toHaveCount(1)
  await expect(albums).toContainText('Test album')
})

test('catalog retry preserves the current filter and does not confuse failure with an empty result', async ({page}) => {
  const fixture = groupedFixture.replace('loadSource=async address=>address===otherName?',
    "loadSource=async address=>address===otherName && localStorage.getItem('test-catalog-fail')==='yes'?Promise.reject(Error('Fixture source unavailable')):address===otherName?")
  await page.route('**/src/browse-content.ts*',route=>route.fulfill({contentType:'text/javascript',body:fixture}))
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
  await page.route('**/src/browse-content.ts*',route=>route.fulfill({contentType:'text/javascript',body:fixture}))
  await page.addInitScript(()=>localStorage.setItem('otakuroom-language','en'))
  const source='k51qzi5uqu5diwt9jtoj58nc0scd99g9jo8qruewwx8xyiybpqmdgv4horfgm6'
  const scene='/album/view/fixture/scene/one?source='+source
  const count=()=>page.evaluate(()=>Number(localStorage.getItem('test-purchases')??0))
  const save=page.getByRole('button',{name:'Save to favorites'})
  const remove=page.getByRole('button',{name:'Remove from favorites'})
  const app=page.getByRole('link',{name:'Open in OtakuRoom'})
  await page.setViewportSize({width:320,height:800})
  await page.goto(scene)
  await expect(save).toBeVisible()
  await expect(app).toHaveAttribute('href','https://go.otakuroom.net/album/view/fixture?scene=one')
  await save.click()
  await expect(remove).toHaveAttribute('aria-pressed','true')
  expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('otakuroom-favorites')!))).toEqual([{path:scene,title:'Test album · Scene one'}])
  expect(await count()).toBe(0)
  await page.getByRole('button',{name:'Read using coins'}).click()
  await expect(page.locator('.reader-stage img').first()).toBeVisible()
  const options=page.locator('.reader-options > summary')
  await options.click()
  await expect(app).toHaveAttribute('href','https://go.otakuroom.net/album/view/fixture?scene=one')
  await expect(remove).toBeVisible()
  await options.click()
  const language=page.locator('.language select')
  for (const locale of ['en','ja']) {
    await language.selectOption(locale)
    for (const width of [320,390]) {
      await page.setViewportSize({width,height:800})
      await page.evaluate(()=>window.scrollTo(0,0))
      const geometry=await page.locator('.scene-reader').evaluate(root=>{
        const bounds=(selector:string)=>root.querySelector(selector)!.getBoundingClientRect()
        const title=root.querySelector('.reader-title h1')!
        const progress=root.querySelector('.reader-title span')!
        const nav=document.querySelector('.site-nav')!.getBoundingClientRect()
        const tools=[...root.querySelectorAll('.reader-controls button:not(:disabled),.reader-controls input,.reader-controls select')]
        return {
          stageY:bounds('.reader-stage').top, stageHeight:bounds('.reader-stage').height,
          footerVisible:bounds('.reader-footer').bottom<=nav.top+1,
          titleVisible:title.scrollWidth<=title.clientWidth+1 && title.clientWidth>120,
          progressSingleLine:progress.getBoundingClientRect().height<=parseFloat(getComputedStyle(progress).fontSize)*1.6,
          toolsReachable:tools.every(tool=>{
            const rect=tool.getBoundingClientRect()
            return tool.contains(document.elementFromPoint(rect.x+rect.width/2,rect.y+rect.height/2))
          })
        }
      })
      expect(geometry.stageY).toBeLessThan(240)
      expect(geometry.stageHeight).toBeGreaterThan(200)
      expect(geometry).toMatchObject({footerVisible:true,titleVisible:true,progressSingleLine:true,toolsReachable:true})
    }
  }
  await language.selectOption('en')
  await options.click()
  await remove.click()
  await expect(save).toHaveAttribute('aria-pressed','false')
  expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('otakuroom-favorites')!))).toEqual([])
  await save.click()
  await options.click()
  await page.getByRole('link',{name:'Favorites',exact:true}).click()
  await page.getByRole('link',{name:'Test album · Scene one'}).click()
  await expect(page).toHaveURL(scene)
  await expect(page.getByRole('button',{name:'Read',exact:true})).toBeVisible()
  expect(await count()).toBe(1)
  await page.goto('/album/view/fixture?source='+source)
  const artwork=page.locator('.scene-grid .card-artwork').first()
  await expect(artwork.getByRole('button',{name:/Retry/})).toBeVisible()
  for (const width of [320,390]) {
    await page.setViewportSize({width,height:800})
    const geometry=await artwork.evaluate(element=>{
      const label=element.querySelector('.artwork-placeholder span')!.getBoundingClientRect()
      const retry=element.querySelector('button')!.getBoundingClientRect()
      const card=element.getBoundingClientRect()
      return {separated:label.bottom<=retry.top,usable:retry.height>=44&&retry.top>=card.top&&retry.bottom<=card.bottom}
    })
    expect(geometry).toEqual({separated:true,usable:true})
  }
})

test('continue reading saves only a successful scene for its account and returns to the manual read action',async({page})=>{
  await page.route('**/src/browse-content.ts*',route=>route.fulfill({contentType:'text/javascript',body:groupedFixture}))
  await page.addInitScript(()=>localStorage.setItem('otakuroom-language','en'))
  const source='k51qzi5uqu5diwt9jtoj58nc0scd99g9jo8qruewwx8xyiybpqmdgv4horfgm6'
  const count=()=>page.evaluate(()=>Number(localStorage.getItem('test-purchases')??0))
  const continuation=page.getByRole('heading',{name:'Continue reading'})
  const read=page.getByRole('button',{name:'Read using coins'})
  const history=page.getByRole('link',{name:'History',exact:true})

  await page.goto('/album/view/fixture/scene/one?source='+source)
  await expect(read).toBeVisible()
  await history.click()
  await expect(continuation).toHaveCount(0)
  expect(await count()).toBe(0)
  await page.goto('/album/view/fixture/scene/one?source='+source)
  await expect(read).toBeVisible()
  await page.evaluate(()=>localStorage.setItem('test-denied','yes'))
  await read.click()
  await expect(page.getByText('Reading was not authorized.',{exact:false})).toBeVisible()
  await history.click()
  await expect(continuation).toHaveCount(0)
  expect(await count()).toBe(0)

  await page.goto('/album/view/fixture/scene/one?source='+source)
  await read.click()
  await expect(page.locator('.reader-stage img')).toBeVisible()
  expect(await count()).toBe(1)
  await history.click()
  await expect(continuation).toBeVisible()
  await page.getByRole('link',{name:'Test album · Scene one',exact:true}).click()
  await expect(page.getByRole('button',{name:'Read',exact:true})).toBeVisible()
  expect(await count()).toBe(1)

  await page.goto('/album/view/fixture/scene/two?source='+source)
  await read.click()
  await expect(page.getByText('The previous purchase could not be confirmed. It will not be repeated automatically.')).toBeVisible()
  await history.click()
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
  await expect(page.getByRole('heading',{name:'History'})).toBeVisible()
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
    await page.route('**/src/browse-content.ts*',route=>route.fulfill({contentType:'text/javascript',body:fixture}))
    await page.addInitScript(()=>localStorage.setItem('otakuroom-language','en'))
    await page.goto('/album/view/fixture/scene/one')
    await page.getByRole('button',{name:'Read using coins'}).click()
    if(outcome==='failed'){
      await expect(page.getByRole('button',{name:'Reload content'})).toBeVisible()
    }else{
      await page.waitForFunction(()=>Reflect.get(window,'fixtureDecodeStarted')===true)
    }
    await page.getByRole('link',{name:'History',exact:true}).click()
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
  await page.route('**/src/browse-content.ts*',route=>route.fulfill({contentType:'text/javascript',body:fixtureModule}))
  await page.addInitScript(()=>localStorage.setItem('otakuroom-language','en'))
  await page.goto('/search')
  await expect(page.getByRole('link',{name:/Test album/})).toBeVisible()
  const search=page.locator('.catalog-search input')
  const clear=page.getByRole('button',{name:'Clear filters'})
  await search.fill('zzzzzzzzzzzz')
  await expect(page.getByText('No matching results.')).toBeVisible()
  await expect(page.locator('.advanced-filters')).not.toHaveAttribute('open')
  await expect(clear).toBeVisible()
  await clear.click()
  await expect(page.getByRole('link',{name:/Test album/})).toBeVisible()
  await page.getByRole('button',{name:'Filters',exact:true}).click()
  const minimum=page.getByRole('spinbutton',{name:'Minimum scenes'})
  const maximum=page.getByRole('spinbutton',{name:'Maximum scenes'})
  await minimum.fill('10')
  await maximum.fill('2')
  await expect(page.getByRole('alert')).toHaveText('Minimum scenes cannot exceed maximum scenes.')
  await expect(minimum).toHaveAttribute('aria-invalid','true')
  await expect(maximum).toHaveAttribute('aria-invalid','true')
  await page.getByRole('dialog').getByRole('button',{name:'Clear filters'}).click()
  await expect(page.getByRole('alert')).toHaveCount(0)
  await page.getByRole('button',{name:'Apply',exact:true}).click()
  await expect(page.getByRole('link',{name:/Test album/})).toBeVisible()
})

test('return from reading to the same album scene filters without carrying them to another album',async({page})=>{
  const fixture=fixtureModule.replace('albums:[album]','albums:[album,{...album,identity:"other",ipfsHash:"other",name:"Second album"}]')
    .replace("ipfsHash:'scene-two',version:1,kind:0", "ipfsHash:'scene-two',version:1,kind:2")
    .replace('loadAlbum=async()=>({source,album,scenes})','loadAlbum=async(cid)=>({source,album:cid==="other"?{...album,identity:"other",ipfsHash:"other",name:"Second album"}:album,scenes})')
  await page.route('**/src/browse-content.ts*',route=>route.fulfill({contentType:'text/javascript',body:fixture}))
  await page.addInitScript(()=>localStorage.setItem('otakuroom-language','en'))
  await page.goto('/album/view/fixture')
  await page.getByRole('button',{name:'Image',exact:true}).click()
  const query=page.locator('.list-filter[type=search]')
  await query.fill('Scene one')
  await expect(page.locator('.scene-grid li')).toHaveCount(1)
  await page.getByRole('link',{name:/Scene one/}).click()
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
  const fixture=fixtureModule
    .replace('previewSourceNames=()=>[name],loadSourceNames=async()=>[name]','previewSourceNames=()=>["slow","fast","fail"],loadSourceNames=async()=>["slow","fast","fail"]')
    .replace('loadSource=async()=>({source,albums:[album]})', `loadSource=async(address)=>{
      const generation=localStorage.getItem("fixture-generation")??"old"
      if(address==="slow") await new Promise(resolve=>{window.fixtureRelease??={};window.fixtureRelease[generation]=resolve})
      if(address==="fail") throw Error("Synthetic source failure")
      const names=address==="fast"?["Alpha "+generation,"Beta "+generation]:["Slow "+generation]
      return {source:{...source,sourceName:address,name:address},albums:names.map((name,i)=>({...album,identity:address+generation+i,ipfsHash:address+generation+i,sourceName:address,name}))}
    }`)
  await page.route('**/src/browse-content.ts*',route=>route.fulfill({contentType:'text/javascript',body:fixture}))
  await page.addInitScript(()=>localStorage.setItem('otakuroom-language','en'))
  await page.goto('/search')
  const cards=page.locator('.album-grid .card-meta strong')
  const query=page.locator('.catalog-search input')
  await expect(cards).toHaveText(['Alpha old','Beta old'])
  await expect(page.locator('.loading-panel')).toBeVisible()
  await query.fill('Beta old')
  await expect(cards.first()).toHaveText('Beta old')
  await expect(query).toBeFocused()
  await page.getByRole('link',{name:'Browse',exact:true}).first().click()
  await page.evaluate(()=>localStorage.setItem('fixture-generation','new'))
  await page.getByRole('link',{name:'Search albums',exact:true}).click()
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
  const source='k51qzi5uqu5diwt9jtoj58nc0scd99g9jo8qruewwx8xyiybpqmdgv4horfgm6'
  const cid=CID.createV1(0x55,await sha256.digest(new TextEncoder().encode('synthetic public album'))).toString()
  const fixture=groupedFixture.replace("ipfsHash:'fixture'","ipfsHash:'"+cid+"'")
    .replaceAll('actionNum:1','actionNum:2')
    .replace("actions:[{id:'one',media:await image()}]","actions:[{id:'one',media:await image()},{id:'two',media:await image()}]")
  await page.route('**/src/browse-content.ts*',route=>route.fulfill({contentType:'text/javascript',body:fixture}))
  await page.addInitScript(()=>{
    localStorage.setItem('otakuroom-language','en')
    Object.defineProperty(navigator,'clipboard',{value:{writeText:async(value:string)=>localStorage.setItem('test-copy',value)}})
  })
  await page.setViewportSize({width:667,height:375})
  await page.goto('/album/view/'+cid+'/scene/one?source='+source)
  await expect(page.locator('.site-header')).toBeVisible()
  await page.getByRole('button',{name:'Read using coins'}).click()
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
      const controls=[...root.querySelectorAll('.reader-head > button,.reader-options>summary,.reader-thumb,.reader-controls button:not(:disabled),.reader-controls input,.reader-controls select')]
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
    await expect(page.locator('.reader-stage img')).toHaveAttribute('src',priorFrame!)
    const geometry=await reader.locator('.reader-stage').evaluate(el=>({width:el.clientWidth,height:el.clientHeight,document:document.documentElement.scrollWidth}))
    expect(geometry.height).toBeGreaterThan(150)
    expect(geometry.width).toBeLessThanOrEqual(1360)
    expect(geometry.document).toBeLessThanOrEqual(width)
    expect(await page.evaluate(()=>localStorage.getItem('test-purchases'))).toBe('1')
  }
  await page.setViewportSize({width:844,height:390})
  const options=reader.locator('.reader-options>summary')
  const share=reader.locator('button.publication-share')
  await options.click()
  await share.click()
  const expected='https://web.otakuroom.net/album/view/'+cid+'/scene/one?source='+source
  await page.getByRole('button',{name:'Copy link'}).click()
  expect(await page.evaluate(()=>localStorage.getItem('test-copy'))).toBe(expected)
  const x=await page.getByRole('link',{name:'X',exact:true}).getAttribute('href')
  expect(new URL(x!).searchParams.get('url')).toBe(expected)
  await share.focus()
  await page.keyboard.press('ArrowRight')
  await expect(reader.locator('.reader-progress')).toHaveText('2 / 2')
  await page.keyboard.press('Escape')
  await page.keyboard.press('Escape')
  await expect(options).toBeFocused()
  expect(await page.evaluate(()=>localStorage.getItem('test-purchases'))).toBe('1')
  await page.getByRole('button',{name:'Back to album'}).click()
  await expect(page.locator('.site-header')).toBeVisible()
  await expect(page.locator('.site-nav')).toBeVisible()
  await expect(page.getByRole('link',{name:'Browse',exact:true}).first()).toHaveAttribute('aria-current','location')
})

test('changing accounts during navigation cannot spend from the replacement wallet', async ({page}) => {
  const delayed = fixtureModule.replace('loadAlbum=async()=>({source,album,scenes})',
    "loadAlbum=async()=>{if(location.pathname.includes('/scene/'))await new Promise(resolve=>window.releaseAlbum=resolve);return {source,album,scenes}}")
  await page.route('**/src/browse-content.ts*',route=>route.fulfill({contentType:'text/javascript',body:delayed}))
  await page.addInitScript(()=>localStorage.setItem('otakuroom-language','en'))
  await page.goto('/album/view/fixture')
  await expect(page.locator('.account-panel > button')).toHaveText(/9 Coins/)
  await page.locator('a[href*="/scene/one"]').click()
  await page.waitForFunction(()=>!!Reflect.get(window,'releaseAlbum'))
  await page.evaluate(async()=>{
    const {accountSession} = await import('/src/account/browser.ts' as string)
    await accountSession.signIn('z'.repeat(32))
    Reflect.get(window,'releaseAlbum')()
  })
  await expect(page.getByRole('button',{name:'Read using coins'})).toBeVisible()
  expect(await page.evaluate(()=>localStorage.getItem('test-purchases'))).toBeNull()
})

test('a second tab cannot queue an overlapping debit before the first reader sends', async ({context,page}) => {
  const delayed = fixtureModule.replace('await accountSession.authorizer(',
    "await new Promise(resolve=>window.releaseScene=resolve);await accountSession.authorizer(")
  await context.route('**/src/browse-content.ts*',route=>route.fulfill({contentType:'text/javascript',body:delayed}))
  await context.addInitScript(()=>localStorage.setItem('otakuroom-language','en'))
  const path='/album/view/fixture/scene/one'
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

const delayedDirectory = fixtureModule.replace('loadAlbum=async()=>({source,album,scenes})',
  "loadAlbum=async()=>{if(location.pathname.includes('/scene/'))await new Promise(resolve=>window.releaseAlbum=resolve);return {source,album,scenes}}")

test('the first click reserves a scene while its directory is still pending', async ({context,page}) => {
  await context.route('**/src/browse-content.ts*',route=>route.fulfill({contentType:'text/javascript',body:delayedDirectory}))
  await context.addInitScript(()=>localStorage.setItem('otakuroom-language','en'))
  const other = await context.newPage()
  for (const tab of [page,other]) {
    await tab.goto('/album/view/fixture')
    await expect(tab.locator('.account-panel > button')).toHaveText(/Coins/)
    await tab.locator('a[href*="/scene/one"]').click()
    await tab.waitForFunction(()=>!!Reflect.get(window,'releaseAlbum'))
  }
  await other.evaluate(()=>Reflect.get(window,'releaseAlbum')())
  await expect(other.getByText(/open in another tab/)).toBeVisible()
  await page.evaluate(()=>Reflect.get(window,'releaseAlbum')())
  await expect(page.locator('.reader-stage img')).toBeVisible()
  await page.getByRole('button',{name:'Back to album'}).click()
  await other.getByRole('button',{name:'Check access'}).click()
  await expect(other.getByRole('button',{name:'Read using coins'})).toBeVisible()
  expect(await page.evaluate(()=>localStorage.getItem('test-purchases'))).toBe('1')
})

test('opening and closing the gift panel during a delayed scene transition cancels consent', async ({page}) => {
  await page.route('**/src/browse-content.ts*',route=>route.fulfill({contentType:'text/javascript',body:delayedDirectory}))
  await page.addInitScript(()=>localStorage.setItem('otakuroom-language','en'))
  await page.goto('/album/view/fixture')
  await expect(page.getByRole('button',{name:'Gifts'})).toBeVisible()
  await page.locator('a[href*="/scene/one"]').click()
  await page.waitForFunction(()=>!!Reflect.get(window,'releaseAlbum'))
  await page.getByRole('button',{name:'Gifts'}).click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.keyboard.press('Escape')
  await page.evaluate(()=>Reflect.get(window,'releaseAlbum')())
  await expect(page.getByRole('button',{name:'Read using coins'})).toBeVisible()
  expect(await page.evaluate(()=>localStorage.getItem('test-purchases'))).toBeNull()
})

test('a background transition before an attachment cannot reuse scene consent', async ({page}) => {
  const paused = fixtureModule.replace('return {layout:', `
    await new Promise(resolve=>window.releaseAttachment=resolve)
    await accountSession.authorizer(beforeSend,intent)({kind:'attachment',sourceAddress:name,packet:btoa('file'),sceneIdentity:scene.identity,sceneIpfsHash:scene.ipfsHash},signal)
    return {layout:`)
  await page.route('**/src/browse-content.ts*',route=>route.fulfill({contentType:'text/javascript',body:paused}))
  await page.addInitScript(()=>localStorage.setItem('otakuroom-language','en'))
  await page.goto('/album/view/fixture/scene/one')
  await page.getByRole('button',{name:'Read using coins'}).click()
  await page.waitForFunction(()=>!!Reflect.get(window,'releaseAttachment'))
  await page.evaluate(()=>{
    window.dispatchEvent(new PageTransitionEvent('pagehide',{persisted:true}))
    window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true}))
    Reflect.get(window,'releaseAttachment')()
  })
  await expect(page.getByRole('button',{name:'Read',exact:true})).toBeVisible()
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
  await page.route('**/src/browse-content.ts*',route=>route.fulfill({contentType:'text/javascript',body:panorama}))
  await page.addInitScript(()=>localStorage.setItem('otakuroom-language','en'))
  await page.goto('/album/view/fixture/scene/one')
  await page.getByRole('button',{name:'Read using coins'}).click()
  const image = page.locator('.reader-stage img')
  const stage = page.locator('.reader-stage')
  await expect(image).toHaveJSProperty('naturalWidth',1200)
  const {x,y,width,height} = (await stage.boundingBox())!
  const centerY = y + height / 2
  const centerX = x + width / 2
  for (let i=0; i<8; i++) await page.getByRole('button',{name:'Zoom in'}).click()
  const large = (await image.boundingBox())!
  expect(Math.abs(large.y+large.height/2 - centerY)).toBeLessThan(2)
  expect(Math.abs(large.x+large.width/2 - centerX)).toBeLessThan(2)
  await page.getByRole('button',{name:'Reset zoom'}).click()
  const target = Math.round(x + width * .75)
  const before = (await image.boundingBox())!
  await page.mouse.move(target, centerY)
  await page.keyboard.down('Control')
  await page.mouse.wheel(0, -60)
  await page.keyboard.up('Control')
  await expect(page.getByText('125%')).toBeVisible()
  const after = (await image.boundingBox())!
  expect((target-after.x)/after.width).toBeCloseTo((target-before.x)/before.width,2)
  expect(await page.evaluate(()=>localStorage.getItem('test-purchases'))).toBe('1')
})

for (const layout of ['tileTop', 'tileLeft', 'tileRight']) test(`${layout} keeps a zoomed retry visible and reuses the grant`, async ({page}) => {
  await page.setViewportSize({width:320,height:740})
  const partial = fixtureModule.replace("return {layout:'stack',actions:[{id:'one',media:await image()}]}",`
    const invalid=new Blob(['bad'],{type:'image/png'})
    return {layout:'${layout}',actions:[{id:'one',media:intent==='reload'?await image():invalid},{id:'two',media:await image()}]}`)
  await page.route('**/src/browse-content.ts*',route=>route.fulfill({contentType:'text/javascript',body:partial}))
  await page.addInitScript(()=>localStorage.setItem('otakuroom-language','en'))
  await page.goto('/album/view/fixture/scene/one')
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
  for (let i=0; i<8; i++) await page.getByRole('button',{name:'Zoom in'}).click()
  await expect(page.getByText('300%')).toBeVisible()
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
  await expect(page.locator('.reader-thumb img').first()).toBeVisible()
  await expect(page.locator('.reader-stage img')).toHaveCount(2)
  await expect(page.locator('.reader-stage img').nth(1)).toHaveAttribute('src',sibling!)
  await expect.poll(progress).toBe(1)
  expect(await page.evaluate(()=>localStorage.getItem('test-purchases'))).toBe('1')
})

test('repairing the second page keeps the chosen page, zoom, first image and existing grant',async({page})=>{
  await page.setViewportSize({width:390,height:844})
  const partial = fixtureModule.replace('scene,signal,intent,beforeSend)', 'scene,signal,intent,beforeSend,retryId)')
    .replace("return {layout:'stack',actions:[{id:'one',media:await image()}]}",`
      if (intent === 'reload') {
        if (retryId !== 'two') throw Error('Expected one page')
        return {layout:'stack',actions:[{id:'two',media:await image()}]}
      }
      return {layout:'stack',actions:[{id:'one',media:await image()},{id:'two',problem:'read'}]}`)
  await page.route('**/src/browse-content.ts*',route=>route.fulfill({contentType:'text/javascript',body:partial}))
  await page.addInitScript(()=>localStorage.setItem('otakuroom-language','en'))
  await page.goto('/album/view/fixture/scene/one')
  await page.getByRole('button',{name:'Read using coins'}).click()
  const thumb=page.locator('.reader-thumb').first().locator('img')
  const first=await thumb.getAttribute('src')
  await page.locator('.reader-thumb').nth(1).click()
  await page.getByRole('button',{name:'Zoom in'}).click()
  await expect(page.locator('.reader-message')).toBeInViewport({ratio:1})
  expect(await page.locator('.reader-stage').evaluate(el=>el.scrollWidth-el.clientWidth)).toBe(0)
  await page.getByRole('button',{name:'Reload content'}).click()
  await expect(page.locator('.reader-stage img')).toBeVisible()
  await expect(page.locator('.reader-progress')).toHaveText('2 / 2')
  await expect(page.getByText('125%')).toBeVisible()
  await expect(thumb).toHaveAttribute('src',first!)
  const stage=page.locator('.reader-stage')
  for (let i=0; i<7; i++) await page.getByRole('button',{name:'Zoom in'}).click()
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
    await page.route('**/src/browse-content.ts*',route=>route.fulfill({contentType:'text/javascript',body:fixture}))
    await page.addInitScript(()=>localStorage.setItem('otakuroom-language','en'))
    await page.goto('/album/view/fixture/scene/one')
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
        const content=document.createElement('span');content.textContent=control.textContent;control.replaceChildren(content)
      }
    })
    const counts=()=>page.evaluate(()=>Reflect.get(window,'recoveryGestures'))
    await link.locator('span').click()
    await expect.poll(counts).toEqual({links:1,captures:0})
    await link.locator('span').tap()
    await expect.poll(counts).toEqual({links:2,captures:0})
    await link.focus();await page.keyboard.press('Shift+Tab');await page.keyboard.press('Tab')
    await expect(link).toBeFocused();await link.press('Enter')
    await expect.poll(counts).toEqual({links:3,captures:0})
    await retry.locator('span').click()
    await expect(stage.locator('img')).toBeVisible()
    await expect(page).toHaveURL(/\/scene\/one$/)
    expect(await page.evaluate(()=>localStorage.getItem('test-purchases'))).toBe('1')
    expect(await counts()).toEqual({links:3,captures:0})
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
  await page.route('**/src/browse-content.ts*',route=>route.fulfill({contentType:'text/javascript',body:mixed}))
  await page.addInitScript(()=>localStorage.setItem('otakuroom-language','en'))
  await page.goto('/album/view/fixture/scene/one')
  await page.getByRole('button',{name:'Read using coins'}).click()
  const message=page.locator('.reader-message')
  for(const [lang,labels] of [
    ['en',['Network read failed.','This page could not be decoded.','This content is damaged.','This browser cannot display this format.']],
    ['cn',['网络读取失败。','此页解码失败。','内容已损坏','当前浏览器不支持此格式。']],
    ['tw',['網路讀取失敗。','此頁解碼失敗。','內容已損壞','目前的瀏覽器不支援此格式。']],
    ['ja',['ネットワークの読み込みに失敗しました。','このページをデコードできません。','コンテンツが破損','この形式はブラウザーで表示できません。']],
  ] as const){
    await page.locator('.language select').selectOption(lang)
    for(const [index,label] of labels.entries()){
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
  await page.route('**/src/browse-content.ts*',route=>route.fulfill({contentType:'text/javascript',body:mixed}))
  await page.addInitScript(()=>localStorage.setItem('otakuroom-language','en'))
  await page.goto('/album/view/fixture/scene/one')
  await page.getByRole('button',{name:'Read using coins'}).click()
  await expect(page.locator('.reader-stage img')).toBeVisible()
  await page.clock.install()
  const play=page.getByRole('button',{name:'Slideshow'})
  await play.click()
  await page.clock.runFor(12000)
  await expect(play).toHaveAttribute('aria-pressed','false')
  await expect(play).toBeDisabled()
  await expect(page.locator('.reader-slideshow-notice')).toBeEmpty()
  await expect(page.locator('.reader-progress')).toHaveText('2 / 3')
  await expect(page.locator('.scene-reader')).toBeFocused()
  await page.keyboard.press('ArrowRight')
  await expect(page.locator('.reader-progress')).toHaveText('3 / 3')
  expect(await page.evaluate(()=>localStorage.getItem('test-purchases'))).toBe('1')
})

test('a verified frame waits for the same catalog to return before saving progress', async ({page}) => {
  const temporary = fixtureModule
    .replace("import {accountSession,", "import {accountState,accountSession,")
    .replace('const name=', 'let valid=true;const name=')
    .replace('previewSourceNames=()=>[name]', 'previewSourceNames=()=>accountState.value && valid?[name]:[]')
    .replace('return {layout:', "valid=false;window.restoreCatalog=()=>{valid=true;accountState.value={...accountState.value}};return {layout:")
  await page.route('**/src/browse-content.ts*',route=>route.fulfill({contentType:'text/javascript',body:temporary}))
  await page.addInitScript(()=>localStorage.setItem('otakuroom-language','en'))
  await page.goto('/album/view/fixture/scene/one')
  await page.getByRole('button',{name:'Read using coins'}).click()
  await expect(page.locator('.reader-stage img')).toBeVisible()
  const progress=()=>page.evaluate(()=>Object.keys(localStorage).filter(k=>k.startsWith('otakuroom-last-read-v1')).length)
  expect(await progress()).toBe(0)
  await page.evaluate(()=>Reflect.get(window,'restoreCatalog')())
  await expect.poll(progress).toBe(1)
  expect(await page.evaluate(()=>localStorage.getItem('test-purchases'))).toBe('1')
})

const sequentialScenes = fixtureModule.replace('loadAlbum=async()=>({source,album,scenes})',
    `loadAlbum=async()=>({source,album,scenes:Array.from({length:9},(_,i)=>({
      ...scenes[0],identity:'p'+i,ipfsHash:'page-'+i,bookmark:'Frame '+i
    }))})`)

for (const layout of ['text','attachment']) test(`page keys scroll a long ${layout} without buying another scene`, async ({page}) => {
  const fixture=sequentialScenes.replace("layout:'stack',actions:[{id:'one',media:await image()}]",
    `layout:'${layout}',actions:[{id:'one',media:new Blob(['Long paragraph.\\n'.repeat(180)],{type:'text/plain'})}]`)
  await page.route('**/src/browse-content.ts*', route=>route.fulfill({contentType:'text/javascript',body:fixture}))
  await page.addInitScript(()=>localStorage.setItem('otakuroom-language','en'))
  if (layout==='text') await page.setViewportSize({width:390,height:844})
  await page.goto('/album/view/fixture/scene/p3')
  await page.getByRole('button',{name:'Read using coins'}).click()
  const stage=page.locator('.reader-stage')
  await expect(stage.locator('.reader-text')).toBeVisible()
  await page.locator('.scene-reader').focus()
  await page.keyboard.press('PageDown')
  await expect(page).toHaveURL(/\/scene\/p3$/)
  const fraction=await stage.evaluate(el=>el.scrollTop/el.clientHeight)
  expect(fraction).toBeGreaterThan(.8)
  expect(fraction).toBeLessThan(1)
  await page.keyboard.press('PageUp')
  await page.keyboard.press('PageUp')
  expect(await stage.evaluate(el=>el.scrollTop)).toBe(0)
  await stage.evaluate(el=>el.scrollTop=el.scrollHeight)
  await page.keyboard.down('PageDown')
  await page.keyboard.down('PageDown')
  await page.keyboard.up('PageDown')
  await expect(page).toHaveURL(/\/scene\/p3$/)
  expect(await page.evaluate(()=>localStorage.getItem('test-purchases'))).toBe('1')
})

test('portrait pages fit the reading area, keep RTL in single mode and scroll inside long views', async ({page}) => {
  const fixture=sequentialScenes.replace("return {layout:'stack',actions:[{id:'one',media:await image()}]}",`
    const art=new OffscreenCanvas(600,1600)
    art.getContext('2d').fillRect(0,0,600,1600)
    const media=await art.convertToBlob()
    return {layout:'tileRight',actions:[{id:'one',media},{id:'two',media}]}`)
  await page.route('**/src/browse-content.ts*', route=>route.fulfill({contentType:'text/javascript',body:fixture}))
  await page.addInitScript(()=>localStorage.setItem('otakuroom-language','en'))
  await page.goto('/album/view/fixture/scene/p3')
  await page.getByRole('button',{name:'Read using coins'}).click()
  const direction=page.getByLabel('Reading direction')
  const stage=page.locator('.reader-stage')
  const reader=page.locator('.scene-reader')
  await direction.selectOption('single')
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
  await image.evaluate((el:HTMLImageElement)=>{el.style.maxHeight='none'})
  await stage.scrollIntoViewIfNeeded()
  const box=(await stage.boundingBox())!, x=box.x+box.width/4, y=box.y+box.height*.7
  const cdp=await page.context().newCDPSession(page)
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]})
  await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y:y-35}]})
  await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x+120,y:y-55}]})
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
  await cdp.detach()
  expect(await stage.evaluate(el=>el.scrollTop)).toBeGreaterThan(0)
  await image.evaluate((el:HTMLImageElement)=>el.style.removeProperty('max-height'))
  await page.getByRole('button',{name:'Zoom in'}).click()
  await stage.evaluate(el=>el.scrollTop=0)
  await reader.press('PageDown')
  expect(await stage.evaluate(el=>el.scrollTop)).toBeGreaterThan(0)
  await direction.selectOption('cascade')
  await stage.evaluate(el=>el.scrollTop=el.scrollHeight)
  await reader.press('PageDown')
  await expect(page).toHaveURL(/\/scene\/p3$/)
  expect(await page.evaluate(()=>localStorage.getItem('test-purchases'))).toBe('1')
  await direction.selectOption('single')
  await page.getByRole('button',{name:'Next scene'}).click()
  await expect(page).toHaveURL(/\/scene\/p4$/)
  await expect(direction).toHaveValue('single')
  expect(await page.evaluate(()=>localStorage.getItem('test-purchases'))).toBe('2')
})

test('shortcuts and swipes cannot purchase from an unreadable page but explicit navigation remains available',async({page})=>{
  const fixture=sequentialScenes.replace("actions:[{id:'one',media:await image()}]",
    "actions:[scene.identity==='p3'?{id:'one',problem:'read'}:{id:'one',media:await image()}]")
  await page.route('**/src/browse-content.ts*', route=>route.fulfill({contentType:'text/javascript',body:fixture}))
  await page.addInitScript(()=>localStorage.setItem('otakuroom-language','en'))
  await page.setViewportSize({width:390,height:844})
  await page.goto('/album/view/fixture/scene/p3')
  await page.getByRole('button',{name:'Read using coins'}).click()
  await expect(page.locator('.reader-message')).toBeVisible()
  for(const key of ['PageDown','ArrowRight','PageUp','ArrowLeft']){
    await page.locator('.scene-reader').press(key)
    await expect(page).toHaveURL(/scene\/p3$/,{timeout:1200})
  }
  const stage=await page.locator('.reader-stage').boundingBox()
  const cdp=await page.context().newCDPSession(page)
  const y=stage!.y+50
  for(const [start,end] of [[280,90],[90,280]]){
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:start,y}]})
    await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:end,y}]})
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
    await expect(page).toHaveURL(/scene\/p3$/)
  }
  await cdp.detach()
  expect(await page.evaluate(()=>localStorage.getItem('test-purchases'))).toBe('1')
  await page.getByRole('button',{name:'Next scene'}).click()
  await expect(page.locator('.reader-stage img')).toBeVisible()
  await expect(page).toHaveURL(/scene\/p4$/)
  expect(await page.evaluate(()=>localStorage.getItem('test-purchases'))).toBe('2')
})

test('a swipe started while recovering a page cannot turn into a purchase when the image arrives', async ({page})=>{
  const fixture=sequentialScenes.replace("return {layout:'stack',actions:[{id:'one',media:await image()}]}",`
    if(scene.identity==='p3' && intent!=='reload') return {layout:'stack',actions:[{id:'one',problem:'read'}]}
    if(intent==='reload') await new Promise(resolve=>window.finishRead=resolve)
    return {layout:'stack',actions:[{id:'one',media:await image()}]}`)
  await page.route('**/src/browse-content.ts*', route=>route.fulfill({contentType:'text/javascript',body:fixture}))
  await page.addInitScript(()=>localStorage.setItem('otakuroom-language','en'))
  await page.setViewportSize({width:390,height:844})
  await page.goto('/album/view/fixture/scene/p3')
  await page.getByRole('button',{name:'Read using coins'}).click()
  await page.getByRole('button',{name:'Reload content'}).click()
  await page.waitForFunction(()=>Reflect.has(window,'finishRead'))
  const cdp=await page.context().newCDPSession(page)
  const y=(await page.locator('.reader-stage').boundingBox())!.y+50
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:285,y}]})
  await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:86,y}]})
  await page.evaluate(()=>Reflect.get(window,'finishRead')())
  await expect(page.locator('.reader-stage img')).toBeVisible()
  await page.waitForFunction(()=>Object.keys(localStorage).some(key=>key.startsWith('otakuroom-last-read-v1:')))
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
  await cdp.detach()
  await page.waitForTimeout(300)
  await expect(page).toHaveURL(/scene\/p3$/,{timeout:1000})
  expect(await page.evaluate(()=>localStorage.getItem('test-purchases'))).toBe('1')
})

test('a held navigation key cannot spend its way through successive scenes', async ({page}) => {
  await page.route('**/src/browse-content.ts*', route=>route.fulfill({contentType:'text/javascript',body:sequentialScenes}))
  await page.addInitScript(()=>localStorage.setItem('otakuroom-language','en'))
  await page.goto('/album/view/fixture/scene/p3')
  await page.getByRole('button',{name:'Read using coins'}).click()
  const stage = page.locator('.reader-stage img')
  await expect(stage).toBeVisible()
  for (const [key,index] of [['PageDown',4],['ArrowRight',5],['ArrowLeft',4],['PageUp',3]] as const) {
    await page.keyboard.down(key)
    await expect(page).toHaveURL(new RegExp('/scene/p'+index+'$'))
    await expect(stage).toBeVisible()
    await expect(page.locator('.scene-reader')).toBeFocused()
    for(let repeat=0; repeat<4; repeat++) await page.keyboard.down(key)
    await page.keyboard.up(key)
    await expect(page).toHaveURL(new RegExp('/scene/p'+index+'$'))
    await expect(stage).toBeVisible()
  }
  expect(await page.evaluate(()=>localStorage.getItem('test-purchases'))).toBe('3')
})

for (const close of [true,false]) {
  test('a first frame behind the gift dialog stays protected until visible, '+(close?'close':'reload'), async ({page}) => {
    const slow = fixtureModule.replace('return {layout:', 'await new Promise(resolve=>window.deliver=resolve);return {layout:')
    await page.route('**/src/browse-content.ts*',route=>route.fulfill({contentType:'text/javascript',body:slow}))
    await page.addInitScript(()=>localStorage.setItem('otakuroom-language','en'))
    await page.setViewportSize({width:390,height:486})
    await page.goto('/album/view/fixture/scene/one')
    await page.getByRole('button',{name:'Read using coins'}).click()
    await page.waitForFunction(()=>!!Reflect.get(window,'deliver'))
    await page.getByRole('button',{name:'Gifts'}).click()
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
  await page.route('**/src/browse-content.ts*',route=>route.fulfill({contentType:'text/javascript',body:sequentialScenes}))
  await page.addInitScript(()=>localStorage.setItem('otakuroom-language','en'))
  await page.setViewportSize({width:390,height:844})
  await page.goto('/album/view/fixture/scene/p3')
  await page.getByRole('button',{name:'Read using coins'}).click()
  const next = page.getByRole('button',{name:'Next scene'})
  await expect(next).toBeVisible()
  await page.clock.install()
  await page.clock.pauseAt(new Date(await page.evaluate(()=>Date.now()+1000)))
  await next.click()
  await expect(page).toHaveURL(/scene\/p4$/)
  await expect(page.locator('.reader-stage img')).toBeVisible()
  await page.clock.fastForward(150)
  await next.click()
  await expect(page).toHaveURL(/scene\/p4$/)
  await page.clock.fastForward(450)
  await next.click()
  await expect(page).toHaveURL(/scene\/p5$/)
  await expect(page.locator('.reader-stage img')).toBeVisible()
  expect(await page.evaluate(()=>localStorage.getItem('test-purchases'))).toBe('3')
})

for (const mode of ['toolbar','attachment','text','zoom','tall image']) test('navigation keys cannot buy a scene while using '+mode,async({page})=>{
  let fixture = sequentialScenes
  if (mode === 'text') fixture = fixture.replace("layout:'stack',actions:[{id:'one',media:await image()}]",
    "layout:'text',actions:[{id:'one',media:new Blob(['A short note.'],{type:'text/plain'})}]")
  if (mode === 'attachment') fixture = fixture.replace("layout:'stack'", "layout:'attachment'")
  if (mode === 'tall image') {
    await page.setViewportSize({width:390,height:844})
    fixture = fixture.replace("return {layout:'stack',actions:[{id:'one',media:await image()}]}", `
      const canvas=new OffscreenCanvas(320,1800)
      canvas.getContext('2d').fillRect(0,0,320,1800)
      return {layout:'stack',actions:[{id:'one',media:await canvas.convertToBlob()}]}`)
  }
  await page.route('**/src/browse-content.ts*', route=>route.fulfill({contentType:'text/javascript',body:fixture}))
  await page.addInitScript(()=>localStorage.setItem('otakuroom-language','en'))
  await page.goto('/album/view/fixture/scene/p3')
  await page.getByRole('button',{name:'Read using coins'}).click()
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
    mode === 'attachment' ? [page.locator('.attachment-row'),reader] : [reader]
  for (const target of targets) {
    await target.focus()
    for (const key of ['PageDown','ArrowRight','ArrowLeft','PageUp']) await page.keyboard.press(key)
    await expect(target).toBeFocused()
    await expect(page).toHaveURL(/\/scene\/p3$/)
  }
  const purchases=()=>page.evaluate(()=>localStorage.getItem('test-purchases'))
  expect(await purchases()).toBe('1')
  if (mode === 'tall image') {
    const box=(await reader.locator('.reader-stage').boundingBox())!
    await page.mouse.move(box.x+box.width*.84,box.y+box.height*.4)
    await page.mouse.down()
    await page.mouse.move(box.x+box.width*.2,box.y+box.height*.4-40,{steps:6})
    await page.mouse.up()
    await expect(page).toHaveURL(/\/scene\/p3$/)
    expect(await purchases()).toBe('1')
    await image.evaluate(el=>el.style.removeProperty('max-height'))
    await reader.press('ArrowRight')
  } else await next.press('Enter')
  await expect(page).toHaveURL(/\/scene\/p4$/)
  await expect.poll(purchases).toBe('2')
})

test('a swipe starting on a failed tile cannot spend on behalf of the visible page',async({page})=>{
  const fixture=sequentialScenes.replace("layout:'stack',actions:[{id:'one',media:await image()}]",
    "layout:'tileLeft',actions:[{id:'first',problem:'read'},{id:'second',media:await image()}]")
  await page.route('**/src/browse-content.ts*',route=>route.fulfill({contentType:'text/javascript',body:fixture}))
  await page.addInitScript(()=>localStorage.setItem('otakuroom-language','en'))
  await page.setViewportSize({width:390,height:844})
  await page.goto('/album/view/fixture/scene/p3')
  await page.getByRole('button',{name:'Read using coins'}).click()
  await page.getByRole('button',{name:'Next page'}).click()
  await expect(page.locator('.reader-progress')).toHaveText('2 / 2')
  await expect.poll(()=>page.evaluate(()=>Object.keys(localStorage).some(key=>key.startsWith('otakuroom-last-read-v1')))).toBe(true)
  for (const [selector,scene,count] of [['.reader-message p','p3','1'],['.reader-stage img','p4','2']]) {
    const box=(await page.locator(selector).boundingBox())!
    await page.mouse.move(box.x+box.width*.9,box.y+box.height*.7)
    await page.mouse.down()
    await page.mouse.move(box.x+3,box.y+box.height*.7,{steps:5})
    await page.mouse.up()
    await expect(page).toHaveURL(new RegExp('/scene/'+scene+'$'))
    await expect.poll(()=>page.evaluate(()=>localStorage.getItem('test-purchases'))).toBe(count)
  }
})
