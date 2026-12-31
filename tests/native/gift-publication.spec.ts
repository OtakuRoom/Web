import { test, expect } from '@playwright/test'
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises'
import { generateKeyPair, publicKeyToProtobuf } from '@libp2p/crypto/keys'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createServer, type ViteDevServer } from 'vite'
import { createFixtureNetwork } from '../network/fixture'
import { fixtureAnonymousKey } from '../media/personal-fixture'
import { Root, parse } from 'protobufjs'
import { p2p as operation } from '../../src/content/schema/user.static.js'

type Fixture = {
  open(bootstrapAddress:string,operationName:string):Promise<void>
  refreshPolicy():Promise<void>
  evidence():{sourcePath?:string;peers?:number;official:readonly string[]}
  close():Promise<void>
}

test('signed isolated publications control gifts, subscriptions and partial album recovery',async({page})=>{
  test.setTimeout(150_000)
  const network=await createFixtureNetwork()
  let server: ViteDevServer | undefined
  try {
    const sourceFile=join(network.root,'gift-source.pb')
    // Encode with the full canonical wire schema, not the narrower Web projection.
    // Reflection is deliberately restricted to this Node fixture publisher.
    const canonical=new Root()
    for(const name of ['common/base.proto','album/filter.proto','album/album.proto','p2p/common.proto','p2p/source.proto']){
      parse(await readFile(new URL(`../../src/content/schema/${name}`,import.meta.url),'utf8'),canonical)
    }
    canonical.resolveAll()
    const sourceType=canonical.lookupType('p2p.Source')
    // Two independently signed album manifests on the isolated publisher.
    const key=await generateKeyPair('Ed25519')
    const sign=(value:string)=>key.sign(new TextEncoder().encode(value))
    const cover=new URL('../media/fixtures/red.png',import.meta.url)
    const sceneCid=await network.addFile(fileURLToPath(cover))
    async function publishAlbum(identity:string,version=1) {
      const album=join(network.root,identity+'-'+version)
      await mkdir(album)
      await copyFile(cover,join(album,'crop_thumbnail'))
      await writeFile(join(album,'scene_meta_list'),canonical.lookupType('album.SceneMetaList').encode({
        scenes:[{identity,bookmark:identity,version,ipfsHash:sceneCid,type:3}],
      }).finish())
      const ipfsHash=await network.addDirectory(album)
      const file=album+'.pb'
      await writeFile(file,canonical.lookupType('album.AlbumMetaList').encode({albums:[{
        identity,name:version===1?identity:identity+' revised',version,sceneNum:1,ipfsHash,publicKey:publicKeyToProtobuf(key.publicKey),
        signature:await sign(identity),ipfsHashSignature:await sign(ipfsHash+'@'+version),
      }]}).finish())
      return {sourceAddress:network.sourceName,metaIpfsHash:await network.addFile(file),albumNum:1,sceneNum:1}
    }
    const manifests=[await publishAlbum('River'),await publishAlbum('Garden')]
    const bytes=sourceType.encode({
      manifests,
      name:'Synthetic source',publisherName:'Local synthetic publisher',
      giftAdvertisement:{enabled:true,advertisements:[
        {url:'https://example.com/opaque?campaign=synthetic',weight:1,note:'Private editor text',
          displayMedia:{ipfsHash:'unpublished-ad-media'}},
        {url:'https://example.org',weight:10,r18:true},
      ]},
    }).finish()
    expect(sourceType.toObject(sourceType.decode(bytes))).toMatchObject({
      giftAdvertisement:{advertisements:[{
        url:'https://example.com/opaque?campaign=synthetic',note:'Private editor text',
        displayMedia:{ipfsHash:'unpublished-ad-media'}
      },{url:'https://example.org',r18:true}]},
    })
    await writeFile(sourceFile,bytes)
    const sourceCid=await network.addFile(sourceFile)
    expect(await network.publishName(sourceCid)).toBe(network.sourceName)
    const operationName=await network.generateKey('gift-operation')
    const operationFile=join(network.root,'gift-operation.pb')
    async function publishPolicy(source:operation.ISourceConfig) {
      await writeFile(operationFile,operation.Operation.encode({source}).finish())
      await network.publishName(await network.addFile(operationFile),'gift-operation')
    }
    const official=[network.sourceName]
    await publishPolicy({official})

    server=await createServer({cacheDir:join(network.root,'vite-cache'),
      define:{'import.meta.env.VITE_NATIVE_CODEC_PRODUCTION':'"true"'},
      optimizeDeps:{entries:['tests/native/gift-browser.html','index.html']},
      server:{host:'127.0.0.1',port:0,strictPort:false,hmr:false}})
    await server.listen()
    const base=server.resolvedUrls!.local[0]!
    const external:string[]=[]
    await page.route('**/*',route=>{
      if(route.request().url().startsWith(base))return route.continue()
      external.push(route.request().url())
      return route.abort('blockedbyclient')
    })
    // Configure the isolated fixture only. The supplied Source response comes from
    // real signature-checked IPNS and content-addressed reads, not route.fulfill data.
    await page.route('**/src/app/runtime.ts*',route=>route.fulfill({
      contentType:'text/javascript',body:"export * from '/tests/native/gift-fixture-network.ts'",
    }))
    await page.addInitScript(()=>localStorage.setItem('otakuroom-language','en'))
    await page.goto(base+'tests/native/gift-browser.html')
    await page.waitForFunction(()=> 'giftFixture' in window)
    await page.evaluate(async({bootstrap,operationName})=>{
      await (window as unknown as {giftFixture:Fixture}).giftFixture.open(bootstrap,operationName)
    },{bootstrap:network.bootstrapAddress,operationName})
    const trigger=page.getByRole('button',{name:'View ad'})
    await trigger.click()
    const dialog=page.getByRole('dialog',{name:'Gift'})
    await expect(dialog.locator('.gift-ad')).toContainText('Local synthetic publisher')
    await expect(dialog.locator('.gift-ad')).toContainText('example.com')
    await expect(dialog).toContainText('This ad is for display only. Viewing it won’t earn you a gift.')
    await expect(dialog).not.toContainText(/opaque|campaign=|Private editor text|example.org|unpublished-ad-media/)
    await expect(dialog.locator('a,img,video,audio,iframe')).toHaveCount(0)
    const verified=await page.evaluate(()=>(window as unknown as {giftFixture:Fixture}).giftFixture.evidence())
    expect(verified.sourcePath).toBe('/ipfs/'+sourceCid)
    expect(verified.peers).toBeGreaterThanOrEqual(2)
    expect(verified.official).toEqual([network.sourceName])

    // A new, genuinely signed policy removes this same source from the Gift inventory.
    await publishPolicy({official,blockedViewAndAdd:official})
    await page.evaluate(()=>(window as unknown as {giftFixture:Fixture}).giftFixture.refreshPolicy())
    await expect(dialog).not.toBeVisible()
    await trigger.click()
    await expect(dialog).toBeVisible()
    await expect(dialog.locator('.gift-ad')).toHaveCount(0)
    expect((await page.evaluate(()=>(window as unknown as {giftFixture:Fixture}).giftFixture.evidence())).official).toEqual([])
    await page.evaluate(()=>(window as unknown as {giftFixture:Fixture}).giftFixture.close())

    // Use the normal Web entry point. Only replace account startup and network
    // construction; the app resolves the signed policy and IPNS summary itself.
    const blocked=await network.generateKey('region-blocked')
    const recommended={
      great:[blocked,network.sourceName,network.sourceName],
      regionAccessPolicies:[{countryCode:'Unknown',blockedAdd:[blocked]}],
    }
    await publishPolicy(recommended)
    await page.unroute('**/src/app/runtime.ts*')
    await page.route(base+'src/app/runtime.ts*',route=>new URL(route.request().url()).searchParams.has('app')
      ? route.continue()
      : route.fulfill({contentType:'text/javascript',body:`
        export * from '/src/app/runtime.ts?app'
        import {configurePersonalAccount} from '/src/account/browser.ts'
        export const initializeConfiguredAccount=async()=>{configurePersonalAccount(false)}
      `}))
    const loopback={isolated:true,bootstrapAddresses:[network.bootstrapAddress],isolatedOperationName:operationName}
    await page.route(base+'src/network/client.ts*',route=>new URL(route.request().url()).searchParams.has('local')
      ? route.continue()
      : route.fulfill({contentType:'text/javascript',body:`
        export * from '/src/network/client.ts?local'
        import {NetworkClient as Client} from '/src/network/client.ts?local'
        const counts=window.manifestReads=[0,0]
        window.coverReads=0
        const coverPhase=()=>location.pathname==='/explore'?'preview':location.pathname.startsWith('/source/view/')?'directory':'other'
        const coverCounters=()=>({started:0,resolved:0,resolvedAborted:0,rejectedAborted:0,rejectedOther:0,clears:0})
        const coverTrace=window.coverTrace={preview:coverCounters(),directory:coverCounters(),other:coverCounters()}
        window.offlineReads=0
        window.operationReads=0
        window.sourceReads=0
        export class NetworkClient extends Client {
          constructor(){super(${JSON.stringify(loopback)})}
          clearMediaCache() {
            coverTrace[coverPhase()].clears++
            return super.clearMediaCache()
          }
          async readOperation(...args) {
            if (!navigator.onLine) { window.offlineReads++; throw Error('Operation offline') }
            window.operationReads++
            return super.readOperation(...args)
          }
          async resolveName(...args) {
            if (!navigator.onLine) { window.offlineReads++; throw Error('Source offline') }
            window.sourceReads++
            return super.resolveName(...args)
          }
          async readFile(path,options){
            if (!navigator.onLine) { window.offlineReads++; throw Error('Publication offline') }
            if(path.endsWith('/crop_thumbnail')) {
              window.coverReads++
              const trace=coverTrace[coverPhase()]
              trace.started++
              const work=super.readFile(path,options)
              void work.then(()=>options?.signal?.aborted?trace.resolvedAborted++:trace.resolved++,
                ()=>options?.signal?.aborted?trace.rejectedAborted++:trace.rejectedOther++)
              return work
            }
            const page=${JSON.stringify(manifests.map(m=>m.metaIpfsHash))}.indexOf(path)
            // The App shows a bounded preview when choosing a publisher.
            // Delay only the second manifest in the full catalog journey.
            if(location.pathname==='/explore')return super.readFile(path,options)
            if(page>=0)counts[page]++
            if(page===1 && counts[page]===1)await new Promise(resolve=>window.releaseManifest=resolve)
            if(page===1 && counts[page]<=2)throw new DOMException('Delayed manifest','TimeoutError')
            return super.readFile(path,options)
          }
        }
      `}))
    await page.goto(base)
    const empty=page.locator('.subscriptions .empty-state')
    const explore=page.locator('.subscriptions a[href="/explore"]')
    const card=page.locator('.source-grid .source-name')
    await expect(empty).toBeVisible({timeout:30_000})
    await expect(card).toHaveCount(0)
    // Moving a source between lists changes home membership without changing
    // the allowed set. Refresh in place, with no reload or manual subscription.
    await publishPolicy({official})
    await page.evaluate(()=>window.dispatchEvent(new Event('online')))
    await expect(card).toHaveText(/Synthetic source/,{timeout:10_000})
    await publishPolicy(recommended)
    await page.evaluate(()=>window.dispatchEvent(new Event('online')))
    await expect(card).toHaveCount(0,{timeout:10_000})
    await explore.click()
    const row=page.locator('.source-list > li')
    await expect(row).toHaveCount(1,{timeout:30_000})
    await expect(row.locator('.details')).toHaveAttribute('data-place',network.sourceName)
    await expect(row).toContainText('Synthetic source',{timeout:30_000})
    await expect(row.locator('.subscribed')).toHaveCount(0)
    await row.locator('.details').click()
    const subscribe=page.locator('.source-preview .subscription')
    await expect(page.locator('.source-preview .album-tile')).toHaveCount(2)
    await expect(subscribe).toHaveAttribute('aria-pressed','false')
    await subscribe.click()
    await expect(subscribe).toHaveAttribute('aria-pressed','true')
    await expect(row.locator('.subscribed')).toBeVisible()
    await page.locator('.site-nav a[href="/"]').click()
    await expect(card).toHaveText(/Synthetic source/,{timeout:30_000})
    await expect(card).toHaveAttribute('href','/source/view/'+network.sourceName)
    await card.click()
    const titles=page.locator('.album-grid .card-meta strong')
    const reads=()=>page.evaluate(()=>Reflect.get(window,'manifestReads'))
    await expect(titles).toHaveText(['River'],{timeout:15_000})
    // The first verified page must be usable before the next page recovers.
    await expect(page.locator('.search-view')).toHaveAttribute('aria-busy','true')
    await page.waitForFunction(() => typeof Reflect.get(window, 'releaseManifest') === 'function')
    await page.evaluate(() => Reflect.get(window, 'releaseManifest')())
    await expect(page.locator('.catalog-warning button')).toBeVisible()
    expect(await reads()).toEqual([1,2])
    await page.locator('.catalog-warning button').click()
    await page.locator('.catalog-new-results button').click()
    await expect(titles).toHaveText(['River','Garden'])
    expect(await reads()).toEqual([1,3])
    const covers = page.locator('.album-grid .card-artwork[aria-busy="false"] img')
    await expect(covers).toHaveCount(2)
    try {
      expect(await page.evaluate(()=>Reflect.get(window,'coverReads'))).toBe(2)
    } catch (error) {
      let clearDiagnosticTimeout = () => {}
      try {
        const trace = await Promise.race([page.evaluate(()=>Reflect.get(window,'coverTrace')),
          new Promise<undefined>(resolve=>{
            const timeout=setTimeout(()=>resolve(undefined),1000)
            clearDiagnosticTimeout=()=>clearTimeout(timeout)
          })])
        console.info('Synthetic cover read diagnostics:', JSON.stringify(trace ?? { unavailable: true }))
      } catch { /* Preserve the original count assertion. */ }
      finally { clearDiagnosticTimeout() }
      throw error
    }
    await titles.first().click()
    await expect(page.locator('.scene-grid .gallery-link')).toHaveCount(1)
    expect(await reads()).toEqual([2,3])
    // The publisher replaces an album with a different signed CID. Updating a
    // favorite is an explicit local action, independent of paid scene access.
    const saved=()=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)??'[]'),fixtureAnonymousKey('otakuroom-favorites'))
    await page.getByRole('button',{name:'Add to watchlist'}).click()
    await expect(page.locator('.bookmark')).toHaveAttribute('aria-pressed','true')
    const [first]=await saved()
    expect(first.album).toEqual({identity:'River',version:1,signer:key.publicKey.toCID().toString()})
    // The last visible public catalog remains available in this tab only.
    const operations = () => page.evaluate(() => Reflect.get(window,'operationReads'))
    const before = await operations()
    await page.context().setOffline(true)
    await page.goBack()
    await expect(titles).toHaveText(['River','Garden'],{timeout:4000})
    await expect(covers).toHaveCount(2)
    expect(await page.evaluate(()=>Reflect.get(window,'offlineReads'))).toBe(0)
    expect(await page.evaluate(()=>Reflect.get(window,'coverReads'))).toBe(2)
    const revision=await publishAlbum('River',2)
    await writeFile(sourceFile,sourceType.encode({name:'Synthetic source',manifests:[revision,manifests[1]]}).finish())
    await network.publishName(await network.addFile(sourceFile))
    await page.context().setOffline(false)
    await expect(titles).toHaveText(['River revised','Garden'],{timeout:15_000})
    expect(await operations()).toBe(before+1)

    // Discover the signed successor from the saved list without having to
    // find its new address first. Cancelling leaves the original link alone.
    await page.locator('.site-nav a[href="/"]').click()
    await page.locator('.workshop-tabs a[href="/favorites"]').click()
    await page.locator('.language select').selectOption('cn')
    await page.getByRole('button',{name:'检查新版'}).click()
    await page.locator('.saved-list').getByRole('button',{name:/有新版/}).click({timeout:15_000})
    const replacement = page.getByRole('dialog')
    await expect(replacement).toContainText('River revised')
    await replacement.getByRole('button',{name:'取消'}).click()
    expect(await saved()).toEqual([first])
    await page.locator('.language select').selectOption('en')
    await page.goBack()
    await expect(page).toHaveURL(base)
    await expect(card).toHaveCount(1)
    // Reselecting Workshop retired the old branch. Enter the source from home
    // instead of asking root Back to revive a discarded catalog visit.
    await card.click()
    await expect(page).toHaveURL(new URL('/source/view/'+network.sourceName,base).href)
    await expect(titles).toHaveText(['River revised','Garden'],{timeout:15_000})
    await titles.first().click()
    const update=page.getByRole('button',{name:'Update watchlist'})
    await expect(update).toBeVisible()
    expect(await saved()).toEqual([first])
    await update.click()
    await expect(replacement).toContainText('River revised')
    await replacement.getByRole('button',{name:'Update watchlist'}).click()
    await expect(page.locator('.bookmark')).toHaveAttribute('aria-pressed','true')
    const item={...first,title:'River revised',album:{...first.album,version:2}}
    const currentPath = new URL(page.url()).pathname+'?source='+network.sourceName
    expect(await saved()).toEqual([{...item,path:currentPath}])
    expect(item.path).not.toContain(new URL(page.url()).pathname)
    await page.locator('.site-nav a[href="/"]').click()
    await expect(card).toHaveCount(1)
    await publishPolicy({...recommended,blockedViewAndAdd:[network.sourceName]})
    await page.evaluate(()=>window.dispatchEvent(new Event('online')))
    await expect(empty).toBeVisible({timeout:30_000})
    await expect(card).toHaveCount(0)
    await explore.click()
    await expect(page.locator('.explore .empty-state')).toBeVisible({timeout:30_000})
    await expect(row).toHaveCount(0)

    // A shared custom source is not a subscription. Recheck the signed policy
    // on consent even if the published catalog itself is still empty.
    await page.evaluate(key=>localStorage.removeItem(key),fixtureAnonymousKey('otakuroom-custom-sources-v1'))
    const destination = new URL(currentPath,base)
    destination.pathname += '/scene/River'
    const add = page.getByRole('button',{name:'Add source and open'})
    const subscription = () => page.evaluate(key=>localStorage.getItem(key),fixtureAnonymousKey('otakuroom-custom-sources-v1'))
    const resolutions = () => page.evaluate(()=>Reflect.get(window,'sourceReads'))
    await publishPolicy({blockedAdd:[blocked]})
    await page.goto(destination.href)
    await expect(add).toBeVisible({timeout:15_000})
    expect(await subscription()).toBeNull()
    expect(await resolutions()).toBe(0)
    await publishPolicy({blockedAdd:[network.sourceName]})
    await add.click()
    await expect(page.getByText('This source is not currently allowed.')).toBeVisible({timeout:15_000})
    await expect(add).toHaveCount(0)
    expect(await subscription()).toBeNull()
    expect(await resolutions()).toBe(0)

    await publishPolicy({blockedAdd:[blocked]})
    await page.evaluate(()=>window.dispatchEvent(new Event('online')))
    await add.click({timeout:15_000})
    await expect(page.locator('.reader-title h1')).toHaveText('River',{timeout:15_000})
    await expect(page).toHaveURL(destination.href)
    expect(JSON.parse((await subscription())!)).toEqual([network.sourceName])
    expect(await resolutions()).toBe(1)
    await expect(page.locator('.reader-access')).toBeVisible()
    await expect(page.getByTestId('confirm-scene')).toHaveCount(0)
    await expect(page.locator('.reader-action')).toHaveCount(0)
    expect(external).toEqual([])
  } finally {
    await page.evaluate(()=>(window as unknown as {giftFixture?:Fixture}).giftFixture?.close()).catch(()=>{})
    await server?.close()
    await network.close()
  }
})
