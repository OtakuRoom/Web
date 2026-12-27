import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { generateKeyPair } from '@libp2p/crypto/keys'
import { base36 } from 'multiformats/bases/base36'
import { p2p, user } from '../../src/content/schema/user.static.js'

// Only Playwright serves this replacement for the hashed network chunk. The
// browser still runs the built account, catalog, publication and reader code.
const offlineClient = `
export class NetworkClient {
  constructor() {
    if (location.pathname==='/history' && !sessionStorage.getItem('adapter-attempt')) {
      sessionStorage.setItem('adapter-attempt','failed')
      throw Error('Synthetic adapter startup failure')
    }
  }
  observeOperation(update) { this.update = update }
  async readOperation() {
    const bytes = Uint8Array.from(await fixtureRead('operation'))
    this.update(bytes)
    return bytes
  }
  async peerIdentity() { return 'offline-reader' }
  async openUserChannel() {
    return { request: async (method, bytes, signal, beforeSend) => {
      signal?.throwIfAborted()
      beforeSend?.()
      return Uint8Array.from(await fixtureRpc(method, [...bytes]))
    } }
  }
  resolveName(name) { return fixtureRead('resolve', name) }
  listDirectory(path) { return fixtureRead('list', path) }
  async readFile(path) { return Uint8Array.from(await fixtureRead('file', path)) }
  async stop() {}
}`

export async function verifyFixedSource({browser,base,client,fixture,sourceName,signedPath,metadata,albumCid,sceneCid}) {
  const context=await browser.newContext({locale:'en-US',serviceWorkers:'block'})
  const page=await context.newPage()
  await page.route('**/*',route=>{
    const url=route.request().url()
    if (!url.startsWith(base+'/')) return route.abort()
    if (url===base+client) return route.fulfill({contentType:'text/javascript',body:offlineClient})
    return route.continue()
  })
  // Model a verified Operation whose sole official source is outside this deployment.
  const outside=(await generateKeyPair('Ed25519')).publicKey.toCID().toString(base36)
  const operation=p2p.Operation.encode({source:{official:[outside]}}).finish()
  const root='/ipfs/'+sceneCid
  const reads=[]
  const errors=[]
  // The app handles read failures. Preserve fixture violations for the runner too.
  const expose=(name,fn)=>page.exposeFunction(name,(...args)=>{
    try { return fn(...args) } catch (error) { errors.push(error); throw error }
  })
  let purchases=0, balance=7
  await expose('fixtureRead',(kind,path)=>{
    if (kind==='operation') return [...operation]
    reads.push(path)
    if (kind==='resolve') { assert.equal(path,sourceName); return signedPath }
    if (kind==='file' && Object.hasOwn(metadata,path)) return metadata[path]
    assert.equal(balance,6,'scene body requested without a synthetic receipt')
    if (kind==='list') {
      assert.equal(path,root)
      return [{name:'sharing_box.hive'},{name:'data_box.hive'}]
    }
    const files={[root+'/sharing_box.hive']:'image_sharing.hive',[root+'/data_box.hive']:'image_material.hive'}
    assert.ok(Object.hasOwn(files,path))
    return [...readFileSync(join(fixture,files[path]))]
  })
  await expose('fixtureRpc',(method,bytes)=>{
    const request=user.UserServerRequest.decode(Uint8Array.from(bytes))
    const coinInfo={coin:balance}
    const reply=body=>[...user.UserServerResponse.encode(body).finish()]
    switch (method) {
      case 'connect': return reply({connectResponse:{clientId:'local-client'}})
      case 'sign_in': return reply({signInResponse:{userId:'local-user',signInId:'x'.repeat(32),coinInfo}})
      case 'ping': assert.equal(request.pingRequest.needUserInfo,false); return reply({pingResponse:{}})
      case 'user_detail': return reply({userDetailResponse:{coinInfo}})
      case 'buy_scene': {
        const purchase=request.buySceneRequest
        assert.equal(++purchases,1)
        assert.equal(purchase.sourceAddress,sourceName)
        assert.equal(purchase.sceneAccess,user.SceneAccess.Enum.BROWSE)
        assert.deepEqual([...purchase.sceneEncryptionData],[1,2,3])
        balance--
        return reply({buyResourceResponse:{coinInfo:{coin:balance},costCoin:1,costVoucher:0,encryptionKey:'synthetic-key-01'}})
      }
      default: throw Error('Unexpected synthetic account operation')
    }
  })

  const scene='/album/view/'+albumCid+'/scene/test-scene?source='
  await page.addInitScript(({scene,sourceName,outside})=>{
    if (localStorage.getItem('otakuroom-history')) return
    localStorage.setItem('otakuroom-custom-sources-v1',JSON.stringify([outside]))
    localStorage.setItem('otakuroom-history',JSON.stringify([
      {title:'Allowed history',path:scene+sourceName},{title:'Foreign history',path:scene+outside},
    ]))
  },{scene,sourceName,outside})
  await page.goto(base+'/history')
  const accountButton=page.locator('.account-panel > button')
  await accountButton.click()
  const panel=page.locator('.account-panel [role=dialog]')
  await panel.getByRole('button',{name:'Retry',exact:true}).click({timeout:6000})
  await page.waitForFunction(()=>document.querySelector('.account-label')?.textContent.includes('7 Coins'),undefined,{timeout:6000})
  assert.equal(purchases,0)
  await page.reload()
  await page.getByRole('link',{name:'Allowed history'}).waitFor()
  assert.equal(await page.getByText('Foreign history').count(),0)
  await page.goto(base+scene+outside)
  await page.getByText('This link is outside the sources available on this site.').waitFor()
  assert.deepEqual(reads,[],'foreign history or link reached publication I/O')

  await page.goto(base+scene+sourceName)
  const read=page.getByRole('button',{name:'Read using coins',exact:true})
  await read.waitFor()
  assert.equal(purchases,0)
  assert.equal(await page.locator('.account-label').textContent(),'Account · 7 Coins')
  assert.equal(await page.locator('.reader-page-title').innerText(),'Test album')
  await read.click()
  const image=page.locator('.reader-stage img')
  await image.waitFor()
  // Verify the built stylesheet was applied, not just a decoded offscreen pixel.
  assert.equal(await page.locator('.reader-stage').evaluate(el=>getComputedStyle(el).overflow),'auto')
  assert.ok(await image.evaluate(img=>{
    const rect=img.getBoundingClientRect()
    return document.elementFromPoint(rect.x+rect.width/2,rect.y+rect.height/2)===img
  }),'the rendered page must be visible in the reader')
  const pixel=await image.evaluate(async img=>{
    await img.decode()
    const c=new OffscreenCanvas(1,1).getContext('2d')
    c.drawImage(img,0,0,1,1)
    return [...c.getImageData(0,0,1,1).data]
  })
  assert.deepEqual(pixel,[255,0,0,255])
  assert.equal(await page.locator('.account-label').textContent(),'Account · 6 Coins')
  // Wait for the first displayed frame and its queued IndexedDB commit.
  await page.waitForFunction(()=>Object.keys(localStorage).some(key=>key.startsWith('otakuroom-last-read-v1:')))
  await page.evaluate(()=>navigator.locks.request('otakuroom-account-v1',()=>{}))
  await page.reload()
  await read.waitFor()
  assert.equal(purchases,1,'a direct link or reload repeated a synthetic purchase')
  await context.close()
  assert.deepEqual(errors,[])
  console.log('Fixed source: excluded foreign history and link, verified signed album, one synthetic purchase, red image displayed, no replay.')
}
