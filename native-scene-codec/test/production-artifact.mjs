// Exercise the built production codec with self-created fixtures only.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdtempSync, readFileSync, rmSync, readdirSync, statSync, cpSync, appendFileSync, existsSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { extname, join, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'
import { assetVersion } from '../asset-version.mjs'
import { verifyFixedSource } from './fixed-source.mjs'
import { generateKeyPair, publicKeyToProtobuf } from '@libp2p/crypto/keys'
import { base36 } from 'multiformats/bases/base36'
import { CID } from 'multiformats/cid'
import { sha256 } from 'multiformats/hashes/sha2'
import { p2p, album } from '../../src/content/schema/publication.static.js'
import { album as sceneAccess } from '../../src/content/schema/scene-access.static.js'
import protobuf from 'protobufjs/minimal.js'

const codec = fileURLToPath(new URL('../', import.meta.url))
const app = resolve(codec, '..')
const dist = join(app, 'dist')
const versions = readdirSync(join(dist,'_native-production'))
assert.equal(versions.length,1)
assert.match(versions[0],/^[0-9a-f]{64}$/)
const nativePath = `_native-production/${versions[0]}`
const native = join(dist,nativePath)
assert.equal(assetVersion(native),versions[0])
const libav = join(native, 'libav')
const fixture = mkdtempSync(join(tmpdir(), 'otaku-codec-fixture-'))
const cencKey = '000102030405060708090a0b0c0d0e0f'
const cencKid = '101112131415161718191a1b1c1d1e1f'
const library = 'libav-6.11.9.0.2-webcodecs.mjs'

function run(command, args, cwd, env=process.env) {
  const result = spawnSync(command, args, {cwd,env,stdio:'inherit'})
  if (result.error) throw result.error
  assert.equal(result.status, 0, command)
}

let server
let browser
let activeDist=dist, nextDist, removedVersion
try {
  assert.ok(statSync(join(native, 'codec.js')).isFile())
  assert.ok(statSync(join(native, 'DART-SDK-LICENSE.txt')).isFile())
  assert.ok(statSync(join(native, 'THIRD_PARTY_NOTICES.txt')).isFile())
  assert.equal(readdirSync(dist).includes('_native-test'), false)
  const sourceDir = join(libav, 'sources')
  for (const line of readFileSync(join(sourceDir,'SHA256SUMS'),'utf8').trim().split('\n')) {
    const [expected,name] = line.split('  ')
    assert.equal(createHash('sha256').update(readFileSync(join(sourceDir,name))).digest('hex'),expected)
  }

  const dart = process.env.OTAKU_NATIVE_DART || 'dart'
  const inputs = join(app,'tests/media/fixtures')
  // A silent, seekable video with its index at the end, larger than the
  // in-memory attachment-gallery limit. Keep the tiny CENC sample separate.
  const movie=join(fixture,'movie.mp4')
  run('ffmpeg',['-nostdin','-v','error','-f','lavfi','-i','testsrc2=s=640x360:r=12','-t','88',
    '-vf','noise=alls=12:allf=t','-an','-c:v','libvpx-vp9','-row-mt','1','-deadline','realtime',
    '-cpu-used','8','-threads','2','-g','24','-b:v','4M',movie],app)
  const clip=readFileSync(movie)
  assert.ok(clip.length > 32 * 1024 ** 2)
  const videoRoot=CID.createV1(0x70,await sha256.digest(clip)).toString()
  const tree=sceneAccess.FileTree.encode({root:{name:'attachment',type:0,children:[
    {type:2,name:'synthetic.mp4',size:clip.length},
  ]}}).finish()
  run(dart,['run','test/production_fixture.dart',fixture,join(inputs,'red.png'),videoRoot,Buffer.from(tree).toString('base64')],codec)
  run('ffmpeg',['-nostdin','-v','error','-i',join(inputs,'colors-vp9.mp4'),
    '-map','0:v:0','-c:v','copy','-an','-encryption_scheme','cenc-aes-ctr',
    '-encryption_key',cencKey,'-encryption_kid',cencKid,join(fixture,'cenc.mp4')],app)

  const chunk = readdirSync(join(dist,'assets')).find(name => /^native-frame-.*\.js$/.test(name))
  assert.ok(chunk, 'production native frame entry missing')
  const csp = "default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self'; worker-src 'self' blob:; img-src 'self' blob:; media-src 'self' blob:; style-src 'self'; object-src 'none'"
  const mime = {'.html':'text/html','.json':'application/json; charset=utf-8','.css':'text/css','.js':'text/javascript','.mjs':'text/javascript','.wasm':'application/wasm','.hive':'application/octet-stream','.mp4':'video/mp4'}
  let configOverride
  server = createServer((req,res)=>{
    const path = new URL(req.url,'http://127.0.0.1').pathname
    res.setHeader('Content-Security-Policy',csp)
    if (path === '/' || path === '/history' || path.startsWith('/album/view/')) {
      res.setHeader('Content-Type','text/html')
      res.setHeader('Cache-Control','no-cache')
      return res.end(readFileSync(join(activeDist,'index.html')))
    }
    if (path === '/config.json') {
      // Mutable site settings always belong to the active deployment, never an older asset tree.
      res.setHeader('Content-Type',configOverride?.type ?? mime['.json'])
      res.setHeader('Cache-Control','no-store')
      if (configOverride) {
        res.statusCode=configOverride.status
        return res.end(configOverride.body)
      }
      const file=join(activeDist,'config.json')
      if (!existsSync(file)) { res.statusCode=404; return res.end() }
      return res.end(readFileSync(file))
    }
    if (path === '/codec-fixture') {
      res.setHeader('Content-Type','text/html')
      return res.end(`<!doctype html><title>Synthetic production codec</title><script src="/${nativePath}/codec.js"></script>`)
    }
    const fixturePath=path.startsWith('/fixture/')
    const relative = fixturePath ? path.slice(9) : path.slice(1)
    const roots=fixturePath ? [fixture] : [activeDist,...(nextDist ? [activeDist===dist?nextDist:dist] : [])]
    try {
      if (removedVersion && path.startsWith(`/${removedVersion}/`)) throw new Error('Not found')
      const local=roots.map(root=>resolve(root,relative)).find((file,index)=>file.startsWith(roots[index]+sep) && existsSync(file) && statSync(file).isFile())
      if (!local) throw new Error('Not found')
      res.setHeader('Content-Type', mime[extname(local)] || 'application/octet-stream')
      if (path==='/media-worker.js') res.setHeader('Cache-Control','no-cache')
      else if (!fixturePath) res.setHeader('Cache-Control','public, max-age=31536000, immutable')
      res.end(readFileSync(local))
    } catch { res.statusCode=404;res.end() }
  })
  await new Promise((done,reject)=>server.listen(0,'127.0.0.1',done).once('error',reject))
  const base = `http://127.0.0.1:${server.address().port}`
  browser = await chromium.launch({executablePath:process.env.MEDIA_TEST_CHROMIUM_EXECUTABLE||undefined,
    args:['--disable-quic','--force-webrtc-ip-handling-policy=disable_non_proxied_udp',
      '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1, EXCLUDE localhost'],
    proxy:{server:'http://127.0.0.1:9',bypass:'127.0.0.1,localhost'},
  })
  // Never contact real peers or a UserServer. Only the fixed-source test
  // needs the same-origin media worker. Verify HTTP responses even from workers.
  let localResponses=0, externalResponses=0
  async function localContext(serviceWorkers='block') {
    const context=await browser.newContext({locale:'en-US',viewport:{width:1440,height:900},serviceWorkers})
    await context.routeWebSocket('**/*',socket=>socket.close())
    await context.route('**/*',route=>route.request().url().startsWith(base+'/')?route.continue():route.abort())
    context.on('response',response=>{
      if (response.url().startsWith(base+'/')) localResponses++
      else if (/^https?:/.test(response.url())) externalResponses++
    })
    return context
  }
  const homeContext=await localContext()
  const home = await homeContext.newPage()
  const homeRequests=[]
  home.on('request',request=>{if(request.url().startsWith(base+'/'))homeRequests.push(new URL(request.url()).pathname)})
  async function configResponse(action,status) {
    const [response]=await Promise.all([home.waitForResponse(base+'/config.json'),action()])
    assert.equal(response.status(),status)
    assert.equal(response.request().redirectedFrom(),null)
    assert.equal(response.headers()['cache-control'],'no-store')
    return response
  }
  const settings=await configResponse(()=>home.goto(base),200)
  assert.equal(settings.headers()['content-type'],mime['.json'])
  // Chromium can discard a no-store response before DevTools reads its body.
  // Verify the exact file over HTTP and the resulting mode in the real page.
  const served=await home.request.get(base+'/config.json',{maxRedirects:0})
  assert.deepEqual(await served.body(),readFileSync(join(dist,'config.json')))
  await home.locator('.site-header').waitFor()
  const addSource=home.getByRole('button',{name:'Add source',exact:true})
  const explore=home.getByRole('link',{name:'Explore',exact:true})
  await addSource.waitFor()
  await explore.waitFor()
  await home.waitForTimeout(800)
  assert.ok(homeRequests.some(path=>path.startsWith('/assets/index-')),'actual application shell did not load')
  assert.equal(homeRequests.filter(path=>path==='/config.json').length,1)
  assert.equal(homeRequests.filter(path=>path.includes('_native-production')).length,0)
  console.log('Home local requests:', [...new Set(homeRequests)].join(' '))

  // A bad deployment must not fall back to an editable catalog. Exercise the built
  // entry point, including a hosting provider returning index.html for a missing file.
  const retry=home.locator('.site-config-error').getByRole('button',{name:'Retry',exact:true})
  for (const invalid of [
    {status:404,body:'{}'},
    {status:200,type:mime['.html'],body:readFileSync(join(dist,'index.html'))},
    {status:200,body:'{'},
    {status:200,body:'{"sources":[]}'},
  ]) {
    const start=homeRequests.length
    configOverride=invalid
    await configResponse(()=>home.reload(),invalid.status)
    await retry.waitFor()
    assert.equal(await home.locator('.site-header').count(),0)
    assert.deepEqual(homeRequests.slice(start).filter(path=>/^\/assets\/(client|user-account|publications|native-scene)-/.test(path)),[])
  }
  const key=await generateKeyPair('Ed25519')
  const sourceName=key.publicKey.toCID().toString(base36)
  const fixed={sources:[sourceName]}
  configOverride={status:200,body:JSON.stringify(fixed)}
  await configResponse(()=>retry.click(),200)
  await home.locator('.site-header').waitFor()
  await home.locator('.search-view').waitFor()
  await home.getByRole('link',{name:'Album',exact:true}).waitFor()
  assert.equal(await addSource.count(),0)
  assert.equal(await explore.count(),0)
  assert.equal(await home.getByRole('button',{name:'Manage subscriptions'}).count(),0)
  assert.equal(await home.locator('.site-config-error').count(),0)
  assert.equal(homeRequests.filter(path=>path.includes('_native-production')).length,0)
  configOverride=undefined
  console.log('Built site: no-store JSON loaded, missing/HTML/malformed/empty settings blocked, Retry accepted a fixed source.')
  await homeContext.close()

  for (const replacement of [false,true]) {
    const context = await localContext()
    const page = await context.newPage()
    await page.route('**/*',route => {
      if (!route.request().url().startsWith(base+'/')) return route.abort()
      if (replacement && route.request().url().endsWith('/'+library)) {
        return route.fulfill({contentType:'text/javascript',body:readFileSync(join(libav,library),'utf8')+'\nglobalThis.fixtureLibraryReplaced=true;'})
      }
      return route.continue()
    })
    const requests=[]
    page.on('request',request=>{if(request.url().startsWith(base+'/'))requests.push(new URL(request.url()).pathname)})
    await page.goto(base+'/codec-fixture')
    const result = await page.evaluate(async()=>{
      const sceneKey='synthetic-key-01', attachmentKey='synthetic-key-02'
      const bytes=async path=>new Uint8Array(await (await fetch('/fixture/'+path)).arrayBuffer())
      const decode=async (kind,key=sceneKey)=>JSON.parse(window.decodeNativeTestScene(
        await bytes(kind+'_sharing.hive'), await bytes(kind+'_material.hive'),key,
      ))
      const text=await decode('text')
      const image=await decode('image')
      const complex=await decode('complex')
      const video=await decode('video')
      const unsupported=await decode('unsupported')
      const attachment=window.resolveNativeTestAttachment(await bytes('video_sharing.hive'),attachmentKey)
      let wrongKey=false
      try { await decode('text','synthetic-key-99') } catch { wrongKey=true }
      return {
        text: atob(text.actions[0].bytes), width:image.actions[0].width,
        complex:complex.actions[0].canvas.config.layers.length, video:video.actions[0].videoPath,
        attachment, wrongKey, unsupported,
      }
    })
    const firstStage=requests.filter(path=>path.includes('_native-production'))
    assert.deepEqual([...new Set(firstStage)],[`/${nativePath}/codec.js`])
    const framesResult=await page.evaluate(async({chunk,cencKey,replacement})=>{
      const {decodeNativeFrames}=await import('/assets/'+chunk)
      const data=new Uint8Array(await (await fetch('/fixture/cenc.mp4')).arrayBuffer())
      const frames=await decodeNativeFrames(data,cencKey,32,32,new Set([0,3]))
      const pixel=async blob=>{
        const bitmap=await createImageBitmap(blob)
        const canvas=new OffscreenCanvas(32,32), c=canvas.getContext('2d')
        c.drawImage(bitmap,0,0)
        bitmap.close()
        return [...c.getImageData(16,16,1,1).data]
      }
      let invalidCenc=false
      try { await decodeNativeFrames(new Uint8Array([1,2,3]),cencKey,32,32,new Set([0])) } catch { invalidCenc=true }
      let wrongDeclaredSize, wrongOutputSize
      try { await decodeNativeFrames(data,cencKey,31,32,new Set([0])) } catch(error) { wrongDeclaredSize=error.name }
      // The actual decoder still reads the CENC/VP9 fixture. Present a real
      // decoded VideoFrame with a mismatching display dimension to its owner.
      const Decoder=window.VideoDecoder
      window.VideoDecoder=class extends Decoder {
        constructor(init){super({...init,output:frame=>{
          try { init.output(new VideoFrame(frame,{timestamp:frame.timestamp,displayWidth:frame.displayWidth+1,displayHeight:frame.displayHeight})) }
          finally { frame.close() }
        }})}
      }
      try { await decodeNativeFrames(data,cencKey,32,32,new Set([0])) } catch(error) { wrongOutputSize=error.name }
      finally { window.VideoDecoder=Decoder }
      return {invalidCenc,wrongDeclaredSize,wrongOutputSize,first:await pixel(frames.get(0)),last:await pixel(frames.get(3)),
        replacement:replacement && window.fixtureLibraryReplaced===true}
    },{chunk,cencKey,replacement})
    const loaded=requests.filter(path=>path.includes('_native-production'))
    assert.ok(loaded.some(path=>path.endsWith('.wasm')))
    assert.ok(loaded.every(path=>!path.includes('/sources/')))
    if (!replacement) console.log('Native scene before CENC:',firstStage.join(' '),' CENC requests:',loaded.slice(firstStage.length).join(' '))
    assert.equal(result.text,'Synthetic text only')
    assert.equal(result.width,16); assert.equal(result.complex,2)
    assert.equal(result.video,'synthetic.mp4'); assert.equal(result.attachment,videoRoot)
    assert.deepEqual(result.unsupported,{codecFailure:'unsupported'})
    assert.ok(result.wrongKey && framesResult.invalidCenc)
    assert.deepEqual([framesResult.wrongDeclaredSize,framesResult.wrongOutputSize],['CorruptMediaError','CorruptMediaError'],'signed dimensions and actual decoded dimensions must retain corruption classification')
    assert.ok(framesResult.first[0]>220 && framesResult.first[2]<40)
    assert.ok(framesResult.last[2]>220 && framesResult.last[0]<40)
    if (replacement) assert.equal(framesResult.replacement,true)
    await context.close()
  }
  // Simulate a rolling deployment with the old entry already open. Only the
  // self-authored test codec marker changes; the upstream library is untouched.
  const nextNative=join(fixture,'next-native')
  cpSync(native,nextNative,{recursive:true})
  appendFileSync(join(nextNative,'codec.js'),'\nglobalThis.fixtureCodecVersion="B";\n')
  const nextPath=`_native-production/${assetVersion(nextNative)}`
  assert.notEqual(nextPath,nativePath)
  nextDist=join(fixture,'next-dist')
  run(process.execPath,[join(app,'node_modules/vite/bin/vite.js'),'build','--outDir',nextDist,'--emptyOutDir'],app,{
    ...process.env,VITE_NATIVE_CODEC_PRODUCTION:'true',VITE_NATIVE_CODEC_ASSET_BASE:nextPath,OTAKU_NATIVE_CODEC_STAGE:nextNative,
  })
  cpSync(nextNative,join(nextDist,nextPath),{recursive:true})
  const chunkNames=root=>Object.fromEntries(['native-scene','native-frame','publications','client'].map(name=>{
    const chunk=readdirSync(join(root,'assets')).find(file=>file.startsWith(name+'-') && file.endsWith('.js'))
    assert.ok(chunk,name);return [name,'/assets/'+chunk]
  }))
  const encoder=new TextEncoder()
  const cid=async label=>CID.createV1(0x55,await sha256.digest(encoder.encode(label))).toString()
  const [sourceCid,manifestCid,albumCid,sceneCid]=await Promise.all(['source','manifest','album','scene'].map(cid))
  const signedPath='/ipfs/'+sourceCid
  // The projections are disjoint except for identity; encode their fields into
  // one actual length-delimited SceneMetaList entry.
  const videoCid=await cid('video')
  const sceneRow=(identity,ipfsHash,type,packet)=>Buffer.concat([
    album.SceneMeta.encode({identity,ipfsHash,version:1,type,actionNum:type===2?2:1,attachmentSize:type===2?clip.length:0}).finish(),
    sceneAccess.SceneMeta.encode({encryptionDataBytes:Uint8Array.from(packet)}).finish(),
  ])
  const scenes=protobuf.Writer.create()
    .uint32(10).bytes(sceneRow('test-scene',sceneCid,0,[1,2,3]))
    .uint32(10).bytes(sceneRow('test-video',videoCid,2,[4,5,6]))
  const metadata={
    [signedPath]:[...p2p.Source.encode({name:'Synthetic deployment test',manifests:[{sourceAddress:sourceName,metaIpfsHash:manifestCid,albumNum:1,sceneNum:2}]}).finish()],
    [manifestCid]:[...album.AlbumMetaList.encode({albums:[{publicKey:publicKeyToProtobuf(key.publicKey),identity:'test-album',signature:await key.sign(encoder.encode('test-album')),ipfsHash:albumCid,ipfsHashSignature:await key.sign(encoder.encode(albumCid+'@1')),version:1,name:'Test album',sceneNum:2}]}).finish()],
    [`/ipfs/${albumCid}/crop_thumbnail`]:[...readFileSync(join(inputs,'crop-thumbnail.jpg'))],
    [`/ipfs/${albumCid}/scene_meta_list`]:[...scenes.finish()],
  }
  configOverride={status:200,body:JSON.stringify(fixed)}
  await verifyFixedSource({context:await localContext('allow'),base,client:chunkNames(dist).client,fixture,sourceName,signedPath,metadata,albumCid,sceneCid,videoCid,videoRoot,clip})
  configOverride=undefined
  async function openPage(root) {
    const context=await localContext()
    const page=await context.newPage(), requests=[]
    page.on('request',request=>{if(request.url().startsWith(base+'/'))requests.push(new URL(request.url()).pathname)})
    await page.goto(base)
    await page.locator('.site-header').waitFor()
    await page.waitForTimeout(300)
    assert.equal(requests.filter(path=>path==='/config.json').length,1)
    assert.equal(requests.filter(path=>path.includes('_native-production')).length,0)
    return {context,page,requests,chunks:chunkNames(root),timeOrigin:await page.evaluate(()=>performance.timeOrigin)}
  }
  async function readScene(tab,missing=false) {
    const result=await tab.page.evaluate(async({chunks,sourceName,signedPath,manifestCid,metadata,sceneCid,cencKey,missing})=>{
      const {PublicationReader}=await import(chunks.publications)
      const {loadNativeScene,decodeScenePackets}=await import(chunks['native-scene'])
      let authorizationCount=0
      const network={resolveName:async()=>signedPath,listDirectory:async()=>['sharing_box.hive','data_box.hive'].map(name=>({name})),readFile:async path=>{
        if (metadata[path]) return new Uint8Array(metadata[path])
        const name=path===`/ipfs/${sceneCid}/sharing_box.hive`?'image_sharing.hive':'image_material.hive'
        return new Uint8Array(await (await fetch('/fixture/'+name)).arrayBuffer())
      }}
      const reader=new PublicationReader(network,{sourceAllowed:name=>name===sourceName,decodeScenePackets})
      const source=await reader.readSource(sourceName)
      const [album]=await reader.readAlbums(source,manifestCid)
      const [scene]=await reader.readScenes(album)
      const options={network,access:reader.createNativeSceneAccess(scene),authorize:async()=>{authorizationCount++;return 'synthetic-key-01'}}
      try {
        const result=await loadNativeScene(options)
        const {decodeNativeFrames}=await import(chunks['native-frame'])
        const data=new Uint8Array(await (await fetch('/fixture/cenc.mp4')).arrayBuffer())
        const frames=await decodeNativeFrames(data,cencKey,32,32,new Set([0,3]))
        return {count:authorizationCount,image:result.actions[0].media?.type,frames:frames.size,marker:window.fixtureCodecVersion,timeOrigin:performance.timeOrigin}
      } catch(error) {
        if (!missing) throw error
        return {count:authorizationCount,error:error.message,timeOrigin:performance.timeOrigin}
      }
    },{chunks:tab.chunks,sourceName,signedPath,manifestCid,metadata,sceneCid,cencKey,missing})
    assert.equal(result.timeOrigin,tab.timeOrigin,'old page automatically navigated')
    return result
  }
  const oldTab=await openPage(dist), missingTab=await openPage(dist)
  activeDist=nextDist
  const newTab=await openPage(nextDist)
  for (const [tab,path,marker] of [[oldTab,nativePath,undefined],[newTab,nextPath,'B']]) {
    const read=await readScene(tab)
    assert.deepEqual({count:read.count,image:read.image,frames:read.frames,marker:read.marker},{count:1,image:'image/png',frames:2,marker})
    const requests=tab.requests.filter(path=>path.includes('_native-production'))
    assert.ok(requests.some(path=>path.endsWith('/codec.js')) && requests.some(path=>path.endsWith('.wasm')))
    assert.ok(requests.every(request=>request.startsWith('/'+path+'/') && !request.includes('/sources/')))
    console.log('Pinned version:',path,'Native requests:',[...new Set(requests)].join(' '))
    await tab.context.close()
  }
  removedVersion=nativePath
  const missing=await readScene(missingTab,true)
  assert.equal(missing.count,0,'unavailable old codec must not authorize a purchase')
  assert.match(missing.error,/assets for this page are unavailable/)
  assert.ok(missingTab.requests.filter(path=>path.includes('_native-production')).every(request=>request.startsWith('/'+nativePath+'/')))
  await missingTab.context.close()
  assert.ok(localResponses>0)
  assert.equal(externalResponses,0,'production harness received an external HTTP response')
  console.log('Loopback isolation:',{localResponses,externalResponses})
  console.log('Rolling deployment: old and new pages loaded only their own version; missing old codec requested no authorization, no reload, and no source archive downloads.')
  console.log('Production codec: real Dart image/text/complex/video/attachment, wrong key, CENC VP9 frames, invalid CENC, and replaceable LibAV passed under strict CSP.')
} finally {
  await browser?.close()
  if (server) await new Promise(done=>server.close(done))
  rmSync(fixture,{recursive:true,force:true})
}
