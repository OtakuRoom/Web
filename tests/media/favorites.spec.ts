import { expect, test } from '@playwright/test'
import { generateKeyPair } from '@libp2p/crypto/keys'
import { base36 } from 'multiformats/bases/base36'
import { CID } from 'multiformats/cid'
import { sha256 } from 'multiformats/hashes/sha2'
import { fixtureModule } from './reader-fixture'
import { fixtureCid, purchases } from './reader-actions'
import { fixtureAccountKey } from './personal-fixture'

const key=fixtureAccountKey('otakuroom-favorites')
test.beforeEach(async({context,page,baseURL})=>{
  const origin = new URL(baseURL!).origin
  await context.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort())
  await context.route('**/fixture-account.js', route => route.fulfill({contentType:'text/javascript', body:fixtureModule}))
  await context.route('**/src/app/runtime.ts*',route=>route.fulfill({contentType:'text/javascript',body:watchlistCatalog()}))
  await page.addInitScript(()=>localStorage.setItem('otakuroom-language','en'))
  await page.setViewportSize({width:390,height:844})
})

test('adding the 101st favorite never discards the first',async({page})=>{
  const rows = Array.from({ length: 100 }, (_, i) => savedAlbum('old-' + i, 'Garden ' + i))
  await page.addInitScript(({ key, rows }) => {
    if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(rows))
  }, { key, rows })
  await page.goto(editions[0].path)
  await page.locator('.bookmark').click()
  await expect(page.locator('.bookmark')).toHaveAttribute('aria-pressed','true')
  expect(await page.evaluate(key=>JSON.parse(localStorage.getItem(key)!)[0],key)).toEqual(editions[0])
  await page.goto('/favorites')
  await expect(page.locator('.saved-list a')).toHaveCount(101,{timeout:1300})
  await expect(page.getByRole('link',{name:'Garden 99'})).toBeVisible()
})

test('quota errors keep the previous state and retry the same action across tabs',async({page,context})=>{
  await page.addInitScript(key=>{
    const original=Storage.prototype.setItem
    Storage.prototype.setItem=function(k,v){
      if(k===key && !sessionStorage.getItem('space'))throw new DOMException('Full','QuotaExceededError')
      original.call(this,k,v)
    }
  },key)
  await page.goto(editions[0].path)
  const save=page.locator('.bookmark')
  await save.click()
  await expect(page.getByRole('button',{name:'Retry',exact:true})).toBeVisible({timeout:1300})
  await expect(save).toHaveAttribute('aria-pressed','false')
  const other=await context.newPage()
  await other.goto(editions[0].path)
  await other.locator('.bookmark').click()
  await expect(save).toHaveAttribute('aria-pressed','true')
  await page.evaluate(()=>sessionStorage.setItem('space','yes'))
  await page.getByRole('button',{name:'Retry',exact:true}).click()
  await expect(page.locator('.favorite-notice')).toHaveCount(0)
  await expect(save).toHaveAttribute('aria-pressed','true')
  expect(await page.evaluate(key=>JSON.parse(localStorage.getItem(key)!).length,key)).toBe(1)
  await page.evaluate(()=>sessionStorage.removeItem('space'))
  await save.click()
  await expect(page.getByRole('button',{name:'Retry',exact:true})).toBeVisible()
  await expect(save).toHaveAttribute('aria-pressed','true')
  await page.evaluate(()=>sessionStorage.setItem('space','yes'))
  await page.getByRole('button',{name:'Retry',exact:true}).click()
  await expect(save).toHaveAttribute('aria-pressed','false')
  await expect(other.locator('.bookmark')).toHaveAttribute('aria-pressed','false')
  await other.close()
})

test('remove and undo unavailable favorites without opening or paying for them',async({page})=>{
  await page.addInitScript(({ key, rows }) => localStorage.setItem(key, JSON.stringify(rows)), {
    key, rows: [savedAlbum('retired', 'Gone'), savedAlbum('still', 'Still here')],
  })
  await page.goto('/favorites')
  const remove=page.locator('.saved-list button')
  await expect(remove).toHaveCount(2,{timeout:1300})
  await remove.first().press('Enter')
  await expect(page.locator('.saved-list a')).toHaveCount(1)
  await expect(page.getByRole('link',{name:'Still here'})).toBeFocused()
  await page.getByRole('button',{name:'Undo'}).click()
  await expect(page.locator('.saved-list a')).toHaveText(['Gone','Still here'])
  await expect(page).toHaveURL(/\/favorites$/)
  expect(await page.evaluate(()=>localStorage.getItem('test-purchases'))).toBeNull()
})

test('a fixed site can remove and restore only visible favorites, also when the catalog is offline',async({page})=>{
  const source = publisher
  const hidden = savedAlbum('outside', 'Outside', CID.parse(otherSigner).toString(base36))
  const visible = savedAlbum('retired', 'Local')
  await page.route('**/config.json',route=>route.fulfill({json:{sources:[source]}}))
  await page.addInitScript(({key,hidden,visible})=>localStorage.setItem(key,JSON.stringify([hidden,visible])),{key,hidden,visible})
  await page.goto('/favorites')
  await expect(page.locator('.saved-list a')).toHaveText(['Local'])
  await page.context().setOffline(true)
  await page.locator('.remove-favorite').click()
  await expect(page.locator('.saved-list a')).toHaveCount(0)
  await expect(page.locator('.list-filter')).toBeFocused()
  expect(await page.evaluate(key=>JSON.parse(localStorage.getItem(key)!),key)).toEqual([hidden])
  await page.getByRole('button',{name:'Undo'}).click()
  await expect(page.locator('.saved-list a')).toHaveText(['Local'])
  expect(await page.evaluate(key=>JSON.parse(localStorage.getItem(key)!),key)).toEqual([hidden,visible])
})

test('a storage read failure has a recovery action and never reports an empty library',async({page})=>{
  await page.addInitScript(({ key, row }) => {
    localStorage.setItem(key, JSON.stringify([row]))
    const read=Storage.prototype.getItem
    Storage.prototype.getItem=function(k){
      if(k===key && !sessionStorage.getItem('available'))throw new DOMException('Blocked','SecurityError')
      return read.call(this,k)
    }
  }, { key, row: savedAlbum('retired', 'Local') })
  await page.goto('/favorites')
  await expect(page.getByText('Couldn’t load the watchlist.')).toBeVisible()
  await expect(page.locator('.library-view .empty-state')).toHaveCount(0)
  await page.evaluate(()=>sessionStorage.setItem('available','yes'))
  await page.getByRole('button',{name:'Retry'}).click()
  await expect(page.locator('.saved-list a')).toHaveText(['Local'])
})

const publisher='k51qzi5uqu5diwt9jtoj58nc0scd99g9jo8qruewwx8xyiybpqmdgv4horfgm6'
const signer=CID.parse(publisher,base36).toString()
const otherSigner=(await generateKeyPair('Ed25519')).publicKey.toCID().toString()
const hashes=await Promise.all(['春','夏','秋','冬'].map(async title=>
  CID.createV1(0x55,await sha256.digest(new TextEncoder().encode(title))).toString()))
const editions=hashes.map((ipfsHash,i)=>({
  path:'/album/view/'+ipfsHash+'?source='+publisher,title:['春','夏','秋','冬'][i],
  album:{signer,identity:i?'series':'stable',version:i||1},
}))
const saved=[editions[0],editions[1],{path:'/source/view/'+publisher,title:'本机来源'}]
const positionKey='otakuroom-last-read-v1:"test-user"'
function savedAlbum(identity: string, title: string, source = publisher) {
  return { path: '/album/view/' + fixtureCid('favorites/' + identity) + '?source=' + source, title,
    album: { signer: CID.parse(source, base36).toString(), identity, version: 1 } }
}

// Only the publication directory is simulated here. The session, cross-tab
// coordination, edition verification and storage use the production code.
function watchlistCatalog(mode = '') {
  return `
    export * from '/fixture-account.js'
    const mode=${JSON.stringify(mode)}, versions=${JSON.stringify(editions)}, hashes=${JSON.stringify(hashes)}
    const name='${publisher}'
    const source={sourceName:name, signedPath:'/ipfs/'+hashes[0], name:'本机来源', tags:{}, tagIds:[], filters:[], manifests:[]}
    export const previewSourceNames=(group='all')=>group==='all'?[name]:[]
    export const loadSourceNames=async()=>previewSourceNames()
    function album(index) {
      const version = versions[index]
      return {...version.album, sourceName:name, ipfsHash:hashes[index], name:version.title,
        sceneNum:0, systemTagIds:[], customTagKeys:[]}
    }
    export async function loadAlbum(cid, address) {
      if (cid!==hashes[0] || address!==name) throw Error('Unlisted album')
      return {source,album:album(0),scenes:[]}
    }
    export async function loadSource(address) {
      if(address!==name) throw Error('Unexpected source')
      const reads=window.catalogReads=(window.catalogReads||0)+1
      if(reads===1 && mode==='stopped') await new Promise(r=>window.releaseRead=r)
      const albums=[album(0),album(reads>1 && mode==='changed'?3:2)]
      if (mode.startsWith('two')) albums[0]={...album(3),identity:'stable',version:2}
      if (mode==='signer') albums[1].signer='${otherSigner}'
      if (mode==='ambiguous') albums.push(album(3))
      const publication=reads>1 && mode.endsWith('reissued')?{...source,signedPath:'/ipfs/'+hashes[3]}:source
      return {source:publication,albums,partial:reads===1 && mode==='partial'}
    }`
}

for(const mode of ['update','changed','reissued','partial','stopped','other tab','storage','signer','ambiguous']){
  test('checking favorite albums: '+mode,async({page,context})=>{
    await page.setViewportSize(mode==='changed'||mode==='other tab'?{width:1440,height:900}:{width:390,height:844})
    const body=watchlistCatalog(mode)
    await page.route('**/src/app/runtime.ts*',r=>r.fulfill({contentType:'text/javascript',body}))
    const position={path:editions[1].path.replace('?','/scene/first?'),title:'夏 · 一', edition: editions[1].album }
    await page.addInitScript(({key,saved,positionKey,position})=>{
      if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(saved))
      if(!localStorage.getItem(positionKey))localStorage.setItem(positionKey,JSON.stringify(position))
    },{key,saved,positionKey,position})
    await page.goto('/favorites')
    await page.locator('.language select').selectOption('cn')
    const check=page.getByRole('button',{name:/检查.*新版/})
    const newer=page.locator('.saved-list').getByRole('button',{name:/^有新版/})
    const dialog=page.getByRole('dialog')
    const verify=async(reads:number,entries=saved)=>{
      await expect(page).toHaveURL(/\/favorites$/)
      expect(await page.evaluate(({key,positionKey})=>[
        Reflect.get(window,'catalogReads')??0,JSON.parse(localStorage.getItem(key)!),
        JSON.parse(localStorage.getItem(positionKey)!),localStorage.getItem('test-purchases'),
      ],{key,positionKey})).toEqual([reads,entries,position,null])
    }
    await expect(check).toBeVisible()
    await verify(0)
    if(mode==='stopped'){
      await check.press('Enter')
      await page.waitForFunction(()=>Reflect.has(window,'releaseRead'))
      await expect(page.getByRole('button',{name:'停止'})).toBeFocused()
      await page.keyboard.press('Enter')
      await expect(check).toBeFocused()
      await page.evaluate(()=>{Reflect.get(window,'releaseRead')();return new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))})
      await expect(newer).toHaveCount(0)
      return verify(1)
    }
    await check.click()
    if(mode==='signer' || mode==='ambiguous'){
      await expect(page.getByText('部分版本未能确认')).toBeVisible()
      await expect(newer).toHaveCount(0)
      await expect(dialog).toHaveCount(0)
      return verify(1)
    }
    if(mode==='partial'){
      const retry=page.getByRole('button',{name:'重试未完成项'})
      await expect(retry).toBeVisible()
      await expect(page.getByText('未发现新版')).toHaveCount(0)
      await expect(newer).toHaveCount(0)
      await verify(1)
      await retry.click()
    }
    await expect(newer).toHaveCount(1)
    await newer.click()
    await expect(dialog).toContainText('秋')
    await expect(dialog.locator('dd')).toHaveText([signer,'series',publisher])
    await expect(dialog.locator('.edition span')).toHaveText(['v1','v2'])
    await expect(dialog).toContainText('原版的阅读进度和授权不会转移')
    await expect(dialog.getByRole('button',{name:'取消'})).toBeFocused()
    if(mode==='partial')return verify(2)
    if(mode==='other tab'){
      const second=await context.newPage()
      await second.goto('/config.json')
      const replacement=[editions[0],editions[3],saved[2]]
      await second.evaluate(({key,replacement})=>localStorage.setItem(key,JSON.stringify(replacement)),{key,replacement})
      await expect(dialog).toHaveCount(0)
      return verify(1,replacement)
    }
    if(mode==='update'){
      await dialog.getByRole('button',{name:'取消'}).click()
      await verify(1)
      const only = page.getByRole('button',{name:'只看有新版'})
      const rows = page.locator('.saved-list a')
      await only.click()
      await expect(only).toHaveAttribute('aria-pressed','true')
      await expect(rows).toHaveText(['夏'])
      await only.click()
      await expect(only).toHaveAttribute('aria-pressed','false')
      await expect(rows).toHaveText(['春','夏','本机来源'])
      await verify(1)
      await only.click()
      await newer.click()
    }
    if(mode==='storage')await page.evaluate(key=>{
      const write=Storage.prototype.setItem
      Storage.prototype.setItem=function(k,v){
        if(k!==key)return write.call(this,k,v)
        Storage.prototype.setItem=write
        throw new DOMException('Full','QuotaExceededError')
      }
    },key)
    await dialog.getByRole('button',{name:'更新关注'}).click()
    if(mode==='changed'||mode==='reissued'||mode==='storage'){
      await expect(page.getByText(mode==='storage'?/未能保存关注更改/:/已保留原关注/)).toBeVisible()
      if (mode === 'storage') {
        const notice = page.locator('.favorite-notice')
        await expect(notice.getByRole('button', { name: '重试' })).toBeFocused()
        await page.keyboard.press('Tab')
        await expect(notice.getByRole('button', { name: '关闭' })).toBeFocused()
        await page.keyboard.press('Enter')
        await expect(newer).toBeFocused()
      }
      return verify(2)
    }
    await expect(page.locator('.saved-list a')).toHaveText(['春','秋','本机来源'])
    await expect(page.locator('.saved-list a').nth(1)).toBeFocused()
    await verify(2,[editions[0],editions[2],saved[2]])
    if(mode==='update'){
      await check.click()
      await expect(page.getByText('未发现新版',{exact:true})).toBeVisible()
      await expect(page.getByRole('button',{name:'只看有新版'})).toHaveCount(0)
      await expect(page.locator('.saved-list a')).toHaveText(['春','秋','本机来源'])
      await verify(3,[editions[0],editions[2],saved[2]])
    }
  })
}

test('finishing an edition check keeps focus on the selected favorite or search', async ({ page }) => {
  const body = watchlistCatalog() + `
    const read = loadSource
    loadSource = async (...args) => {
      const view = await read(...args)
      await new Promise(resolve => window.resumeFocusCheck = () => {
        delete window.resumeFocusCheck
        resolve()
      })
      return view
    }`
  await page.route('**/src/app/runtime.ts*', route => route.fulfill({ contentType: 'text/javascript', body }))
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.addInitScript(({ key, saved }) => localStorage.setItem(key, JSON.stringify(saved)), { key, saved })
  await page.goto('/favorites')
  await page.locator('.language select').selectOption('cn')
  const check = page.getByRole('button', { name: '检查新版' })
  const link = page.getByRole('link', { name: '夏', exact: true })
  const row = page.locator('.saved-list li').filter({ has: link })
  const offer = row.getByRole('button', { name: /^有新版/ })

  for (const target of [link, row.locator('.remove-favorite'), page.getByRole('searchbox')]) {
    await check.press('Enter')
    await page.waitForFunction(() => Reflect.has(window, 'resumeFocusCheck'))
    await target.focus()
    await expect(target).toBeFocused()
    await page.evaluate(() => Reflect.get(window, 'resumeFocusCheck')())
    await expect(offer).toBeVisible()
    await expect(check).toBeVisible()
    await expect(target).toBeFocused()
    await expect(page).toHaveURL(/\/favorites$/)
  }
  expect(await page.evaluate(key => JSON.parse(localStorage.getItem(key)!), key)).toEqual(saved)
})

test('edition checks and queued retries keep keyboard focus without stealing it from search', async ({ page }) => {
  const body = watchlistCatalog() + `
    const read = loadSource
    loadSource = async (...args) => {
      const view = await read(...args)
      if (window.catalogReads === 2) await new Promise(resolve => window.resumeCheck = resolve)
      if (window.catalogReads === 3) throw new DOMException('Timed out', 'TimeoutError')
      return view
    }`
  await page.route('**/src/app/runtime.ts*', route => route.fulfill({ contentType: 'text/javascript', body }))
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.addInitScript(({ key, saved }) => localStorage.setItem(key, JSON.stringify(saved)), { key, saved })
  await page.goto('/favorites')
  await page.locator('.language select').selectOption('cn')
  const check = page.getByRole('button', { name: '检查新版' })
  const offer = page.locator('.saved-list').getByRole('button', { name: /^有新版/ })
  const notice = page.locator('.favorite-notice')
  const stop = notice.getByRole('button', { name: '停止' })
  const search = page.getByRole('searchbox')
  const update = async () => {
    await offer.press('Enter')
    await page.getByRole('dialog').getByRole('button', { name: '更新关注' }).press('Enter')
  }
  await check.press('Enter')
  await expect(offer).toBeVisible()
  await expect(check).toBeFocused()
  await update()
  await page.waitForFunction(() => Reflect.has(window, 'resumeCheck'))
  await expect(stop).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(offer).toBeFocused()
  await page.evaluate(() => Reflect.get(window, 'resumeCheck')())
  await update()
  await expect(notice.getByRole('button', { name: '重试' })).toBeFocused()

  async function holdLock() {
    await page.evaluate(key => new Promise<void>(held => {
      void navigator.locks.request(key, () => new Promise<void>(release => {
        Reflect.set(window, 'releaseSave', release)
        held()
      }))
    }), key)
  }
  const release = () => page.evaluate(key => {
    Reflect.get(window, 'releaseSave')()
    return navigator.locks.request(key, () => JSON.parse(localStorage.getItem(key)!))
  }, key)
  await holdLock()
  await page.keyboard.press('Enter')
  await expect(notice).toContainText('正在保存关注更改')
  await expect(stop).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(offer).toBeFocused()
  expect(await release()).toEqual(saved)
  await expect(notice).toHaveCount(0)

  await holdLock()
  await update()
  await expect(notice).toContainText('正在保存关注更改')
  await search.focus()
  expect(await release()).toEqual([editions[0], editions[2], saved[2]])
  await expect(notice).toContainText('已更新关注')
  await expect(search).toBeFocused()
  expect(await purchases(page)).toBe(0)
})

for (const mode of ['two', 'two-reissued']) test('preserving other checked editions: ' + mode, async ({ page }) => {
  await page.route('**/src/app/runtime.ts*', route => route.fulfill({
    contentType: 'text/javascript', body: watchlistCatalog(mode),
  }))
  await page.addInitScript(({ key, saved }) => localStorage.setItem(key, JSON.stringify(saved)), { key, saved })
  const contents = () => page.evaluate(key => JSON.parse(localStorage.getItem(key)!), key)
  const reads = () => page.evaluate(() => Reflect.get(window, 'catalogReads'))
  await page.goto('/favorites')
  await page.locator('.language select').selectOption('cn')
  await page.getByRole('button', { name: '检查新版' }).click()
  const offers = page.locator('.saved-list').getByRole('button', { name: /^有新版/ })
  const only = page.getByRole('button', { name: '只看有新版' })
  const confirm = page.getByRole('dialog').getByRole('button', { name: '更新关注' })
  await expect(offers).toHaveCount(2)
  await only.click()
  expect(await reads()).toBe(1)
  await offers.first().click()
  await confirm.click()
  if (mode === 'two-reissued') {
    await expect(page.getByText(/已保留原关注/)).toBeVisible()
    await expect(offers).toHaveCount(0)
    await expect(page.getByRole('button', { name: '重试未完成项' })).toBeVisible()
    expect(await contents()).toEqual(saved)
    expect(await reads()).toBe(2)
  } else {
    await expect(offers).toHaveCount(1)
    await expect(only).toHaveAttribute('aria-pressed', 'true')
    await expect(page.locator('.saved-list a')).toHaveText(['夏'])
    await expect(page.locator('.saved-list a')).toBeFocused()
    expect(await reads()).toBe(2)
    await offers.click()
    await confirm.click()
    await expect(page.locator('.saved-list a')).toHaveText(['冬', '秋', '本机来源'])
    expect(await reads()).toBe(3)
    expect(await contents()).toEqual([
      { ...editions[3], album: { ...editions[0].album, version: 2 } }, editions[2], saved[2],
    ])
  }
  await expect(page.getByText('未发现新版')).toHaveCount(0)
  expect(await purchases(page)).toBe(0)
})

test('a fresh watchlist check retires the previous edition retry before reading the source', async ({ page }) => {
  const body = watchlistCatalog() + `
    const read = loadSource
    loadSource = async (...args) => {
      const view = await read(...args)
      if (window.catalogReads === 2) throw new DOMException('Timed out', 'TimeoutError')
      if (window.catalogReads === 3) {
        await new Promise(resolve => window.releaseCheck = resolve)
        throw Error('Rejected publication signature')
      }
      return view
    }`
  await page.route('**/src/app/runtime.ts*', route => route.fulfill({ contentType: 'text/javascript', body }))
  await page.addInitScript(({ key, saved }) => localStorage.setItem(key, JSON.stringify(saved)), { key, saved })
  await page.goto('/favorites')
  await page.locator('.language select').selectOption('cn')
  await page.evaluate(key => {
    const write = Storage.prototype.setItem
    let writes = 0
    Storage.prototype.setItem = function (k, v) {
      if (k === key) Reflect.set(window, 'watchlistWrites', ++writes)
      write.call(this, k, v)
    }
  }, key)
  const check = page.getByRole('button', { name: '检查新版' })
  const retry = page.locator('.favorite-notice').getByRole('button', { name: '重试', exact: true })
  await check.click()
  await page.locator('.saved-list').getByRole('button', { name: /^有新版/ }).click()
  await page.getByRole('dialog').getByRole('button', { name: '更新关注' }).click()
  await expect(retry).toBeEnabled()

  await check.click()
  await page.waitForFunction(() => Reflect.has(window, 'releaseCheck'))
  // Exercise the stale action if it survives. Let its write queue behind the
  // lock, then reject the newer check before the old edit can reach storage.
  const stale = await retry.isVisible()
  if (stale && await retry.isEnabled()) {
    await page.evaluate(key => new Promise<void>(held => {
      void navigator.locks.request(key, () => new Promise<void>(release => {
        Reflect.set(window, 'releaseEdit', release)
        held()
      }))
    }), key)
    await retry.click()
    await expect.poll(() => page.evaluate(async key =>
      (await navigator.locks.query()).pending?.some(lock => lock.name === key), key)).toBe(true)
  }
  await page.evaluate(() => Reflect.get(window, 'releaseCheck')())
  const retryCheck = page.getByRole('button', { name: '重试未完成项' })
  await expect(retryCheck).toBeVisible()
  const result = await page.evaluate(key => {
    Reflect.get(window, 'releaseEdit')?.()
    return navigator.locks.request(key, () => ({
      entries: JSON.parse(localStorage.getItem(key)!), reads: Reflect.get(window, 'catalogReads'),
      writes: Reflect.get(window, 'watchlistWrites') ?? 0,
    }))
  }, key)
  expect({ ...result, stale, purchases: await purchases(page) }).toEqual({
    entries: saved, reads: 3, writes: 0, stale: false, purchases: 0,
  })
  await expect(retryCheck).toBeEnabled()
  await expect(retry).toHaveCount(0)
})
