import { test, expect } from '@playwright/test'
import { join } from 'node:path'
import { createServer, type ViteDevServer } from 'vite'
import { createFixtureNetwork } from '../network/fixture'
import { publishNativeFixture } from './publication-fixture'

test('native signed test publication and opaque packet travel over isolated real P2P',async({page})=>{
  test.setTimeout(150_000)
  const input = process.env.OTAKU_NATIVE_FIXTURE_DIR
  if (!input) throw new Error('Set OTAKU_NATIVE_FIXTURE_DIR to a self-created native test fixture.')
  const network = await createFixtureNetwork()
  let server: ViteDevServer | undefined
  try {
    const publication = await publishNativeFixture(network,input)
    server = await createServer({cacheDir:join(network.root,'vite-cache'),
      optimizeDeps:{entries:['tests/native/browser.html']},
      server:{host:'127.0.0.1',port:0,strictPort:false}})
    await server.listen()
    const base = server.resolvedUrls!.local[0]!
    const external: string[] = []
    await page.route('**/*',route=>{
      if (route.request().url().startsWith(base)) return route.continue()
      external.push(route.request().url())
      return route.abort('blockedbyclient')
    })
    await page.goto(base+'tests/native/browser.html')
    await page.waitForFunction(()=> 'nativeTest' in window)
    const result = await page.evaluate(async({bootstrapAddress,sourceName})=>{
      const {NetworkClient,createPublicationReader,decodeScenePackets} = (window as unknown as {nativeTest:{
        NetworkClient:typeof import('../../src/network/client').NetworkClient;
        createPublicationReader:typeof import('../../src/content/publications').createPublicationReader;
        decodeScenePackets:typeof import('../../src/media/native-scene').decodeScenePackets;
      }}).nativeTest
      const network = new NetworkClient({isolated:true,bootstrapAddresses:[bootstrapAddress]})
      try {
        await network.start()
        const reader = createPublicationReader(network,{nativeTestSourceNames:[sourceName],decodeScenePackets})
        const source = await reader.readSource(sourceName)
        const albums = await reader.readAlbums(source,source.manifests[0]!.metaIpfsHash)
        const scenes = await reader.readScenes(albums[0]!)
        const thumbnail = await reader.readSceneThumbnail(scenes[0]!)
        const access = reader.createNativeSceneAccess(scenes[0]!)
        const bytes = Uint8Array.from(atob(access.sceneEncryptionData),c=>c.charCodeAt(0))
        const digest = await crypto.subtle.digest('SHA-256',bytes)
        const packetSha256 = Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('')
        const publicReader = createPublicationReader(network)
        const publicSource = await publicReader.readSource(sourceName)
        const publicAlbums = await publicReader.readAlbums(publicSource,publicSource.manifests[0]!.metaIpfsHash)
        const publicScenes = await publicReader.readScenes(publicAlbums[0]!)
        let publicDenied = false
        try { publicReader.createNativeSceneAccess(publicScenes[0]!) } catch { publicDenied = true }
        return {album:albums[0]!.ipfsHash,sceneIds:scenes.map(s=>s.identity),
          actionNum:scenes[0]!.actionNum,thumbnailBytes:thumbnail?.size,
          sceneCid:access.sceneIpfsHash,packetSha256,publicDenied,peers:network.connectedPeers}
      } finally { await network.stop() }
    },{bootstrapAddress:network.bootstrapAddress,sourceName:publication.sourceName})
    expect(result.album).toBe(publication.albumCid)
    expect(result.sceneIds).toEqual(publication.sceneIds)
    expect(result.actionNum).toBe(publication.actionNum)
    expect(result.thumbnailBytes).toBeGreaterThan(0)
    expect(result.sceneCid).toBe(publication.sceneCids[0]!.replace(/^\/ipfs\//,''))
    expect(result.packetSha256).toBe(publication.packetSha256)
    expect(result.publicDenied).toBe(true)
    expect(result.peers).toBeGreaterThanOrEqual(2)
    expect(external).toEqual([])
  } finally {
    await server?.close()
    await network.close()
  }
})
