import { expect, test, type BrowserContext, type Page } from '@playwright/test'
import { generateKeyPair } from '@libp2p/crypto/keys'
import { base36 } from 'multiformats/bases/base36'
import { CID } from 'multiformats/cid'
import { sha256 } from 'multiformats/hashes/sha2'
import { fixtureModule } from './reader-fixture'

async function sourceName() { return (await generateKeyPair('Ed25519')).publicKey.toCID().toString(base36) }
const [official, own, blocked] = await Promise.all([sourceName(), sourceName(), sourceName()])
const savedKey = 'otakuroom-custom-sources-v1'
const cid = CID.createV1(0x55, await sha256.digest(new TextEncoder().encode('shared album'))).toString()
const albumLink = '/album/view/'+cid+'?source='+own
const sceneLink = '/album/view/'+cid+'/scene/one?source='+own

// Use synthetic policy, directory and account responses with real site settings,
// saved preferences, grouping, links and browser tabs.
async function prepare(context: BrowserContext, settings: object, featured:string[] = [], signedIn=false, lang='en') {
  const fixture = `
    import {shallowRef,watch} from '/node_modules/.vite/deps/vue.js'
    import {buildCatalog} from '/src/source-preferences.ts'
    const policy = {official:['${official}'],great:${JSON.stringify(featured)},blockedAdd:['${blocked}'],blockedViewAndAdd:[],regionAccessPolicies:[]}
    export const currentPolicy=shallowRef(policy),sourceCatalogRevision=shallowRef(0)
    watch(()=>buildCatalog(policy,'Unknown').all.join(','),()=>sourceCatalogRevision.value++,{flush:'sync'})
    window.addEventListener('checking-sources',()=>{currentPolicy.value=undefined})
    window.addEventListener('checked-sources',()=>{currentPolicy.value=policy})
    export const isProductionReading=()=>true,isPublicMetadataOnly=()=>false,canReadScenes=()=>${signedIn}
    export const previewSourceNames=(group='all')=>currentPolicy.value?buildCatalog(policy,'Unknown')[group]:[]
    export const loadSourceNames=async()=>{sessionStorage.setItem('catalog','yes');return previewSourceNames()}
    ${signedIn ? "export { initializeConfiguredAccount } from '/fixture-account.js'" : 'export const initializeConfiguredAccount=async()=>{}'}
    export const loadSourceIcon=async()=>undefined,loadAlbumCover=loadSourceIcon,loadSceneThumbnail=loadSourceIcon
    export const loadSourceSummary=async sourceName=>{
      const calls=window.sourceCalls??={}
      calls[sourceName]=(calls[sourceName]||0)+1
      if(sourceName===policy.great[1] && calls[sourceName]===1)await new Promise((_,reject)=>window.failRow=()=>reject(Error('Failed')))
      if(!previewSourceNames().includes(sourceName)) { sessionStorage.setItem('outside','yes');throw Error('Outside site') }
      return {sourceName,name:sourceName==='${own}'?'Our library':'Main library',tags:{},filters:[],tagIds:[],signedPath:sourceName}
    }
    export async function loadSourcePreview(source,limit){
      sessionStorage.setItem('preview',String(limit))
      return Array.from({length:limit},(_,i)=>({ipfsHash:'fixture'+i,name:'Test '+i,sceneNum:1}))
    }
    export async function loadSource(name) {
      const source=await loadSourceSummary(name)
      return {source,albums:[{ipfsHash:'fixture',name:source.name+' album',sceneNum:1,systemTagIds:[],customTagKeys:[]}]}
    }
    export async function loadAlbum(cid,hint) {
      const {source,albums}=await loadSource(hint || previewSourceNames()[0])
      return {source,album:albums[0],scenes:[{identity:'one',ipfsHash:'scene',kind:0,bookmark:'First page'}]}
    }
    export async function loadSceneContent() {window.readAttempt=true;throw Error('No content access in this test')}
  `
  await context.route('**/*',route=>new URL(route.request().url()).hostname==='127.0.0.1' ? route.continue() : route.abort())
  if (signedIn) await context.route('**/fixture-account.js',route=>route.fulfill({contentType:'text/javascript',body:fixtureModule}))
  await context.route('**/config.json',route=>route.fulfill({json:settings}))
  await context.route('**/src/browse-content.ts*',route=>route.fulfill({contentType:'text/javascript',body:fixture}))
  await context.addInitScript(language=>localStorage.setItem('otakuroom-language',language),lang)
}
const cards = (page:Page) => page.locator('.source-grid .gallery-card')

test('default site permits explicit add and removal without letting a link subscribe the browser',async({page,context})=>{
  await prepare(context,{})
  await page.setViewportSize({width:320,height:568})
  await page.goto('/')
  const second=await context.newPage()
  await second.goto('/')
  await expect(cards(second)).toHaveCount(1)
  const trigger=page.getByRole('button',{name:'Manage sources'})
  const button=page.getByRole('button',{name:'Add source'})
  const input=page.getByRole('textbox',{name:'Source link or IPNS name'})
  await trigger.click()
  await expect(input).toBeFocused()
  for (const [value,message] of [['https://unrelated.invalid','valid source'],[blocked,'not currently allowed'],[official,'already in your library']]) {
    await input.fill(value)
    await button.click()
    await expect(page.getByRole('alert')).toContainText(message)
  }
  await input.fill('https://go.otakuroom.net/source/view/'+own)
  await button.click()
  await expect(page.getByText('Source added.')).toBeVisible()
  await expect(cards(second)).toHaveCount(2)
  await page.keyboard.press('Escape')
  await expect(trigger).toBeFocused()
  await page.reload()
  await expect(cards(page)).toHaveCount(2)
  await trigger.click()
  await page.getByRole('button',{name:/Remove · Our library/}).click()
  await expect(cards(second)).toHaveCount(1)
  await page.goto('/source/view/'+own)
  await expect(page.getByRole('button',{name:'Add and open'})).toBeVisible()
  await page.getByRole('link',{name:'Back to browse'}).click()
  await expect(cards(page)).toHaveCount(1)
  expect(await page.evaluate(({key,name})=>[localStorage.getItem(key), Reflect.get(window,'sourceCalls')?.[name]??0],
    {key:savedKey,name:own})).toEqual([null,0])
  await trigger.click()
  await input.fill('https://web.otakuroom.net'+sceneLink)
  await button.click()
  await expect(page.getByText('Source added.')).toBeVisible()
  await expect(cards(second)).toHaveCount(2)
})

test('concurrent removal and addition in two tabs cannot restore the removed source',async({context,page})=>{
  await prepare(context,{})
  await page.goto('/')
  const other=await context.newPage()
  await other.goto('/')
  const tabs=[page,other]
  for (const tab of tabs) await tab.getByRole('button',{name:'Manage sources'}).click()
  const address=(tab:Page)=>tab.getByRole('textbox',{name:'Source link or IPNS name'})
  const add=(tab:Page)=>tab.getByRole('button',{name:'Add source'})
  await address(page).fill(own)
  await add(page).click()
  await expect(other.locator('dialog code')).toHaveText(own)
  const replacement=await sourceName()
  await address(other).fill(replacement)

  // Hold the shared lock until both tabs have submitted the edit against the same list.
  await page.evaluate(key=>new Promise<void>(ready=>{
    void navigator.locks.request(key,()=>new Promise<void>(release=>{
      window.addEventListener('release-edits',()=>release(),{once:true})
      ready()
    }))
  }),savedKey)
  try {
    await Promise.all([page.getByRole('button',{name:/Remove · Our library/}).click(),add(other).click()])
    await expect.poll(()=>page.evaluate(async key=>
      (await navigator.locks.query()).pending?.filter(lock=>lock.name===key).length,savedKey)).toBe(2)
    expect(await page.evaluate(key=>localStorage.getItem(key),savedKey)).toBe(JSON.stringify([own]))
  } finally {
    await page.evaluate(()=>window.dispatchEvent(new Event('release-edits')))
  }
  await expect(page.getByText('Source removed.')).toBeVisible()
  await expect(other.getByText('Source added.')).toBeVisible()
  for (const tab of tabs) {
    await expect(tab.locator('dialog code')).toHaveText([replacement])
    expect(await tab.evaluate(key=>localStorage.getItem(key),savedKey)).toBe(JSON.stringify([replacement]))
  }
  await page.reload()
  await expect(cards(page)).toHaveCount(2)
  await expect(page.getByText('Our library',{exact:true})).toHaveCount(0)
})

test('one fixed source lands on albums and ignores stale custom sources, history and outside hints',async({context,page})=>{
  await prepare(context,{sources:[own]})
  await page.addInitScript(({savedKey,official})=>{
    localStorage.setItem(savedKey,JSON.stringify([official]))
    const stale=[{path:'/source/view/'+official,title:'Old private title'}]
    for (const key of ['otakuroom-history','otakuroom-favorites']) localStorage.setItem(key,JSON.stringify(stale))
  },{savedKey,official})
  await page.goto('/')
  await expect(page.locator('.album-grid .gallery-card')).toHaveText(/Our library album/)
  await expect(page.locator('.album-grid .card-detail')).toHaveText('1 Scene')
  await expect(page.getByRole('button', {name:'Random album'})).toHaveCount(0)
  await page.locator('.album-grid .gallery-link').click()
  await expect(page.locator('.scene-grid .gallery-link')).toHaveCount(1)
  await expect(page.locator('.scene-tools .list-filter')).toHaveCount(0)
  await expect(page.locator('.source-tools,.source-groups,.source-grid,.source-choice')).toHaveCount(0)
  for (const path of ['/favorites','/history']) {
    await page.goto(path)
    await expect(page.locator('.directory-view')).toBeVisible()
    await expect(page.getByText('Old private title')).toHaveCount(0)
    await expect(page.getByRole('button',{name:'Clear history'})).toHaveCount(0)
  }
  for (const path of ['/source/view/'+official,'/album/view/fixture?source='+official,'/album/view/fixture/scene/one?source='+official]) {
    await page.goto(path)
    await expect(page.getByText(/outside the sources/)).toBeVisible()
    await expect(page.locator('.actions,.shared-source')).toHaveCount(0)
  }
  await page.goto('/album/view/fixture/scene/one?source='+own)
  await expect(page.getByRole('heading',{name:'First page'})).toBeVisible()
  expect(await page.evaluate(key=>[sessionStorage.getItem('outside'),localStorage.getItem(key)],savedKey)).toEqual([null,JSON.stringify([official])])
})

test('fixed list respects deployment order and the signed add policy on both home and search',async({context,page})=>{
  await prepare(context,{sources:[own,blocked,official]})
  await page.goto('/')
  await expect(cards(page).locator('strong')).toHaveText(['Our library','Main library'])
  await page.getByRole('link',{name:'Search albums'}).click()
  await expect(page.locator('.album-grid strong')).toHaveText(['Our library album','Main library album'])
  await expect(page.locator('.source-tools,.source-groups')).toHaveCount(0)
  expect(await page.evaluate(()=>sessionStorage.getItem('outside'))).toBeNull()
})

test('explore preserves an expanded preview and isolates a late failure across subscriptions and tabs',async({page,context})=>{
  const slow=await sourceName()
  await prepare(context,{},[own,slow,blocked,own,official])
  await page.setViewportSize({width:390,height:704})
  const home=await context.newPage()
  await home.goto('/')
  await expect(cards(home)).toHaveCount(1)
  await page.goto('/explore')
  const rows=page.locator('.explore-list > li[data-source]')
  const subscribe=rows.first().locator('.source-subscription')
  await expect(rows).toHaveCount(2)
  await expect(subscribe).toHaveAttribute('aria-pressed','false')
  expect(await page.evaluate(()=>sessionStorage.getItem('preview'))).toBeNull()
  await rows.first().locator('.source-preview-toggle').click()
  const preview=page.locator('.album-grid .gallery-card')
  await expect(preview).toHaveCount(4)
  expect(await page.evaluate(()=>sessionStorage.getItem('preview'))).toBe('4')
  const top=await subscribe.evaluate(button=>button.getBoundingClientRect().top)
  await page.evaluate(()=>Reflect.get(window,'failRow')())
  const retry=page.locator('.source-retry')
  await expect(retry).toBeEnabled()
  expect(await subscribe.evaluate(button=>button.getBoundingClientRect().top)).toEqual(top)
  await retry.click()
  await expect(rows.last().locator('.source-subscription')).toBeVisible()
  expect(await page.evaluate(name=>Reflect.get(window,'sourceCalls')[name],own)).toBe(1)
  await subscribe.focus()
  await subscribe.press('Enter')
  await expect(subscribe).toBeFocused()
  await expect(subscribe).toHaveAttribute('aria-pressed','true')
  await expect(cards(home)).toHaveCount(2)
  await home.reload()
  await home.getByRole('button',{name:'Subscriptions',exact:true}).click()
  await expect(cards(home)).toHaveCount(1)
  await expect(cards(home)).toHaveText(/Our library/)
  const search=page.locator('.explore-view input[type=search]')
  await search.fill('Our')
  await expect(rows).toHaveCount(1)
  await preview.last().evaluate(el=>el.scrollIntoView({block:'center'}))
  const y=await preview.last().evaluate(el=>el.getBoundingClientRect().top)
  await page.locator('.account-panel > button').click()
  await page.locator('.account-page .back').click()
  await expect(search).toHaveValue('Our')
  await expect(preview).toHaveCount(4)
  await expect(page.locator('.album-grid .gallery-link:focus')).toHaveCount(1)
  await expect.poll(async()=>Math.abs((await preview.last().evaluate(el=>el.getBoundingClientRect().top))-y)).toBeLessThan(2)
  await rows.first().locator('h2 a').click()
  await expect(page.locator('.source-view .source-subscription')).toHaveAttribute('aria-pressed','true')
  await page.locator('.source-view .source-subscription').click()
  await expect(cards(home)).toHaveCount(0)
  expect(await page.evaluate(key=>localStorage.getItem(key),savedKey)).toBeNull()
})

test('a fixed deployment rejects direct exploration without resolving a directory or changing saved sources',async({context,page})=>{
  await prepare(context,{sources:[official]},[own])
  await page.addInitScript(({key,name})=>localStorage.setItem(key,JSON.stringify([name])),{key:savedKey,name:own})
  await page.goto('/explore')
  await expect(page.locator('main .empty-state')).toBeVisible()
  await expect(page.locator('.explore-view,.source-subscription,.source-tools')).toHaveCount(0)
  expect(await page.evaluate(()=>[sessionStorage.getItem('catalog'),Reflect.get(window,'sourceCalls')??null])).toEqual([null,null])
  expect(await page.evaluate(key=>localStorage.getItem(key),savedKey)).toBe(JSON.stringify([own]))
})

for (const [kind,link,selector] of [
  ['source','/source/view/'+own,'.album-grid .gallery-link'],
  ['album',albumLink,'.scene-grid .gallery-link'],
  ['scene',sceneLink,'.reader-access button'],
]) test('adding the shared source continues to the exact '+kind+' without reading',async({context,page})=>{
  await prepare(context,{},[],true)
  await page.setViewportSize({width:320,height:568})
  await page.goto(link)
  const consent=page.locator('.shared-source')
  const button=consent.getByRole('button')
  await expect(consent.locator('h1')).toBeFocused()
  await expect(consent.locator('code')).toHaveText(own)
  if (kind==='scene') {
    for (const [language,caption] of [['cn','添加并打开'],['tw','新增並開啟'],['ja','追加して開く'],['en','Add and open']]) {
      await page.locator('.language select').selectOption(language)
      await expect(button).toHaveAccessibleName(caption)
      expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(44)
      expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true)
    }
    await page.evaluate(()=>{
      const write=Storage.prototype.setItem
      Storage.prototype.setItem=function(key,value) {
        if (key==='otakuroom-custom-sources-v1') {
          Storage.prototype.setItem=write
          throw new DOMException('Full','QuotaExceededError')
        }
        return write.call(this,key,value)
      }
    })
    await button.press('Enter')
    await expect(consent.getByRole('status')).toContainText('Could not save')
    await expect(button).toBeFocused()
  }
  const state=()=>page.evaluate(({key,name})=>[localStorage.getItem(key),Reflect.get(window,'sourceCalls')?.[name]??0,
    !!Reflect.get(window,'readAttempt'),localStorage.getItem('test-purchases')],{key:savedKey,name:own})
  expect(await state()).toEqual([null,0,false,null])
  await button.dblclick()
  await expect(page.locator(selector).first()).toBeVisible()
  expect(new URL(page.url()).pathname+new URL(page.url()).search).toBe(link)
  if (kind==='scene') await expect(page.getByRole('button',{name:'Read using coins'})).toBeVisible()
  expect(await state()).toEqual([JSON.stringify([own]),1,false,null])
})

test('a signed restriction never offers to add an unlisted source',async({page,context})=>{
  await prepare(context,{})
  await page.goto('/source/view/'+blocked)
  await expect(page.getByText('This source is not currently allowed.')).toBeVisible()
  await expect(page.locator('.add-shared-source')).toHaveCount(0)
  expect(await page.evaluate(key=>[Reflect.get(window,'sourceCalls')??null,localStorage.getItem(key)],savedKey)).toEqual([null,null])
})

test('a second Enter after adding a source cannot activate the selected paid scene',async({page,context})=>{
  await prepare(context,{},[],true)
  await page.goto(albumLink+'&scene=one')
  await page.locator('.add-shared-source').press('Enter')
  const target=page.locator('.scene-grid .gallery-link[aria-current]')
  await expect(target).toBeInViewport()
  await expect(page.locator('.scene-grid :focus')).toHaveCount(1)
  await page.keyboard.press('Enter')
  await expect(target).toBeInViewport()
  expect(await page.evaluate(()=>[!!Reflect.get(window,'readAttempt'),localStorage.getItem('test-purchases')])).toEqual([false,null])
  await page.keyboard.press('Tab')
  await expect(target).toBeFocused()
  await page.keyboard.press('Enter')
  await expect.poll(()=>page.evaluate(()=>!!Reflect.get(window,'readAttempt'))).toBe(true)
})

test.describe('overlapping touch controls',()=>{
  test.use({hasTouch:true,viewport:{width:960,height:480}})
  test('a second tap on Open link cannot consent to adding the shared source',async({page,context})=>{
    await prepare(context,{},[],true)
    await page.goto('/')
    await page.locator('.share-link').tap()
    await page.locator('.source-dialog input').fill(sceneLink)
    const open=page.locator('.source-dialog button[type=submit]')
    const box=(await open.boundingBox())!
    const x=Math.round(box.x+box.width/2),y=Math.round(box.y+box.height*.75)
    // Place the new control under the original tap even if the CI fonts differ.
    await page.addStyleTag({content:'.add-shared-source { position:fixed; left:'+(x-20)+'px; top:'+(y-20)+'px; }'})
    await page.touchscreen.tap(x,y)
    const add=page.locator('.add-shared-source')
    await expect(add).toBeVisible()
    await page.touchscreen.tap(x,y)
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))))
    await expect(add).toBeVisible()
    expect(await page.evaluate(({key,name})=>[localStorage.getItem(key),Reflect.get(window,'sourceCalls')?.[name]??0],
      {key:savedKey,name:own})).toEqual([null,0])
  })
})

for (const mode of ['ordinary','fixed','changed']) for (const failure of ['history','progress'] as const) {
  test('clearing '+mode+' history retains '+failure+' on storage failure',async({context,page})=>{
    const fixed=mode==='fixed'
    await prepare(context,fixed?{sources:[own]}:{},[own],true,'cn')
    await page.setViewportSize(fixed?{width:1440,height:900}:{width:390,height:844})
    const keys={history:'otakuroom-history',progress:'otakuroom-last-read-v1:"test-user"',other:'otakuroom-last-read-v1:"other"'}
    const hidden={title:'其他源',path:sceneLink.replace(own,official)}
    await page.goto('/history')
    await page.evaluate(({keys,hidden,albumLink,sceneLink,fixed})=>{
      const items=fixed?[hidden]:[]
      localStorage.setItem(keys.history,JSON.stringify([{title:'本机相册',path:albumLink},...items]))
      localStorage.setItem(keys.progress,JSON.stringify({title:'阅读位置',path:sceneLink,previous:items}))
      localStorage.setItem(keys.other,JSON.stringify({title:'其他账户',path:sceneLink}))
    },{keys,hidden,albumLink,sceneLink,fixed})
    await page.reload()
    const rows=page.locator('.saved-list a')
    await expect(rows).toHaveCount(2)
    await page.evaluate(key=>{
      const {removeItem,setItem}=Storage.prototype
      function reject(name:string) {
        if(name!==key)return
        Object.assign(Storage.prototype,{removeItem,setItem})
        sessionStorage.setItem('failed-key',key)
        throw new DOMException('Blocked','QuotaExceededError')
      }
      Storage.prototype.removeItem=function(k){reject(k);removeItem.call(this,k)}
      Storage.prototype.setItem=function(k,v){reject(k);setItem.call(this,k,v)}
    },keys[failure])
    const clear=page.getByRole('button',{name:'清除历史'})
    await clear.click()
    const dialog=page.getByRole('dialog')
    await expect(dialog.getByRole('button',{name:'取消'})).toBeFocused()
    await expect(dialog).toContainText(fixed?'当前允许的源':'全部浏览历史')
    await dialog.getByRole('button',{name:'全部清除'}).click()
    expect(await page.evaluate(()=>sessionStorage.getItem('failed-key'))).toBe(keys[failure])
    await expect(rows).toHaveCount(1)
    await expect(rows).toContainText(failure==='history'?'本机相册':'阅读位置')
    const notice=page.locator('.library-view [role=status]')
    await expect(notice).toContainText(failure==='history'?'未能清除浏览历史。':'未能清除阅读进度。')
    if(fixed){
      await page.evaluate(()=>dispatchEvent(new Event('checking-sources')))
      await expect(page.getByRole('button',{name:'重试'})).toBeDisabled()
      await expect(notice).toContainText('正在核对源权限')
      await page.evaluate(()=>dispatchEvent(new Event('checked-sources')))
      await expect(rows).toHaveCount(1)
    }
    if(mode==='changed'){
      const second=await context.newPage()
      await second.goto('/history')
      const entry={path:failure==='history'?albumLink:sceneLink,title:'新记录'}
      await second.evaluate(({key,data})=>localStorage.setItem(key,data),{key:keys[failure],data:JSON.stringify(failure==='history'?[entry]:entry)})
    }
    await page.getByRole('button',{name:'重试'}).click()
    if(mode==='changed'){
      await expect(notice).toContainText('记录已变化，请核对后再清除。')
      await expect(page.locator('.library-view h1')).toBeFocused()
      await page.keyboard.press('Enter')
      await expect(clear).toBeVisible()
      await expect(rows).toContainText('新记录')
    } else {
      await expect(rows).toHaveCount(0)
      await page.reload()
      await expect(page.locator('.library-view .empty-state')).toBeVisible()
      expect(await page.evaluate(k=>[JSON.parse(localStorage.getItem(k.history)??'[]'),
        JSON.parse(localStorage.getItem(k.progress)??'null'),JSON.parse(localStorage.getItem(k.other)!)],keys))
        .toEqual([fixed?[hidden]:[],fixed?hidden:null,{title:'其他账户',path:sceneLink}])
    }
  })
}

for (const mode of ['remove','retry','changed']) {
  test('one album in history: '+mode,async({context,page})=>{
    await prepare(context,{},[own],true,'cn')
    await page.setViewportSize(mode==='changed'?{width:1440,height:900}:{width:390,height:844})
    const album={title:'秋天',path:albumLink}
    const first={title:'秋天 · 一',path:sceneLink}
    const latest={title:'秋天 · 二',path:sceneLink.replace('/one?','/two?')}
    const sameTitle={...latest,path:latest.path.replace(own,official)}
    const keys=['otakuroom-history','otakuroom-last-read-v1:"test-user"','otakuroom-last-read-v1:"other"','otakuroom-favorites']
    const history=[latest,first,album,sameTitle],progress={...latest,previous:[sameTitle]}
    await page.goto('/history')
    await page.evaluate(({keys,data})=>keys.forEach((key,i)=>localStorage.setItem(key,JSON.stringify(data[i]))),
      {keys,data:[history,progress,latest,[album]]})
    await page.reload()
    const records=()=>page.evaluate(keys=>keys.map(key=>JSON.parse(localStorage.getItem(key)??'null')),keys)
    const row=page.locator('.saved-list li').filter({has:page.locator('a[href="'+latest.path+'"]')})
    const remove=row.getByRole('button',{name:/移除本相册记录/})
    await expect(remove).toBeVisible()
    const dialog=page.getByRole('dialog')
    if(mode==='remove'){
      const detail=page.locator('.saved-list a[href="'+first.path+'"]')
      await expect(detail).toBeHidden()
      await row.locator('summary').click()
      await expect(detail).toBeVisible()
      await remove.click()
      await dialog.getByRole('button',{name:'取消'}).click()
      expect(await records()).toEqual([history,progress,latest,[album]])
    }
    await remove.click()
    await expect(dialog).toBeVisible()
    if(mode==='retry'){
      await page.evaluate(key=>{
        const write=Storage.prototype.setItem
        Storage.prototype.setItem=function(k,value){
          if(k!==key)return write.call(this,k,value)
          Storage.prototype.setItem=write
          throw new DOMException('Full','QuotaExceededError')
        }
      },keys[1])
    }
    const newer={...latest,title:'另一个标签的新进度'}
    if(mode==='changed'){
      const second=await context.newPage()
      await second.goto('/history')
      await second.evaluate(({key,data})=>localStorage.setItem(key,JSON.stringify(data)),{key:keys[1],data:newer})
    }
    await dialog.getByRole('button',{name:'移除',exact:true}).click()
    if(mode==='retry'){
      await expect(page.getByRole('status')).toContainText('阅读进度')
      expect(await records()).toEqual([[sameTitle],progress,latest,[album]])
      await page.getByRole('button',{name:'重试'}).click()
    }
    if(mode==='changed')await expect(page.getByRole('status')).toContainText('记录已变化')
    else await expect(remove).toHaveCount(0)
    expect(await page.evaluate(()=>[!!Reflect.get(window,'readAttempt'),localStorage.getItem('test-purchases')])).toEqual([false,null])
    await page.reload()
    await expect(page.locator('.saved-list a[href="'+sameTitle.path+'"]')).toBeVisible()
    expect(await records()).toEqual(mode==='changed'?[history,newer,latest,[album]]:[[sameTitle],sameTitle,latest,[album]])
  })
}

test('Back reveals the selected visit even when it moved within a long album',async({page,context})=>{
  await prepare(context,{},[own],true,'cn')
  await page.setViewportSize({width:390,height:844})
  await page.goto('/history')
  await page.evaluate(path=>{
    const entries=Array.from({length:41},(_,i)=>({
      path:i===32?path:path.replace('/one?','/item'+i+'?'),title:'秋天 · 场景 '+i,
    }))
    localStorage.setItem('otakuroom-history',JSON.stringify(entries))
    localStorage.setItem('otakuroom-last-read-v1:"test-user"',JSON.stringify(entries[0]))
  },sceneLink)
  await page.reload()
  await page.locator('.saved-list summary').click()
  const link=page.locator('.saved-list a[href="'+sceneLink+'"]')
  await link.evaluate(node=>node.scrollIntoView({block:'center'}))
  await link.click()
  await expect(page.locator('.reader-access button')).toBeVisible()
  await page.goBack()
  await expect(link).toBeFocused()
  await expect(link).toBeInViewport()
  expect(await page.evaluate(()=>localStorage.getItem('test-purchases'))).toBeNull()
})

test('ordering subscriptions keeps the official shelf, hidden entries and current catalog',async({page,context})=>{
  await prepare(context,{},[own],false,'cn')
  const other = await sourceName()
  const initial = [other,blocked,own]
  await page.addInitScript(({key,initial})=>{
    if (!localStorage.getItem(key)) localStorage.setItem(key,JSON.stringify(initial))
  },{key:savedKey,initial})
  await page.setViewportSize({width:390,height:844})
  await page.goto('/')
  const second=await context.newPage()
  await second.setViewportSize({width:1440,height:900})
  await second.goto('/')
  const shelf=(tab:Page)=>cards(tab).locator('.source-address')
  const calls=(tab:Page)=>tab.evaluate(()=>Reflect.get(window,'sourceCalls'))
  for (const tab of [page,second]) await expect(shelf(tab)).toHaveText([official,other,own])
  const before=await Promise.all([calls(page),calls(second)])
  const trigger=page.getByRole('button',{name:'管理源'})
  await trigger.click()
  const up=page.getByRole('button',{name:'上移 · Our library'})
  await expect(page.locator('dialog .move')).toHaveCount(4)
  await up.press('Enter')
  await expect(page.getByText('已调整浏览顺序')).toBeVisible()
  await expect(up).toBeFocused()
  await expect(up).toHaveAttribute('aria-disabled','true')
  await page.keyboard.press('Escape')
  await expect(trigger).toBeFocused()
  for (const tab of [page,second]) await expect(shelf(tab)).toHaveText([official,own,other])
  expect(await Promise.all([calls(page),calls(second)])).toEqual(before)
  expect(await page.evaluate(key=>JSON.parse(localStorage.getItem(key)!),savedKey)).toEqual([own,blocked,other])
  await page.reload()
  await expect(shelf(page)).toHaveText([official,own,other])
})

test('clearing a filtered shelf requires consent and never clears changes from another tab', async({page,context})=>{
  await prepare(context,{},[own],true,'cn')
  await page.setViewportSize({width:390,height:844})
  const key = 'otakuroom-history'
  const entries = [{path:albumLink,title:'春日'},{path:albumLink.replace(own,official),title:'夏夜'}]
  await page.goto('/history')
  await page.evaluate(({key,entries})=>localStorage.setItem(key,JSON.stringify(entries)),{key,entries})
  await page.reload()
  await page.locator('.list-filter').fill('春日')
  await expect(page.locator('.saved-list a')).toHaveCount(1)
  const clear = page.getByRole('button',{name:'清除历史',exact:true})
  await clear.click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toContainText('包括筛选外的记录')
  await page.keyboard.press('Enter')
  await expect(clear).toBeFocused()
  const stored = ()=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)!),key)
  expect(await stored()).toEqual(entries)
  await clear.click()
  const second=await context.newPage()
  await second.goto('/config.json')
  const next=[{path:sceneLink,title:'新进度'},...entries]
  await second.evaluate(({key,next})=>localStorage.setItem(key,JSON.stringify(next)),{key,next})
  await dialog.getByRole('button',{name:'全部清除'}).click()
  await expect(page.getByText('记录已变化，请核对后再清除。')).toBeVisible()
  expect(await stored()).toEqual(next)
})
