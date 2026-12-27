import { expect, test } from '@playwright/test'
import { fixtureModule } from './reader-fixture'

// The production reader retries each catalog operation independently.
// These fixture sources represent one manifest each.
const catalog = "import {retryRead} from '/src/network/read-retry.ts'\n" + fixtureModule
  .replace('loadSourceNames=async()=>[name]', 'loadSourceNames=async()=>["first","second","third","fourth","fifth"]')
  .replace('loadSource=async()=>({source,albums:[album]})', `loadSource=(address,signal)=>retryRead(async()=>{
    const log=window.log??={calls:{},running:0,peak:0}
    log.calls[address]=(log.calls[address]??0)+1
    log.peak=Math.max(++log.running,log.peak)
    try {
      if(address==='first') await new Promise(resolve=>window.finishFirst=resolve)
      if(address==='second' && log.calls.second===1) throw new DOMException('read timed out','TimeoutError')
      if(address==='third' && log.calls.third===1) throw Error('Unavailable directory')
      return {source:{...source,sourceName:address},albums:[{...album,name:address,sourceName:address,identity:address,ipfsHash:address}]}
    } finally { --log.running }
  },signal)`)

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
  await expect(page.getByRole('button',{name:'Update list'})).toBeVisible()
  await expect(cards).toHaveText(['first','fifth'])
  await page.getByRole('button',{name:'Update list'}).click()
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
    const notice=page.getByRole('button',{name:'Update list'})
    await expect(notice).toBeVisible()
    if(cdp)await cdp.send('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]})
    expect(await page.evaluate(()=>localStorage.getItem('test-purchases'))).toBeNull()
    if(interaction==='focus'){
      for(const [language,label] of [['cn','更新列表'],['tw','更新清單'],['ja','一覧を更新'],['en','Update list']]){
        await page.locator('.language select').selectOption(language)
        await expect(page.getByRole('button',{name:label})).toBeVisible()
        expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
        expect(await page.getByRole('button',{name:label}).evaluate(el=>{
          const r=el.getBoundingClientRect()
          return r.width>=44 && r.height>=44 && r.left>=0 && r.right<=innerWidth && r.top>=0 && r.bottom<=innerHeight &&
            el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))
        })).toBe(true)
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
  await expect(page.getByRole('button',{name:'Update list'})).toHaveCount(0)
  await expect(query).toHaveValue('Quartz zzzzzzzzzzzzzzz')
  await expect(query).toBeFocused()
  expect(await page.evaluate(()=>localStorage.getItem('test-purchases'))).toBeNull()
})

test('late nonmatching sources describe loading and failure without promising search matches', async ({page}) => {
  const fixture=fixtureModule
    .replace('previewSourceNames=()=>[name],loadSourceNames=async()=>[name]','previewSourceNames=()=>["fast","late","tail"],loadSourceNames=async()=>["fast","late","tail"]')
    .replace('loadSourceSummary=async()=>source',`loadSourceSummary=async(address)=>{if(address==='tail')throw Error('Synthetic unavailable directory');return {...source,sourceName:address,name:address}}`)
    .replace('loadSource=async()=>({source,albums:[album]})',`loadSource=async(address)=>{
      if(address==='late')await new Promise(resolve=>window.releaseLate=resolve)
      if(address==='tail'){await new Promise(resolve=>window.releaseTail=resolve);throw Error('Synthetic unavailable directory')}
      return {source:{...source,sourceName:address},albums:[{...album,identity:address,ipfsHash:address,sourceName:address,name:address==='fast'?'Keep':'ZZZZ'}]}
    }`)
  await page.route('**/src/browse-content.ts*',route=>route.fulfill({contentType:'text/javascript',body:fixture}))
  await page.addInitScript(()=>localStorage.setItem('otakuroom-language','en'))
  await page.setViewportSize({width:320,height:740})
  await page.goto('/search')
  const cards=page.locator('.album-grid .gallery-card'), query=page.getByRole('searchbox',{name:'Search albums'})
  await expect(cards.locator('strong')).toHaveText('Keep')
  await page.waitForFunction(()=>!!Reflect.get(window,'releaseLate') && !!Reflect.get(window,'releaseTail'))
  await query.fill('Keep')
  await expect(cards.locator('strong')).toHaveText('Keep')
  const layout=()=>cards.first().evaluate(el=>{
    const {x,y,width,height}=el.getBoundingClientRect()
    return {x,y,width,height,scroll:scrollY}
  })
  const before=await layout()
  await page.evaluate(()=>Reflect.get(window,'releaseLate')())
  const notice=page.locator('.catalog-new-results'), update=notice.getByRole('button',{name:'Update list'})
  await expect(notice).toContainText('More sources have loaded.')
  await expect(notice).toContainText('Other sources are still loading.')
  await expect(cards.locator('strong')).toHaveText('Keep')
  await expect(query).toBeFocused()
  expect(await layout()).toEqual(before)
  await page.evaluate(()=>Reflect.get(window,'releaseTail')())
  await expect(notice).toContainText('Some sources could not be loaded.')
  await expect(notice).not.toContainText('Other sources are still loading.')
  expect(await update.evaluate(el=>{const r=el.getBoundingClientRect();return r.width>=44 && r.height>=44})).toBe(true)
  expect(await layout()).toEqual(before)
  await update.focus()
  await update.press('Enter')
  await expect(notice).toHaveCount(0)
  await expect(page.locator('.search-view')).toBeFocused()
  await expect(query).toHaveValue('Keep')
  await expect(cards.locator('strong')).toHaveText('Keep')
  const retry=page.getByRole('button',{name:'Retry',exact:true})
  await expect(retry).toBeVisible()
  expect(await retry.evaluate(el=>{const r=el.getBoundingClientRect();return r.width>=44 && r.height>=44})).toBe(true)
  await page.goto('/')
  const sourceSearch=page.locator('.home-view .section-heading .list-filter')
  const homeRetry=page.locator('.home-view .section-heading').getByRole('button',{name:'Retry',exact:true})
  await expect(homeRetry).toBeVisible()
  for(const [width,height] of [[320,740],[390,844],[844,390]]){
    await page.setViewportSize({width,height})
    for(const control of [sourceSearch,homeRetry]){
      expect(await control.evaluate(el=>{const r=el.getBoundingClientRect();return r.width>=44 && r.height>=44 &&
        r.left>=0 && r.right<=innerWidth && el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))})).toBe(true)
    }
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
  }
  expect(await page.evaluate(()=>localStorage.getItem('test-purchases'))).toBeNull()
})

test('going offline during backoff retains the directory, then reconnects without purchasing', async ({page}) => {
  const fixture = "import {retryRead} from '/src/network/read-retry.ts'\n" +
    fixtureModule.replace('loadAlbum=async()=>({source,album,scenes})', `loadAlbum=(cid,hint,signal)=>retryRead(async()=>{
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
  },signal)`)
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
  await expect(card).toBeFocused()
  expect(Math.abs((await top())-before)).toBeLessThan(1)
  await page.keyboard.press('Enter')
  await expect(card).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(link).toBeFocused()
  expect(await page.evaluate(()=>localStorage.getItem('test-purchases'))).toBe('1')
})

test('large search results find unmounted albums and resume a deep card before a slow source',async({page})=>{
  const body=fixtureModule.replace('loadSourceNames=async()=>[name]', 'loadSourceNames=async()=>["slow",name]')
    .replace('loadAlbumCover=image','loadAlbumCover=async()=>undefined')
    .replace('loadSource=async()=>({source,albums:[album]})',`loadSource=async address=>{
      if(address==='slow')await new Promise(resolve=>window.unblock=resolve)
      return {source:{...source,sourceName:address},albums:Array.from({length:address==='slow'?1:340},(_,i)=>({
        ...album,ipfsHash:address+i,sourceName:address,name:i===306?'漫步星河':'精选集 '+i
      }))}
    }`)
  await page.route('**/src/browse-content.ts*',route=>route.fulfill({contentType:'text/javascript',body}))
  await page.addInitScript(()=>localStorage.setItem('otakuroom-language','cn'))
  await page.setViewportSize({width:390,height:844})
  await page.goto('/')
  await page.locator('.site-nav a[href="/search"]').click()
  const cards=page.locator('.album-grid .gallery-link')
  const count=page.locator('.search-view h1 .section-count')
  const search=page.getByRole('searchbox',{name:'搜索相册'})
  const link=cards.filter({hasText:'漫步星河'})
  await expect(count).toHaveText('340')
  expect(await cards.count()).toBeLessThan(100)
  await expect(link).toHaveCount(0)
  await search.fill('漫步星河')
  await expect(count).toHaveText('1')
  await expect(link).toBeVisible()
  await search.fill('无匹配记录')
  await expect(count).toHaveText('0')
  await search.clear()
  await expect(count).toHaveText('340')
  const firstBatch=await cards.count()
  expect(firstBatch).toBeLessThan(100)
  // An anchor at the end of the initial batch still needs rows below it.
  await page.evaluate(()=>scrollTo(0,document.documentElement.scrollHeight))
  await expect(cards.nth(firstBatch)).toBeAttached()
  const edge=cards.nth(firstBatch-1)
  const edgeTop=()=>edge.evaluate(el=>el.closest('li')!.getBoundingClientRect().top)
  await page.evaluate(y=>scrollBy(0,y-110),await edgeTop())
  const original=await edgeTop()
  await edge.click()
  await expect(page.locator('.scene-grid a').first()).toBeVisible()
  await page.goBack()
  await expect(edge).toBeFocused()
  expect(Math.abs(await edgeTop()-original)).toBeLessThanOrEqual(2)
  while (!await link.count()) {
    const shown=await cards.count()
    await page.evaluate(()=>scrollTo(0,document.documentElement.scrollHeight))
    await expect.poll(()=>cards.count()).toBeGreaterThan(shown)
  }
  await link.evaluate(el=>el.scrollIntoView({block:'center'}))
  const top=()=>link.evaluate(el=>el.closest('li')!.getBoundingClientRect().top)
  const before=await top()
  await link.click()
  await expect(page.locator('.scene-grid a').first()).toBeVisible()
  await page.goBack()
  await expect(link).toBeFocused()
  expect(Math.abs(await top()-before)).toBeLessThanOrEqual(2)
  await page.evaluate(()=>Reflect.get(window,'unblock')())
  await expect(page.locator('.catalog-new-results')).toBeVisible()
  await expect(link).toBeFocused()
  expect(Math.abs(await top()-before)).toBeLessThanOrEqual(2)
  expect(await page.evaluate(()=>localStorage.getItem('test-purchases'))).toBeNull()
})

test('return to the selected search result before the slow source finishes',async({page})=>{
  const body=fixtureModule.replace('loadSourceNames=async()=>[name]', 'loadSourceNames=async()=>["slow",name]')
    .replace('loadSource=async()=>({source,albums:[album]})',`loadSource=async address=>{
      if(address==='slow')await new Promise(resolve=>window.unblock=resolve)
      return {source:{...source,sourceName:address},albums:Array.from({length:20},(_,i)=>({...album,ipfsHash:address+i,name:address==='slow'?'Late '+i:'Album '+i,sourceName:address}))}
    }`)
  await page.route('**/src/browse-content.ts*',route=>route.fulfill({contentType:'text/javascript',body}))
  await page.addInitScript(()=>localStorage.setItem('otakuroom-language','en'))
  await page.setViewportSize({width:390,height:844})
  await page.goto('/search')
  const link=page.getByRole('link',{name:/^Album 12 /})
  await link.scrollIntoViewIfNeeded()
  const top=()=>link.evaluate(node=>node.closest('.gallery-card')!.getBoundingClientRect().top)
  const y=await top()
  await link.click()
  await expect(page.locator('.scene-grid')).toBeVisible()
  await page.goBack()
  await expect(link).toBeFocused({timeout:2500})
  // The second visit can use a known cover ratio. Anchor its card, then
  // verify that neither card nor title moves after the late result arrives.
  const title=await link.boundingBox()
  await page.evaluate(()=>Reflect.get(window,'unblock')())
  await expect(page.locator('.catalog-new-results')).toBeVisible()
  expect(Math.abs((await top())-y)).toBeLessThanOrEqual(2)
  expect(await link.boundingBox()).toEqual(title)
})

test('leaving a filtered video for another kind returns to the matching card', async ({page})=>{
  const body = fixtureModule
    .replace("identity:'one',bookmark:'Scene one',ipfsHash:'scene-one',version:1,kind:0","identity:'one',bookmark:'Video A',ipfsHash:'scene-one',version:1,kind:2")
    .replace("==='two')throw Error('fake response lost')","==='never')throw Error('fake response lost')")
  await page.route('**/src/browse-content.ts*',route=>route.fulfill({contentType:'text/javascript',body}))
  await page.addInitScript(()=>localStorage.setItem('otakuroom-language','en'))
  await page.goto('/album/view/fixture')
  await page.locator('.chip').filter({hasText:'Video'}).click()
  const card=page.locator('.scene-grid a')
  await expect(card).toHaveCount(1)
  await card.click()
  await expect(page.locator('.reader-stage img')).toBeVisible()
  await page.locator('.scene-reader').press('PageDown')
  await expect(page).toHaveURL(/scene\/two/)
  await page.getByRole('button',{name:'Back to album'}).click()
  await expect(card).toHaveCount(1)
  await expect(page.locator('.scene-grid li')).toBeFocused({timeout:2500})
  await page.keyboard.press('Tab')
  await expect(card).toBeFocused()
})

test('opening an account preserves a partially scrolled album',async({page})=>{
  const body=fixtureModule.replace('loadAlbum=async()=>({source,album,scenes})',
    `loadAlbum=async()=>({source,album,scenes:Array.from({length:40},(_,i)=>({
      ...scenes[0],identity:'s'+i,ipfsHash:'frame'+i,bookmark:'Panel '+i,thumbnailSize:{width:200,height:280}
    }))})`)
  await page.route('**/src/browse-content.ts*',route=>route.fulfill({contentType:'text/javascript',body}))
  await page.addInitScript(()=>localStorage.setItem('otakuroom-language','en'))
  await page.setViewportSize({width:390,height:844})
  await page.goto('/album/view/fixture')
  const card=page.locator('.scene-grid li').nth(4)
  await card.scrollIntoViewIfNeeded()
  await card.evaluate(el=>scrollBy(0,el.getBoundingClientRect().top+90))
  const y=(await card.boundingBox())!.y
  await page.locator('.account-panel > button').click()
  await page.locator('.account-popover a[href^="/account"]').first().click()
  await page.locator('.account-page .back').click()
  await expect.poll(async()=>Math.abs((await card.boundingBox())!.y-y)).toBeLessThanOrEqual(2)
})

for (const url of ['/search','/source/view/fixture']) test('retrying a partial source keeps the selected list stable on '+url, async ({page})=>{
  const body=fixtureModule.replace('loadSource=async()=>({source,albums:[album]})', `loadSource=async(address,signal,previous)=>{
    if (!window.initialView) return window.initialView={source,albums:[album],partial:true}
    if (previous!==window.initialView) throw Error('Dropped the partial view')
    await new Promise(resolve=>window.finishManifest=resolve)
    return {source,albums:[{...album,identity:'new',ipfsHash:'new',name:'Earlier album'},album],partial:false}
  }`)
  await page.route('**/src/browse-content.ts*', route=>route.fulfill({contentType:'text/javascript',body}))
  await page.addInitScript(()=>localStorage.setItem('otakuroom-language','en'))
  await page.setViewportSize({width:390,height:844})
  await page.goto(url)
  const titles=page.locator('.album-grid .card-meta strong')
  await expect(titles).toHaveText(['Test album'])
  await expect(page.getByText('Some albums could not be loaded.')).toBeVisible({timeout:2000})
  const link=page.locator('.album-grid a').first()
  const before=await link.boundingBox()
  await page.getByRole('button',{name:'Retry',exact:true}).click()
  await page.waitForFunction(()=>Reflect.has(window,'finishManifest'))
  await expect(titles).toHaveText(['Test album'])
  await link.focus()
  const stable=await link.boundingBox()
  expect(stable?.height).toBe(before?.height)
  await page.evaluate(()=>Reflect.get(window,'finishManifest')())
  const update=page.getByRole('button',{name:'Update list'})
  await expect(update).toBeVisible()
  await expect(link).toBeFocused()
  expect(await link.boundingBox()).toEqual(stable)
  await expect(titles).toHaveText(['Test album'])
  await update.click()
  await expect(titles).toHaveText(['Earlier album','Test album'])
  await expect(page.locator('.catalog-warning')).toHaveCount(0)
  expect(await page.evaluate(()=>localStorage.getItem('test-purchases'))).toBeNull()
})

for (const change of ['account','policy','catalog']) {
  test('offline search preserves position and drops the previous list on '+change+' change',async({page,context})=>{
    const body = "import {shallowRef} from '/node_modules/.vite/deps/vue.js'\n" + fixtureModule
      .replace('currentPolicy={__v_isRef:true,value:undefined}', 'currentPolicy=shallowRef({})')
      .replace('sourceCatalogRevision={value:0,__v_isRef:true}', 'sourceCatalogRevision=shallowRef(0)')
      .replace('loadSource=async()=>({source,albums:[album]})',`loadSource=async()=>{
        window.visits=(window.visits||0)+1
        return {source,albums:Array.from({length:30},(_,i)=>({...album,ipfsHash:'v'+i,name:'Volume '+i}))}
      }`)
      .replace('loadAlbumCover=image','loadAlbumCover=async()=>undefined')
    await page.route('**/src/browse-content.ts*',route=>route.fulfill({contentType:'text/javascript',body}))
    await page.addInitScript(()=>localStorage.setItem('otakuroom-language','en'))
    await page.setViewportSize({width:390,height:844})
    await page.goto('/search')
    const query=page.getByRole('searchbox',{name:'Search albums'})
    await query.fill('Volume')
    const link=page.getByRole('link',{name:/^Volume 20 /})
    const y=()=>link.evaluate(el=>el.closest('li')!.getBoundingClientRect().top)
    await link.evaluate(el=>el.scrollIntoView({block:'center'}))
    const before=await y()
    await link.click()
    await expect(page.locator('.scene-grid')).toBeVisible()
    // Chromium may update navigator before dispatching its window event.
    if (change === 'policy') {
      await page.evaluate(()=>Object.defineProperty(navigator,'onLine',{value:false, configurable:true}))
    } else await context.setOffline(true)
    await page.waitForFunction(()=>!navigator.onLine)
    await page.goBack()
    await expect(page.locator('.offline-list')).toBeVisible()
    await expect(query).toHaveValue('Volume')
    await expect(link).toBeFocused()
    expect(Math.abs((await y())-before)).toBeLessThanOrEqual(2)
    await page.evaluate(async change=>{
      const path=change==='account'?'/src/account/browser.ts':'/src/browse-content.ts'
      const state=await import(path)
      if(change==='account') state.accountRevision.value++
      else if(change==='catalog') state.sourceCatalogRevision.value++
      else state.currentPolicy.value=undefined
    },change)
    await expect(page.locator('.album-grid')).toHaveCount(0)
    expect(await page.evaluate(()=>[Reflect.get(window,'visits'),localStorage.getItem('test-purchases')])).toEqual([1,null])
  })
}
