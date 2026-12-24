import { expect, test, type Page } from '@playwright/test'

async function prepare(page:Page, url='/tests/media/fixtures/red.png') {
  await page.goto(url)
  await page.evaluate(async()=>{
    const account=await import('/src/account/browser.ts' as string) as typeof import('../../src/account/browser')
    const id='x'.repeat(32)
    account.installAccountAdapter({
      async peerIdentity(){return localStorage.getItem('test-peer')??'fixture-authenticated-peer'},
      async createTemporary(installationId) {
        const count=Number(localStorage.getItem('test-create-count') ?? 0)
        localStorage.setItem('test-create-count',String(count+1))
        localStorage.setItem('test-device',installationId)
        if(count===0 && localStorage.getItem('test-lose-first')==='yes') throw Error('Simulated first receipt lost')
        return {userId:'test-user',signInId:id,coin:5}
      },
      async signIn(installationId,signInId) {
        if (installationId!==localStorage.getItem('test-device')) throw Error('Wrong fixture device')
        return {userId:signInId===id?'test-user':'test-second-user',signInId,coin:9}
      },
      async reauthenticate(_installationId,signInId,userId) { return {userId,signInId,coin:9} },
      async disconnect() {},
      async userDetail(){return {coin:9}},
      async purchase(){throw Error('This browser test never makes a purchase')},
    })
  })
}
async function start(page:Page) {
  await page.evaluate(async()=>{
    const {accountSession}=await import('/src/account/browser.ts' as string) as typeof import('../../src/account/browser')
    await accountSession.start()
  })
}
async function state(page:Page) {
  return page.evaluate(async()=>{
    const {accountState}=await import('/src/account/browser.ts' as string) as typeof import('../../src/account/browser')
    return accountState.value
  })
}

test('actual browser tabs coordinate one initial wallet and invalidate the old account after switching',async({page,context})=>{
  await context.addInitScript(()=>{
    const post=BroadcastChannel.prototype.postMessage
    const sent:unknown[]=[]
    Object.defineProperty(window,'fixtureBroadcasts',{value:sent})
    BroadcastChannel.prototype.postMessage=function(value) { sent.push(value);return post.call(this,value) }
  })
  const second=await context.newPage()
  await Promise.all([prepare(page),prepare(second)])
  await Promise.all([start(page),start(second)])
  expect(await page.evaluate(()=>localStorage.getItem('test-create-count'))).toBe('1')
  expect(await state(page)).toMatchObject({status:'signed-in',userId:'test-user'})
  expect(await state(second)).toMatchObject({status:'signed-in',userId:'test-user'})
  await second.evaluate(async()=>{
    const {accountSession}=await import('/src/account/browser.ts' as string) as typeof import('../../src/account/browser')
    await accountSession.signIn('z'.repeat(32))
  })
  await expect.poll(()=>state(page)).toEqual({status:'signed-out'})
  expect(await state(second)).toEqual({status:'signed-in',userId:'test-second-user',coin:9})
  expect(await page.evaluate(()=>localStorage.getItem('test-create-count'))).toBe('1')
  expect(second.url()).not.toContain('z'.repeat(32))
  const persistence=await second.evaluate(async()=>{
    const {accountStorage}=await import('/src/account/storage.ts' as string) as typeof import('../../src/account/storage')
    const saved=JSON.parse((await accountStorage.getItem('otakuroom-account-v1'))!)
    return { correct: saved.account.signInId==='z'.repeat(32), absent:localStorage.getItem('otakuroom-account-v1')===null,
      noSecretInBroadcast:(window as unknown as Window&{fixtureBroadcasts:unknown[]}).fixtureBroadcasts.length>0 && (window as unknown as Window&{fixtureBroadcasts:unknown[]}).fixtureBroadcasts.every(value=>value==='changed') }
  })
  expect(persistence).toEqual({correct:true,absent:true,noSecretInBroadcast:true})
  // A new document restores the same private ID without opening a new wallet.
  await prepare(second); await start(second)
  expect(await state(second)).toEqual({status:'signed-in',userId:'test-second-user',coin:9})
  expect(await second.evaluate(()=>localStorage.getItem('test-create-count'))).toBe('1')
  await second.close()
})


test('blocked IndexedDB refuses account creation and existing accounts cannot purchase with unavailable storage',async({page,context})=>{
  const blocked=await context.newPage()
  await blocked.addInitScript(()=>Object.defineProperty(globalThis,'indexedDB',{value:undefined,configurable:true}))
  await prepare(blocked); await start(blocked)
  expect(await state(blocked)).toEqual({status:'error'})
  expect(await blocked.evaluate(()=>localStorage.getItem('test-create-count'))).toBeNull()
  await blocked.close()
  await prepare(page);await start(page)
  const result=await page.evaluate(async()=>{
    const {accountSession,accountState}=await import('/src/account/browser.ts' as string) as typeof import('../../src/account/browser')
    const authorize=accountSession.authorizer()
    Object.defineProperty(globalThis,'indexedDB',{value:undefined,configurable:true})
    try {await authorize({kind:'scene',sourceAddress:'fixture',sceneIdentity:'one',sceneIpfsHash:'cid',packet:'fake'})} catch {}
    return accountState.value
  })
  expect(result).toEqual({status:'error'})
})


test('a lost account receipt can recover only on the same persisted peer after a real reload',async({page,context})=>{
  await prepare(page)
  await page.evaluate(()=>localStorage.setItem('test-lose-first','yes'))
  await start(page)
  expect(await state(page)).toEqual({status:'creation-uncertain'})
  const record=await page.evaluate(async()=>{
    const {accountStorage}=await import('/src/account/storage.ts' as string) as typeof import('../../src/account/storage')
    return JSON.parse((await accountStorage.getItem('otakuroom-account-v1'))!)
  })
  expect(record).toMatchObject({phase:'creating',creationPeerId:'fixture-authenticated-peer'})
  const second=await context.newPage(); await prepare(second)
  await second.evaluate(()=>localStorage.setItem('test-peer','changed-peer'))
  await start(second)
  expect(await state(second)).toEqual({status:'creation-uncertain'})
  expect(await second.evaluate(()=>localStorage.getItem('test-create-count'))).toBe('1')
  await second.evaluate(()=>localStorage.removeItem('test-peer'))
  await prepare(second); await start(second)
  expect(await state(second)).toEqual({status:'signed-in',userId:'test-user',coin:5})
  expect(await second.evaluate(()=>localStorage.getItem('test-create-count'))).toBe('2')
  await prepare(second);await start(second)
  expect(await state(second)).toEqual({status:'signed-in',userId:'test-user',coin:9})
  expect(await second.evaluate(()=>localStorage.getItem('test-create-count'))).toBe('2')
  await second.close()
})


test('account recovery credential is revealed only on demand and forgotten when the user leaves',async({page,context})=>{
  await context.addInitScript(()=>{
    localStorage.setItem('otakuroom-language','en')
    Object.defineProperty(navigator,'clipboard',{value:{
      async writeText(value:string) {
        // Verify the synthetic credential without writing the host clipboard or logging it.
        document.documentElement.dataset.fixtureCopied=String(value==='x'.repeat(32))
      }
    }})
  })
  await page.setViewportSize({width:320,height:568})
  await prepare(page,'/'); await start(page)
  await page.getByRole('button',{name:/^Account ·/}).click()
  const popover=page.locator('.account-popover')
  const bounds=(await popover.boundingBox())!
  expect(bounds.x).toBeGreaterThanOrEqual(0)
  expect(bounds.x+bounds.width).toBeLessThanOrEqual(320)
  await expect(page.getByText('User ID: test-user')).toBeVisible()
  const value=page.locator('.recovery-value')
  const noSecret=()=>page.evaluate(()=>!document.body.textContent?.includes('x'.repeat(32)))
  await expect(value).toContainText('••••••••')
  expect(await noSecret()).toBe(true)
  await page.getByRole('button',{name:'Show login ID'}).click()
  await expect.poll(noSecret).toBe(false)
  await page.getByRole('button',{name:'Copy login ID'}).click()
  await expect(page.locator('html')).toHaveAttribute('data-fixture-copied','true')
  await expect(page.getByText('Copied.',{exact:true})).toBeVisible()
  expect(await page.evaluate(()=>!JSON.stringify({...localStorage,...sessionStorage}).includes('x'.repeat(32)) && !location.href.includes('x'.repeat(32)))).toBe(true)
  await page.getByRole('button',{name:/^Account ·/}).click()
  expect(await noSecret()).toBe(true)
  await page.getByRole('button',{name:/^Account ·/}).click()
  await expect(value).toContainText('••••••••')
  await page.getByRole('button',{name:'Show login ID'}).click()
  await expect.poll(noSecret).toBe(false)
  await page.evaluate(()=>{
    Object.defineProperty(document,'hidden',{value:true,configurable:true})
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await expect(value).toContainText('••••••••')
  await page.evaluate(()=>{Reflect.deleteProperty(document,'hidden')})
  expect(await noSecret()).toBe(true)
  await page.getByRole('button',{name:'Show login ID'}).click()
  await expect.poll(noSecret).toBe(false)
  await page.getByRole('button',{name:'Sign in with an existing ID'}).click()
  expect(await noSecret()).toBe(true)
  await page.getByRole('button',{name:'Cancel'}).click()
  await expect(value).toContainText('••••••••')
  await page.getByRole('button',{name:'Show login ID'}).click()
  await expect.poll(noSecret).toBe(false)
  await page.keyboard.press('Escape')
  await expect(popover).toHaveCount(0)
  expect(await noSecret()).toBe(true)
  await page.getByRole('button',{name:/^Account ·/}).click()
  await page.getByRole('button',{name:'Show login ID'}).click()
  await expect.poll(noSecret).toBe(false)
  const second=await context.newPage()
  await prepare(second); await start(second)
  await second.evaluate(async()=>{
    const {accountSession}=await import('/src/account/browser.ts' as string) as typeof import('../../src/account/browser')
    await accountSession.signOut()
  })
  await expect(page.getByText('Not signed in',{exact:true})).toBeVisible()
  expect(await noSecret()).toBe(true)
  await expect(value).toHaveCount(0)
  await second.close()
})
