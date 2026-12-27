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
  await expect(page.getByRole('button',{name:'Show new results'})).toBeVisible()
  await expect(cards).toHaveText(['first','fifth'])
  await page.getByRole('button',{name:'Show new results'}).click()
  await expect(cards).toHaveText(['first','third','fifth'])
  await expect(search).toHaveValue('i')
  expect(await first?.evaluate(node=>node.isConnected)).toBe(true)
  const log = await page.evaluate(()=>Reflect.get(window,'log'))
  expect(log.peak).toBeLessThanOrEqual(4)
  expect(log.calls).toEqual({first:1,second:2,third:2,fourth:1,fifth:1})
})

for(const interaction of ['scroll','focus','touch','search','sort','early-focus','early-touch'] as const) test('late sources wait for acceptance without moving browsed cards: '+interaction,async({browser})=>{
  const context=await browser.newContext({hasTouch:interaction==='touch'||interaction==='early-touch',viewport:{width:390,height:844}})
  try {
    const page=await context.newPage()
    const fixture=fixtureModule
      .replace('previewSourceNames=()=>[name],loadSourceNames=async()=>[name]','previewSourceNames=()=>["slow","fast"],loadSourceNames=async()=>["slow","fast"]')
      .replace('loadAlbumCover=image','loadAlbumCover=async()=>{const c=new OffscreenCanvas(80,100);c.getContext("2d").fillRect(0,0,80,100);return c.convertToBlob()}')
      .replace('loadSource=async()=>({source,albums:[album]})', `loadSource=async(address)=>{
        if(address==='slow'){await new Promise(resolve=>window.releaseLate=resolve);window.lateReady=true}
        if(address==='fast' && ${interaction.startsWith('early')})await new Promise(resolve=>window.releaseFast=resolve)
        const names=address==='fast'?Array.from({length:18},(_,i)=>'Fast '+i):['First','First','Second']
        return {source:{...source,sourceName:address,name:address},albums:names.map((label,i)=>({...album,identity:address+label,ipfsHash:address+label,sourceName:address,name:label,publishedTimestamp:(address==='slow'?200:100)+i}))}
      }`)
    await page.route('**/src/browse-content.ts*',route=>route.fulfill({contentType:'text/javascript',body:fixture}))
    await page.addInitScript(()=>localStorage.setItem('otakuroom-language','en'))
    await page.goto('/search')
    const cards=page.locator('.album-grid .gallery-link')
    const search=page.getByRole('searchbox',{name:'Search albums'}),sort=page.getByRole('combobox',{name:'Sort by'})
    let cdp:Awaited<ReturnType<typeof context.newCDPSession>>|undefined
    async function touch(target:typeof cards) {
      const box=(await target.boundingBox())!
      cdp=await context.newCDPSession(page)
      await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:box.x+box.width/2,y:box.y+box.height/2}]})
    }
    if(interaction.startsWith('early')){
      await page.waitForFunction(()=>!!Reflect.get(window,'releaseFast'))
      await expect(cards).toHaveCount(0)
      if(interaction==='early-focus')await search.focus()
      else await touch(search)
      await page.evaluate(()=>Reflect.get(window,'releaseFast')())
    }
    await expect(cards).toHaveCount(18)
    await page.waitForFunction(()=>!!Reflect.get(window,'releaseLate'))
    if(interaction==='scroll'){
      await page.evaluate(()=>new Promise<void>(resolve=>{addEventListener('scroll',()=>resolve(),{once:true});scrollTo(0,680)}))
    }else if(interaction==='focus') await cards.nth(5).focus()
    else if(interaction==='search')await search.focus()
    else if(interaction==='sort')await sort.focus()
    else if(interaction==='touch')await touch(cards.first())
    const layout=()=>page.evaluate(async()=>{
      await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
      return {scroll:scrollY,focus:document.activeElement?.getAttribute('href'),cards:Array.from(document.querySelectorAll<HTMLAnchorElement>('.album-grid .gallery-link'),a=>{
        const r=a.closest('li')!.getBoundingClientRect();return [a.getAttribute('href'),r.x,r.y,r.width,r.height]
      })}
    })
    const before=await layout()
    await page.evaluate(()=>Reflect.get(window,'releaseLate')())
    await page.waitForFunction(()=>Reflect.get(window,'lateReady'))
    expect(await layout()).toEqual(before)
    const notice=page.getByRole('button',{name:'Show new results'})
    await expect(notice).toBeVisible()
    if(cdp)await cdp.send('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]})
    expect(await page.evaluate(()=>localStorage.getItem('test-purchases'))).toBeNull()
    if(interaction==='focus'){
      for(const [language,label] of [['cn','查看新结果'],['tw','查看新結果'],['ja','新しい結果を表示'],['en','Show new results']]){
        await page.locator('.language select').selectOption(language)
        await expect(page.getByRole('button',{name:label})).toBeVisible()
        expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
      }
    }
    if(interaction==='search' || interaction==='early-focus'){
      await expect(search).toBeFocused()
      await search.fill('First')
      await expect(cards.locator('strong').first()).toHaveText('First')
      await expect(notice).toHaveCount(0)
      await search.fill('')
    }else if(interaction==='sort'){
      await expect(sort).toBeFocused()
      await sort.selectOption('published')
    }else await notice.click()
    await expect(cards).toHaveCount(20)
    await expect(cards.locator('strong').first()).toHaveText(interaction==='sort'?'Second':'First')
    await expect(cards.locator('strong').nth(1)).toHaveText(interaction==='sort'?'First':'Second')
    await expect(cards.locator('strong').nth(2)).toHaveText(interaction==='sort'?'Fast 17':'Fast 0')
    await expect(notice).toHaveCount(0)
    expect(await page.evaluate(()=>localStorage.getItem('test-purchases'))).toBeNull()
  }finally{await context.close()}
})

test('a late matching source fills an empty active search without requiring acceptance',async({page})=>{
  const fixture=fixtureModule
    .replace('previewSourceNames=()=>[name],loadSourceNames=async()=>[name]','previewSourceNames=()=>["fast","slow"],loadSourceNames=async()=>["fast","slow"]')
    .replace('loadSource=async()=>({source,albums:[album]})',`loadSource=async(address)=>{
      if(address==='slow')await new Promise(resolve=>window.releaseMatching=resolve)
      const title=address==='slow'?'Quartz zzzzzzzzzzzzzzz':'Alpha'
      return {source:{...source,sourceName:address},albums:[{...album,identity:address,ipfsHash:address,name:title,sourceName:address}]}
    }`)
  await page.route('**/src/browse-content.ts*',route=>route.fulfill({contentType:'text/javascript',body:fixture}))
  await page.addInitScript(()=>localStorage.setItem('otakuroom-language','en'))
  await page.goto('/search')
  const cards=page.locator('.album-grid .gallery-card'), query=page.getByRole('searchbox',{name:'Search albums'})
  await expect(cards.locator('strong')).toHaveText('Alpha')
  await query.fill('Quartz zzzzzzzzzzzzzzz')
  await expect(cards).toHaveCount(0)
  await page.waitForFunction(()=>!!Reflect.get(window,'releaseMatching'))
  await page.evaluate(()=>Reflect.get(window,'releaseMatching')())
  await expect(cards.locator('strong')).toHaveText('Quartz zzzzzzzzzzzzzzz')
  await expect(page.getByRole('button',{name:'Show new results'})).toHaveCount(0)
  await expect(query).toHaveValue('Quartz zzzzzzzzzzzzzzz')
  await expect(query).toBeFocused()
  expect(await page.evaluate(()=>localStorage.getItem('test-purchases'))).toBeNull()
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
