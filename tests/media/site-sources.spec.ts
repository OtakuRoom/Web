import { expect, test, type BrowserContext, type Page } from '@playwright/test'
import { generateKeyPair } from '@libp2p/crypto/keys'
import { base36 } from 'multiformats/bases/base36'

async function sourceName() { return (await generateKeyPair('Ed25519')).publicKey.toCID().toString(base36) }
const [official, own, blocked] = await Promise.all([sourceName(), sourceName(), sourceName()])
const savedKey = 'otakuroom-custom-sources-v1'

// Only the verified policy and remote directory are synthetic. Exercise the
// deployed settings loader, saved preferences, grouping, links and real tabs.
async function prepare(context: BrowserContext, settings: object, featured:string[] = []) {
  const fixture = `
    import {buildCatalog,customSources} from '/src/source-preferences.ts'
    const policy = {official:['${official}'],great:${JSON.stringify(featured)},blockedAdd:['${blocked}'],blockedViewAndAdd:[],regionAccessPolicies:[]}
    export const currentPolicy={__v_isRef:true,value:policy},sourceCatalogRevision=policy.great.length?{__v_isRef:true,value:0}:customSources
    export const isProductionReading=()=>true,isPublicMetadataOnly=()=>false,canReadScenes=()=>false
    export const previewSourceNames=(group='all')=>buildCatalog(policy,'Unknown')[group]
    export const loadSourceNames=async()=>{sessionStorage.setItem('catalog','yes');return previewSourceNames()}
    export const initializeConfiguredAccount=async()=>{},loadSourceIcon=async()=>undefined,loadAlbumCover=loadSourceIcon,loadSceneThumbnail=loadSourceIcon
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
    export async function loadSceneContent() {throw Error('No content access in this test')}
  `
  await context.route('**/*',route=>new URL(route.request().url()).hostname==='127.0.0.1' ? route.continue() : route.abort())
  await context.route('**/config.json',route=>route.fulfill({json:settings}))
  await context.route('**/src/browse-content.ts*',route=>route.fulfill({contentType:'text/javascript',body:fixture}))
  await context.addInitScript(()=>localStorage.setItem('otakuroom-language','en'))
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
  await expect(page.getByText(/could not be loaded/)).toBeVisible()
  expect(await page.evaluate(key=>localStorage.getItem(key),savedKey)).toBeNull()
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
    await expect(page.locator('.actions')).toHaveCount(0)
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
