import { expect, test } from '@playwright/test'
import { fixtureModule } from './reader-fixture'

const catalog = fixtureModule
  .replace('loadSourceNames=async()=>[name]', 'loadSourceNames=async()=>["first","second","third","fourth","fifth"]')
  .replace('loadSource=async()=>({source,albums:[album]})', `loadSource=async address=>{
    const log=window.log??={calls:{},running:0,peak:0}
    log.calls[address]=(log.calls[address]??0)+1
    log.peak=Math.max(++log.running,log.peak)
    try {
      if(address==='first') await new Promise(resolve=>window.finishFirst=resolve)
      if(address==='second' && log.calls.second===1) throw new DOMException('read timed out','TimeoutError')
      if(address==='third' && log.calls.third===1) throw Error('Unavailable directory')
      return {source:{...source,sourceName:address},albums:[{...album,name:address,sourceName:address,identity:address,ipfsHash:address}]}
    } finally { --log.running }
  }`)

test('a delayed first directory cannot block the fifth, and recovery only reads the failed one', async ({page}) => {
  await page.route('**/src/browse-content.ts*', route=>route.fulfill({contentType:'text/javascript',body:catalog}))
  await page.addInitScript(()=>localStorage.setItem('otakuroom-language','en'))
  await page.setViewportSize({width:390,height:844})
  await page.goto('/search')
  const cards = page.locator('.album-grid .card-meta strong')
  const search = page.getByRole('searchbox',{name:'Search albums'})
  await expect(cards).toHaveText(['second','fourth','fifth'])
  await expect(page.locator('.loading-panel')).toBeVisible()
  await page.evaluate(()=>Reflect.get(window,'finishFirst')())
  await expect(cards).toHaveText(['first','second','fourth','fifth'])
  const retry = page.getByRole('button',{name:'Retry',exact:true})
  await expect(retry).toBeVisible()
  const first = await cards.first().elementHandle()
  await search.fill('i')
  await retry.click()
  await expect(cards).toHaveText(['first','third','fifth'])
  await expect(search).toHaveValue('i')
  expect(await first?.evaluate(node=>node.isConnected)).toBe(true)
  const log = await page.evaluate(()=>Reflect.get(window,'log'))
  expect(log.peak).toBeLessThanOrEqual(4)
  expect(log.calls).toEqual({first:1,second:2,third:2,fourth:1,fifth:1})
})

test('going offline during backoff retains the directory, then reconnects without purchasing', async ({page}) => {
  const fixture = fixtureModule.replace('loadAlbum=async()=>({source,album,scenes})', `loadAlbum=async()=>{
    if(!window.calls){
      window.calls=1
      setTimeout(()=>{
        Object.defineProperty(navigator,'onLine',{value:false,configurable:true})
        dispatchEvent(new Event('offline'))
      },20)
      throw new DOMException('offline','TimeoutError')
    }
    ++window.calls
    return {source,album,scenes}
  }`)
  await page.route('**/src/browse-content.ts*', route=>route.fulfill({contentType:'text/javascript',body:fixture}))
  await page.addInitScript(()=>localStorage.setItem('otakuroom-language','en'))
  await page.goto('/album/view/fixture/scene/one')
  await expect(page.getByText(/You’re offline/)).toBeVisible()
  await expect(page.getByRole('button',{name:'Retry',exact:true})).toBeDisabled()
  expect(await page.evaluate(()=>Reflect.get(window,'calls'))).toBe(1)
  await page.evaluate(()=>{
    Reflect.deleteProperty(navigator,'onLine')
    dispatchEvent(new Event('online'))
  })
  await expect(page.getByRole('button',{name:'Read using coins'})).toBeVisible()
  expect(await page.evaluate(()=>[Reflect.get(window,'calls'),localStorage.getItem('test-purchases')])).toEqual([2,null])
})

test('a long directory load offers readable feedback and keeps its shape', async ({page}) => {
  const fixture = fixtureModule.replace('loadSourceNames=async()=>[name]', 'loadSourceNames=async()=>{await new Promise(resolve=>window.resume=resolve);return [name]}')
  await page.route('**/src/browse-content.ts*', route=>route.fulfill({contentType:'text/javascript',body:fixture}))
  await page.addInitScript(()=>localStorage.setItem('otakuroom-language','en'))
  await page.setViewportSize({width:390,height:844})
  await page.clock.install()
  await page.goto('/search')
  const placeholder = page.locator('.loading-panel .placeholder')
  await expect(placeholder).toHaveCount(8)
  const position = await placeholder.first().boundingBox()
  await page.clock.fastForward(6500)
  await expect(page.getByText('Still loading.',{exact:false})).toBeVisible()
  expect(await placeholder.first().boundingBox()).toEqual(position)
  await page.evaluate(()=>Reflect.get(window,'resume')())
  await expect(page.locator('.album-grid .card-meta strong')).toHaveText('Test album')
  await expect(placeholder).toHaveCount(0)
})

test('returning to a long album restores the same card, focus and scroll position', async ({page}) => {
  const fixture = fixtureModule.replace('loadAlbum=async()=>({source,album,scenes})',
    `loadAlbum=async()=>({source,album,scenes:Array.from({length:80},(_,i)=>({
      ...scenes[0],identity:'s'+i,ipfsHash:'frame'+i,bookmark:'View '+i,
      thumbnailSize:{width:240,height:170+i%4*60}
    }))})`)
  await page.route('**/src/browse-content.ts*', route=>route.fulfill({contentType:'text/javascript',body:fixture}))
  await page.addInitScript(()=>localStorage.setItem('otakuroom-language','en'))
  await page.setViewportSize({width:390,height:844})
  await page.goto('/album/view/fixture')
  const card = page.locator('ul.scene-grid li').nth(50)
  const link = card.getByRole('link')
  await card.evaluate(node=>node.scrollIntoView({block:'center'}))
  const top = async()=>card.evaluate(node=>node.getBoundingClientRect().top)
  const before = await top()
  await link.evaluate(node=>(node as HTMLElement).focus({preventScroll:true}))
  await page.keyboard.press('Enter')
  await expect(page.locator('.reader-stage img')).toBeVisible()
  await page.getByRole('button',{name:'Back to album'}).click()
  await expect(link).toBeFocused()
  expect(Math.abs((await top())-before)).toBeLessThan(1)
  expect(await page.evaluate(()=>localStorage.getItem('test-purchases'))).toBe('1')
})
