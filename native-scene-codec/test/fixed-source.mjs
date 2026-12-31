import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { generateKeyPair } from '@libp2p/crypto/keys'
import { CID } from 'multiformats/cid'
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
  async statFile(path,{signal}) {
    signal.throwIfAborted()
    const file=await fixtureRead('stat',path)
    return {cid:file.cid,size:BigInt(file.size)}
  }
  async readFileRange(cid,{offset,length,signal}) {
    signal.throwIfAborted()
    const data=await fixtureRead('range',cid,offset,length)
    signal.throwIfAborted()
    return Uint8Array.from(atob(data),c=>c.charCodeAt(0))
  }
  clearMediaCache() {}
  async stop() {}
}`

export async function verifyFixedSource({context,base,client,fixture,sourceName,signedPath,metadata,albumCid,sceneCid,videoCid,videoRoot,clip}) {
  const page=await context.newPage()
  const errors=[]
  page.on('pageerror',error=>errors.push(error))
  await context.route('**/*',route=>{
    const url=route.request().url()
    if (!url.startsWith(base+'/') || url.startsWith(base+'/fixture/')) {
      errors.push('Unexpected external or direct fixture request')
      return route.abort()
    }
    if (url===base+client) return route.fulfill({contentType:'text/javascript',body:offlineClient})
    return route.continue()
  })
  // Model a verified Operation whose sole official source is outside this deployment.
  const outside=(await generateKeyPair('Ed25519')).publicKey.toCID().toString(base36)
  const operation=p2p.Operation.encode({source:{official:[outside]}}).finish()
  const root='/ipfs/'+sceneCid, video='/ipfs/'+videoCid
  const reads=[]
  // The app handles read failures. Preserve fixture violations for the runner too.
  const expose=(name,fn)=>page.exposeFunction(name,(...args)=>{
    try { return fn(...args) } catch (error) { errors.push(error); throw error }
  })
  let purchases=0, balance=7
  const clipCid=CID.createV1(0x55,CID.parse(videoRoot).multihash).toString()
  let transferred=0
  let tailRead=false
  await expose('fixtureRead',(kind,path,offset,length)=>{
    if (kind==='operation') return [...operation]
    reads.push(path)
    if (kind==='resolve') { assert.equal(path,sourceName); return signedPath }
    if (kind==='file' && Object.hasOwn(metadata,path)) return metadata[path]
    if (path==='/ipfs/'+videoRoot+'/synthetic.mp4') {
      assert.equal(balance,4,'attachment fetched before its own purchase')
      assert.equal(kind,'stat','the reader requested the entire video')
      return {cid:clipCid,size:clip.length}
    }
    if (kind==='range') {
      // These two synthetic scenes have no public thumbnail frame.
      if (path===root+'/sharing_box.hive' || path===video+'/sharing_box.hive') {
        assert.deepEqual([offset,length],[0,4])
        return ''
      }
      assert.equal(balance,4,'video range requested without attachment receipt')
      assert.equal(path,clipCid)
      assert.ok(Number.isSafeInteger(offset) && offset>=0)
      assert.ok(Number.isSafeInteger(length) && length>0 && length<=256*1024 && offset+length<=clip.length)
      if (offset>clip.length*.95) tailRead=true
      transferred+=length
      return clip.subarray(offset,offset+length).toString('base64')
    }
    const isVideo=path===video || path.startsWith(video+'/')
    assert.equal(balance,isVideo?5:6,'scene body requested without the correct receipt: '+path)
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
  // These records belong to the existing synthetic account, not legacy browser-wide data.
  const personalKey=base=>base+':scope-v1:'+JSON.stringify(['account','local-user'])
  const historyKey=personalKey('otakuroom-history'), customKey=personalKey('otakuroom-custom-sources-v1')
  await page.addInitScript(({scene,sourceName,outside,historyKey,customKey})=>{
    if (localStorage.getItem(historyKey)) return
    localStorage.setItem(customKey,JSON.stringify([outside]))
    localStorage.setItem('otakuroom-last-read-v1:"local-user"',JSON.stringify({title:'Foreign progress',path:scene+outside}))
    localStorage.setItem(historyKey,JSON.stringify([
      {title:'Allowed history',path:scene+sourceName},{title:'Foreign history',path:scene+outside},
    ]))
  },{scene,sourceName,outside,historyKey,customKey})
  await page.goto(base+'/history')
  const accountButton=page.getByRole('button',{name:'Account',exact:true})
  await accountButton.click()
  const accountPage=page.getByRole('main')
  await page.waitForURL(base+'/account')
  await accountPage.getByRole('button',{name:'Retry',exact:true}).click({timeout:6000})
  await accountPage.getByText('7 coins',{exact:true}).waitFor({timeout:6000})
  assert.equal(await accountButton.getAttribute('aria-description'),'7 Coins')
  assert.equal(purchases,0)
  await page.getByRole('button',{name:'Back',exact:true}).click()
  await page.waitForURL(base+'/history')
  await page.reload()
  await page.getByRole('link',{name:'Allowed history'}).waitFor()
  assert.equal(await page.getByText('Foreign history').count(),0)
  const clear=page.getByRole('button',{name:'Clear history'})
  await page.getByRole('searchbox').fill('no matching title')
  await page.getByText('No matching records',{exact:true}).waitFor()
  await clear.click()
  const confirmation=page.getByRole('dialog')
  assert.match(await confirmation.innerText(), /permitted sources on this site, including records hidden by filters/)
  await confirmation.getByRole('button',{name:'Clear all'}).click()
  await page.getByRole('button',{name:'Undo',exact:true}).waitFor()
  assert.equal(await clear.count(),0)
  assert.deepEqual(await page.evaluate(historyKey=>[
    ...JSON.parse(localStorage.getItem(historyKey)).map(item=>item.title),
    JSON.parse(localStorage.getItem('otakuroom-last-read-v1:"local-user"'))?.title,
  ],historyKey),['Foreign history','Foreign progress'])
  await page.goto(base+scene+outside)
  await page.getByText('This link is outside the sources available on this site.').waitFor()
  assert.deepEqual(reads,[],'foreign history or link reached publication I/O')

  await page.goto(base+scene+sourceName)
  const read=page.getByRole('button',{name:'Read using coins',exact:true})
  await read.waitFor()
  assert.equal(purchases,0)
  const reader=page.locator('.scene-reader')
  const checkBalance=async coins=>{
    const link=reader.getByRole('link',{name:'Account '+coins+' Coins',exact:true})
    await link.waitFor()
    assert.equal(await link.textContent(),String(coins))
  }
  await checkBalance(7)
  await reader.getByText('Test album',{exact:true}).waitFor()
  await reader.getByText(/This unlocks only the scene.*may cost extra/).waitFor()
  await reader.getByText(/No advance quote is available/).waitFor()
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
  await checkBalance(6)
  // A different source already has progress. Require this exact scene and account.
  const waitForProgress=path=>page.waitForFunction(expected=>
    JSON.parse(localStorage.getItem('otakuroom-last-read-v1:"local-user"'))?.path===expected,path)
  await waitForProgress(scene+sourceName)
  // Wait for the first displayed frame's queued IndexedDB commit.
  await page.evaluate(()=>navigator.locks.request('otakuroom-account-v1',()=>{}))
  await page.reload()
  await read.waitFor()
  assert.equal(purchases,1,'a direct link or reload repeated a synthetic purchase')
  await page.setViewportSize({width:390,height:844})
  const videoPath='/album/view/'+albumCid+'/scene/test-video?source='+sourceName
  await page.goto(base+videoPath)
  await read.click()
  const play=page.getByRole('button',{name:'Play using coins',exact:true})
  await play.or(page.locator('.reader-stage video')).first().waitFor({timeout:8000})
  assert.equal(purchases,2,'opening a video scene must not purchase its attachment')
  assert.equal(balance,5)
  assert.equal(reads.filter(path=>path==='/ipfs/'+videoRoot+'/synthetic.mp4').length,0)
  // Leaving and reentering a scene with the same grant is not consent to play.
  await page.getByRole('button',{name:'Back to album',exact:true}).click()
  const cover=page.locator('.album-info .cover img')
  await cover.waitFor()
  assert.deepEqual(await cover.evaluate(async image=>{
    await image.decode()
    return [image.naturalWidth,image.naturalHeight]
  }),[384,384])
  await page.locator('.scene-grid a[href="'+videoPath+'"]').click()
  await play.waitFor({timeout:8000})
  assert.equal(purchases,2)
  assert.equal(await page.locator('.reader-stage video').count(),0)
  await checkBalance(5)
  await reader.getByText(/Video playback is charged separately/).waitFor()
  await reader.getByText(/File integrity and codecs can only be verified after purchase/).waitFor()
  await waitForProgress(scene+sourceName)
  await play.click()
  const player=page.locator('.reader-stage video')
  await player.waitFor({timeout:8000})
  await page.waitForFunction(()=>document.querySelector('video')?.videoWidth===640)
  assert.equal(await reader.locator('[data-intent="next-page"],.reader-thumb').count(),0,
    'a video poster must not appear as a second page')
  await checkBalance(4)
  assert.match(await player.getAttribute('src'),/^\/_media\/[0-9a-f-]{36}$/)
  assert.equal(await player.evaluate(async el=>{
    const rect=el.getBoundingClientRect()
    if (document.elementFromPoint(rect.x+rect.width/2,rect.y+rect.height/2)!==el) return false
    const frame=(_,info)=>{
      el.dataset.presented=String(info.mediaTime)
      if (info.mediaTime<72) el.requestVideoFrameCallback(frame)
    }
    el.requestVideoFrameCallback(frame)
    await el.play()
    return true
  }),true)
  await page.waitForFunction(()=>Number(document.querySelector('video').dataset.presented)>=0)
  const start=transferred
  assert.ok(start>0 && start<clip.length/2,'video must start without a full download')
  assert.ok(tailRead,'the player did not seek to the tail index')
  await player.evaluate(el=>{ el.currentTime=72 })
  await page.waitForFunction(()=>Number(document.querySelector('video').dataset.presented)>=72)
  const seek=transferred
  assert.ok(seek>start && seek<clip.length/2,'a far seek must request only part of the file')
  await page.setViewportSize({width:844,height:390})
  await player.evaluate(el=>el.pause())
  await waitForProgress(videoPath)
  assert.equal(purchases,3,'playback, seek and rotation must not request another purchase')
  assert.equal(reads.filter(path=>path==='/ipfs/'+videoRoot+'/synthetic.mp4').length,1)
  await context.close()
  assert.deepEqual(errors,[])
  console.log('Fixed video: separate receipts, visible frame, playback, seek, rotation and no repeated charge.',
    {size:clip.length,start,seek,purchases,balance})
  console.log('Fixed source: foreign history and link excluded, signed album cover and purchased red image displayed, no replay.')
}
