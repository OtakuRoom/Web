import { expect, test, type Page } from '@playwright/test'
import { generateKeyPair } from '@libp2p/crypto/keys'
import { base36 } from 'multiformats/bases/base36'

interface GiftFixture { official: string[]; inventory?: {domain:string;weight:number}[]; delay?: boolean; fail?: boolean; secondary?: string }
async function syntheticSource() { return (await generateKeyPair('Ed25519')).publicKey.toCID().toString(base36) }

// Mount the actual header with an in-memory account. No adapter, sign-in or peer is needed.
async function prepare(page: Page, gift?: GiftFixture, start = '/history', viaAccount = false) {
  const unexpected: string[] = []
  await page.context().route('**/*', route => {
    const req = route.request()
    if (new URL(req.url()).hostname === '127.0.0.1' && req.method() === 'GET') return route.continue()
    unexpected.push(req.resourceType())
    return route.abort()
  })
  await page.route('**/src/app/runtime.ts*', route => route.fulfill({
    contentType: 'text/javascript',
    body: `
      import { accountState } from '/src/account/browser.ts'
      import { setPersonalScope } from '/src/account/personalScope.ts'
      import { shallowRef } from '/node_modules/.vite/deps/vue.js'
      const gift = ${JSON.stringify(gift ?? {official:[]})}
      let official = gift.official
      window.fixtureGiftReads = []
      window.fixtureGiftAborts = 0
      let releaseGift
      const gate = gift.delay ? new Promise(resolve => { releaseGift=resolve }) : Promise.resolve()
      window.addEventListener('fixture-release-gift', () => releaseGift?.())
      window.addEventListener('fixture-restored-gift', () => { gift.fail=false })
      const policy=()=>({official:[...official],great:[],blockedAdd:[],blockedViewAndAdd:[],regionAccessPolicies:[]})
      export const currentPolicy=shallowRef(official.length ? policy() : undefined)
      export const sourceCatalogRevision=shallowRef(0), pendingPolicy=shallowRef(false)
      window.addEventListener('fixture-revoke-gift', () => { official=[];currentPolicy.value=undefined;sourceCatalogRevision.value++ })
      window.addEventListener('fixture-refresh-gift', () => { pendingPolicy.value=false; currentPolicy.value=policy() })
      window.addEventListener('fixture-other-revision', () => { sourceCatalogRevision.value++ })
      window.addEventListener('fixture-pending-gift', () => { pendingPolicy.value=true; currentPolicy.value=undefined })
      window.addEventListener('fixture-ambiguous-gift', () => { official=[...official,gift.secondary];currentPolicy.value=policy();sourceCatalogRevision.value++ })
      export function initializeConfiguredAccount() {
        accountState.value = { status: 'signed-in', userId: 'fixture-reader' }
        setPersonalScope('account', 'fixture-reader')
        window.addEventListener('fixture-sign-out', () => {
          accountState.value = { status: 'signed-out' }
          setPersonalScope('anonymous')
        })
        window.addEventListener('fixture-account-change', () => {
          accountState.value = { status: 'signed-in', userId:'fixture-replacement' }
          setPersonalScope('account', 'fixture-replacement')
        })
      }
      export const isProductionReading=()=>true, isPublicMetadataOnly=()=>false, canReadScenes=()=>true
      export const previewSourceNames=(group='all')=>currentPolicy.value && ['all','official'].includes(group)?official:[]
      export const loadSourceNames=async()=>previewSourceNames()
      export const loadSourceIcon=async()=>undefined, loadSourcePreview=async()=>[]
      export async function loadSource(name) {
        if (!previewSourceNames().includes(name)) throw Error('Source not available')
        return {source:{sourceName:name,name:'Synthetic source',tags:{},tagIds:[],filters:[],manifests:[]}, albums:[], partial:false}
      }
      export async function loadSourceSummary(sourceName,signal) {
        window.fixtureGiftReads.push(sourceName)
        signal?.addEventListener('abort',()=>window.fixtureGiftAborts++,{once:true})
        await gate
        if(gift.fail)throw Error('Synthetic unavailable inventory')
        return {sourceName,name:'Synthetic source',publisherName:'Synthetic publisher',giftAdvertisements:gift.inventory??[]}
      }
      export const loadAlbumCover=loadSourceIcon, loadSceneThumbnail=loadSourceIcon
    `,
  }))
  await page.addInitScript(() => localStorage.setItem('otakuroom-language', 'en'))
  await page.goto(start)
  if (!start.startsWith('/gifts')) {
    const link = page.getByRole('link', { name: 'Gift', exact: true })
    await expect(link).toBeVisible()
    if (!viaAccount) await link.click()
  }
  if (!viaAccount) {
    await expect(page.getByRole('button', { name: 'View ad' })).toBeVisible()
    await expect(page.getByRole('dialog')).toHaveCount(0)
  }
  expect(await giftReads(page)).toEqual([])
  page.on('popup', () => unexpected.push('popup'))
  page.on('request', req => {
    if (['fetch', 'xhr', 'image', 'media', 'document'].includes(req.resourceType())) unexpected.push(req.resourceType())
  })
  return unexpected
}

test('gift sample preserves scroll and focus, makes no claim and closes on sign-out', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 })
  const unexpected = await prepare(page)
  await page.addStyleTag({ content: 'main { min-height: 180vh; padding-top: 160px }' })
  await page.evaluate(() => window.scrollTo(0, 140))
  const trigger = page.getByRole('button', { name: 'View ad', exact: true })
  const dialog = page.getByRole('dialog', { name: 'Gift' })
  // Track the original button by DOM location while the modal makes it inert.
  await expect(trigger).toHaveAccessibleDescription(/sample gives no rewards/)
  const position = () => page.locator('.gift-action').evaluate(el => {
    const { x, y, width, height } = el.getBoundingClientRect()
    return { x, y, width, height, scroll: window.scrollY }
  })
  await trigger.focus()
  const before = await position()
  expect(before).toMatchObject({ height: 44, scroll: 140 })
  expect(before.width).toBeGreaterThanOrEqual(44)
  await page.keyboard.press('Enter')
  await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeFocused()
  await expect(dialog).toHaveAccessibleDescription(/not available.*no rewards/)
  await expect(dialog.locator('a, iframe, script, form, video, img')).toHaveCount(0)
  const box = (await dialog.boundingBox())!
  const contentWidth = await page.evaluate(() => document.documentElement.getBoundingClientRect().width)
  expect(Math.abs(box.x + box.width / 2 - contentWidth / 2)).toBeLessThanOrEqual(1)
  expect(Math.abs(box.y + box.height / 2 - 360)).toBeLessThanOrEqual(1)
  await page.mouse.move(5, 5)
  await page.mouse.wheel(0, 200)
  expect(await position()).toEqual(before)
  await page.keyboard.press('Escape')
  await expect(trigger).toBeFocused()
  expect(await position()).toEqual(before)
  await trigger.click()
  await expect(dialog).toBeVisible()
  await page.evaluate(() => window.dispatchEvent(new Event('fixture-sign-out')))
  await expect(trigger).toHaveCount(0)
  await expect(dialog).toHaveCount(0)
  expect(unexpected).toEqual([])
})

test.describe('touch gift sample', () => {
  test.use({ hasTouch: true })
  test('localized sheet survives rotation, cancel, close and backdrop taps', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 })
    const unexpected = await prepare(page)
    for (const [language, title, action, sample, cancel, close, notice] of [
      ['en', 'Gift', 'View ad', 'Sample ad', 'Cancel', 'Close', 'no rewards'],
      ['cn', '礼物', '查看广告', '示例广告', '取消', '关闭', '不会发放奖励'],
      ['tw', '禮物', '查看廣告', '範例廣告', '取消', '關閉', '不會發放獎勵'],
      ['ja', 'ギフト', '広告を見る', 'サンプル広告', 'キャンセル', '閉じる', '報酬は付与されません'],
    ]) {
      await page.getByRole('combobox').first().selectOption(language)
      const trigger = page.getByRole('button', { name: action, exact: true })
      const dialog = page.getByRole('dialog', { name: title })
      await trigger.tap()
      await expect(dialog.getByText(sample, { exact: true })).toBeVisible()
      await expect(dialog).toContainText(notice)
      await expect(dialog).not.toContainText(/\d/)
      for (const [width, height] of [[320, 568], [844, 390], [390, 844]]) {
        await page.setViewportSize({ width, height })
        const box = (await dialog.boundingBox())!
        const center = width > height ? height / 2 : height
        const anchor = width > height ? box.y + box.height / 2 : box.y + box.height
        expect(Math.abs(anchor - center)).toBeLessThanOrEqual(1)
        expect(box.y).toBeGreaterThan(0)
        expect(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
      }
      await dialog.getByRole('button', { name: cancel }).tap()
      await expect(trigger).toBeFocused()
      await trigger.tap()
      await dialog.getByRole('button', { name: close }).tap()
      await expect(trigger).toBeFocused()
      await trigger.tap()
      await page.touchscreen.tap(4, 4)
      await expect(dialog).toHaveCount(0)
      await expect(trigger).toBeFocused()
    }
    expect(unexpected).toEqual([])
  })
})

const giftReads = (page: Page) => page.evaluate(() => (window as Window & {fixtureGiftReads?:string[]}).fixtureGiftReads ?? [])

test('a sole eligible official gift inventory displays only its publisher and domain, never an award', async ({page}) => {
  const source = await syntheticSource()
  const unexpected=await prepare(page,{official:[source],inventory:[{domain:'example.com',weight:1}]})
  expect(await giftReads(page)).toEqual([])
  await page.getByRole('button',{name:'View ad'}).click()
  const dialog=page.getByRole('dialog',{name:'Gift'})
  await expect(dialog.getByText('Advertisement',{exact:true})).toBeVisible()
  await expect(dialog.getByText('Synthetic publisher',{exact:true})).toBeVisible()
  await expect(dialog.getByText('example.com',{exact:true}).first()).toBeVisible()
  await expect(dialog.getByRole('status')).toHaveText('This ad is for display only. Viewing it won’t earn you a gift.')
  await expect(dialog.getByRole('status')).toHaveAttribute('aria-live','polite')
  await expect(dialog).not.toHaveAttribute('aria-describedby',/.+/)
  await expect(dialog.getByText('Sample ad',{exact:true})).toHaveCount(0)
  await expect(dialog.locator('a, iframe, script, form, video, img')).toHaveCount(0)
  expect(await giftReads(page)).toEqual([source])
  await page.keyboard.press('Escape')
  for (const [language,title,action,label,publisher,target,notice] of [
    ['cn','礼物','查看广告','广告','发布者','目标网站','此广告仅供展示'],
    ['tw','禮物','查看廣告','廣告','發布者','目標網站','此廣告僅供展示'],
    ['ja','ギフト','広告を見る','広告','投稿者','リンク先','この広告は表示のみです'],
  ]) {
    await page.getByRole('combobox').first().selectOption(language)
    await page.getByRole('button',{name:action,exact:true}).click()
    const localized=page.getByRole('dialog',{name:title})
    await expect(localized.getByText(label,{exact:true})).toBeVisible()
    await expect(localized.getByText(publisher,{exact:true})).toBeVisible()
    await expect(localized.getByText(target,{exact:true})).toBeVisible()
    await expect(localized).toContainText(notice)
    await page.keyboard.press('Escape')
  }
  expect(await giftReads(page)).toEqual([source,source,source,source])
  expect(unexpected).toEqual([])
})

test('a source hint outside the signed official inventory cannot cause a gift read', async ({page}) => {
  const source=await syntheticSource(), foreign=await syntheticSource()
  const unexpected=await prepare(page,{official:[source],inventory:[{domain:'example.com',weight:1}]},`/source/view/${foreign}`)
  await page.getByRole('button',{name:'View ad'}).click()
  await expect(page.getByRole('dialog',{name:'Gift'}).getByText('Sample ad',{exact:true})).toBeVisible()
  expect(await giftReads(page)).toEqual([])
  expect(unexpected).toEqual([])
})

test('ambiguous official stock is not arbitrarily selected for a gift advertisement', async ({page}) => {
  const first=await syntheticSource(), second=await syntheticSource()
  const unexpected=await prepare(page,{official:[first,second],inventory:[{domain:'example.com',weight:1}]})
  const trigger=page.getByRole('button',{name:'View ad'})
  await trigger.click()
  const dialog=page.getByRole('dialog',{name:'Gift'})
  await expect(dialog.getByText('Sample ad',{exact:true})).toBeVisible()
  await expect(dialog.getByText('No eligible ads are available.')).toHaveCount(0)
  expect(await giftReads(page)).toEqual([])
  await page.keyboard.press('Escape')
  expect(unexpected).toEqual([])
})

test('closing or revoking a delayed gift source never displays its stale result', async ({page}) => {
  const source=await syntheticSource()
  const unexpected=await prepare(page,{official:[source],inventory:[{domain:'example.com',weight:1}],delay:true})
  const trigger=page.getByRole('button',{name:'View ad'})
  await trigger.click()
  const dialog=page.getByRole('dialog',{name:'Gift'})
  await expect(dialog.getByRole('status')).toBeVisible()
  await page.evaluate(()=>window.dispatchEvent(new Event('fixture-revoke-gift')))
  await expect(dialog).toHaveCount(0)
  await page.evaluate(()=>window.dispatchEvent(new Event('fixture-release-gift')))
  await trigger.click()
  await expect(dialog.getByText('Sample ad',{exact:true})).toBeVisible()
  await expect(dialog.getByText('example.com',{exact:true})).toHaveCount(0)
  expect(await giftReads(page)).toEqual([source])
  expect(unexpected).toEqual([])
})

const giftEvent=(page:Page,name:string)=>page.evaluate(name=>window.dispatchEvent(new Event(name)),name)
const giftAborts=(page:Page)=>page.evaluate(()=>(window as Window & {fixtureGiftAborts?:number}).fixtureGiftAborts ?? 0)

test('a newly verified source cannot remove the description or fetch inventory in an open sample',async({page})=>{
  const source=await syntheticSource()
  const unexpected=await prepare(page,{official:[source],inventory:[{domain:'example.com',weight:1}]})
  await giftEvent(page,'fixture-pending-gift')
  await page.getByRole('button',{name:'View ad'}).click()
  const dialog=page.getByRole('dialog',{name:'Gift'})
  await expect(dialog).toHaveAccessibleDescription(/not available.*no rewards/)
  expect(await giftReads(page)).toEqual([])
  await giftEvent(page,'fixture-refresh-gift')
  await expect(dialog.getByText('Sample ad',{exact:true})).toBeVisible()
  await expect(dialog).toHaveAccessibleDescription(/not available.*no rewards/)
  await expect(dialog.getByRole('status')).toHaveText('Gift redemption is not available on the web yet. This sample gives no rewards.')
  expect(await giftReads(page)).toEqual([])
  expect(unexpected).toEqual([])
})

test('an unchanged verified gift source refresh preserves the loading and displayed dialog',async({page})=>{
  const source=await syntheticSource()
  const unexpected=await prepare(page,{official:[source],inventory:[{domain:'example.com',weight:1}],delay:true})
  await page.addStyleTag({content:'main { min-height:180vh; padding-top: 160px }'})
  await page.evaluate(()=>window.scrollTo(0,140))
  const trigger=page.getByRole('button',{name:'View ad'})
  const layout=()=>page.locator('.gift-action').evaluate(el=>{const {x,y,width,height}=el.getBoundingClientRect();return {x,y,width,height,scroll:scrollY}})
  await trigger.focus()
  const before=await layout()
  await page.keyboard.press('Enter')
  const dialog=page.getByRole('dialog',{name:'Gift'}), cancel=dialog.getByRole('button',{name:'Cancel'})
  const status=dialog.getByRole('status')
  await expect(status).toHaveText('Loading ad inventory. Viewing this ad won’t earn you a gift.')
  await expect(status).toHaveAttribute('aria-live','polite')
  await expect(dialog).not.toHaveAttribute('aria-describedby',/.+/)
  const live=await status.elementHandle()
  await expect(cancel).toBeFocused()
  await giftEvent(page,'fixture-refresh-gift')
  await giftEvent(page,'fixture-other-revision')
  await expect(dialog.getByRole('status')).toBeVisible()
  await expect(cancel).toBeFocused()
  expect(await layout()).toEqual(before)
  await giftEvent(page,'fixture-release-gift')
  await expect(dialog.getByText('example.com',{exact:true})).toBeVisible()
  await expect(status).toHaveText('This ad is for display only. Viewing it won’t earn you a gift.')
  expect(await live?.evaluate(el=>el.isConnected)).toBe(true)
  await expect(dialog).not.toHaveAttribute('aria-describedby',/.+/)
  await giftEvent(page,'fixture-refresh-gift')
  await expect(dialog.getByText('example.com',{exact:true})).toBeVisible()
  await expect(cancel).toBeFocused()
  expect(await layout()).toEqual(before)
  expect(await giftReads(page)).toEqual([source])
  expect(await giftAborts(page)).toBe(0)
  await page.keyboard.press('Escape')
  await expect(trigger).toBeFocused()
  expect(unexpected).toEqual([])
})

for(const change of ['pending-gift','ambiguous-gift','account-change']) test('a delayed gift is closed and aborted on '+change,async({page})=>{
  const source=await syntheticSource(), secondary=await syntheticSource()
  const unexpected=await prepare(page,{official:[source],secondary,inventory:[{domain:'example.com',weight:1}],delay:true})
  const trigger=page.getByRole('button',{name:'View ad'})
  await trigger.click()
  const dialog=page.getByRole('dialog',{name:'Gift'})
  await expect(dialog.getByRole('status')).toBeVisible()
  await giftEvent(page,'fixture-'+change)
  await expect(dialog).toHaveCount(0)
  expect(await giftAborts(page)).toBe(1)
  await giftEvent(page,'fixture-release-gift')
  await expect(dialog).toHaveCount(0)
  if(change==='pending-gift'){
    await trigger.click()
    await expect(dialog.getByText('Sample ad',{exact:true})).toBeVisible()
    await expect(dialog.getByText('No eligible ads are available.')).toHaveCount(0)
    await expect(dialog).toHaveAccessibleDescription(/not available.*no rewards/)
    // A later verified source does not authorize another read in an already-open sample.
    await giftEvent(page,'fixture-refresh-gift')
    await expect(dialog.getByText('Sample ad',{exact:true})).toBeVisible()
    await expect(dialog.getByText('example.com',{exact:true})).toHaveCount(0)
    await expect(dialog).toHaveAccessibleDescription(/not available.*no rewards/)
  }
  expect(await giftReads(page)).toEqual([source])
  expect(unexpected).toEqual([])
})

for(const fail of [false,true]) test('gift inventory distinguishes '+(fail?'read failure':'verified empty inventory'),async({page})=>{
  const source=await syntheticSource()
  const unexpected=await prepare(page,{official:[source],inventory:[],fail,delay:true})
  await page.getByRole('button',{name:'View ad'}).click()
  const dialog=page.getByRole('dialog',{name:'Gift'}), empty=dialog.getByText('No eligible ads are available.'), unavailable=dialog.getByText('Ad inventory is temporarily unavailable.')
  const status=dialog.getByRole('status'), cancel=dialog.getByRole('button',{name:'Cancel'})
  await expect(status).toHaveText('Loading ad inventory. Viewing this ad won’t earn you a gift.')
  await expect(dialog.getByText('Sample ad',{exact:true})).toHaveCount(0)
  await expect(dialog).not.toHaveAttribute('aria-describedby',/.+/)
  const live=await status.elementHandle()
  await giftEvent(page,'fixture-release-gift')
  await expect(dialog.getByText('Sample ad',{exact:true})).toBeVisible()
  await expect(fail?unavailable:empty).toBeVisible()
  await expect(fail?empty:unavailable).toHaveCount(0)
  await expect(status).toContainText(fail?'Ad inventory is temporarily unavailable.':'No eligible ads are available.')
  await expect(status).toContainText('This sample gives no rewards.')
  expect(await live?.evaluate(el=>el.isConnected)).toBe(true)
  await expect(cancel).toBeFocused()
  await expect(dialog).not.toHaveAttribute('aria-describedby',/.+/)
  expect(await giftReads(page)).toEqual([source])
  expect(unexpected).toEqual([])
})


test('retrying an unavailable inventory needs a user action and keeps the ad display only',async({page})=>{
  const source=await syntheticSource()
  const unexpected=await prepare(page,{official:[source],inventory:[{domain:'example.com',weight:1}],fail:true})
  await page.getByRole('button',{name:'View ad'}).click()
  const dialog=page.getByRole('dialog',{name:'Gift'})
  await expect(dialog.getByRole('status')).toContainText('Ad inventory is temporarily unavailable.')
  await giftEvent(page,'fixture-restored-gift')
  expect(await giftReads(page)).toEqual([source])
  await dialog.getByRole('button',{name:'Retry'}).click()
  await expect(dialog.getByText('example.com',{exact:true})).toBeVisible()
  await expect(dialog.getByRole('status')).toContainText('This ad is for display only.')
  await expect(dialog.locator('a, iframe, script, form, video, img')).toHaveCount(0)
  expect(await giftReads(page)).toEqual([source,source])
  expect(unexpected).toEqual([])
})

test('gift loading messages are neutral and reachable in every language',async({page})=>{
  const source=await syntheticSource()
  const unexpected=await prepare(page,{official:[source],inventory:[],delay:true})
  for(const [language,title,action,loading] of [
    ['en','Gift','View ad','Loading ad inventory. Viewing this ad won’t earn you a gift.'],
    ['cn','礼物','查看广告','正在加载广告。查看广告不会获得礼物奖励。'],
    ['tw','禮物','查看廣告','正在載入廣告。查看廣告不會獲得禮物獎勵。'],
    ['ja','ギフト','広告を見る','広告を読み込んでいます。広告を見てもギフトはもらえません。'],
  ]){
    await page.locator('.language select').selectOption(language)
    const trigger=page.getByRole('button',{name:action})
    await trigger.click()
    const dialog=page.getByRole('dialog',{name:title}), status=dialog.getByRole('status')
    await expect(status).toHaveText(loading)
    await expect(status).toBeVisible()
    await expect(dialog).not.toHaveAttribute('aria-describedby',/.+/)
    await expect(dialog.locator('.gift-sample')).toHaveCount(0)
    await page.keyboard.press('Escape')
    await expect(trigger).toBeFocused()
  }
  await giftEvent(page,'fixture-release-gift')
  expect(await giftReads(page)).toEqual([source,source,source,source])
  expect(unexpected).toEqual([])
})

test('Gifts keeps the current source through account navigation and requires an explicit ad view',async({page})=>{
  const source=await syntheticSource(), other=await syntheticSource()
  const unexpected=await prepare(page,{official:[other,source],inventory:[{domain:'example.com',weight:1}]},'/source/view/'+source,true)
  await page.locator('.account-enter').click()
  await expect(page).toHaveURL('/account?source='+source)
  await page.locator('.account-links').getByRole('link',{name:'Gift'}).click()
  await expect(page).toHaveURL('/gifts?source='+source)
  await expect(page.getByRole('main')).toBeFocused()
  await expect(page.locator('.recovery-value, .invitation-panel, dialog[open]')).toHaveCount(0)
  expect(await giftReads(page)).toEqual([])
  for(const [language,title,action] of [
    ['en','Gift','View ad'], ['cn','礼物','查看广告'], ['tw','禮物','查看廣告'], ['ja','ギフト','広告を見る'],
  ]) {
    await page.locator('.language select').selectOption(language)
    await expect(page.locator('header h1')).toHaveText(title)
    const button=page.getByRole('button',{name:action})
    for(const [width,height] of [[320,568],[844,390],[768,1024],[1440,900]]) {
      await page.setViewportSize({width,height})
      expect(await button.evaluate(element=>element.clientHeight>=42 && document.documentElement.scrollWidth<=innerWidth)).toBe(true)
    }
  }
  await page.locator('.language select').selectOption('en')
  const button=page.getByRole('button',{name:'View ad'})
  await button.press('Enter')
  const dialog=page.getByRole('dialog',{name:'Gift'})
  await expect(dialog.getByText('example.com')).toBeVisible()
  await expect(dialog.locator('a, iframe, script, form, video, img')).toHaveCount(0)
  await giftEvent(page,'fixture-revoke-gift')
  await expect(dialog).toHaveCount(0)
  await expect(button).toBeFocused()
  expect(await giftReads(page)).toEqual([source])
  await page.getByRole('button',{name:'Back',exact:true}).click()
  await expect(page).toHaveURL('/account?source='+source)
  expect(unexpected).toEqual([])
})

test('an untrusted Gifts deep link cannot fall back to the sole signed source',async({page})=>{
  const source=await syntheticSource(), other=await syntheticSource()
  const unexpected=await prepare(page,{official:[source],inventory:[{domain:'example.com',weight:1}]},'/gifts?source='+other)
  await page.getByRole('button',{name:'View ad'}).click()
  await expect(page.getByText('Sample ad',{exact:true})).toBeVisible()
  expect(await giftReads(page)).toEqual([])
  await page.keyboard.press('Escape')
  await page.getByRole('button',{name:'Back',exact:true}).click()
  await expect(page).toHaveURL('/account?source='+other)
  await page.locator('.account-links').getByRole('link',{name:'Gift'}).click()
  await page.getByRole('button',{name:'View ad'}).click()
  await giftEvent(page,'fixture-sign-out')
  await expect(page.locator('dialog[open], .gift-action')).toHaveCount(0)
  await expect(page.getByRole('status')).toHaveText('Not signed in')
  expect(await giftReads(page)).toEqual([])
  expect(unexpected).toEqual([])
})
