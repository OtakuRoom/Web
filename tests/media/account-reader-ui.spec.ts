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
    }
    await page.clock.runFor(12000)
    expect(await page.evaluate(()=>[localStorage.getItem('test-purchases'),localStorage.getItem('test-wallet')])).toEqual(['2',outcome==='denied'?'8':'7'])
    if(outcome==='unknown'){
      await page.getByRole('button',{name:'Read using coins'}).click()
      expect(await page.evaluate(()=>localStorage.getItem('test-purchases'))).toBe('2')
    }
  })
}
