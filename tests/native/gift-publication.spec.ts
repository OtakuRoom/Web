import { test, expect } from '@playwright/test'
import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { createServer, type ViteDevServer } from 'vite'
import { createFixtureNetwork } from '../network/fixture'
import { Root, parse } from 'protobufjs'
import { p2p as operation } from '../../src/content/schema/user.static.js'

type Fixture = {
  open(bootstrapAddress:string,operationName:string):Promise<void>
  refreshPolicy():Promise<void>
  evidence():{sourcePath?:string;peers?:number;official:readonly string[]}
  close():Promise<void>
}

test('signed isolated publications control the Gift panel and recommended subscriptions',async({page})=>{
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
    const bytes=sourceType.encode({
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
    await page.route('**/src/browse-content.ts*',route=>route.fulfill({
      contentType:'text/javascript',body:"export * from '/tests/native/gift-fixture-network.ts'",
    }))
    await page.addInitScript(()=>localStorage.setItem('otakuroom-language','en'))
    await page.goto(base+'tests/native/gift-browser.html')
    await page.waitForFunction(()=> 'giftFixture' in window)
    await page.evaluate(async({bootstrap,operationName})=>{
      await (window as unknown as {giftFixture:Fixture}).giftFixture.open(bootstrap,operationName)
    },{bootstrap:network.bootstrapAddress,operationName})
    const trigger=page.getByRole('button',{name:'Gifts'})
    await trigger.click()
    const dialog=page.getByRole('dialog',{name:'Gifts'})
    await expect(dialog.locator('.gift-ad')).toContainText('Local synthetic publisher')
    await expect(dialog.locator('.gift-ad')).toContainText('example.com')
    await expect(dialog).toContainText('Rewards are not available on the web. This ad is for display only.')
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
    await page.unroute('**/src/browse-content.ts*')
    await page.route(base+'src/browse-content.ts*',route=>new URL(route.request().url()).searchParams.has('app')
      ? route.continue()
      : route.fulfill({contentType:'text/javascript',body:`
        export * from '/src/browse-content.ts?app'
        export const initializeConfiguredAccount=async()=>{}
      `}))
    const loopback={isolated:true,bootstrapAddresses:[network.bootstrapAddress],isolatedOperationName:operationName}
    await page.route(base+'src/network/client.ts*',route=>new URL(route.request().url()).searchParams.has('local')
      ? route.continue()
      : route.fulfill({contentType:'text/javascript',body:`
        export * from '/src/network/client.ts?local'
        import {NetworkClient as Client} from '/src/network/client.ts?local'
        export class NetworkClient extends Client { constructor(){super(${JSON.stringify(loopback)})} }
      `}))
    await page.goto(base)
    const empty=page.locator('.home-view .empty-state')
    const explore=page.locator('.home-view a[href="/explore"]')
    const card=page.locator('.source-grid .gallery-link')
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
    const row=page.locator('.explore-list > li[data-source]')
    await expect(row).toHaveCount(1,{timeout:30_000})
    await expect(row).toHaveAttribute('data-source',network.sourceName)
    await expect(row).toContainText('Synthetic source',{timeout:30_000})
    const subscribe=row.locator('.source-subscription')
    await expect(subscribe).toHaveAttribute('aria-pressed','false')
    await subscribe.click()
    await expect(subscribe).toHaveAttribute('aria-pressed','true')
    await page.locator('.site-nav a[href="/"]').click()
    await expect(card).toHaveText(/Synthetic source/,{timeout:30_000})
    await expect(card).toHaveAttribute('href','/source/view/'+network.sourceName)
    await publishPolicy({...recommended,blockedViewAndAdd:[network.sourceName]})
    await page.evaluate(()=>window.dispatchEvent(new Event('online')))
    await expect(empty).toBeVisible({timeout:30_000})
    await expect(card).toHaveCount(0)
    await explore.click()
    await expect(page.locator('.explore-view .empty-state')).toBeVisible({timeout:30_000})
    await expect(row).toHaveCount(0)
    expect(external).toEqual([])
  } finally {
    await page.evaluate(()=>(window as unknown as {giftFixture?:Fixture}).giftFixture?.close()).catch(()=>{})
    await server?.close()
    await network.close()
  }
})
