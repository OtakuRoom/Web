import { expect, test, type BrowserContext, type Page } from '@playwright/test'
import { albumPath, fixtureModule, readerLanguage, scenePath, startSlides } from './reader-actions'

const path = scenePath()
const keepScene = 'Don’t refresh or close this tab or switch accounts.'
const sceneUnlocked = 'The scene is unlocked.'
const buy = (page: Page) => page.getByRole('button', {name:'Read using coins'})
const balance = (page: Page) => page.locator('.reader-balance:visible,.account-enter:visible .balance')
async function switchAccount(page: Page, id: string) {
  await page.locator('.reader-balance').click()
  await expect(page.locator('.scene-reader')).toHaveCount(0)
  await page.getByRole('link', { name: 'Switch User' }).click()
  const input = page.locator('#private-sign-in-id')
  await input.fill(id)
  await input.press('Enter')
}
async function backToReader(page: Page) {
  await page.getByRole('button',{name:'Back',exact:true}).click()
  await expect(page.locator('.site-header h1')).toHaveText('Account')
  await page.getByRole('button',{name:'Back',exact:true}).click()
}
async function expectCollapsed(page: Page) {
  const stage = page.locator('.reader-stage')
  await expect(stage).toBeAttached()
  await expect.poll(() => stage.evaluate(el => el.clientHeight)).toBeLessThan(64)
}
const interrupted = (page: Page) => page.getByText(/Access was granted in a different session/)

async function checkInterrupted(page: Page) {
  const note = interrupted(page)
  await expect(note).toContainText('This tab can’t recover the key')
  await expect(note).toContainText('original tab if it stayed open without a refresh or account switch and access is still valid')
  await expect(note).not.toContainText('Continue in the original tab')
  const check = page.getByRole('button', { name: /Check balance/ })
  await expect(check).toHaveAccessibleDescription('Checking your balance can’t verify an individual charge.')
  await check.click()
  await expect(check).toBeEnabled()
  await expect(check).toContainText('90')
  await expect(note).toBeVisible()
  await expect(page.getByRole('button', { name: /Read using coins|Reload content/ })).toHaveCount(0)
  await expect(page.locator('.reader-stage')).toHaveCount(0)
}

// This ledger outlives tabs and reloads. Sending a request, charging the wallet
// and presenting a readable image are three separate observations.
async function setup(context: BrowserContext, mode: 'fail'|'hold'|'delay'|'lost'|'no-charge'|'normal'|'unsent'|'next'|'wire-delay'|'wire-attachment'|'wire-disconnect'|{text:string;mime:string}, language='en') {
  const counts = { requests:0, debits:0, balance:100, frames:0 }
  const wire = { sent:0, debits:0, receipts:0, draining:0, reads:0 }
  const attachment = mode === 'wire-attachment' || mode === 'wire-disconnect'
  await context.exposeFunction('wireEvent', (event: keyof typeof wire) => { wire[event]++ })
  let release = () => {}
  const gate = new Promise<void>(resolve => { release = resolve })
  await context.exposeFunction('wallet', () => counts.balance)
  await context.exposeFunction('debit', async (method?:string) => {
    counts.requests++
    if (mode !== 'no-charge') {
      counts.balance -= 10
      counts.debits++
    }
    if (mode === 'delay') await gate
    if (method === 'buy_attachment') wire.debits++
    if (mode === 'wire-delay' || attachment && method === 'buy_attachment') await new Promise(resolve=>setTimeout(resolve,3000))
    if (mode === 'wire-disconnect' && method === 'buy_attachment') throw Error('Synthetic stream disconnected after debit')
    if (mode === 'lost' || mode === 'no-charge') throw Error('No receipt')
    return counts.balance
  })
  await context.exposeFunction('visibleFrame', () => { counts.frames++ })
  await context.addInitScript(lang => {
    localStorage.setItem('otakuroom-language',lang)
    document.addEventListener('load', async event => {
      const image = event.target
      if (!(image instanceof HTMLImageElement) || !image.matches('.reader-stage img')) return
      await image.decode()
      requestAnimationFrame(function inspect() {
        if (!image.isConnected) return
        const rect = image.getBoundingClientRect()
        if (!document.hidden && rect.width>=16 && rect.height>=16 && image.closest('.reader-stage')!.clientHeight>=64 && !document.querySelector('dialog[open]') &&
            document.elementFromPoint(rect.x + rect.width/2, rect.y + rect.height/2) === image) {
          Reflect.get(window,'visibleFrame')()
        } else requestAnimationFrame(inspect)
      })
    }, true)
  }, language)
  let body = fixtureModule
    .replace("if(new TextDecoder().decode(body.sceneEncryptionData??body.attachmentEncryptionData)==='two')throw Error('fake response lost');", '')
    .replace('await accountSession.authorizer(', mode === 'next'
      ? "if(scene.identity==='two')await new Promise(resolve=>window.releaseScene=resolve);await accountSession.authorizer("
      : 'await accountSession.authorizer(')
    .replace('coinInfo:{coin:9}', "coinInfo:{coin:id==='x'.repeat(32)?await window.wallet():200}")
    .replace('coinInfo:{coin:7}', 'coinInfo:{coin:await window.wallet()}')
    .replace('coinInfo:{coin:8},costCoin:1', 'coinInfo:{coin:await window.debit(method)},costCoin:10')
    .replace('const n=Number(', mode === 'unsent' ? `
      if (!window.blockedOnce) {
        window.blockedOnce = true
        const {PurchaseBlockedBeforeSend} = await import('/src/account/session.ts')
        throw new PurchaseBlockedBeforeSend()
      }
      const n=Number(` : 'const n=Number(')
    .replace('return {layout:', mode === 'hold'
      ? 'await new Promise(resolve=>window.deliver=resolve);return {layout:'
      : mode === 'fail' ? "if(intent==='scene') throw Error('Synthetic read failure'); return {layout:" : 'return {layout:')
  if (mode === 'wire-delay' || attachment) {
    body=body.replace("import {user}","import {p2p,user}")
      .replace("installAccountAdapter(new UserAccountClient({peerIdentity:async()=> 'fixture-authenticated-peer',openUserChannel:async()=>({request:async(method,wire)=>{",'const respond=async(method,wire)=>{')
      .replace('  }})}))',`  }
        const {NetworkClient}=await import('/src/network/client.ts');
        const {operationEndpoint}=await import('/src/network/user-wire.ts');
        const peer='12D3KooWBA3FCXd5bLFGejGJZDpLgUZotC2tgetbRSn6NPGUQaoL';
        const operationBytes=p2p.Operation.encode({userServer:{webPeerId:peer,webPeerAddrs:['/ip4/127.0.0.1/udp/41001/quic-v1/webtransport/certhash/uEiDMHvzk-J0XPTmoTjwhuTNeVOv8xcSqLX0dxz-jDOOHcQ/certhash/uEiBfI0Ud4GMHlWnEuo9GrJYIvUjAzJaWc1BsN6PLNAtwnQ']}}).finish();
        const endpoint=operationEndpoint(operationBytes);
        const network=new NetworkClient({isolated:true});
        network.readOperation=async()=>operationBytes;network.peerIdentity=async()=>peer;
        network.node={libp2p:{getConnections:()=>[{status:'open',remotePeer:endpoint.peer,remoteAddr:endpoint.addresses[0],newStream:async()=>{
          let method,reply,rejectAbort;const cancelled=new Promise((_,reject)=>rejectAbort=reject);cancelled.catch(()=>{});
          return {send:frame=>{const lengths=new DataView(frame.buffer,frame.byteOffset,frame.byteLength);const end=4+lengths.getUint32(0);method=new TextDecoder().decode(frame.subarray(4,end));
              if(method==='buy_attachment')void window.wireEvent('sent');reply=respond(method,frame.subarray(end+4));reply.catch(()=>{});return method!=='buy_attachment'},
            onDrain:async({signal})=>{await window.wireEvent('draining');await new Promise((resolve,reject)=>{window.releaseDrain=resolve;if(signal.aborted)reject(signal.reason);else signal.addEventListener('abort',()=>reject(signal.reason),{once:true})})},
            close:async()=>{},abort:rejectAbort,async *[Symbol.asyncIterator](){const bytes=await Promise.race([reply,cancelled]);if(method==='buy_attachment')await window.wireEvent('receipts');const result=new Uint8Array(4+bytes.length);new DataView(result.buffer).setUint32(0,bytes.length);result.set(bytes,4);yield result}};
        }}]}};
        installAccountAdapter(new UserAccountClient(network));`)
  }
  if (attachment) body=body
    .replace("identity:'one',bookmark:'Scene one'", "identity:'one',bookmark:'Video'").replace("kind:0","kind:2")
    .replace("export const previewSourceNames=()=>[name],loadSourceNames=async()=>[name],sourceCatalogRevision={value:0,__v_isRef:true}",
      "export const sourceCatalogRevision=(await import('/node_modules/.vite/deps/vue.js')).ref(0);window.revokeSource=()=>sourceCatalogRevision.value++;export const previewSourceNames=()=>sourceCatalogRevision.value?[]:[name],loadSourceNames=async()=>previewSourceNames()")
    .replace('loadAlbum=async()=>({source,album,scenes})',"loadAlbum=async()=>{if(sourceCatalogRevision.value)throw Error('Source revoked');return {source,album,scenes}}")
    .replace("return {layout:'stack',actions:[{id:'one',media:await image()}]}", `const guard=()=>{if(sourceCatalogRevision.value)throw Error('Source revoked');beforeSend?.()};
      window.sceneStillUnlocked=async()=>!!await accountSession.authorizer(undefined,'reload')({
        kind:'scene',sourceAddress:name,packet:btoa(scene.identity),sceneIdentity:scene.identity,sceneIpfsHash:scene.ipfsHash,edition:readingEdition(album,scene)
      });
      await accountSession.authorizer(guard,intent)({kind:'attachment',sourceAddress:name,packet:btoa('video'),sceneIdentity:scene.identity,sceneIpfsHash:scene.ipfsHash,edition:readingEdition(album,scene)},signal);
      if(sourceCatalogRevision.value)throw Error('Source revoked');signal.throwIfAborted();await window.wireEvent('reads');
      return {layout:'video',actions:[{id:'clip',media:await(await fetch('/tests/media/fixtures/colors-vp9.mp4')).blob()}]}`)
  if (typeof mode === 'object') body=body.replace('kind:0','kind:3').replace("layout:'stack',actions:[{id:'one',media:await image()}]",
    `layout:'text',actions:[{id:'one',media:new Blob([${JSON.stringify(mode.text)}],{type:${JSON.stringify(mode.mime)}})}]`)
  await context.route('**/src/app/runtime.ts*', route=>route.fulfill({contentType:'text/javascript',body}))
  return {counts,release,wire}
}

test('a confirmed 100 → 90 purchase only reloads content, even with a second tab', async ({page,context}) => {
  const {counts} = await setup(context,'fail')
  await page.setViewportSize({width:390,height:844})
  await page.goto(path)
  await expect(balance(page)).toHaveText('100')
  const other = await context.newPage()
  await other.goto(albumPath)
  await expect(balance(other)).toHaveText('100')
  await buy(page).click()
  const retry = page.getByRole('button',{name:'Reload content'})
  await expect(retry).toBeVisible()
  await expect(page.getByText(/Don’t refresh or close this tab/)).toBeVisible()
  await expect(buy(page)).toHaveCount(0)
  await expect(balance(page)).toHaveText('90')
  expect(counts).toEqual({requests:1,debits:1,balance:90,frames:0})
  await expect(balance(other)).toHaveText('90')
  await other.goto(path)
  await checkInterrupted(other)
  await other.reload()
  await expect(interrupted(other)).toBeVisible()
  await other.close()
  await retry.click()
  await expect.poll(()=>counts.frames).toBe(1)
  await expect(balance(page)).toHaveText('90')
  expect(counts).toEqual({requests:1,debits:1,balance:90,frames:1})
})

for (const leave of ['reload','close']) test(leave+' before the first frame blocks another purchase without restoring access', async ({page,context}) => {
  const {counts} = await setup(context,'hold')
  await page.clock.install()
  await page.goto(path)
  await buy(page).click()
  await page.waitForFunction(()=>!!Reflect.get(window,'deliver'))
  await expect(balance(page)).toHaveText('90')
  await page.clock.fastForward(6200)
  await expect(page.getByText(/Don’t refresh or close this tab or switch accounts/)).toBeVisible()
  if (leave==='close') {
    await page.close()
    page = await context.newPage()
    await page.goto(path)
  } else await page.reload()
  await checkInterrupted(page)
  expect(counts).toEqual({requests:1,debits:1,balance:90,frames:0})
})

for (const leave of ['close', 'reload', 'switch back']) test('failed first frame explains lost access after ' + leave, async ({page,context}) => {
  const { counts } = await setup(context, 'fail')
  await page.goto(path)
  await buy(page).click()
  await expect(page.getByRole('button', { name: 'Reload content' })).toBeVisible()
  expect(counts).toEqual({ requests: 1, debits: 1, balance: 90, frames: 0 })
  if (leave === 'close') {
    await page.close()
    page = await context.newPage()
    await page.goto(path)
  } else if (leave === 'reload') {
    await page.reload()
  } else {
    await switchAccount(page, 'z'.repeat(32))
    await expect(balance(page)).toHaveText('200')
    await backToReader(page)
    await expect(buy(page)).toBeVisible()
    await expect(interrupted(page)).toHaveCount(0)
    await switchAccount(page, 'x'.repeat(32))
    await expect(balance(page)).toHaveText('90')
    await backToReader(page)
  }
  await checkInterrupted(page)
  await page.locator('.reader-balance').click()
  const message = page.locator('.account-wallet .receipts')
  await expect(message).toContainText('Authorized items with display unconfirmed (1)')
  await expect(message).toContainText('original tab if it stayed open without a refresh or account switch and access is still valid')
  await expect(message).toContainText('Access can’t be restored in a new tab')
  await expect(message).toContainText('Refreshing the balance can’t verify individual charges')
  await expect(message).not.toContainText(/0123456789abcdef|test-user|k51qzi/)
  expect(counts).toEqual({ requests: 1, debits: 1, balance: 90, frames: 0 })
})

for (const mode of ['lost','no-charge'] as const) test('missing receipt, '+mode+' allows only a balance check',async({page,context})=>{
  const {counts} = await setup(context,mode)
  await page.goto(path)
  await buy(page).click()
  const check = page.getByRole('button',{name:/Check balance/})
  await expect(check).toHaveAccessibleDescription('Checking your balance can’t verify an individual charge.')
  await expect(page.getByText(keepScene)).toHaveCount(0)
  await expect(page.getByText(sceneUnlocked)).toHaveCount(0)
  await check.click()
  await expect(check).toContainText(mode==='lost'?'90':'100')
  await page.reload()
  await expect(check).toBeVisible()
  await expect(buy(page)).toHaveCount(0)
  await expect(page.locator('.reader-stage')).toHaveCount(0)
  expect(counts).toEqual({requests:1,debits:mode==='lost'?1:0,balance:mode==='lost'?90:100,frames:0})
})

test('a stream that never opened permits a new gesture without automatically retrying',async({page,context})=>{
  const {counts} = await setup(context,'unsent')
  await page.goto(path)
  await buy(page).click()
  await expect(page.getByText(/Network read failed/)).toBeVisible()
  expect(counts).toEqual({requests:0,debits:0,balance:100,frames:0})
  await buy(page).click()
  await expect.poll(()=>counts.frames).toBe(1)
  expect(counts).toEqual({requests:1,debits:1,balance:90,frames:1})
})

test('refresh while the receipt is in transit cannot resubmit the debit',async({page,context})=>{
  const {counts,release} = await setup(context,'delay')
  await page.goto(path)
  await buy(page).click()
  await expect.poll(()=>counts.debits).toBe(1)
  await page.reload()
  release()
  await page.getByRole('button',{name:/Check balance/}).click()
  await expect(buy(page)).toHaveCount(0)
  await expect(page.locator('.reader-stage')).toHaveCount(0)
  expect(counts).toEqual({requests:1,debits:1,balance:90,frames:0})
})

for (const legacy of [false,true]) test('leaving after a sent purchase drains its delayed receipt without displaying the old scene'+(legacy?' (legacy abort APIs)':''), async ({page,context}) => {
  const {counts}=await setup(context,'wire-delay')
  if (legacy) await page.addInitScript(() => {
    for (const name of ['any','timeout']) Object.defineProperty(AbortSignal,name,{value:undefined,configurable:true})
  })
  await page.goto(path)
  // The wire fixture imports the real network client before starting the account.
  await expect(balance(page)).toHaveText('100', {timeout: 15_000})
  await buy(page).click()
  await expect.poll(()=>counts.debits).toBe(1)
  await page.getByRole('button',{name:'Back to album'}).click()
  await expect(page).toHaveURL(albumPath + '&scene=one')
  await expect(balance(page)).toHaveText('90',{timeout:10_000})
  await expect(page.locator('.reader-stage')).toHaveCount(0)
  expect(counts).toEqual({requests:1,debits:1,balance:90,frames:0})
  await page.locator('a[href*="/scene/one"]').click()
  await expect.poll(()=>counts.frames).toBe(1)
  expect(counts).toEqual({requests:1,debits:1,balance:90,frames:1})
})

for (const [transition,legacy] of [['leave',false],['switch-account',false],['revoke-source',false],['disconnect',false],['leave',true]] as const) test(
  'sent attachment survives backpressure without replay or exposing a stale frame: '+transition+(legacy?' (legacy abort APIs)':''), async ({page,context})=>{
  const {counts,wire}=await setup(context,transition==='disconnect'?'wire-disconnect':'wire-attachment')
  if (legacy) await page.addInitScript(() => {
    for (const name of ['any','timeout']) Object.defineProperty(AbortSignal,name,{value:undefined,configurable:true})
  })
  await page.goto(path)
  await buy(page).click()
  const play=page.getByRole('button',{name:'Play using coins'})
  await play.focus();await play.press('Enter')
  await expect.poll(()=>[wire.sent,wire.debits,wire.draining]).toEqual([1,1,1])
  await page.waitForFunction(()=>!!Reflect.get(window,'releaseDrain'))
  expect(wire.receipts).toBe(0)
  expect(counts.balance).toBe(80)
  if(transition==='disconnect'){
    await expect(page.getByText(keepScene)).toBeVisible()
    await expect(page.locator('.reader-access')).not.toContainText('without another charge')
  }
  if(transition==='switch-account'){
    await switchAccount(page,'z'.repeat(32))
  } else if(transition==='revoke-source') await page.evaluate(()=>Reflect.get(window,'revokeSource')())
  else {
    await page.getByRole('button',{name:'Back to album'}).click()
    await expect(page).toHaveURL(albumPath + '&scene=one')
  }
  await page.evaluate(()=>Reflect.get(window,'releaseDrain')())
  if(transition==='disconnect'){
    await page.locator('a[href*="/scene/one"]').click()
    const check=page.getByRole('button',{name:/Check balance/})
    await expect(check).toBeVisible({timeout:8000});await check.click()
    await expect(check).toContainText('80')
    await expect(page.getByText(sceneUnlocked)).toBeVisible()
    await expect(page.getByText('The attachment purchase could not be confirmed.')).toBeVisible()
    await expect(page.getByText(keepScene)).toBeVisible()
    await expect(page.locator('.reader-access')).not.toContainText('without another charge')
    await expect(page.getByRole('button',{name:/Read using coins|Play using coins|Reload content/})).toHaveCount(0)
    const other=await context.newPage()
    await other.goto(path)
    await expect(other.getByRole('button',{name:/Check balance/})).toBeVisible()
    await expect(other.getByText(keepScene)).toHaveCount(0)
    await expect(other.getByText(sceneUnlocked)).toHaveCount(0)
    await other.close()
    expect(await page.evaluate(()=>Reflect.get(window,'sceneStillUnlocked')())).toBe(true)
    expect(wire.receipts).toBe(0)
  }else{
    await expect.poll(()=>wire.receipts,{timeout:8000}).toBe(1)
    if(transition==='switch-account'){
      await expect(balance(page)).toHaveText('200')
      await backToReader(page)
      await expect(buy(page)).toBeVisible()
      await switchAccount(page,'x'.repeat(32))
      await expect(balance(page)).toHaveText('80')
      await backToReader(page)
      await expect(interrupted(page)).toBeVisible()
      await expect(page.getByText(keepScene)).toHaveCount(0)
      await expect(page.getByText(sceneUnlocked)).toHaveCount(0)
    }else await expect(balance(page)).toHaveText('80')
  }
  await expect(page.locator('.reader-stage video')).toHaveCount(0)
  expect(wire.reads).toBe(0)
  expect([counts.requests,counts.debits,wire.sent,wire.debits]).toEqual([2,2,1,1])
  if(transition==='leave'){
    await page.locator('a[href*="/scene/one"]').click()
    const video=page.locator('.reader-stage video')
    await expect(video).toHaveJSProperty('videoWidth',32)
    await expect(video).toBeInViewport()
    await expect.poll(()=>video.evaluate((el:HTMLVideoElement)=>el.readyState)).toBeGreaterThanOrEqual(2)
    await expect.poll(()=>page.evaluate(()=>Object.keys(localStorage).some(k=>k.startsWith('otakuroom-last-read-v1')))).toBe(true)
    expect(wire.reads).toBe(1)
    expect([counts.requests,counts.debits,wire.sent,wire.debits,wire.receipts]).toEqual([2,2,1,1,1])
  }
})

test('a delayed receipt cannot queue a purchase in another window',async({page,context})=>{
  const {counts,release} = await setup(context,'delay')
  const other = await context.newPage()
  for (const tab of [page,other]) {
    await tab.goto(path)
    await expect(buy(tab)).toBeVisible()
  }
  await buy(page).click()
  await expect.poll(()=>counts.debits).toBe(1)
  await buy(other).click()
  await expect(other.getByText(/open in another tab/)).toBeVisible()
  expect(counts).toEqual({requests:1,debits:1,balance:90,frames:0})
  release()
  await expect.poll(()=>counts.frames).toBe(1)
  await expect(balance(other)).toHaveText('90')
  await expect(buy(other)).toHaveCount(0)
  expect(counts).toEqual({requests:1,debits:1,balance:90,frames:1})
})

test('a paid response arriving after an account switch cannot display for another reader',async({page,context})=>{
  const {counts} = await setup(context,'hold')
  await page.goto(path)
  await buy(page).click()
  await page.waitForFunction(()=>!!Reflect.get(window,'deliver'))
  async function switchTo(id:string, coins:number) {
    await switchAccount(page,id)
    await expect(balance(page)).toContainText(String(coins))
    await backToReader(page)
  }
  await switchTo('z'.repeat(32),200)
  await page.evaluate(()=>Reflect.get(window,'deliver')())
  await expect(buy(page)).toBeVisible()
  await expect(page.locator('.reader-stage')).toHaveCount(0)
  await switchTo('x'.repeat(32),90)
  await expect(interrupted(page)).toBeVisible()
  await expect(buy(page)).toHaveCount(0)
  expect(counts).toEqual({requests:1,debits:1,balance:90,frames:0})
})

test('decoding outside the reading area is not a displayed frame', async ({page,context}) => {
  const {counts} = await setup(context,'normal')
  await page.goto(path)
  await page.addStyleTag({content:'.reader-stage img { transform:translateY(200vh) }'})
  await buy(page).click()
  const image = page.locator('.reader-stage img')
  await image.evaluate((img:HTMLImageElement)=>img.decode())
  await expect(image).not.toBeInViewport()
  await page.evaluate(()=>new Promise<void>(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))))
  expect(await page.evaluate(()=>Object.keys(localStorage).some(key=>key.startsWith('otakuroom-last-read-v1')))).toBe(false)
  await page.reload()
  await expect(interrupted(page)).toBeVisible()
  await expect(buy(page)).toHaveCount(0)
  expect(counts).toEqual({requests:1,debits:1,balance:90,frames:0})
})

for (const obstruction of ['one-pixel','covered','blank-text'] as const) test('an unusable first frame preserves its purchase marker: '+obstruction, async ({page,context}) => {
  const {counts}=await setup(context,obstruction==='blank-text'?{mime:'text/html',text:'<p>&nbsp;</p><br>'}:'normal')
  await page.goto(path)
  if(obstruction==='one-pixel') await page.addStyleTag({content:'.reader-stage img { width:1px !important; height:1px !important }'})
  if(obstruction==='covered') await page.addStyleTag({content:'.reader-stage::after {content:"";position:absolute;inset:0;z-index:100;background:black}'})
  await buy(page).click()
  if(obstruction==='blank-text') {
    await expect(page.getByText('This page has no displayable content.',{exact:true})).toBeVisible()
    await expect(page.locator('.reader-rich')).toHaveCount(0)
    for(const [language,message] of [['cn','此页没有可显示的内容。'],['tw','此頁沒有可顯示的內容。'],['ja','このページに表示できる内容はありません。']]){
      await readerLanguage(page,language)
      await expect(page.getByText(message,{exact:true})).toBeVisible()
    }
    await readerLanguage(page,'en')
  }
  else await page.locator('.reader-stage img').evaluate((img:HTMLImageElement)=>img.decode())
  await page.evaluate(()=>new Promise<void>(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))))
  expect(await page.evaluate(()=>Object.keys(localStorage).some(key=>key.startsWith('otakuroom-last-read-v1')))).toBe(false)
  expect(counts).toEqual({requests:1,debits:1,balance:90,frames:0})
  await page.reload()
  await expect(interrupted(page)).toBeVisible()
  await expect(buy(page)).toHaveCount(0)
  expect(counts).toEqual({requests:1,debits:1,balance:90,frames:0})
})

test('blank screens before paid text keep the receipt until scrolling reveals the words', async ({page,context}) => {
  const {counts} = await setup(context,{mime:'text/plain',text:'\u200b \n'.repeat(200) + 'نص واضح'})
  await page.setViewportSize({width:390,height:844})
  await page.goto(path)
  await buy(page).click()
  const article = page.locator('.reader-stage article')
  const progress = () => page.evaluate(()=>Object.keys(localStorage).some(key=>key.startsWith('otakuroom-last-read-v1')))
  await expect(article).toBeInViewport()
  expect(await article.evaluate(async el=>{
    await new Promise<void>(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve())))
    const last = document.createRange()
    last.setStart(el.firstChild!,el.textContent!.length-1)
    last.setEndAfter(el.firstChild!)
    return last.getBoundingClientRect().top > innerHeight
  })).toBe(true)
  expect(await progress()).toBe(false)
  const other = await context.newPage()
  await other.goto(path)
  await expect(interrupted(other)).toBeVisible()
  await expect(buy(other)).toHaveCount(0)
  await other.close()
  await page.locator('.reader-stage').evaluate(el=>{el.scrollTop=el.scrollHeight})
  await expect.poll(progress).toBe(true)
  expect(counts).toEqual({requests:1,debits:1,balance:90,frames:0})
})

test('zoomed rich text counts only after its sole character is uncovered', async ({page,context}) => {
  const {counts} = await setup(context,{mime:'text/html',text:'<pre>          字                    </pre>'})
  await page.setViewportSize({width:1440,height:900})
  await page.goto(path)
  await page.addStyleTag({content:'.covered .reader-action::after {content:"";position:absolute;inset:0 60% 0 0;background:black;z-index:1}'})
  await page.evaluate(()=>document.body.classList.add('covered'))
  await buy(page).click()
  const line = page.locator('.reader-stage article pre')
  await expect(line).toBeInViewport()
  await page.getByRole('button',{name:'Zoom in'}).click()
  const covered = () => line.evaluate(async el=>{
    await new Promise<void>(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve())))
    const letter = document.createRange()
    letter.setStart(el.firstChild!,10)
    letter.setEnd(el.firstChild!,11)
    const rect = letter.getBoundingClientRect()
    return document.elementFromPoint(rect.x+rect.width/2,rect.y+rect.height/2) !== el
  })
  const progress = () => page.evaluate(()=>Object.keys(localStorage).some(key=>key.startsWith('otakuroom-last-read-v1')))
  expect(await covered()).toBe(true)
  expect(await progress()).toBe(false)
  await page.evaluate(()=>document.body.classList.remove('covered'))
  expect(await covered()).toBe(false)
  await expect.poll(progress).toBe(true)
  expect(counts).toEqual({requests:1,debits:1,balance:90,frames:0})
})

test('revealing an already decoded frame records progress without another debit', async ({page,context}) => {
  const {counts}=await setup(context,'hold')
  await page.goto(path)
  await buy(page).click()
  await page.waitForFunction(()=>!!Reflect.get(window,'deliver'))
  await page.evaluate(()=>{
    const cover=document.createElement('div');cover.id='fixture-cover'
    cover.style.cssText='position:fixed;inset:0;background:black;z-index:9999'
    document.body.append(cover)
    Reflect.get(window,'deliver')()
  })
  await page.locator('.reader-stage img').evaluate((img:HTMLImageElement)=>img.decode())
  const progress=()=>page.evaluate(()=>Object.keys(localStorage).some(key=>key.startsWith('otakuroom-last-read-v1')))
  await page.evaluate(()=>new Promise<void>(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))))
  expect(await progress()).toBe(false)
  expect(counts).toEqual({requests:1,debits:1,balance:90,frames:0})
  await page.locator('#fixture-cover').evaluate(el=>el.remove())
  await expect.poll(progress).toBe(true)
  await expect.poll(()=>counts.frames).toBe(1)
  expect(counts).toEqual({requests:1,debits:1,balance:90,frames:1})
})

for(const strip of [8,20]) test('a visible strip is not a page and pure scrolling can reveal it: '+strip+'px',async({page,context})=>{
  const {counts}=await setup(context,'hold')
  await page.setViewportSize({width:390,height:844})
  await page.goto(path)
  await page.addStyleTag({content:`.reader-stage .reader-actions-view{align-items:flex-start;min-height:0!important}
    .reader-stage .reader-action{place-items:start center}
    .reader-stage img{width:240px!important;height:240px!important;margin-top:calc(100cqh - ${strip}px);max-height:none!important}`})
  await buy(page).click()
  await page.waitForFunction(()=>!!Reflect.get(window,'deliver'))
  await page.evaluate(()=>Reflect.get(window,'deliver')())
  const image=page.locator('.reader-stage img'),stage=page.locator('.reader-stage')
  await image.evaluate((img:HTMLImageElement)=>img.decode())
  await page.evaluate(()=>new Promise<void>(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))))
  const clipped=await image.evaluate(el=>{
    const image=el.getBoundingClientRect(),stage=el.closest('.reader-stage')!.getBoundingClientRect()
    return Math.min(image.bottom,stage.bottom)-Math.max(image.top,stage.top)
  })
  expect(clipped).toBeGreaterThan(strip-2);expect(clipped).toBeLessThan(strip+2)
  const progress=()=>page.evaluate(()=>Object.keys(localStorage).some(key=>key.startsWith('otakuroom-last-read-v1')))
  expect(await progress()).toBe(false)
  expect(counts).toEqual({requests:1,debits:1,balance:90,frames:0})
  if(strip===20){
    await page.clock.install()
    await expect(page.getByRole('button',{name:'Slideshow'})).toBeDisabled()
    await page.clock.runFor(4500)
    await expect(page).toHaveURL(scenePath('one'))
    expect(counts.debits).toBe(1)
  }
  await stage.evaluate(el=>{el.scrollTop=el.scrollHeight-el.clientHeight})
  await expect(image).toBeInViewport({ratio:.9})
  await expect.poll(progress).toBe(true)
  await expect.poll(()=>counts.frames).toBe(1)
  expect(counts).toEqual({requests:1,debits:1,balance:90,frames:1})
})

test('a pending frame is acknowledged when ordinary page scrolling brings it into view',async({page,context})=>{
  const {counts}=await setup(context,'hold')
  await page.setViewportSize({width:1024,height:800})
  await page.goto(path)
  await buy(page).click()
  // Simulate a host embedding the normally fixed reader in a scrollable document.
  await page.addStyleTag({content:':root:has(.scene-reader){overflow:auto!important}.scene-reader{position:relative!important;margin-top:200vh}.reader-stage img{width:240px!important;height:240px!important}'})
  await page.waitForFunction(()=>!!Reflect.get(window,'deliver'))
  await page.evaluate(()=>Reflect.get(window,'deliver')())
  const image=page.locator('.reader-stage img')
  await image.evaluate(async(img:HTMLImageElement)=>{await img.decode();window.scrollBy(0,img.getBoundingClientRect().top-innerHeight+8)})
  await page.evaluate(()=>new Promise<void>(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))))
  const progress=()=>page.evaluate(()=>Object.keys(localStorage).some(key=>key.startsWith('otakuroom-last-read-v1')))
  expect(await progress()).toBe(false)
  expect(counts).toEqual({requests:1,debits:1,balance:90,frames:0})
  await image.evaluate(el=>window.scrollBy(0,el.getBoundingClientRect().top-180))
  await expect(image).toBeInViewport({ratio:.9})
  await expect.poll(progress).toBe(true)
  await expect.poll(()=>counts.frames).toBe(1)
  expect(counts).toEqual({requests:1,debits:1,balance:90,frames:1})
})

test('a fully visible small image is not measured against a large page',async({page,context})=>{
  const {counts}=await setup(context,'normal')
  await page.goto(path)
  await page.addStyleTag({content:'.reader-stage img{width:32px!important;height:32px!important}'})
  await buy(page).click()
  await expect.poll(()=>page.evaluate(()=>Object.keys(localStorage).some(key=>key.startsWith('otakuroom-last-read-v1')))).toBe(true)
  await expect.poll(()=>counts.frames).toBe(1)
  expect(counts).toEqual({requests:1,debits:1,balance:90,frames:1})
})

test('expanding a collapsed reader acknowledges the first visible page only after resize', async ({page,context}) => {
  const {counts} = await setup(context,'hold')
  await page.goto(path)
  await buy(page).click()
  await page.waitForFunction(()=>!!Reflect.get(window,'deliver'))
  await page.setViewportSize({width:320,height:140})
  await page.evaluate(()=>Reflect.get(window,'deliver')())
  const image = page.locator('.reader-stage img')
  await image.evaluate((img:HTMLImageElement)=>img.decode())
  await expectCollapsed(page)
  const progress = () => page.evaluate(()=>Object.keys(localStorage).some(key=>key.startsWith('otakuroom-last-read-v1')))
  await page.evaluate(()=>new Promise<void>(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))))
  expect(await progress()).toBe(false)
  await page.setViewportSize({width:320,height:740})
  await expect(image).toBeInViewport()
  await expect.poll(progress).toBe(true)
  await expect.poll(()=>counts.frames).toBe(1)
  expect(counts).toEqual({requests:1,debits:1,balance:90,frames:1})
})

test('closing a popover over a collapsed page cannot mark it as read', async ({page,context}) => {
  const {counts} = await setup(context,'hold')
  await page.setViewportSize({width:390,height:844})
  await page.goto(path)
  await buy(page).click()
  await page.waitForFunction(()=>!!Reflect.get(window,'deliver'))
  await page.locator('.reader-options').click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.evaluate(()=>Reflect.get(window,'deliver')())
  await page.locator('.reader-stage img').evaluate((img:HTMLImageElement)=>img.decode())
  await page.setViewportSize({width:320,height:140})
  await expectCollapsed(page)
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await page.reload()
  await page.setViewportSize({width:320,height:740})
  await expect(interrupted(page)).toBeVisible()
  expect(counts).toEqual({requests:1,debits:1,balance:90,frames:0})
})

test.describe('interrupting a paid slideshow', () => {
  test.use({ viewport: { width: 1440, height: 900 }, hasTouch: true })

  for (const input of ['wheel', 'touch']) {
    test(input + ' on a zoomed last image stops the next purchase', async ({ page, context, browserName }) => {
      test.skip(input === 'touch' && browserName !== 'chromium', 'Trusted touch motion uses the Chromium input protocol.')
      const { counts } = await setup(context, 'normal')
      await page.goto(path)
      await buy(page).click()
      await expect.poll(() => counts.frames).toBe(1)
      const stage = page.locator('.reader-stage')
      const root = page.locator('.scene-reader')
      for (let i = 0; i < 4; i++) await root.press('+')
      await expect(page.locator('.reader-adjust .reader-scale')).toHaveText('200%')
      await page.clock.install()
      await startSlides(page, 1)
      await expect(page.getByRole('button', { name: 'Stop slideshow' })).toBeVisible()
      const box = (await stage.boundingBox())!
      const x = box.x + box.width / 2, y = box.y + box.height / 2
      const top = () => stage.evaluate(el => el.scrollTop)
      const before = await top()
      if (input === 'wheel') {
        await page.mouse.move(x, y)
        await page.mouse.wheel(0, 80)
      } else {
        const cdp = await context.newCDPSession(page)
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] })
        for (let i = 1; i <= 6; i++) {
          await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y - 15 * i }] })
        }
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
        await cdp.detach()
      }
      await expect.poll(top).toBeGreaterThan(before + 5)
      await page.clock.runFor(4500)
      await expect(page).toHaveURL(path)
      await expect(page.getByRole('button', { name: 'Slideshow', exact: true })).toHaveAttribute('aria-pressed', 'false')
      await expect(stage.locator('img')).toBeInViewport()
      expect(counts).toEqual({ requests: 1, debits: 1, balance: 90, frames: 1 })
    })
  }
})

for (const input of ['pointer', 'PageUp', 'ArrowLeft', 'ArrowDown', 'Escape']) {
  test(input + ' during an automatic scene change cancels the queued debit', async ({ page, context }) => {
    const { counts } = await setup(context, 'next')
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto(path)
    await buy(page).click()
    await expect.poll(() => counts.frames).toBe(1)
    await page.clock.install()
    await startSlides(page, 1)
    await page.clock.runFor(4500)
    await page.waitForFunction(() => !!Reflect.get(window, 'releaseScene'))
    await expect(page).toHaveURL(scenePath('two'))
    if (input === 'pointer') {
      const box = (await page.locator('.reader-surface').boundingBox())!
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
      await page.mouse.down()
    } else {
      await expect(page.locator('.scene-reader')).toBeFocused()
      await page.keyboard.press(input)
    }
    await page.evaluate(() => Reflect.get(window, 'releaseScene')())
    await expect(buy(page)).toBeVisible()
    if (input === 'pointer') await page.mouse.up()
    await page.clock.runFor(5000)
    await expect(buy(page)).toBeEnabled()
    expect(counts).toEqual({ requests: 1, debits: 1, balance: 90, frames: 1 })
  })
}

for (const mode of ['normal','next'] as const) test('collapsing the reader stops a paid slideshow during '+mode, async ({page,context}) => {
  const {counts} = await setup(context,mode)
  if (mode === 'next') await page.addInitScript(() => {
    // Withhold resize callbacks in the app's realm only. The browser still
    // resizes, so the final debit guard must check the actual geometry.
    const add = window.addEventListener.bind(window)
    window.addEventListener = ((type: string, callback: EventListenerOrEventListenerObject, options?: AddEventListenerOptions | boolean) => {
      if (type !== 'resize') add(type, callback, options)
    }) as typeof window.addEventListener
  })
  await page.setViewportSize({width:390,height:844})
  await page.goto(path)
  await buy(page).click()
  await expect.poll(()=>counts.frames).toBe(1)
  await page.clock.install()
  const play = page.getByRole('button',{name:'Slideshow'})
  await startSlides(page,1)
  await expect(page.getByRole('button',{name:'Stop slideshow'})).toHaveAttribute('aria-pressed','true')
  if (mode === 'next') {
    await page.clock.runFor(4500)
    await page.waitForFunction(()=>!!Reflect.get(window,'releaseScene'))
  }
  await page.setViewportSize({width:667,height:119})
  expect(await page.evaluate(() => [innerWidth, innerHeight])).toEqual([667, 119])
  if (mode === 'next') {
    await page.evaluate(()=>Reflect.get(window,'releaseScene')())
    await expect(buy(page)).toBeVisible()
  } else {
    await page.clock.runFor(4500)
    await expectCollapsed(page)
    await expect(page).toHaveURL(scenePath('one'))
    await expect(play).toHaveAttribute('aria-pressed','false')
  }
  expect(counts).toEqual({requests:1,debits:1,balance:90,frames:1})
})

for (const language of ['cn','tw','ja','en']) test('slow loading message fits a narrow phone in '+language, async ({page,context})=>{
  await setup(context,'hold',language)
  await page.setViewportSize({width:320,height:740})
  await page.clock.install()
  await page.goto(path)
  await page.getByTestId('confirm-scene').click()
  await page.waitForFunction(()=>!!Reflect.get(window,'deliver'))
  await page.clock.fastForward(6200)
  const message = page.locator('.loading-reader .load-message')
  await expect(message).toContainText(/请勿刷新|請勿重新整理|タブを更新|Don’t refresh or close this tab/)
  expect(await message.evaluate(el=>{
    const box = el.getBoundingClientRect()
    return box.left >= 0 && box.right <= innerWidth && el.scrollWidth <= el.clientWidth &&
      document.documentElement.scrollWidth <= innerWidth
  })).toBe(true)
})

test('a published size over the web limit never starts a purchase, even after clicking the scene card',async({page})=>{
  const body=fixtureModule.replace("identity:'one',bookmark:", "identity:'one',attachmentTooLarge:true,bookmark:")
  await page.route('**/src/app/runtime.ts*',route=>route.fulfill({contentType:'text/javascript',body}))
  await page.addInitScript(()=>localStorage.setItem('otakuroom-language','en'))
  await page.goto(albumPath)
  await expect(balance(page)).toHaveText('9')
  await page.locator('a[href*="/scene/one"]').click()
  await expect(page.getByText(/32 MiB web limit/)).toBeVisible()
  await expect(buy(page)).toHaveCount(0)
  expect(await page.evaluate(()=>localStorage.getItem('test-purchases'))).toBeNull()
})

test('an unreadable attachment found after scene authorization does not offer another payment',async({page})=>{
  const body=fixtureModule.replace('return {layout:', `
    const {UnavailableAttachmentError}=await import('/src/media/native-assets.ts')
    throw new UnavailableAttachmentError()
    return {layout:`)
  await page.route('**/src/app/runtime.ts*',route=>route.fulfill({contentType:'text/javascript',body}))
  await page.addInitScript(()=>localStorage.setItem('otakuroom-language','en'))
  await page.goto(path)
  await buy(page).click()
  await expect(page.getByText(/No new attachment purchase/)).toBeVisible()
  await expect(page.getByText(/Don’t refresh or close this tab/)).toBeVisible()
  await expect(page.locator('.reader-access')).not.toContainText('without another charge')
  await expect(page.locator('.reader-access button')).toHaveCount(0)
  expect(await page.evaluate(()=>localStorage.getItem('test-purchases'))).toBe('1')
})
