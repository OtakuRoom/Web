import { test, expect } from '@playwright/test'
import { createServer } from 'vite'

test('all browser protocol codecs work without JavaScript eval', async ({ page }) => {
  const server = await createServer({ server: { host: '127.0.0.1', port: 0, strictPort: false } })
  await server.listen()
  const base = server.resolvedUrls!.local[0]!
  try {
    await page.route(base + 'codec-csp', route => route.fulfill({
      contentType: 'text/html',
      headers: { 'Content-Security-Policy': "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self'; object-src 'none'" },
      body: '<script type="module" src="/codec-csp-test.js"></script>',
    }))
    await page.route(base + 'codec-csp-test.js', route => route.fulfill({
      contentType: 'application/javascript',
      body: `
import { p2p, user } from '/src/content/schema/user.static.js'
import { p2p as publication, album } from '/src/content/schema/publication.static.js'
import { album as access } from '/src/content/schema/scene-access.static.js'
import { operationEndpoint } from '/src/network/user-wire.ts'
import { UserAccountClient } from '/src/network/user-account.ts'
import { NetworkClient } from '/src/network/client.ts'
let evalBlocked=false
try { new Function('return 1')() } catch (error) { evalBlocked=error instanceof EvalError }
try {
  const peer='12D3KooWJzf2LNWqqmKcKzEhnFRrbit2GnZnjD2B2UmBfEusWdG6'
  const wt='/ip4/127.0.0.1/udp/41001/quic-v1/webtransport/certhash/uEiDMHvzk-J0XPTmoTjwhuTNeVOv8xcSqLX0dxz-jDOOHcQ/certhash/uEiBfI0Ud4GMHlWnEuo9GrJYIvUjAzJaWc1BsN6PLNAtwnQ'
  const operationBytes=p2p.Operation.encode({
    userServer:{peerId:'12D3KooWBA3FCXd5bLFGejGJZDpLgUZotC2tgetbRSn6NPGUQaoL',webPeerId:peer,webPeerAddrs:[wt]},
  }).finish()
  const operation=operationEndpoint(operationBytes)
  const network=new NetworkClient({isolated:true})
  network.readOperation=async()=>operationBytes
  const streamProtocols=[]
  let nativeOnly=false
  network.node={libp2p:{getConnections:()=>[],dial:async()=>({
    remotePeer:operation.peer,remoteAddr:operation.addresses[0],
    newStream:async(protocol)=>{
      streamProtocols.push(protocol)
      const accepted=nativeOnly?'/otaku-room/user/1.0.0':'/otaku-room/user-web/1.0.0'
      if(protocol!==accepted) throw Error('Unsupported protocol')
      return {send:()=>true,close:async()=>{},abort:()=>{},
        async *[Symbol.asyncIterator](){yield Uint8Array.of(0,0,0,1,9)}}
    }
  })}}
  const channel=await network.openUserChannel()
  const routed=Array.from(await channel.request('connect',Uint8Array.of(1)))
  nativeOnly=true
  const noFallback=await channel.request('connect',Uint8Array.of(1)).then(()=>false,()=>true)
  const source=publication.Source.toObject(publication.Source.decode(publication.Source.encode({name:'fixture'}).finish()),{arrays:true})
  const scenes=album.SceneMetaList.toObject(album.SceneMetaList.decode(album.SceneMetaList.encode({scenes:[{identity:'scene'}]}).finish()),{arrays:true,defaults:true})
  const packets=access.SceneMetaList.toObject(access.SceneMetaList.decode(access.SceneMetaList.encode({scenes:[{identity:'scene',encryptionDataBytes:Uint8Array.of(1,2,3)}]}).finish()),{arrays:true})
  const tree=access.FileTree.toObject(access.FileTree.decode(access.FileTree.encode({root:{name:'attachment',size:123}}).finish()),{arrays:true,defaults:true,longs:String})
  const id='a'.repeat(32), methods=[]
  const client=new UserAccountClient({
    peerIdentity:async()=>peer,
    openUserChannel:async()=>({request:async(method,wire)=>{
      methods.push(method)
      const request=user.UserServerRequest.decode(wire)
      if(method==='connect' && request.connectRequest)
        return user.UserServerResponse.encode({connectResponse:{clientId:'fixture-client'}}).finish()
      if(method==='sign_in' && request.clientId==='fixture-client' && request.signInRequest)
        return user.UserServerResponse.encode({signInResponse:{userId:'fixture-user',signInId:id,coinInfo:{coin:5}}}).finish()
      if(method==='buy_scene' && request.buySceneRequest.sceneAccess===user.SceneAccess.Enum.BROWSE)
        return user.UserServerResponse.encode({buyResourceResponse:{coinInfo:{coin:4},costCoin:1,encryptionKey:'fixture'}}).finish()
      throw Error('Invalid request')
    }})
  })
  const identity=await client.peerIdentity()
  const receipt=await client.createTemporary('fixture-device')
  const purchase=await client.purchase({kind:'scene',sourceAddress:'fixture-source',packet:'YQ=='})
  window.cspCodecResult={evalBlocked,peer:operation.peer.toString(),identity,source:source.name,
    scene:scenes.scenes[0].identity,packet:Array.from(packets.scenes[0].encryptionDataBytes),size:tree.root.size,
    coin:receipt.coin,purchase,methods,routed,noFallback,streamProtocols}
} catch(error) { window.cspCodecResult={error:String(error)} }
`,
    }))
    await page.goto(base + 'codec-csp')
    await page.waitForFunction(() => 'cspCodecResult' in window)
    const result = await page.evaluate(() => (window as unknown as {cspCodecResult:unknown}).cspCodecResult)
    expect(result).toEqual({
      evalBlocked:true,peer:'12D3KooWJzf2LNWqqmKcKzEhnFRrbit2GnZnjD2B2UmBfEusWdG6',
      identity:'12D3KooWJzf2LNWqqmKcKzEhnFRrbit2GnZnjD2B2UmBfEusWdG6',
      source:'fixture',scene:'scene',packet:[1,2,3],size:'123',coin:5,
      purchase:{key:'fixture',coin:4,costCoin:1},methods:['connect','sign_in','buy_scene'],
      routed:[9],noFallback:true,streamProtocols:['/otaku-room/user-web/1.0.0','/otaku-room/user-web/1.0.0'],
    })
  } finally { await server.close() }
})
