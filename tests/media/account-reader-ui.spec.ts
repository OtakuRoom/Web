import {expect,test} from '@playwright/test'

// Replace only publication/network access in this browser test. The real Vue
// routing, scene reader, AccountSession, Web Locks and IndexedDB are unchanged.
// The counters are real encoded UserServer methods on an injected fake local channel, not actual server purchases.
const fixtureModule=`
import {accountSession,installAccountAdapter} from '/src/account/browser.ts'
import {UserAccountClient} from '/src/network/user-account.ts'
import {user} from '/src/content/schema/user.static.js'
const name='k51qzi5uqu5diwt9jtoj58nc0scd99g9jo8qruewwx8xyiybpqmdgv4horfgm6'
const source={sourceName:name,signedPath:'/ipfs/fixture',name:'Test source',publisherName:'Test',description:'',manifests:[],tagIds:[],tags:{},filters:[]}
const album={identity:'fixture',ipfsHash:'fixture',sourceName:name,name:'Test album',version:1,sceneNum:2,thumbnailPath:'',systemTagIds:[],customTagKeys:[]}
const scenes=[{identity:'one',bookmark:'Scene one',ipfsHash:'scene-one',version:1,kind:0,actionNum:1},{identity:'two',bookmark:'Scene two',ipfsHash:'scene-two',version:1,kind:0,actionNum:1}]
const image=async()=>await (await fetch('/tests/media/fixtures/red.png')).blob()
let started
export function initializeConfiguredAccount(){return started??=(async()=>{
  const req=user.UserServerRequest,res=user.UserServerResponse
  const response=body=>res.encode(body).finish()
  const count=name=>localStorage.setItem(name,String(Number(localStorage.getItem(name)??0)+1))
  installAccountAdapter(new UserAccountClient({peerIdentity:async()=> 'fixture-authenticated-peer',openUserChannel:async()=>({request:async(method,wire)=>{
    const request=req.decode(wire)
    if(method==='connect') return response({connectResponse:{clientId:'fixture-client'}})
    if(method==='sign_in') {count(request.signInRequest.signInId?'test-existing-sign-ins':'test-creations');const id=request.signInRequest.signInId||'x'.repeat(32); return response({signInResponse:{userId:id==='x'.repeat(32)?'test-user':'test-second-user',signInId:id,coinInfo:{coin:9}}})}
    if(method==='sign_out') {count('test-logouts');return response({signOutResponse:{}})}
    if(method==='disconnect') return response({disconnectResponse:{}})
    if(method==='ping') {
      if(request.pingRequest.needUserInfo) throw Error('Unexpected reward-bearing ping');
      if(localStorage.getItem('test-expired')==='yes') {localStorage.removeItem('test-expired');return response({errorCode:{code:13000}})}
      return response({pingResponse:{}})
    }
    if(method==='user_detail') return response({userDetailResponse:{coinInfo:{coin:7}}})
    if(method==='buy_scene'||method==='buy_attachment') {
      if(localStorage.getItem('test-denied')==='yes') {localStorage.removeItem('test-denied');return response({errorCode:{code:10004}})}
      const n=Number(localStorage.getItem('test-purchases')??0);localStorage.setItem('test-purchases',String(n+1));
      const body=request.buySceneRequest??request.buyAttachmentRequest
      if(body.sourceAddress!==name || method==='buy_scene' && body.sceneAccess!==user.SceneAccess.Enum.BROWSE) throw Error('wrong source or mode')
      if(new TextDecoder().decode(body.sceneEncryptionData??body.attachmentEncryptionData)==='two')throw Error('fake response lost');
      return response({buyResourceResponse:{encryptionKey:'0123456789abcdef',coinInfo:{coin:8},costCoin:1,costVoucher:0}})
    }
    throw Error('unexpected fixture method')
  }})}))
  await accountSession.start()
})()}
export const previewSourceNames=()=>[name],loadSourceNames=async()=>[name],sourceCatalogRevision={value:0,__v_isRef:true},isProductionReading=()=>false,isPublicMetadataOnly=()=>false,canReadScenes=()=>true
export const loadSourceSummary=async()=>source,loadSource=async()=>({source,albums:[album]}),loadAlbum=async()=>({source,album,scenes})
export const loadSourceIcon=image,loadAlbumCover=image,loadSceneThumbnail=image
export async function loadSceneContent(scene,signal){await accountSession.authorizer()({kind:'scene',sourceAddress:name,packet:btoa(scene.identity),sceneIdentity:scene.identity,sceneIpfsHash:scene.ipfsHash},signal);return {layout:'stack',actions:[{id:'one',media:await image()}]}}
`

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
  await read.click()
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


for(const outcome of ['success','denied','unknown']){
  test(`slideshow warns before automatically opening a paid scene; ${outcome} is not replayed`,async({page})=>{
    const fixture=fixtureModule
      .replaceAll('actionNum:1','actionNum:2')
      .replace("coinInfo:{coin:7}","coinInfo:{coin:Number(localStorage.getItem('test-wallet')??9)}")
      .replace("if(new TextDecoder().decode(body.sceneEncryptionData??body.attachmentEncryptionData)==='two')throw Error('fake response lost');",
        `const second=new TextDecoder().decode(body.sceneEncryptionData??body.attachmentEncryptionData)==='two';
         if(second && '${outcome}'==='denied')return response({buyResourceResponse:{errorNotEnoughCoin:true}});
         const balance=Number(localStorage.getItem('test-wallet')??9)-1;localStorage.setItem('test-wallet',String(balance));
         if(second && '${outcome}'==='unknown')throw Error('fake response lost');`)
      .replace("coinInfo:{coin:8},costCoin:1","coinInfo:{coin:balance},costCoin:1")
      .replace("actions:[{id:'one',media:await image()}]","actions:[{id:'one',media:await image()},{id:'two',media:await image()}]")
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
      await expect(page.getByRole('button',{name:'Slideshow'})).toHaveAttribute('aria-pressed','false')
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
      await page.getByRole('button',{name:'Read using coins'}).click()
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

test('official and featured source filters work on the same public catalog in browse and search',async({page})=>{
  await page.route('**/src/browse-content.ts*',route=>route.fulfill({contentType:'text/javascript',body:groupedFixture}))
  await page.addInitScript(()=>localStorage.setItem('otakuroom-language','en'))
  await page.goto('/')
  const tabs = page.getByRole('group',{name:'Sources'})
  const official = tabs.getByRole('button',{name:'Official sources'})
  const featured = tabs.getByRole('button',{name:'Featured sources'})
  const cards=page.locator('.source-grid .gallery-card')
  await expect(cards).toHaveCount(2)
  await official.click()
  await expect(cards).toHaveCount(1)
  await expect(cards).toContainText('Test source')
  await featured.click()
  await expect(cards).toHaveCount(1)
  await expect(cards).toContainText('Featured test source')
  await tabs.getByRole('button',{name:'All sources'}).click()
  await expect(cards).toHaveCount(2)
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
  const fixture = groupedFixture.replace('loadSceneThumbnail=image', 'loadSceneThumbnail=async()=>undefined')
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
  await expect(app).toHaveAttribute('href','https://go.otakuroom.net/album/view/fixture')
  await save.click()
  await expect(remove).toHaveAttribute('aria-pressed','true')
  expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('otakuroom-favorites')!))).toEqual([{path:scene,title:'Test album · Scene one'}])
  expect(await count()).toBe(0)
  await page.getByRole('button',{name:'Read using coins'}).click()
  await expect(page.locator('.reader-stage img').first()).toBeVisible()
  await expect(app).toHaveAttribute('href','https://go.otakuroom.net/album/view/fixture')
  await expect(remove).toBeVisible()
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
        const tools=[...root.querySelectorAll('.reader-controls > button:not(:disabled),.reader-controls > input,.reader-controls > select')]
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
  await remove.click()
  await expect(save).toHaveAttribute('aria-pressed','false')
  expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('otakuroom-favorites')!))).toEqual([])
  await save.click()
  await page.getByRole('link',{name:'Favorites',exact:true}).click()
  await page.getByRole('link',{name:'Test album · Scene one'}).click()
  await expect(page).toHaveURL(scene)
  await expect(page.getByRole('button',{name:'Read using coins'})).toBeVisible()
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
  await expect(page.getByText('A web preview is not available',{exact:false})).toBeVisible()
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
  await expect(read).toBeVisible()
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
      await expect(page.getByText('A web preview is not available',{exact:false})).toBeVisible()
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
