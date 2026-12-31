import { expect, test, type BrowserContext, type Page } from '@playwright/test'
import { generateKeyPair } from '@libp2p/crypto/keys'
import { base36 } from 'multiformats/bases/base36'
import { CID } from 'multiformats/cid'
import { sha256 } from 'multiformats/hashes/sha2'
import { fixtureModule } from './reader-fixture'
import { fixtureAccountKey, fixtureAnonymousKey } from './personal-fixture'

async function sourceName() { return (await generateKeyPair('Ed25519')).publicKey.toCID().toString(base36) }
const [official, own, blocked] = await Promise.all([sourceName(), sourceName(), sourceName()])
const savedKey = fixtureAnonymousKey('otakuroom-custom-sources-v1')
const accountSavedKey = fixtureAccountKey('otakuroom-custom-sources-v1')
async function contentId(text:string) {
  return CID.createV1(0x55, await sha256.digest(new TextEncoder().encode(text))).toString()
}
const cid = await contentId('shared album')
const sceneId = await contentId('shared scene')
const previewIds = await Promise.all(Array.from({length:8},(_,n)=>contentId('preview '+n)))
const albumLink = '/album/view/'+cid+'?source='+own
const sceneLink = '/album/view/'+cid+'/scene/one?source='+own
const editionOf = (name: string) => ({ signer: CID.parse(name, base36).toString(), identity: cid, version: 1 })

// Use synthetic policy, directory and account responses with real site settings,
// saved preferences, grouping, links and browser tabs.
async function prepare(context: BrowserContext, settings: object, featured:string[] = [], signedIn=false, lang='en', ownTitle='Our library') {
  const signers = Object.fromEntries([official,own,...featured].map(name=>[name,CID.parse(name,base36).toString()]))
  const fixture = `
    import {shallowRef,watch} from '/node_modules/.vite/deps/vue.js'
    import {buildCatalog} from '/src/catalog/subscriptions.ts'
    const policy = {official:['${official}'],great:${JSON.stringify(featured)},blockedAdd:['${blocked}'],blockedViewAndAdd:[],regionAccessPolicies:[]}
    const signers=${JSON.stringify(signers)}, previewIds=${JSON.stringify(previewIds)}
    const album=(sourceName, ipfsHash, name)=>({identity:ipfsHash, signer:signers[sourceName], sourceName,
      version:1, ipfsHash,name,sceneNum:1,systemTagIds:[],customTagKeys:[]})
    export const pendingPolicy=shallowRef(false)
    export const currentPolicy=shallowRef(policy),sourceCatalogRevision=shallowRef(0)
    watch(()=>buildCatalog(policy,'Unknown').all.join(','),()=>sourceCatalogRevision.value++,{flush:'sync'})
    window.addEventListener('checking-sources',()=>{pendingPolicy.value=true;currentPolicy.value=undefined})
    window.addEventListener('checked-sources',()=>{currentPolicy.value=policy;pendingPolicy.value=false})
    export const isProductionReading=()=>true,isPublicMetadataOnly=()=>false,canReadScenes=()=>${signedIn}
    export const previewSourceNames=(group='all')=>currentPolicy.value?buildCatalog(policy,'Unknown')[group]:[]
    export const loadSourceNames=async(signal,refresh)=>{
      if(refresh && window.beforeRefresh) await window.beforeRefresh(signal)
      sessionStorage.setItem('catalog','yes')
      return previewSourceNames()
    }
    ${signedIn ? "export { initializeConfiguredAccount } from '/fixture-account.js'" : "import { configurePersonalAccount } from '/src/account/browser.ts'; export const initializeConfiguredAccount=async()=>{configurePersonalAccount(false)}"}
    export const loadSourceIcon=async source=>window.readIcon?.(source.sourceName)
    export const loadAlbumCover=async()=>undefined,loadSceneThumbnail=loadAlbumCover
    export const loadSourceSummary=async(sourceName,signal,previous,admission)=>{
      const calls=window.sourceCalls??={}
      calls[sourceName]=(calls[sourceName]||0)+1
      if(sourceName===policy.great[1]){
        window.iconAdmissions?.push(admission)
        if(calls[sourceName]===1)await new Promise((_,reject)=>window.failRow=(error=Error('Failed'))=>reject(error))
      }
      if(!previewSourceNames().includes(sourceName)) { sessionStorage.setItem('outside','yes');throw Error('Outside site') }
      return {sourceName,name:sourceName==='${own}'?${JSON.stringify(ownTitle)}:'Main library',tags:{},filters:[],tagIds:[],manifests:[],
        signedPath:'/ipfs/${cid}',publisherName:'Publisher',description:'Synthetic library'}
    }
    export async function loadSourcePreview(source,limit){
      sessionStorage.setItem('preview',String(limit))
      return previewIds.slice(0,limit).map((cid,i)=>album(source.sourceName,cid,'Test '+i))
    }
    export async function loadSource(name) {
      const source=await loadSourceSummary(name)
      return {source,albums:[album(name,'${cid}',source.name+' album')],partial:false}
    }
    export async function loadAlbum(cid,hint) {
      const {source,albums}=await loadSource(hint || previewSourceNames()[0])
      if(cid!==albums[0].ipfsHash) throw Error('Unknown album')
      return {source,album:albums[0],scenes:[{identity:'one',ipfsHash:'${sceneId}',version:1,kind:0,actionNum:1,bookmark:'First page'}]}
    }
    export async function loadSceneContent() {window.readAttempt=Number(window.readAttempt??0)+1;throw Error('No content access in this test')}
  `
  await context.route('**/*',route=>new URL(route.request().url()).hostname==='127.0.0.1' ? route.continue() : route.abort())
  if (signedIn) await context.route('**/fixture-account.js',route=>route.fulfill({contentType:'text/javascript',body:fixtureModule}))
  await context.route('**/config.json',route=>route.fulfill({json:settings}))
  await context.route('**/src/app/runtime.ts*',route=>route.fulfill({contentType:'text/javascript',body:fixture}))
  await context.addInitScript(language=>localStorage.setItem('otakuroom-language',language),lang)
}
const cards = (page:Page) => page.locator('.source-grid .source-name')
const addSource = (page:Page) => page.getByRole('button',{name:'Add source',exact:true})
const address = (page:Page) => page.getByRole('textbox',{name:'Source link or IPNS name'})
const submit = (page:Page) => page.getByRole('dialog').getByRole('button',{name:'Add',exact:true})
const manage = (page:Page) => page.getByRole('button',{name:'Manage subscriptions',exact:true})
const unsubscribe = (page:Page) => page.getByRole('dialog',{name:'Unsubscribe?'}).getByRole('button',{name:'Unsubscribe',exact:true})
const noManagement = async (page:Page) => {
  await expect(page.getByRole('link',{name:'Explore',exact:true})).toHaveCount(0)
  await expect(addSource(page)).toHaveCount(0)
  await expect(manage(page)).toHaveCount(0)
  await expect(page.locator('.subscription, [data-intent="add-source"]')).toHaveCount(0)
}


test('default site permits explicit add and removal without letting a link subscribe the browser',async({page,context})=>{
  await prepare(context,{})
  await page.setViewportSize({width:320,height:568})
  await page.goto('/')
  const second=await context.newPage()
  await second.goto('/')
  await expect(cards(second)).toHaveCount(1)
  const trigger=addSource(page), button=submit(page), input=address(page)
  await trigger.click()
  await expect(input).toBeFocused()
  for (const [value,message] of [['https://unrelated.invalid','valid source'],[blocked,'not currently allowed'],[official,'Already listed']]) {
    await input.fill(value)
    await button.click()
    await expect(page.getByRole('alert')).toContainText(message)
  }
  await input.fill('https://go.otakuroom.net/source/view/'+own)
  await button.click()
  await expect(page.getByText('Source added.')).toBeVisible()
  await expect(cards(second)).toHaveCount(2)
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(trigger).toBeFocused()
  await page.reload()
  await expect(cards(page)).toHaveCount(2)
  await manage(page).click()
  const remove=page.getByRole('button',{name:'Unsubscribe · Our library'})
  await remove.click()
  const cancel=page.getByRole('dialog',{name:'Unsubscribe?'}).getByRole('button',{name:'Cancel'})
  await expect(page.getByRole('dialog',{name:'Unsubscribe?'}).getByText(own,{exact:true})).toBeVisible()
  await expect(cancel).toBeFocused()
  await cancel.press('Enter')
  await expect(remove).toBeFocused()
  await expect(cards(second)).toHaveCount(2)
  await remove.click()
  await unsubscribe(page).click()
  await expect(page.getByText('Subscription removed.',{exact:true})).toBeVisible()
  await expect(cards(second)).toHaveCount(1)
  await expect(trigger).toBeFocused()
  await page.goto('/source/view/'+own)
  await expect(page.getByRole('button',{name:'Add source and open'})).toBeVisible()
  await page.getByRole('main').getByRole('link',{name:'Workshop'}).click()
  await expect(cards(page)).toHaveCount(1)
  expect(await page.evaluate(({key,name})=>[localStorage.getItem(key), Reflect.get(window,'sourceCalls')?.[name]??0],
    {key:savedKey,name:own})).toEqual([null,0])
  await trigger.click()
  await input.fill('https://web.otakuroom.net'+sceneLink)
  await button.click()
  await expect(page.getByText('Source added.')).toBeVisible()
  await expect(cards(second)).toHaveCount(2)
})

test('adds multiple source links in order and retains only invalid or blocked input', async ({ page, context }) => {
  await prepare(context, {})
  await page.setViewportSize({ width: 390, height: 844 })
  const extra = await sourceName()
  const invalid = 'https://unrelated.invalid/'
  await page.goto('/')
  await expect(cards(page)).toHaveCount(1)
  await addSource(page).click()
  const input = address(page)
  await input.fill([own, '', '/ipns/' + own, invalid, blocked, 'https://go.otakuroom.net/source/view/' + extra, official].join('\n'))
  await submit(page).click()
  await expect(page.getByRole('alert')).toContainText('Added: 2')
  await expect(page.getByRole('alert')).toContainText('Already listed or repeated: 2')
  await expect(page.getByRole('alert')).toContainText('Invalid: 1')
  await expect(page.getByRole('alert')).toContainText('Not allowed: 1')
  await expect(input).toHaveValue([invalid, blocked].join('\n'))
  const hint = 'Remaining line numbers · Invalid: 1 · Not allowed: 2'
  await expect(page.getByText(hint, { exact: true })).toBeVisible()
  await expect(input).toHaveAccessibleDescription(hint)
  await input.focus()
  await input.dispatchEvent('compositionstart')
  await input.dispatchEvent('input', { isComposing: true, data: '字' })
  await expect(input).not.toHaveAttribute('aria-describedby')
  await expect(page.getByText(hint)).toHaveCount(0)
  await input.dispatchEvent('compositionend')
  await expect(cards(page)).toHaveCount(3)
  expect(await page.evaluate(key => JSON.parse(localStorage.getItem(key)!), savedKey)).toEqual([own, extra])
  expect(await page.evaluate(() => [sessionStorage.getItem('outside'), localStorage.getItem('test-purchases')])).toEqual([null, null])
})


test('a quota failure keeps only unresolved source inputs for an explicit retry', async ({ page, context }) => {
  await prepare(context, {})
  const [listed, extra] = await Promise.all([sourceName(), sourceName()])
  await page.addInitScript(({ key, listed }) => {
    localStorage.setItem(key, JSON.stringify([listed]))
    const write = Storage.prototype.setItem
    Storage.prototype.setItem = function (name, value) {
      if (name !== key) return write.call(this, name, value)
      Storage.prototype.setItem = write
      throw new DOMException('Full', 'QuotaExceededError')
    }
  }, { key: savedKey, listed })
  await page.goto('/')
  await expect(cards(page)).toHaveCount(2)
  await addSource(page).click()
  const input = address(page)
  const eligible = [own, '/ipns/' + own, 'https://go.otakuroom.net/source/view/' + extra]
  const unresolved = [blocked, 'not a source', ...eligible]
  await input.fill([listed, ...unresolved, official].join('\n'))
  await submit(page).click()
  await expect(page.getByRole('alert')).toHaveText('Already listed or repeated: 2 · Invalid: 1 · Not allowed: 1 · Not saved: 3')
  await expect(input).toHaveValue(unresolved.join('\n'))
  await expect(input).toHaveAccessibleDescription('Remaining line numbers · Invalid: 2 · Not allowed: 1 · Not saved: 3, 4, 5')
  const saved = () => page.evaluate(key => JSON.parse(localStorage.getItem(key)!), savedKey)
  expect(await saved()).toEqual([listed])
  await expect(cards(page)).toHaveCount(2)
  await input.fill(eligible.join('\n'))
  await expect(input).not.toHaveAttribute('aria-describedby')
  await submit(page).click()
  await expect(page.getByText('Added: 2 · Already listed or repeated: 1')).toBeVisible()
  expect(await saved()).toEqual([listed, own, extra])
  expect(await page.evaluate(() => localStorage.getItem('test-purchases'))).toBeNull()
})

test('mixed errors show at most three line numbers per reason and keep every line for editing', async ({ page, context }) => {
  await prepare(context, {})
  await page.goto('/')
  await addSource(page).click()
  const input = address(page)
  const invalid = ['one', 'two', 'three', 'four']
  const remaining = [invalid[0], blocked, ...invalid.slice(1)].join('\n')
  await input.fill(['', official, '  ' + remaining + '  '].join('\n'))
  await submit(page).click()
  await expect(input).toHaveValue(remaining)
  await expect(input).toHaveAccessibleDescription('Remaining line numbers · Invalid: 1, 3, 4 and more · Not allowed: 2')
  await input.fill(invalid.join('\n'))
  await submit(page).click()
  await expect(page.getByRole('alert')).toHaveText('Invalid: 4')
  await expect(input).not.toHaveAttribute('aria-describedby')
  const duplicates = [official, '', ' /ipns/' + official].join('\n')
  await input.fill(duplicates)
  await submit(page).click()
  await expect(page.getByRole('alert')).toHaveText('Already listed or repeated: 2')
  await expect(input).toHaveValue(duplicates)
  await expect(input).not.toHaveAttribute('aria-describedby')
})

test('wholly invalid source input gives local feedback even when policy refresh is unavailable', async ({ page, context }) => {
  await prepare(context, {})
  await page.goto('/')
  await expect(cards(page)).toHaveCount(1)
  await addSource(page).click()
  await page.evaluate(() => {
    Reflect.set(window, 'invalidBatchRefreshes', 0)
    Reflect.set(window, 'beforeRefresh', () => {
      Reflect.set(window, 'invalidBatchRefreshes', Number(Reflect.get(window, 'invalidBatchRefreshes')) + 1)
      throw Error('Synthetic policy unavailable')
    })
  })
  const input = address(page)
  const notice = page.getByRole('alert')
  const refreshes = () => page.evaluate(() => Reflect.get(window, 'invalidBatchRefreshes'))
  const invalid = 'https://unrelated.invalid/'
  await input.fill(invalid)
  await submit(page).click()
  await expect(notice).toHaveText('Enter a valid source link or IPNS name.')
  await expect(input).toHaveValue(invalid)
  expect(await refreshes()).toBe(0)

  const invalidLines = [invalid, 'not a source']
  await input.fill(['', '  ' + invalidLines[0], invalidLines[1] + '  '].join('\n'))
  await submit(page).click()
  await expect(notice).toHaveText('Invalid: 2')
  await expect(input).toHaveValue(invalidLines.join('\n'))
  await expect(input).not.toHaveAttribute('aria-describedby')
  expect(await refreshes()).toBe(0)

  const mixed = [own, invalid].join('\n')
  await input.fill(mixed)
  await submit(page).click()
  await expect(notice).toHaveText('Could not load source')
  await expect(input).toHaveValue(mixed)
  expect(await refreshes()).toBe(1)
  await expect(cards(page)).toHaveCount(1)
  expect(await page.evaluate(key => [localStorage.getItem(key), sessionStorage.getItem('outside'), localStorage.getItem('test-purchases')], savedKey)).toEqual([null, null, null])
})

test('reopening Add starts with an empty form and no prior batch summary', async ({ page, context }) => {
  await prepare(context, {})
  await page.goto('/')
  await addSource(page).click()
  await address(page).fill([own, official].join('\n'))
  await submit(page).click()
  const summary = 'Added: 1 · Already listed or repeated: 1'
  await expect(page.getByText(summary, { exact: true })).toBeVisible()
  await addSource(page).click()
  await expect(address(page)).toBeFocused()
  await expect(address(page)).toHaveValue('')
  // Polling would let the previous success timer hide a stale message.
  expect(await page.getByRole('dialog').getByRole('status').count()).toBe(0)
  expect(await page.getByRole('dialog').getByText(summary, { exact: true }).count()).toBe(0)
})

test('rejects an oversized batch without saving its valid prefix or discarding input', async ({ page, context }) => {
  const initial = await sourceName()
  const extra = await sourceName()
  await prepare(context, {}, [initial])
  await page.setViewportSize({ width: 390, height: 844 })
  await page.addInitScript(({ key, name }) => {
    if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify([name]))
  }, { key: savedKey, name: initial })
  await page.goto('/')
  await expect(cards(page)).toHaveCount(2)
  await addSource(page).click()
  const input = address(page)
  const text = (own + '\n').padEnd(65536, ' ') + '\n' + extra
  await input.focus()
  await page.keyboard.insertText(text)
  test.info().annotations.push({ type: 'input length', description: String((await input.inputValue()).length) })
  await submit(page).click()
  await expect(page.getByRole('alert')).toContainText('Enter no more than 65,536 characters at once.')
  await expect(input).toHaveValue(text)
  await expect(cards(page)).toHaveCount(2)
  expect(await page.evaluate(key => JSON.parse(localStorage.getItem(key)!), savedKey)).toEqual([initial])
  expect(await page.evaluate(() => [sessionStorage.getItem('outside'), localStorage.getItem('test-purchases')])).toEqual([null, null])
})

async function subscriptionIcons(page: Page, context: BrowserContext) {
  const initial = await Promise.all(Array.from({ length: 12 }, sourceName))
  // Removing these recommendations shifts existing cards without changing the allowed catalog.
  await prepare(context, {}, [initial[0], blocked, initial[1]])
  await page.setViewportSize({ width: 390, height: 844 })
  await page.addInitScript(({ key, initial }) => {
    localStorage.setItem(key, JSON.stringify(initial))
    const ready = new Promise<void>(resolve => Reflect.set(window, 'releaseIcons', resolve))
    const calls: string[] = []
    Reflect.set(window, 'iconCalls', calls)
    Reflect.set(window, 'readIcon', async (name: string) => {
      calls.push(name)
      await ready
      return new Blob(['<svg xmlns="http://www.w3.org/2000/svg" width="4" height="4"><rect width="4" height="4"/></svg>'],
        { type: 'image/svg+xml' })
    })
  }, { key: savedKey, initial })
  await page.goto('/')
  const calls = () => page.evaluate(() => Reflect.get(window, 'iconCalls') as string[])
  const icons = page.locator('.source-icon')
  await expect(icons).toHaveCount(initial.length + 1)
  await expect.poll(async () => (await calls()).length).toBe(4)
  const release = () => page.evaluate(() => Reflect.get(window, 'releaseIcons')())
  return { icons, calls, release, initial }
}

for (const opened of [false, true]) {
  test('a summary retry respects Add ' + (opened ? 'closing' : 'opening') + ' after the first read', async ({ page, context }) => {
    await prepare(context, {}, [official, own])
    await page.goto('/')
    await expect(cards(page)).toHaveCount(1)
    await page.evaluate(() => Reflect.set(window, 'iconAdmissions', []))
    const admissions = () => page.evaluate(() => Reflect.get(window, 'iconAdmissions'))
    if (opened) await addSource(page).click()
    const other = await context.newPage()
    await other.goto('/config.json')
    await other.evaluate(({ key, id }) => localStorage.setItem(key, JSON.stringify([id])), { key: savedKey, id: own })
    await expect.poll(admissions).toEqual([opened ? 'if-space' : 'lru'])
    if (opened) await page.keyboard.press('Escape')
    else await addSource(page).click()
    await expect(address(page)).toHaveCount(opened ? 0 : 1)
    await page.evaluate(() => Reflect.get(window, 'failRow')(Object.assign(Error('Interrupted'), { name: 'NetworkError' })))
    await expect(cards(page)).toHaveCount(2)
    expect(await admissions()).toEqual(opened ? ['if-space', 'lru'] : ['lru', 'if-space'])
  })
}

test('subscription icons queued before Add wait for the dialog to close', async ({ page, context }) => {
  const { icons, calls, release } = await subscriptionIcons(page, context)
  await expect(icons.nth(5)).toBeInViewport()
  await addSource(page).click()
  await expect(address(page)).toBeFocused()
  await release()
  await expect(icons.locator('img').nth(3)).toBeVisible()
  expect(await calls()).toHaveLength(4)
  await page.keyboard.press('Escape')
  await expect(icons.nth(5).locator('img')).toBeVisible()
  expect(await calls()).toHaveLength(6)
})

test('subscription icons shifted by removal wait for Done and viewport entry', async ({ page, context }) => {
  const { icons, calls, release, initial } = await subscriptionIcons(page, context)
  await release()
  await expect(icons.nth(5).locator('img')).toBeVisible()
  const original = await icons.first().locator('img').getAttribute('src')
  await manage(page).click()
  const list = page.getByRole('dialog', { name: 'Manage subscriptions' })
  for (const i of [0, 1]) await list.getByRole('checkbox').nth(i).check()
  await list.getByRole('button', { name: 'Unsubscribe (2)' }).click()
  await unsubscribe(page).click()
  const done = list.getByRole('button', { name: 'Done' })
  await expect(done).toBeFocused()
  await expect(icons).toHaveCount(initial.length - 1)
  await expect(icons.nth(5)).toBeInViewport()
  expect(await calls()).toHaveLength(6)
  await done.click()
  await expect(icons.nth(5).locator('img')).toBeVisible()
  await expect(icons.first().locator('img')).toHaveAttribute('src', original!)
  const shifted = icons.nth(8)
  await expect(shifted).not.toBeInViewport()
  expect(await calls()).toHaveLength(8)
  expect(await calls()).not.toContain(initial[9])
  await shifted.scrollIntoViewIfNeeded()
  await expect(shifted).toBeInViewport()
  await expect(shifted.locator('img')).toBeVisible()
  expect((await calls()).filter(name => name === initial[9])).toHaveLength(1)
  expect(await page.evaluate(() => localStorage.getItem('test-purchases'))).toBeNull()
})

test.describe('same-name subscriptions', () => {
  test.use({ hasTouch: true })
  for (const width of [320, 390]) test('selects and confirms the intended address at ' + width, async ({ page, context }) => {
    await prepare(context, {})
    const [first, second] = await Promise.all([sourceName(), sourceName()])
    const initial = [first, own, second]
    const saved = () => page.evaluate(key => JSON.parse(localStorage.getItem(key)!), savedKey)
    await page.setViewportSize({ width, height: width === 320 ? 568 : 844 })
    await page.addInitScript(({ key, initial }) => localStorage.setItem(key, JSON.stringify(initial)), { key: savedKey, initial })
    await page.goto('/')
    await expect(cards(page)).toHaveCount(4)
    await manage(page).tap()
    const list = page.getByRole('dialog', { name: 'Manage subscriptions' })
    const checkbox = (id: string) => page.getByRole('checkbox', { name: 'Select · Main library · ' + id, exact: true })
    for (const id of [first, second]) {
      await expect(checkbox(id)).toBeVisible()
      for (const action of ['Move up', 'Move down', 'Unsubscribe']) {
        await expect(list.getByRole('button', { name: action + ' · Main library · ' + id, exact: true })).toBeVisible()
      }
      const label = list.locator('label').filter({ has: checkbox(id) })
      const address = label.getByText(id, { exact: true })
      await expect(address).toBeVisible()
      expect(await address.evaluate(el => el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight)).toBe(true)
      const box = (await label.boundingBox())!
      expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44)
    }
    expect(await list.locator('.sheet-content').evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
    await list.getByText(second, { exact: true }).tap()
    await expect(checkbox(second)).toBeChecked()
    await expect(checkbox(first)).not.toBeChecked()
    await checkbox(first).press('Space')
    const batch = list.getByRole('button', { name: 'Unsubscribe (2)' })
    await batch.press('Enter')
    const confirmation = page.getByRole('dialog', { name: 'Unsubscribe?' })
    for (const id of [first, second]) await expect(confirmation.getByText(id, { exact: true })).toBeVisible()
    await expect(confirmation).not.toContainText(own)
    expect(await confirmation.locator('.sheet-content').evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
    await confirmation.getByRole('button', { name: 'Cancel' }).press('Enter')
    await expect(batch).toBeFocused()
    expect(await saved()).toEqual(initial)
    await checkbox(first).press('Space')
    await list.getByRole('button', { name: 'Unsubscribe (1)' }).tap()
    await expect(confirmation.getByText(second, { exact: true })).toBeVisible()
    await expect(confirmation).not.toContainText(first)
    await unsubscribe(page).tap()
    await expect(confirmation).toHaveCount(0)
    const done = list.getByRole('button', { name: 'Done' })
    await expect(done).toBeFocused()
    await expect(done).toBeInViewport()
    expect(await saved()).toEqual([first, own])
    // The remaining custom source still shares its title with the official source.
    await expect(checkbox(first)).toBeVisible()
    expect(await page.evaluate(() => localStorage.getItem('test-purchases'))).toBeNull()
  })
})

test('Select all snapshots custom subscriptions including restricted addresses and ignores later arrivals', async ({ page, context }) => {
  await prepare(context, {})
  await page.setViewportSize({ width: 390, height: 844 })
  const initial = [official, own, blocked]
  await page.addInitScript(({ key, initial }) => localStorage.setItem(key, JSON.stringify(initial)), { key: savedKey, initial })
  await page.goto('/')
  await expect(cards(page)).toHaveCount(2)
  await manage(page).click()
  const all = page.getByRole('button', { name: 'Select all' })
  const clear = page.getByRole('button', { name: 'Clear selection', includeHidden: true })
  const boxes = page.getByRole('checkbox')
  const checked = page.getByRole('checkbox', { checked: true })
  const reads = () => page.evaluate(() => Reflect.get(window, 'sourceCalls'))
  const before = await reads()
  await expect(boxes).toHaveCount(2)
  await expect(all).toBeEnabled()
  await expect(clear).toBeDisabled()
  await boxes.first().press('Space')
  await expect(all).toBeEnabled()
  await expect(clear).toBeEnabled()
  await all.press('Enter')
  await expect(all).toBeFocused()
  await expect(all).toBeDisabled()
  await expect(checked).toHaveCount(2)
  await boxes.last().press('Space')
  await expect(checked).toHaveCount(1)
  await clear.press('Space')
  await expect(clear).toBeFocused()
  await expect(clear).toBeDisabled()
  await expect(checked).toHaveCount(0)
  await all.press('Enter')
  const batch = page.getByRole('button', { name: 'Unsubscribe (2)' })
  await expect(batch).toBeEnabled()
  expect(await reads()).toEqual(before)
  expect(await page.evaluate(key => JSON.parse(localStorage.getItem(key)!), savedKey)).toEqual(initial)

  const other = await context.newPage()
  await other.goto('/config.json')
  const save = (names: string[]) => other.evaluate(({ key, names }) => localStorage.setItem(key, JSON.stringify(names)), { key: savedKey, names })
  const [first, second] = await Promise.all([sourceName(), sourceName()])
  await save([...initial, first])
  await expect(boxes).toHaveCount(3)
  await expect(boxes.last()).not.toBeChecked()
  await expect(all).toBeEnabled()
  await batch.press('Enter')
  const confirmation = page.getByRole('dialog', { name: 'Unsubscribe?' })
  await expect(clear).toBeDisabled()
  await clear.dispatchEvent('click')
  await save([...initial, first, second])
  await expect(cards(page)).toHaveCount(4)
  await expect(confirmation).toContainText('Unsubscribe from 2 sources?')
  for (const id of [own, blocked]) await expect(confirmation.getByText(id, { exact: true })).toBeVisible()
  for (const id of [official, first, second]) await expect(confirmation).not.toContainText(id)
  await page.keyboard.press('Escape')
  await expect(batch).toBeFocused()
  await expect(checked).toHaveCount(2)
  await batch.press('Enter')
  await unsubscribe(page).click()
  await expect(boxes).toHaveCount(2)
  expect(await page.evaluate(key => JSON.parse(localStorage.getItem(key)!), savedKey)).toEqual([official, first, second])
  expect(await page.evaluate(() => localStorage.getItem('test-purchases'))).toBeNull()
})

test('Select all waits for a verified list and for an outstanding edit', async ({ page, context }) => {
  await prepare(context, {})
  const first = await sourceName()
  await page.addInitScript(({ key, initial }) => localStorage.setItem(key, JSON.stringify(initial)), { key: savedKey, initial: [first, own] })
  await page.goto('/')
  await manage(page).click()
  const all = page.getByRole('button', { name: 'Select all' })
  const guarded = async () => {
    await expect(all).toBeDisabled()
    await all.dispatchEvent('click')
    await expect(page.getByRole('checkbox', { checked: true })).toHaveCount(0)
  }
  await page.evaluate(() => dispatchEvent(new Event('checking-sources')))
  await guarded()
  await page.evaluate(() => dispatchEvent(new Event('checked-sources')))
  await expect(all).toBeEnabled()
  await holdEdits(page)
  try {
    await page.getByRole('button', { name: 'Move up · Our library' }).press('Enter')
    await expect.poll(() => page.evaluate(async key =>
      (await navigator.locks.query()).pending?.filter(lock => lock.name === key).length, savedKey)).toBe(1)
    await guarded()
  } finally {
    await page.evaluate(() => window.dispatchEvent(new Event('release-edits')))
  }
  await expect(all).toBeEnabled()
  expect(await page.evaluate(key => JSON.parse(localStorage.getItem(key)!), savedKey)).toEqual([own, first])
})

test.describe('subscription selection on touch screens', () => {
  test.use({ hasTouch: true })
  for (const [lang, manageTitle, selectTitle, clearTitle] of [
    ['cn', '管理订阅', '全选', '清空选择'],
    ['tw', '管理訂閱', '全選', '清除選取'],
    ['en', 'Manage subscriptions', 'Select all', 'Clear selection'],
    ['ja', '購読の管理', 'すべて選択', '選択を解除'],
  ]) for (const width of [320, 390]) test(lang + ' keeps focus after a list shrinks at ' + width, async ({ page, context }) => {
    await prepare(context, {}, [], false, lang)
    await page.setViewportSize({ width, height: width === 320 ? 568 : 844 })
    await page.addInitScript(({ key, initial }) => localStorage.setItem(key, JSON.stringify(initial)), { key: savedKey, initial: [own, blocked] })
    await page.goto('/')
    await page.getByRole('button', { name: manageTitle }).tap()
    const all = page.getByRole('button', { name: selectTitle, exact: true })
    const clear = page.getByRole('button', { name: clearTitle, exact: true })
    for (const button of [all, clear]) {
      await expect(button).toBeInViewport()
      const box = (await button.boundingBox())!
      expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44)
    }
    const content = page.getByRole('dialog').locator('.sheet-content')
    expect(await content.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
    await all.tap()
    await expect(page.getByRole('checkbox', { checked: true })).toHaveCount(2)
    if (width === 390) await clear.tap()
    await expect(width === 320 ? all : clear).toBeFocused()
    const other = await context.newPage()
    await other.goto('/config.json')
    await other.evaluate(({ key, id }) => localStorage.setItem(key, JSON.stringify([id])), { key: savedKey, id: own })
    await expect(all).toHaveCount(0)
    await expect(clear).toHaveCount(0)
    const remaining = page.getByRole('checkbox')
    await expect(remaining).toBeFocused()
    await expect(remaining).toBeChecked({ checked: width === 320 })
    expect(await content.evaluate(el => el.scrollTop)).toBe(0)
  })
})

test('batch removal confirms the selected count and never applies an outdated selection', async ({ page, context }) => {
  await prepare(context, {})
  const extra = await sourceName()
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.addInitScript(({ key, initial }) => {
    if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(initial))
  }, { key: savedKey, initial: [own, blocked, extra] })
  await page.goto('/')
  await expect(cards(page)).toHaveCount(3)
  await manage(page).click()
  const visible = page.getByRole('checkbox', { name: 'Select · Our library' })
  const hidden = page.getByRole('checkbox', { name: 'Select · ' + blocked })
  await expect(page.getByRole('dialog').getByText(blocked, { exact: true })).toBeVisible()
  await expect(page.getByRole('dialog').getByText(own, { exact: true })).toHaveCount(0)
  await visible.check()
  await hidden.check()
  await expect(page.getByRole('button', { name: /Move (up|down) ·/ }).first()).toBeDisabled()
  const batch = page.getByRole('button', { name: 'Unsubscribe (2)', exact: true })
  await batch.press('Enter')
  const confirmation = page.getByRole('dialog', { name: 'Unsubscribe?' })
  await expect(confirmation).toContainText('Unsubscribe from 2 sources?')
  for (const id of [own, blocked]) await expect(confirmation.getByText(id, { exact: true })).toBeVisible()
  await expect(confirmation.getByRole('button', { name: 'Cancel' })).toBeFocused()
  await confirmation.getByRole('button', { name: 'Cancel' }).press('Enter')
  await expect(batch).toBeFocused()
  await expect(visible).toBeChecked()
  await expect(hidden).toBeChecked()

  await batch.click()
  await holdEdits(page)
  try {
    await unsubscribe(page).click()
    await expect.poll(() => page.evaluate(async key =>
      (await navigator.locks.query()).pending?.filter(lock => lock.name === key).length, savedKey)).toBe(1)
    const second = await context.newPage()
    await second.goto('/config.json')
    await second.evaluate(({ key, latest }) => localStorage.setItem(key, JSON.stringify(latest)), { key: savedKey, latest: [own, extra] })
    await second.close()
  } finally {
    await page.evaluate(() => window.dispatchEvent(new Event('release-edits')))
  }
  await expect(confirmation).toHaveCount(0)
  await expect(page.getByRole('alert')).toContainText('The list changed.')
  expect(await page.evaluate(key => navigator.locks.request(key, () => JSON.parse(localStorage.getItem(key)!)), savedKey)).toEqual([own, extra])
  await expect(visible).not.toBeChecked()
  await visible.check()
  await page.getByRole('checkbox', { name: 'Select · Main library' }).check()
  await batch.click()
  await unsubscribe(page).click()
  await expect(cards(page)).toHaveCount(1)
  expect(await page.evaluate(key => localStorage.getItem(key), savedKey)).toBeNull()
  expect(await page.evaluate(() => localStorage.getItem('test-purchases'))).toBeNull()
})

async function holdEdits(page: Page) {
  await page.evaluate(key=>new Promise<void>(ready=>{
    void navigator.locks.request(key,()=>new Promise<void>(release=>{
      window.addEventListener('release-edits',()=>release(),{once:true})
      ready()
    }))
  }),savedKey)
}

async function openSubscriptions(page: Page, from: 'manage' | 'source', oversized = false) {
  const title = oversized ? 'Our library'.padEnd(161) : 'Our library'
  await prepare(page.context(), {}, [own], false, 'en', title)
  await page.setViewportSize(from === 'manage' ? { width: 390, height: 844 } : { width: 1440, height: 900 })
  await page.addInitScript(({ key, name }) => localStorage.setItem(key, JSON.stringify([name])), { key: savedKey, name: own })
  await page.goto(from === 'manage' ? '/' : '/source/view/' + own)
  if (from === 'manage') await manage(page).click()
}

async function openRemoval(page: Page, from: 'manage' | 'source', oversized = false) {
  await openSubscriptions(page, from, oversized)
  const target = oversized ? own : 'Our library'
  if (from === 'manage' && oversized) await expect(page.getByRole('dialog').getByText(own, { exact: true })).toBeVisible()
  const trigger = page.getByRole('button', { name: from === 'manage' ? 'Unsubscribe · ' + target : 'Unsubscribe', exact: true })
  await trigger.press('Enter')
  await expect(unsubscribe(page)).toBeEnabled()
  const confirmation = page.getByRole('dialog', { name: 'Unsubscribe?' })
  await expect(confirmation.getByText(own, { exact: true })).toBeVisible()
  if (oversized) await expect(confirmation).not.toContainText('Our library')
  else await expect(confirmation).toContainText('Our library')
  return trigger
}

test('a policy refresh during the removal lock wait preserves selection until explicit retry', async ({ page }) => {
  await openSubscriptions(page, 'manage')
  const box = page.getByRole('checkbox', { includeHidden: true })
  await box.press('Space')
  await page.getByRole('button', { name: 'Unsubscribe (1)' }).press('Enter')
  const confirmation = page.getByRole('dialog', { name: 'Unsubscribe?' })
  const retry = confirmation.getByRole('button', { name: 'Retry' })
  await holdEdits(page)
  try {
    await unsubscribe(page).press('Enter')
    await expect.poll(() => page.evaluate(async key =>
      (await navigator.locks.query()).pending?.filter(lock => lock.name === key).length, savedKey)).toBe(1)
    await page.evaluate(() => dispatchEvent(new Event('checking-sources')))
  } finally {
    await page.evaluate(() => dispatchEvent(new Event('release-edits')))
  }
  await expect(confirmation.getByRole('alert')).toContainText('Could not load source')
  await expect(confirmation.getByText(own, { exact: true })).toBeVisible()
  await expect(retry).toBeFocused()
  await expect(box).toBeChecked()
  await page.evaluate(() => dispatchEvent(new Event('checked-sources')))
  await expect(cards(page)).toHaveCount(2)
  await expect(retry).toBeFocused()
  expect(await page.evaluate(key => navigator.locks.request(key, () => localStorage.getItem(key)), savedKey))
    .toBe(JSON.stringify([own]))
  await retry.press('Enter')
  await expect(confirmation).toHaveCount(0)
  await expect(page.getByText('Subscription removed.')).toBeVisible()
  await expect(addSource(page)).toBeFocused()
  expect(await page.evaluate(key => [localStorage.getItem(key), localStorage.getItem('test-purchases')], savedKey))
    .toEqual([null, null])
})

for (const stage of ['while selecting', 'before confirmation', 'during the edit lock wait', 'after a failed removal']) {
  test('another tab removes the last subscription ' + stage, async ({ page, context }) => {
    const queued = stage === 'during the edit lock wait'
    if (stage === 'while selecting') {
      await openSubscriptions(page, 'manage')
      const box = page.getByRole('checkbox', { name: 'Select · Our library' })
      await box.press('Space')
      await expect(box).toBeChecked()
      await expect(box).toBeFocused()
    } else await openRemoval(page, 'manage')
    const other = await context.newPage()
    await other.goto('/config.json')
    const failed = stage === 'after a failed removal'
    await page.evaluate(({ key, failOnce }) => {
      const remove = Storage.prototype.removeItem
      Storage.prototype.removeItem = function (name) {
        if (name === key && failOnce) {
          failOnce = false
          throw new DOMException('Storage unavailable', 'SecurityError')
        }
        if (name === key) sessionStorage.setItem('unexpected-remove', 'yes')
        remove.call(this, name)
      }
    }, { key: savedKey, failOnce: failed })
    if (failed) {
      await unsubscribe(page).click()
      const confirmation = page.getByRole('dialog', { name: 'Unsubscribe?' })
      await expect(confirmation.getByRole('alert')).toContainText('Could not save changes')
      await expect(confirmation.getByRole('button', { name: 'Retry' })).toBeFocused()
      expect(await page.evaluate(key => localStorage.getItem(key), savedKey)).toBe(JSON.stringify([own]))
    }
    if (queued) await holdEdits(page)
    try {
      if (queued) {
        await unsubscribe(page).click()
        await expect.poll(() => page.evaluate(async key =>
          (await navigator.locks.query()).pending?.filter(lock => lock.name === key).length, savedKey)).toBe(1)
      }
      await other.evaluate(key => localStorage.removeItem(key), savedKey)
      await expect(cards(page)).toHaveCount(1)
    } finally {
      if (queued) await page.evaluate(() => window.dispatchEvent(new Event('release-edits')))
    }
    await expect(page.getByRole('dialog')).toHaveCount(0)
    const notice = page.getByRole('status').filter({ hasText: 'The list changed.' })
    await expect(notice).toHaveText('The list changed.')
    await expect(notice).toBeVisible()
    await expect(addSource(page)).toBeFocused()
    expect(await page.evaluate(key => navigator.locks.request(key, () =>
      [localStorage.getItem(key), sessionStorage.getItem('unexpected-remove'), localStorage.getItem('test-purchases')]), savedKey))
      .toEqual([null, null, null])
    if (queued) await expect(notice).toHaveCount(0)
    else {
      await addSource(page).press('Enter')
      await expect(address(page)).toBeFocused()
      await expect(page.getByRole('dialog').getByRole('alert')).toHaveCount(0)
    }
  })
}

for (const from of ['manage', 'source'] as const) {
  test(from + ' lets Escape cancel a queued unsubscribe before the lock becomes available', async ({ page }) => {
    const trigger = await openRemoval(page, from, true)
    await holdEdits(page)
    try {
      await unsubscribe(page).click()
      await expect.poll(() => page.evaluate(async key =>
        (await navigator.locks.query()).pending?.filter(lock => lock.name === key).length, savedKey)).toBe(1)
      await expect(unsubscribe(page)).toHaveAttribute('aria-busy', 'true')
      await page.keyboard.press('Escape')
      await expect(page.getByRole('dialog', { name: 'Unsubscribe?' })).toHaveCount(0)
    } finally {
      await page.evaluate(() => window.dispatchEvent(new Event('release-edits')))
    }
    // Queue behind the released edit so a late write cannot escape the assertion.
    expect(await page.evaluate(key => navigator.locks.request(key, () => localStorage.getItem(key)), savedKey))
      .toBe(JSON.stringify([own]))
    await expect(trigger).toBeFocused()
    await expect(trigger).toBeEnabled()
  })

  test(from + ' cancels unsubscribe while checking policy and ignores the late reply', async ({ page }) => {
    const trigger = await openRemoval(page, from)
    await page.evaluate(() => {
      Reflect.set(window, 'beforeRefresh', (signal: AbortSignal) => new Promise<void>(resolve => {
        Reflect.set(window, 'policySignal', signal)
        window.addEventListener('release-policy', () => resolve(), { once: true })
      }))
    })
    await unsubscribe(page).click()
    await expect.poll(() => page.evaluate(() => Reflect.get(window, 'policySignal')?.aborted)).toBe(false)
    const confirmation = page.getByRole('dialog', { name: 'Unsubscribe?' })
    await confirmation.getByRole('button', { name: from === 'manage' ? 'Cancel' : 'Close' }).click()
    const aborted = await page.evaluate(() => {
      window.dispatchEvent(new Event('release-policy'))
      return Reflect.get(window, 'policySignal').aborted
    })
    expect(await page.evaluate(key => navigator.locks.request(key, () => localStorage.getItem(key)), savedKey))
      .toBe(JSON.stringify([own]))
    expect(aborted).toBe(true)
    await expect(trigger).toBeFocused()
    await expect(trigger).toBeEnabled()
  })

  test(from + ' keeps policy and storage failures in the confirmation until an explicit retry succeeds', async ({ page }) => {
    await openRemoval(page, from)
    await page.evaluate(key => {
      Reflect.set(window, 'beforeRefresh', () => {
        Reflect.deleteProperty(window, 'beforeRefresh')
        throw Error('Policy unavailable')
      })
      const remove = Storage.prototype.removeItem
      Storage.prototype.removeItem = function (name) {
        if (name !== key) return remove.call(this, name)
        Storage.prototype.removeItem = remove
        throw new DOMException('Storage unavailable', 'SecurityError')
      }
    }, savedKey)
    await unsubscribe(page).press('Enter')
    const confirmation = page.getByRole('dialog', { name: 'Unsubscribe?' })
    const retry = confirmation.getByRole('button', { name: 'Retry' })
    for (const reason of ['load source', 'save changes']) {
      await expect(confirmation.getByRole('alert')).toContainText(from === 'manage' ? reason : 'Could not update subscription')
      expect(await page.evaluate(key => localStorage.getItem(key), savedKey)).toBe(JSON.stringify([own]))
      await expect(retry).toBeFocused()
      await retry.press('Enter')
    }
    await expect(confirmation).toHaveCount(0)
    expect(await page.evaluate(key => localStorage.getItem(key), savedKey)).toBeNull()
  })
}

test('concurrent removal and addition in two tabs cannot restore the removed source',async({context,page})=>{
  await prepare(context,{})
  await page.goto('/')
  const other=await context.newPage()
  await other.goto('/')
  const tabs=[page,other]
  await addSource(page).click()
  await address(page).fill(own)
  await submit(page).click()
  await expect(cards(other).last()).toHaveAttribute('href','/source/view/'+own)
  await manage(page).click()
  await page.getByRole('button',{name:'Unsubscribe · Our library'}).click()
  await expect(unsubscribe(page)).toBeEnabled()
  const replacement=await sourceName()
  await addSource(other).click()
  await address(other).fill(replacement)

  // Hold the shared lock until both tabs have submitted the edit against the same list.
  await holdEdits(page)
  try {
    await Promise.all([unsubscribe(page).click(),submit(other).click()])
    await expect.poll(()=>page.evaluate(async key=>
      (await navigator.locks.query()).pending?.filter(lock=>lock.name===key).length,savedKey)).toBe(2)
    expect(await page.evaluate(key=>localStorage.getItem(key),savedKey)).toBe(JSON.stringify([own]))
  } finally {
    await page.evaluate(()=>window.dispatchEvent(new Event('release-edits')))
  }
  await expect(page.getByText('Subscription removed.')).toBeVisible()
  await expect(other.getByText('Source added.')).toBeVisible()
  for (const tab of tabs) {
    await expect(cards(tab)).toHaveCount(2)
    await expect(cards(tab).last()).toHaveAttribute('href','/source/view/'+replacement)
    expect(await tab.evaluate(key=>localStorage.getItem(key),savedKey)).toBe(JSON.stringify([replacement]))
  }
  await page.reload()
  await expect(cards(page)).toHaveCount(2)
  await expect(page.getByText('Our library',{exact:true})).toHaveCount(0)
})

test('one fixed source lands on albums and ignores stale custom sources, history and outside hints',async({context,page})=>{
  await prepare(context,{sources:[own]})
  await page.addInitScript(({savedKey,official,recordKeys})=>{
    localStorage.setItem(savedKey,JSON.stringify([official]))
    const stale=[{path:'/source/view/'+official,title:'Old private title'}]
    for (const key of recordKeys) localStorage.setItem(key,JSON.stringify(stale))
  },{savedKey,official,recordKeys:[fixtureAnonymousKey('otakuroom-history'),fixtureAnonymousKey('otakuroom-favorites')]})
  await page.goto('/')
  await expect(page.locator('.album-grid .album-tile')).toHaveText(/Our library album/)
  await expect(page.locator('.album-grid .count')).toHaveAttribute('title','Scene 1')
  await expect(page.locator('.album-grid .gallery-link')).toHaveAttribute('href',albumLink)
  await noManagement(page)
  await expect(page.getByRole('button', {name:'Random album'})).toHaveCount(0)
  await page.locator('.album-grid .gallery-link').click()
  await expect(page.locator('.scene-grid .gallery-link')).toHaveCount(1)
  await expect(page.locator('.scene-tools .list-filter')).toHaveCount(0)
  await noManagement(page)
  await expect(page.locator('.source-grid')).toHaveCount(0)
  for (const path of ['/favorites','/history']) {
    await page.goto(path)
    await expect(page.locator('.library-view')).toBeVisible()
    await expect(page.getByText('Old private title')).toHaveCount(0)
    await expect(page.getByRole('button',{name:'Clear history'})).toHaveCount(0)
  }
  for (const path of ['/source/view/'+official,albumLink.replace(own,official),sceneLink.replace(own,official)]) {
    await page.goto(path)
    await expect(page.getByText(/outside the sources/)).toBeVisible()
    await noManagement(page)
    await expect(page.locator('.reader-access, .source-heading, .album-info')).toHaveCount(0)
    expect(await page.evaluate(()=>sessionStorage.getItem('outside'))).toBeNull()
  }
  await page.goto(sceneLink)
  await expect(page.getByRole('heading',{level:1,name:'First page'})).toBeVisible()
  expect(await page.evaluate(key=>[sessionStorage.getItem('outside'),localStorage.getItem(key)],savedKey)).toEqual([null,JSON.stringify([official])])
})

test('fixed list respects deployment order and the signed add policy on both home and search',async({context,page})=>{
  await prepare(context,{sources:[own,blocked,official]})
  await page.goto('/')
  await expect(cards(page).locator('strong')).toHaveText(['Our library','Main library'])
  await page.getByRole('link',{name:'Global Search'}).click()
  await expect(page.locator('.album-grid strong')).toHaveText(['Our library album','Main library album'])
  await noManagement(page)
  await expect(page.locator('.source-grid, .source-list')).toHaveCount(0)
  expect(await page.evaluate(()=>sessionStorage.getItem('outside'))).toBeNull()
})

test('exploration keeps the selected preview through late failures, subscription changes and Back',async({page,context})=>{
  const slow=await sourceName()
  await prepare(context,{},[own,slow,blocked,own,official])
  await page.setViewportSize({width:390,height:844})
  const home=await context.newPage()
  await home.goto('/')
  await expect(cards(home)).toHaveCount(1)
  await page.goto('/explore')
  const rows=page.locator('.source-list > li')
  const subscribe=page.locator('.source-preview .subscription')
  const details=rows.first().getByRole('button',{name:/Our library/})
  await expect(rows).toHaveCount(2)
  await expect(rows.locator('.subscription, .album-tile, .subscribed')).toHaveCount(0)
  expect(await page.evaluate(()=>sessionStorage.getItem('preview'))).toBeNull()
  await details.click()
  const sheet=page.getByRole('dialog',{name:'Source details'})
  const preview=sheet.locator('.album-tile')
  await expect(subscribe).toHaveAccessibleName('Subscribe')
  await expect(subscribe).toHaveAttribute('aria-pressed','false')
  await expect(preview).toHaveCount(8)
  expect(await page.evaluate(()=>sessionStorage.getItem('preview'))).toBe('8')
  const top=await subscribe.evaluate(button=>button.getBoundingClientRect().top)
  await page.evaluate(()=>Reflect.get(window,'failRow')())
  const retry=rows.last().locator('button')
  await expect(retry).toBeEnabled()
  expect(await subscribe.evaluate(button=>button.getBoundingClientRect().top)).toEqual(top)
  await expect(sheet.locator('code')).toHaveText(own)
  await expect(preview).toHaveCount(8)
  await page.keyboard.press('Escape')
  await expect(details).toBeFocused()
  await retry.click()
  await expect(rows.last().locator('.details')).toBeVisible()
  expect(await page.evaluate(name=>Reflect.get(window,'sourceCalls')[name],own)).toBe(1)
  await details.click()
  await subscribe.press('Enter')
  await expect(subscribe).toBeFocused()
  await expect(subscribe).toHaveAttribute('aria-pressed','true')
  await expect(subscribe).toHaveAccessibleName('Unsubscribe')
  await page.keyboard.press('Escape')
  await expect(rows.first().locator('.subscribed')).toHaveAttribute('aria-label','Subscribed')
  await expect(cards(home)).toHaveCount(2)
  await home.reload()
  await expect(cards(home)).toHaveText(['Main library','Our library'])
  await details.click()
  await expect(sheet.locator('.subscription')).toHaveAttribute('aria-pressed','true')
  await subscribe.press('Enter')
  const confirmation=page.getByRole('dialog',{name:'Unsubscribe?'})
  await expect(confirmation.getByText(own,{exact:true})).toBeVisible()
  expect(await confirmation.locator('.sheet-content').evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true)
  await confirmation.getByRole('button',{name:'Cancel'}).press('Enter')
  await expect(subscribe).toBeFocused()
  await preview.last().scrollIntoViewIfNeeded()
  const browse=sheet.getByRole('link',{name:'Browse albums'})
  await browse.click()
  await expect(page).toHaveURL('/source/view/'+own)
  const subscribed=page.locator('.source-heading .subscription')
  await expect(subscribed).toHaveAttribute('aria-pressed','true')
  await page.goBack()
  await expect(sheet.locator('code')).toHaveText(own)
  await expect(preview).toHaveCount(8)
  await browse.click()
  await subscribed.click()
  await expect(confirmation.getByText(own,{exact:true})).toBeVisible()
  await expect(confirmation.getByRole('button',{name:'Cancel'})).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(subscribed).toBeFocused()
  await expect(cards(home)).toHaveCount(2)
  await subscribed.press('Enter')
  await confirmation.getByRole('button',{name:'Unsubscribe',exact:true}).click()
  await expect(subscribed).toHaveAttribute('aria-pressed','false')
  await expect(cards(home)).toHaveText(['Main library'])
  expect(await page.evaluate(key=>localStorage.getItem(key),savedKey)).toBeNull()
})

test('a fixed deployment redirects exploration without resolving foreign directories or changing saved sources',async({context,page})=>{
  await prepare(context,{sources:[official]},[own])
  await page.addInitScript(({key,name})=>localStorage.setItem(key,JSON.stringify([name])),{key:savedKey,name:own})
  await page.goto('/explore')
  await expect(page).toHaveURL('/')
  await expect(page.locator('.album-grid strong')).toHaveText('Main library album')
  await noManagement(page)
  await expect(page.locator('.source-list,.source-preview')).toHaveCount(0)
  expect(await page.evaluate(()=>[sessionStorage.getItem('outside'),Reflect.get(window,'sourceCalls')])).toEqual([null,{[official]:1}])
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
  const consent=page.locator('main .empty-state')
  const button=consent.getByRole('button',{name:'Add source and open'})
  await expect(button).toBeFocused()
  await expect(consent.getByRole('alert')).toContainText('a source you haven’t added')
  await expect(consent.locator('code')).toHaveText(own)
  if (kind==='scene') {
    for (const [language,caption] of [['cn','添加来源并打开'],['tw','新增來源並開啟'],['ja','ソースを追加して開く'],['en','Add source and open']]) {
      await page.locator('.language select').selectOption(language)
      const localized=consent.getByRole('button',{name:caption,exact:true})
      await expect(localized).toBeVisible()
      expect((await localized.boundingBox())!.height).toBeGreaterThanOrEqual(44)
      expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true)
    }
    await page.evaluate(savedKey=>{
      const write=Storage.prototype.setItem
      Storage.prototype.setItem=function(key,value) {
        if (key===savedKey) {
          Storage.prototype.setItem=write
          throw new DOMException('Full','QuotaExceededError')
        }
        return write.call(this,key,value)
      }
    },accountSavedKey)
    await button.press('Enter')
    await expect(consent.getByText('Could not add source')).toBeVisible()
    await expect(button).toBeFocused()
  }
  const state=()=>page.evaluate(({key,name})=>[localStorage.getItem(key),Reflect.get(window,'sourceCalls')?.[name]??0,
    !!Reflect.get(window,'readAttempt'),localStorage.getItem('test-purchases')],{key:accountSavedKey,name:own})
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
  await expect(page.locator('[data-intent="add-source"]')).toHaveCount(0)
  expect(await page.evaluate(key=>[Reflect.get(window,'sourceCalls')??null,localStorage.getItem(key)],savedKey)).toEqual([null,null])
})

test('a second Enter after adding a source cannot activate the selected paid scene',async({page,context})=>{
  await prepare(context,{},[],true)
  await page.goto(albumLink+'&scene=one')
  await page.locator('[data-intent="add-source"]').press('Enter')
  const target=page.locator('.scene-grid .gallery-link[aria-current]')
  await expect(target).toBeInViewport()
  await expect(page.locator('.scene-grid :focus')).toHaveCount(1)
  await page.keyboard.press('Enter')
  await expect(target).toBeInViewport()
  expect(await page.evaluate(()=>[!!Reflect.get(window,'readAttempt'),localStorage.getItem('test-purchases')])).toEqual([false,null])
  await page.keyboard.press('Tab')
  await expect(target).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(sceneLink)
  // The earlier non-activating card was safe. This deliberate focused scene
  // link can now begin ordinary reading; the synthetic loader itself cannot debit.
  await expect.poll(()=>page.evaluate(()=>!!Reflect.get(window,'readAttempt'))).toBe(true)
  expect(await page.evaluate(()=>localStorage.getItem('test-purchases'))).toBeNull()
})

test.describe('overlapping touch controls',()=>{
  test.use({hasTouch:true,viewport:{width:960,height:480}})
  test('a second tap on Open link cannot consent to adding the shared source',async({page,context})=>{
    await prepare(context,{},[],true)
    await page.goto('/account')
    await page.getByRole('button',{name:'OtakuRoom share link'}).tap()
    await page.getByRole('dialog').getByRole('textbox').fill(sceneLink)
    const open=page.getByRole('dialog').getByRole('button',{name:'Open link'})
    const box=(await open.boundingBox())!
    const x=Math.round(box.x+box.width/2),y=Math.round(box.y+box.height*.75)
    // Place the new control under the original tap even if the CI fonts differ.
    await page.addStyleTag({content:'[data-intent="add-source"] { position:fixed; left:'+(x-20)+'px; top:'+(y-20)+'px; }'})
    let delayedOpenRequest=false
    // The lazy route can outlast the repeat-tap window before showing consent.
    await page.route(url=>url.hostname==='127.0.0.1' && url.pathname==='/src/workshop/AlbumPage.vue',async route=>{
      await new Promise(resolve=>setTimeout(resolve,500))
      delayedOpenRequest=true
      await route.continue()
    },{times:1})
    await page.touchscreen.tap(x,y)
    const add=page.locator('[data-intent="add-source"]')
    await page.waitForFunction(({x,y})=>{
      const button=document.querySelector<HTMLButtonElement>('[data-intent="add-source"]')
      return !!button && !button.disabled && button.getAttribute('aria-disabled')!=='true' &&
        button.contains(document.elementFromPoint(x,y))
    },{x,y},{timeout:5000})
    await expect(add).toBeVisible()
    expect(delayedOpenRequest).toBe(true)
    expect(await add.evaluate((node,{x,y})=>node.contains(document.elementFromPoint(x,y)),{x,y})).toBe(true)
    await page.touchscreen.tap(x,y)
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))))
    await expect(add).toBeVisible()
    const sourceState=()=>page.evaluate(({key,name})=>[localStorage.getItem(key),Reflect.get(window,'sourceCalls')?.[name]??0],
      {key:accountSavedKey,name:own})
    const accessState=()=>page.evaluate(()=>[!!Reflect.get(window,'readAttempt'),localStorage.getItem('test-purchases')])
    expect(await sourceState()).toEqual([null,0])
    expect(await accessState()).toEqual([false,null])

    // A fresh touch at the same point can confirm once the guard expires.
    await page.waitForTimeout(450)
    expect(await add.isVisible()).toBe(true)
    expect(await add.isEnabled()).toBe(true)
    expect(await sourceState()).toEqual([null,0])
    await page.touchscreen.tap(x,y)
    await expect(page.getByRole('button',{name:'Read using coins'})).toBeVisible()
    expect(await sourceState()).toEqual([JSON.stringify([own]),1])
    expect(await accessState()).toEqual([false,null])
  })
})

test('album history waits for the right account before showing progress or enabling removal',async({context,page})=>{
  await prepare(context,{sources:[own,official]},[own],true,'cn')
  await page.setViewportSize({width:390,height:844})
  await page.route('**/fixture-account.js',route=>route.fulfill({
    contentType:'text/javascript',
    body:fixtureModule.replace('await accountSession.start()',`
      await new Promise(done=>window.finishLogin=done)
      await accountSession.start()
    `),
  }))
  const other=sceneLink.replace(own,official)
  await page.addInitScript(({ first, second, firstHistory, secondHistory }) => {
    localStorage.setItem(firstHistory, JSON.stringify([{ title: first.title, path: first.path }]))
    localStorage.setItem(secondHistory, JSON.stringify([{ title: second.title, path: second.path }]))
    localStorage.setItem('otakuroom-last-read-v1:"test-user"', JSON.stringify(first))
    localStorage.setItem('otakuroom-last-read-v1:"test-second-user"', JSON.stringify(second))
  }, { first: { title: '首个账号', path: sceneLink, edition: editionOf(own) },
    second: { title: '另一个账号', path: other, edition: editionOf(official) },
    firstHistory: fixtureAccountKey('otakuroom-history'), secondHistory: fixtureAccountKey('otakuroom-history','test-second-user') })
  await page.goto('/history')
  await page.waitForFunction(() => Reflect.has(window,'finishLogin'))
  const card=page.locator('.saved-list .record a')
  const resume=page.locator('.resume-link a')
  const remove=page.getByRole('button',{name:/移除本相册记录/})
  const filter=page.locator('.list-filter')
  await expect(filter).toBeDisabled()
  await expect(card).toHaveCount(0)
  await expect(page.locator('main')).not.toContainText(/首个账号|另一个账号/)
  await expect(remove).toHaveCount(0)
  await expect(page.getByRole('button',{name:'清除历史'})).toHaveCount(0)
  await expect(resume).toHaveCount(0)
  await page.evaluate(()=>Reflect.get(window,'finishLogin')())
  await expect(card).toHaveAttribute('href',albumLink)
  await expect(filter).toBeEnabled()
  await expect(resume).toHaveAttribute('href',sceneLink)
  await expect(remove).toBeEnabled()
  await remove.click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.evaluate(async()=>{
    const {accountSession}=await import('/src/account/browser.ts' as string) as typeof import('../../src/account/browser')
    await accountSession.signIn('z'.repeat(32))
  })
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(resume).toHaveAttribute('href',other)
  await expect(page.locator('main')).not.toContainText('首个账号')
  const otherAlbum=albumLink.replace(own,official)
  await expect(card).toHaveAttribute('href',otherAlbum)
  await card.press('Enter')
  await expect(page).toHaveURL(otherAlbum)
  await expect(page.locator('.scene-grid .gallery-link')).toHaveCount(1)
  await expect(page.locator('.reader-access')).toHaveCount(0)
  expect(await page.evaluate(()=>[!!Reflect.get(window,'readAttempt'),localStorage.getItem('test-purchases')])).toEqual([false,null])
})

for (const mode of ['ordinary','fixed','changed']) for (const failure of ['history','progress'] as const) {
  test('clearing '+mode+' history retains '+failure+' on storage failure',async({context,page})=>{
    const fixed=mode==='fixed'
    await prepare(context,fixed?{sources:[own]}:{},[own],true,'cn')
    await page.setViewportSize(fixed?{width:1440,height:900}:{width:390,height:844})
    const keys={history:fixtureAccountKey('otakuroom-history'),progress:'otakuroom-last-read-v1:"test-user"',other:'otakuroom-last-read-v1:"other"'}
    const hidden = { title: '其他源', path: sceneLink.replace(own, official) }
    const hiddenPosition = { ...hidden, edition: editionOf(official) }
    const saved = { title: '阅读位置', path: sceneLink, edition: editionOf(own), previous: fixed ? [hiddenPosition] : [] }
    const otherPosition = { title: '其他账户', path: sceneLink, edition: editionOf(own) }
    await page.goto('/history')
    await page.evaluate(({ keys, history, saved, otherPosition }) => {
      localStorage.setItem(keys.history, JSON.stringify(history))
      localStorage.setItem(keys.progress, JSON.stringify(saved))
      localStorage.setItem(keys.other, JSON.stringify(otherPosition))
    }, { keys, history: [{ title: '本机相册', path: albumLink }, ...(fixed ? [hidden] : [])], saved, otherPosition })
    await page.reload()
    const rows=page.locator('.saved-list a, .resume-link a')
    await expect(rows).toHaveCount(2)
    await expect(page.locator('.saved-list .record a')).toHaveAttribute('href',albumLink)
    await expect(page.locator('.resume-link a')).toHaveAttribute('href',sceneLink)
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
    await expect.poll(()=>page.evaluate(()=>sessionStorage.getItem('failed-key'))).toBe(keys[failure])
    await expect(rows).toHaveCount(1)
    await expect(rows).toContainText(failure==='history'?'本机相册':'阅读位置')
    await expect(rows).toHaveAttribute('href',failure==='history'?albumLink:sceneLink)
    const notice=page.locator('.library-view [role=status]')
    await expect(notice).toContainText(failure==='history'?'未能清除浏览历史。':'未能清除阅读进度。')
    if(fixed){
      await page.evaluate(()=>dispatchEvent(new Event('checking-sources')))
      await expect(page.getByRole('button',{name:'重试'})).toBeDisabled()
      await expect(notice).toContainText('正在核对源权限')
      await expect(rows).toHaveCount(0)
      await page.evaluate(()=>dispatchEvent(new Event('checked-sources')))
      await expect(rows).toHaveCount(1)
    }
    if(mode==='changed'){
      const second=await context.newPage()
      await second.goto('/history')
      const entry={path:failure==='history'?albumLink:sceneLink,title:'新记录'}
      await second.evaluate(({key,data})=>localStorage.setItem(key,data),{key:keys[failure],data:JSON.stringify(failure==='history'?[entry]:{ ...entry, edition: editionOf(own) })})
    }
    await page.getByRole('button',{name:'重试'}).click()
    if(mode==='changed'){
      await expect(notice).toContainText('记录已变化，请核对后再清除。')
      await expect(page.getByRole('searchbox')).toBeFocused()
      await page.keyboard.press('Enter')
      await expect(clear).toBeVisible()
      await expect(rows).toContainText('新记录')
    } else {
      await expect(rows).toHaveCount(0)
      await page.reload()
      await expect(page.locator('.library-view .empty-state')).toBeVisible()
      expect(await page.evaluate(k=>[JSON.parse(localStorage.getItem(k.history)??'[]'),
        JSON.parse(localStorage.getItem(k.progress)??'null'),JSON.parse(localStorage.getItem(k.other)!)],keys))
        .toEqual([fixed ? [hidden] : [], fixed ? hiddenPosition : null, otherPosition])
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
    const keys=[fixtureAccountKey('otakuroom-history'),'otakuroom-last-read-v1:"test-user"','otakuroom-last-read-v1:"other"',fixtureAccountKey('otakuroom-favorites')]
    const history = [latest, first, album, sameTitle]
    const lastPosition = { ...latest, edition: editionOf(own) }
    const otherPosition = { ...sameTitle, edition: editionOf(official) }
    const progress = { ...lastPosition, previous: [otherPosition] }
    const favorites = [{ ...album, album: editionOf(own) }]
    await page.goto('/history')
    await page.evaluate(({keys,data})=>keys.forEach((key,i)=>localStorage.setItem(key,JSON.stringify(data[i]))),
      {keys,data:[history, progress, lastPosition, favorites]})
    await page.reload()
    const records=()=>page.evaluate(keys=>keys.map(key=>JSON.parse(localStorage.getItem(key)??'null')),keys)
    const row=page.locator('.saved-list li').filter({has:page.locator('a[href="'+latest.path+'"]')})
    const remove=row.getByRole('button',{name:/移除本相册记录/})
    await expect(remove).toBeVisible()
    await expect(row.locator('.record a')).toHaveAttribute('href',albumLink)
    await expect(row.locator('.record a')).toHaveText(album.title)
    await expect(page.locator('.resume-link a')).toHaveAttribute('href',latest.path)
    const dialog=page.getByRole('dialog')
    if(mode==='remove'){
      const detail=page.locator('.saved-list a[href="'+first.path+'"]')
      await expect(detail).toBeHidden()
      await row.locator('summary').click()
      await expect(detail).toBeVisible()
      await remove.click()
      await dialog.getByRole('button',{name:'取消'}).click()
      expect(await records()).toEqual([history, progress, lastPosition, favorites])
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
    const newer={...lastPosition,title:'另一个标签的新进度'}
    if(mode==='changed'){
      const second=await context.newPage()
      await second.goto('/history')
      await second.evaluate(({key,data})=>localStorage.setItem(key,JSON.stringify(data)),{key:keys[1],data:newer})
    }
    await dialog.getByRole('button',{name:'移除',exact:true}).click()
    if(mode==='retry'){
      await expect(page.getByRole('status')).toContainText('阅读进度')
      expect(await records()).toEqual([[sameTitle], progress, lastPosition, favorites])
      await page.getByRole('button',{name:'重试'}).click()
    }
    if(mode==='changed')await expect(page.getByRole('status')).toContainText('记录已变化')
    else {
      // The visit can disappear before the separate progress write finishes.
      await expect(page.getByRole('status')).toContainText('已移除记录')
      await expect(remove).toHaveCount(0)
      expect(await records()).toEqual([[sameTitle], otherPosition, lastPosition, favorites])
    }
    expect(await page.evaluate(()=>[!!Reflect.get(window,'readAttempt'),localStorage.getItem('test-purchases')])).toEqual([false,null])
    await page.reload()
    const other=page.locator('.saved-list li').filter({has:page.locator('a[href="'+sameTitle.path+'"]')})
    await expect(other.locator('.record a')).toHaveAttribute('href',albumLink.replace(own,official))
    await other.locator('summary').click()
    await expect(other.locator('a[href="'+sameTitle.path+'"]')).toBeVisible()
    await expect(page.locator('.resume-link a')).toHaveAttribute('href',mode==='changed'?latest.path:sameTitle.path)
    expect(await records()).toEqual(mode==='changed'?[history, newer, lastPosition, favorites]:[[sameTitle], otherPosition, lastPosition, favorites])
  })
}

test('Back in history reveals the selected visit even when it moved within a long album',async({page,context})=>{
  await prepare(context,{},[own],true,'cn')
  await page.setViewportSize({width:390,height:844})
  await page.goto('/history')
  await page.evaluate(({ path, edition, key }) => {
    const entries=Array.from({length:41},(_,i)=>({
      path:i===32?path:path.replace('/one?','/item'+i+'?'),title:'秋天 · 场景 '+i,
    }))
    localStorage.setItem(key,JSON.stringify(entries))
    localStorage.setItem('otakuroom-last-read-v1:"test-user"', JSON.stringify({ ...entries[0], edition }))
  }, { path: sceneLink, edition: editionOf(own), key: fixtureAccountKey('otakuroom-history') })
  await page.reload()
  await page.locator('.saved-list summary').click()
  const link=page.locator('.saved-list a[href="'+sceneLink+'"]')
  const attempted = () => page.evaluate(()=>[Number(Reflect.get(window,'readAttempt')??0),localStorage.getItem('test-purchases')])
  await link.evaluate(node=>node.scrollIntoView({block:'center'}))
  expect(await attempted()).toEqual([0,null])
  await link.click()
  await expect(page.getByTestId('confirm-scene')).toBeEnabled()
  await expect(page.locator('.reader-stage')).toHaveCount(0)
  expect(await attempted()).toEqual([1,null])
  await page.goBack()
  await expect(link).toBeFocused()
  await expect(link).toBeInViewport()
  expect(await attempted()).toEqual([1,null])
})

test('Done cannot discard a queued move but the close button can cancel it', async ({ page, context }) => {
  await prepare(context, {})
  await page.setViewportSize({ width: 320, height: 375 })
  const initial = [own, await sourceName()]
  await page.addInitScript(({ key, initial }) => localStorage.setItem(key, JSON.stringify(initial)), { key: savedKey, initial })
  await page.goto('/')
  await manage(page).click()
  const dialog = page.getByRole('dialog')
  const done = dialog.getByRole('button', { name: 'Done' })
  await holdEdits(page)
  try {
    await dialog.getByRole('button', { name: 'Move down · Our library' }).press('Enter')
    await expect.poll(() => page.evaluate(async key =>
      (await navigator.locks.query()).pending?.filter(lock => lock.name === key).length, savedKey)).toBe(1)
    await expect(done).toHaveJSProperty('disabled', true)
    await done.dispatchEvent('click')
    await expect(dialog.getByRole('status')).toHaveText('Loading')
    await expect(dialog.getByRole('status')).toBeInViewport({ ratio: 1 })
    await dialog.getByRole('button', { name: 'Close' }).click()
    await expect(dialog).toHaveCount(0)
  } finally {
    await page.evaluate(() => window.dispatchEvent(new Event('release-edits')))
  }
  expect(await page.evaluate(key => navigator.locks.request(key, () => localStorage.getItem(key)), savedKey))
    .toBe(JSON.stringify(initial))
  await expect(manage(page)).toBeFocused()
})

test('a long list keeps the save error and the result of retrying a move in view', async ({ page, context }) => {
  await prepare(context, {})
  await page.setViewportSize({ width: 320, height: 375 })
  const [first, ...rest] = await Promise.all(Array.from({ length: 17 }, sourceName))
  const initial = [first, own, ...rest]
  await page.addInitScript(({ key, initial }) => {
    localStorage.setItem(key, JSON.stringify(initial))
    const write = Storage.prototype.setItem
    Storage.prototype.setItem = function (name, value) {
      if (name !== key) return write.call(this, name, value)
      Storage.prototype.setItem = write
      throw new DOMException('Full', 'QuotaExceededError')
    }
  }, { key: savedKey, initial })
  await page.goto('/')
  await expect(cards(page)).toHaveCount(initial.length + 1)
  await manage(page).click()
  const dialog = page.getByRole('dialog')
  const up = dialog.getByRole('button', { name: 'Move up · Our library' })
  const done = dialog.getByRole('button', { name: 'Done' })
  const saved = () => page.evaluate(key => JSON.parse(localStorage.getItem(key)!), savedKey)
  await up.evaluate(el => el.scrollIntoView({ block: 'start' }))
  await up.press('Enter')
  await expect(dialog.getByRole('alert')).toContainText('Could not save changes')
  await expect(dialog.getByRole('alert')).toBeInViewport({ ratio: 1 })
  await expect(done).toBeInViewport({ ratio: 1 })
  await expect(up).toBeFocused()
  expect(await saved()).toEqual(initial)
  await up.press('Enter')
  await expect(dialog.getByRole('status')).toHaveText('Order saved.')
  await expect(dialog.getByRole('status')).toBeInViewport({ ratio: 1 })
  await expect(up).toBeFocused()
  await expect(up).toBeDisabled()
  await expect(up).toBeInViewport({ ratio: 1 })
  expect(await saved()).toEqual([own, first, ...rest])

  // A later scroll takes precedence over following the moving row.
  const last = dialog.getByRole('checkbox').last()
  await holdEdits(page)
  try {
    await dialog.getByRole('button', { name: 'Move down · Our library' }).press('Enter')
    await expect(dialog.getByRole('status')).toHaveText('Loading')
    await last.scrollIntoViewIfNeeded()
    await expect(last).toBeInViewport()
  } finally {
    await page.evaluate(() => window.dispatchEvent(new Event('release-edits')))
  }
  await expect(dialog.getByRole('status')).toHaveText('Order saved.')
  await expect(last).toBeInViewport()
  await done.click()
  await expect(dialog).toHaveCount(0)
  expect(await saved()).toEqual(initial)
  expect(await page.evaluate(() => localStorage.getItem('test-purchases'))).toBeNull()
})

for (const [mode, suffix] of [
  ['initial', ''], ['wheel', ' and subsequent scrolling'], ['edge', ' at the top edge'], ['small', ' after a small wheel scroll'],
]) {
  test('a queued move respects Tab focus' + suffix, async ({ page, context }) => {
    await prepare(context, {})
    await page.setViewportSize({ width: 1440, height: 900 })
    const [first, ...rest] = await Promise.all(Array.from({ length: 17 }, sourceName))
    const initial = [first, own, ...rest]
    await page.addInitScript(({ key, initial }) => {
      localStorage.setItem(key, JSON.stringify(initial))
      const write = Storage.prototype.setItem
      Storage.prototype.setItem = function (name, value) {
        if (name === key) Reflect.set(window, 'orderWrites', (Reflect.get(window, 'orderWrites') ?? 0) + 1)
        return write.call(this, name, value)
      }
    }, { key: savedKey, initial })
    await page.goto('/')
    await expect(cards(page)).toHaveCount(initial.length + 1)
    await manage(page).click()
    const dialog = page.getByRole('dialog')
    const down = dialog.getByRole('button', { name: 'Move down · Our library' })
    const chosen = await down.evaluateHandle(el => el)
    const panel = dialog.locator('.sheet-content')
    const top = () => panel.evaluate(el => el.scrollTop)
    if (mode === 'edge' || mode === 'small') await down.evaluate(el => el.parentElement!.scrollIntoView({ block: 'start' }))
    let position = await top()
    await holdEdits(page)
    try {
      await dialog.getByRole('button', { name: 'Move up · Our library' }).press('Enter')
      await expect(dialog.getByRole('status')).toHaveText('Loading')
      await page.keyboard.press('Tab')
      await expect(down).toBeFocused()
      if (mode === 'edge') await expect(down).toBeInViewport({ ratio: 1 })
      if (mode === 'wheel') {
        await panel.hover()
        await page.mouse.wheel(0, 360)
        await expect.poll(top).toBeGreaterThan(position)
        position = await top()
      }
      if (mode === 'small') {
        await panel.hover()
        await page.mouse.wheel(0, -24)
        await expect.poll(top).toBeLessThan(position)
        position = await top()
        await expect(down).toBeInViewport({ ratio: 1 })
      }
    } finally {
      await page.evaluate(() => window.dispatchEvent(new Event('release-edits')))
    }
    await expect(dialog.getByRole('status')).toHaveText('Order saved.')
    expect(await chosen.evaluate(el => el === document.activeElement)).toBe(true)
    if (mode === 'edge') await expect(down).toBeInViewport({ ratio: 1 })
    else expect(Math.abs(await top() - position)).toBeLessThanOrEqual(1)
    expect(await page.evaluate(key => [Reflect.get(window, 'orderWrites'), JSON.parse(localStorage.getItem(key)!)], savedKey))
      .toEqual([1, [own, first, ...rest]])
  })
}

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
  const shelf=(tab:Page)=>cards(tab).evaluateAll(links=>links.map(link=>link.getAttribute('href')?.split('/').pop()))
  const calls=(tab:Page)=>tab.evaluate(()=>Reflect.get(window,'sourceCalls'))
  for (const tab of [page,second]) await expect.poll(()=>shelf(tab)).toEqual([official,other,own])
  const before=await Promise.all([calls(page),calls(second)])
  const trigger=page.getByRole('button',{name:'管理订阅'})
  await trigger.click()
  const up=page.getByRole('button',{name:'上移 · Our library'})
  await expect(page.getByRole('dialog').getByRole('button',{name:/^(上移|下移) ·/})).toHaveCount(4)
  await up.press('Enter')
  await expect(page.getByText('已保存排序')).toBeVisible()
  await expect(up).toBeFocused()
  await expect(up).toBeDisabled()
  await page.keyboard.press('Escape')
  await expect(trigger).toBeFocused()
  for (const tab of [page,second]) await expect.poll(()=>shelf(tab)).toEqual([official,own,other])
  expect(await Promise.all([calls(page),calls(second)])).toEqual(before)
  expect(await page.evaluate(key=>JSON.parse(localStorage.getItem(key)!),savedKey)).toEqual([own,blocked,other])
  await page.reload()
  await expect.poll(()=>shelf(page)).toEqual([official,own,other])
})

test('clearing a filtered history shelf requires consent and never clears changes from another tab', async({page,context})=>{
  await prepare(context,{},[own],true,'cn')
  await page.setViewportSize({width:390,height:844})
  const key = fixtureAccountKey('otakuroom-history')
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

test('a shared source choice is retired when personal records change', async ({ context, page }) => {
  await prepare(context, {}, [], true)
  await page.goto('/source/view/' + own)
  const button = page.locator('[data-intent="add-source"]')
  await expect(button).toBeVisible()
  await page.evaluate(() => {
    Reflect.set(window, 'beforeRefresh', (signal: AbortSignal) => new Promise<void>(resolve => {
      Reflect.set(window, 'policySignal', signal)
      window.addEventListener('release-policy', () => resolve(), { once: true })
    }))
  })
  await button.click()
  await expect.poll(() => page.evaluate(() => Reflect.get(window, 'policySignal')?.aborted)).toBe(false)
  await page.evaluate(async () => {
    const { retirePersonalScope } = await import('/src/account/personalScope.ts' as string) as typeof import('../../src/account/personalScope')
    retirePersonalScope()
  })
  await expect(button).toHaveCount(0)
  await page.evaluate(async () => {
    const { setPersonalScope } = await import('/src/account/personalScope.ts' as string) as typeof import('../../src/account/personalScope')
    setPersonalScope('account', 'b')
  })
  await expect(button).toHaveAttribute('aria-disabled', 'false')
  const aborted = await page.evaluate(() => {
    Reflect.deleteProperty(window, 'beforeRefresh')
    window.dispatchEvent(new Event('release-policy'))
    return Reflect.get(window, 'policySignal').aborted
  })
  expect(aborted).toBe(true)
  const nextKey = fixtureAccountKey('otakuroom-custom-sources-v1', 'b')
  expect(await page.evaluate(key => navigator.locks.request(key, () => localStorage.getItem(key)), nextKey)).toBeNull()
  expect(await page.evaluate(key => localStorage.getItem(key), accountSavedKey)).toBeNull()
  await button.click()
  await expect(page.locator('.album-grid .gallery-link').first()).toBeVisible()
  expect(await page.evaluate(key => localStorage.getItem(key), nextKey)).toBe(JSON.stringify([own]))
})
