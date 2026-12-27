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

export async function verifyFixedSource({browser,base,client,fixture,sourceName,signedPath,metadata,albumCid,sceneCid,videoCid,videoRoot,clip}) {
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
  const root='/ipfs/'+sceneCid, video='/ipfs/'+videoCid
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
    if (path==='/ipfs/'+videoRoot+'/synthetic.mp4') {
      assert.equal(balance,4,'attachment fetched before its own purchase')
      return [...clip]
    }
    const isVideo=path===video || path.startsWith(video+'/')
    assert.equal(balance,isVideo?5:6,'scene body requested without the correct receipt')
    if (kind==='list') {
      assert.equal(path,isVideo?video:root)
      return [{name:'sharing_box.hive'},{name:'data_box.hive'}]
    }
    const files={
      [root+'/sharing_box.hive']:'image_sharing.hive',[root+'/data_box.hive']:'image_material.hive',
      [video+'/sharing_box.hive']:'video_sharing.hive',[video+'/data_box.hive']:'video_material.hive',
    }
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
        assert.ok(++purchases<=2)
        assert.equal(purchase.sourceAddress,sourceName)
        assert.equal(purchase.sceneAccess,user.SceneAccess.Enum.BROWSE)
        assert.deepEqual([...purchase.sceneEncryptionData],purchases===1?[1,2,3]:[4,5,6])
        balance--
        return reply({buyResourceResponse:{coinInfo:{coin:balance},costCoin:1,costVoucher:0,encryptionKey:'synthetic-key-01'}})
      }
      case 'buy_attachment': {
        const purchase=request.buyAttachmentRequest
        assert.equal(++purchases,3)
        assert.equal(purchase.sourceAddress,sourceName)
        assert.equal(purchase.useVoucher,false)
        assert.deepEqual([...purchase.attachmentEncryptionData],[1])
        balance--
        return reply({buyResourceResponse:{coinInfo:{coin:balance},costCoin:1,costVoucher:0,encryptionKey:'synthetic-key-02'}})
      }
      default: throw Error('Unexpected synthetic account operation')
    }
  })

  const scene='/album/view/'+albumCid+'/scene/test-scene?source='
  await page.addInitScript(({scene,sourceName,outside})=>{
    if (localStorage.getItem('otakuroom-history')) return
    localStorage.setItem('otakuroom-custom-sources-v1',JSON.stringify([outside]))
    localStorage.setItem('otakuroom-last-read-v1:"local-user"',JSON.stringify({title:'Foreign progress',path:scene+outside}))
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
  const clear=page.getByRole('button',{name:'Clear history'})
  await page.locator('.list-filter').fill('no matching title')
  await clear.click()
  assert.equal(await clear.count(),0)
  assert.deepEqual(await page.evaluate(()=>[
    ...JSON.parse(localStorage.getItem('otakuroom-history')).map(item=>item.title),
    JSON.parse(localStorage.getItem('otakuroom-last-read-v1:"local-user"'))?.title,
  ]),['Foreign history','Foreign progress'])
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
  await page.setViewportSize({width:390,height:844})
  await page.goto(base+'/album/view/'+albumCid+'/scene/test-video?source='+sourceName)
  await read.click()
  const play=page.getByRole('button',{name:'Play using coins',exact:true})
  await play.or(page.locator('.reader-stage video')).first().waitFor({timeout:8000})
  assert.equal(purchases,2,'opening a video scene must not purchase its attachment')
  assert.equal(balance,5)
  assert.equal(reads.filter(path=>path==='/ipfs/'+videoRoot+'/synthetic.mp4').length,0)
  // Leaving and reentering a scene with the same grant is not consent to play.
  await page.getByRole('link',{name:'Back to album'}).click()
  await page.locator('a[href*="/scene/test-video"]').click()
  await play.waitFor({timeout:8000})
  assert.equal(purchases,2)
  assert.equal(await page.locator('.reader-stage video').count(),0)
  await play.click()
  const player=page.locator('.reader-stage video')
  await player.waitFor({timeout:8000})
  await page.waitForFunction(()=>document.querySelector('video')?.videoWidth===32)
  assert.equal(await page.locator('.reader-thumb').count(),0,'a video poster must not appear as a second page')
  assert.equal(await page.locator('.account-label').textContent(),'Account · 4 Coins')
  assert.equal(await player.evaluate(async el=>{
    const rect=el.getBoundingClientRect()
    if (document.elementFromPoint(rect.x+rect.width/2,rect.y+rect.height/2)!==el) return false
    await el.play()
    el.currentTime=1
    return true
  }),true)
  await page.waitForFunction(()=>document.querySelector('video').currentTime>1.05)
  await page.setViewportSize({width:844,height:390})
  await player.evaluate(el=>el.pause())
  await page.waitForFunction(()=>Object.entries(localStorage).some(([key,value])=>
    key.startsWith('otakuroom-last-read-v1:') && value.includes('/scene/test-video')))
  assert.equal(purchases,3,'playback, seek and rotation must not request another purchase')
  assert.equal(reads.filter(path=>path==='/ipfs/'+videoRoot+'/synthetic.mp4').length,1)
  await context.close()
  assert.deepEqual(errors,[])
  console.log('Fixed video: separate scene and attachment receipts, visible frame, playback, seek and rotation, no repeated charge.')
  console.log('Fixed source: excluded foreign history and link, verified signed album, one synthetic purchase, red image displayed, no replay.')
}
