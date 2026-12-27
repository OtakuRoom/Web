import { expect, test, type Locator, type Page } from '@playwright/test'
import { prepareCatalog } from './app-catalog'

if (process.env.MEDIA_TEST_CHROMIUM_EXECUTABLE) {
  test.use({ launchOptions: { executablePath: process.env.MEDIA_TEST_CHROMIUM_EXECUTABLE } })
}

test.beforeEach(async ({ context, baseURL }) => {
  const origin = new URL(baseURL!).origin
  await context.route('**/*', route =>
    new URL(route.request().url()).origin === origin ? route.continue() : route.abort())
})

// Simulate a paste without reading or modifying the host clipboard.
async function pasteBlocked(input: Locator, value: string) {
  return input.evaluate((el, text) => {
    const clipboardData = new DataTransfer()
    clipboardData.setData('text/plain', text)
    const event = new ClipboardEvent('paste', { clipboardData, cancelable: true, bubbles: true })
    // Firefox supplies an empty DataTransfer for a synthetic paste.
    if (event.clipboardData?.getData('text/plain') !== text) {
      Object.defineProperty(event, 'clipboardData', { value: clipboardData })
    }
    return !el.dispatchEvent(event)
  }, value)
}

async function prepare(page:Page, url='/tests/media/fixtures/red.png',withInvitations=false) {
  await page.goto(url)
  await page.evaluate(async(withInvitations)=>{
    const account=await import('/src/account/browser.ts' as string) as typeof import('../../src/account/browser')
    const id='x'.repeat(32)
    const reward=()=>{
      const bound=localStorage.getItem('test-invite-bound')==='yes'
      return {coin:bound?Number(localStorage.getItem('test-invite-wallet')??17):9,invitation:{code:'io2r'+'a'.repeat(26),invitedCount:0,bound}}
    }
    account.installAccountAdapter({
      async peerIdentity(){return localStorage.getItem('test-peer')??'fixture-authenticated-peer'},
      async createTemporary(installationId) {
        const count=Number(localStorage.getItem('test-create-count') ?? 0)
        localStorage.setItem('test-create-count',String(count+1))
        localStorage.setItem('test-device',installationId)
        if(count===0 && localStorage.getItem('test-lose-first')==='yes') throw Error('Simulated first receipt lost')
        return {userId:'test-user',signInId:id,coin:5,...(withInvitations?{invitation:reward().invitation}:{})}
      },
      async signIn(installationId,signInId) {
        if (localStorage.getItem('test-sign-in-offline')) throw Error('Sign-in unavailable')
        if (installationId!==localStorage.getItem('test-device')) throw Error('Wrong fixture device')
        return {userId:signInId===id?'test-user':'test-second-user',signInId,coin:9,...(withInvitations?reward():{})}
      },
      async reauthenticate(_installationId,signInId,userId) { return {userId,signInId,coin:9} },
      async disconnect() {},
      async userDetail(){
        if(localStorage.getItem('test-balance-offline')) throw Error('Wallet unavailable')
        return withInvitations?reward():{coin:9}
      },
      ...(withInvitations?{async exchangeInvitation(code:string,_signal?:AbortSignal,beforeSend?:()=>void){
        if(code!=='io2r'+'b'.repeat(26)) throw Error('unexpected fixture code')
        window.dispatchEvent(new Event('fixture-before-invite'))
        beforeSend?.()
        const n=Number(localStorage.getItem('test-invite-count')??0)+1
        localStorage.setItem('test-invite-count',String(n))
        window.dispatchEvent(new Event('fixture-after-invite'))
        if(n===1 && localStorage.getItem('test-invite-direct')!=='yes') {
          if(localStorage.getItem('test-invite-lost-committed')==='yes') localStorage.setItem('test-invite-bound','yes')
          throw Error('Lost fixture reply.')
        }
        localStorage.setItem('test-invite-bound','yes')
        return reward()
      }}:{}),
      async purchase(){throw Error('This browser test never makes a purchase')},
    })
  },withInvitations)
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
    try {await authorize({kind:'scene',sourceAddress:'fixture',sceneIdentity:'one',sceneIpfsHash:'cid',edition:'first',packet:'fake'})} catch {}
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


async function openAccountPage(page:Page, path:'security'|'invitations') {
  // The shell mounts before the first lazy route has entered browser history.
  await expect(page.locator('main .subscriptions')).toBeVisible()
  await page.locator('header .account-enter').click()
  await expect(page).toHaveURL(/\/account$/)
  await expect(page.getByRole('main')).toBeFocused()
  await expect(page.locator('dialog[open], .recovery-value, .invitation-panel, .gift-action')).toHaveCount(0)
  await expect(page.locator('.account-links a')).toHaveCount(4)
  const target='/account/'+path
  await page.locator('.account-links a[href="'+target+'"]').click()
  await expect(page.getByRole('main')).toBeFocused()
  await expect(page).toHaveURL(target)
}

test('a failed balance read announces a retry without suggesting a purchase',async({page})=>{
  await page.addInitScript(()=>localStorage.setItem('otakuroom-language','en'))
  await prepare(page,'/account'); await start(page)
  await page.evaluate(()=>localStorage.setItem('test-balance-offline','yes'))
  const refresh=page.getByRole('button',{name:'Refresh balance'})
  await refresh.click()
  await expect(page.getByRole('status')).toHaveText('Couldn’t refresh the balance. Please try again.')
  await expect(page.getByText('Balance unavailable')).toBeVisible()
  await expect(page.locator('main')).not.toContainText(/purchase|0 coins/)
  await page.evaluate(()=>localStorage.removeItem('test-balance-offline'))
  await refresh.click()
  await expect(page.locator('.account-wallet strong')).toHaveText('9 coins')
  await expect(page.getByRole('status')).toHaveCount(0)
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
  await openAccountPage(page,'security')
  const security=page.locator('.account-security')
  const bounds=(await security.boundingBox())!
  expect(bounds.x).toBeGreaterThanOrEqual(0)
  expect(bounds.x+bounds.width).toBeLessThanOrEqual(320)
  await expect(security.getByText('My User ID')).toBeVisible()
  await expect(security.getByText('test-user',{exact:true})).toBeVisible()
  const value=page.locator('.recovery-value')
  const noSecret=()=>page.evaluate(()=>!document.body.textContent?.includes('x'.repeat(32)))
  await expect(value).toContainText('••••••••')
  expect(await noSecret()).toBe(true)
  await page.getByRole('button',{name:'Show sign-in token'}).click()
  await expect.poll(noSecret).toBe(false)
  await expect(page.getByRole('button',{name:'Hide sign-in token'})).toBeFocused()
  await page.getByRole('button',{name:'Copy sign-in token'}).click()
  await expect(page.locator('html')).toHaveAttribute('data-fixture-copied','true')
  await expect(page.getByText('Copied to clipboard',{exact:true})).toBeVisible()
  expect(await page.evaluate(()=>!JSON.stringify({...localStorage,...sessionStorage}).includes('x'.repeat(32)) && !location.href.includes('x'.repeat(32)))).toBe(true)
  await page.getByRole('button',{name:'Back',exact:true}).click()
  await expect(security).toHaveCount(0)
  expect(await noSecret()).toBe(true)
  await page.goForward()
  await expect(value).toContainText('••••••••')
  await page.getByRole('button',{name:'Show sign-in token'}).click()
  await expect.poll(noSecret).toBe(false)
  await page.evaluate(()=>{
    Object.defineProperty(document,'hidden',{value:true,configurable:true})
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await expect(value).toContainText('••••••••')
  await page.evaluate(()=>{Reflect.deleteProperty(document,'hidden')})
  expect(await noSecret()).toBe(true)
  await page.getByRole('button',{name:'Show sign-in token'}).click()
  await expect.poll(noSecret).toBe(false)
  await page.getByRole('button',{name:'Switch User'}).click()
  expect(await noSecret()).toBe(true)
  await page.getByRole('button',{name:'Cancel'}).click()
  await expect(value).toContainText('••••••••')
  await page.getByRole('button',{name:'Show sign-in token'}).click()
  await expect.poll(noSecret).toBe(false)
  await page.keyboard.press('Escape')
  await expect(value).toContainText('••••••••')
  expect(await noSecret()).toBe(true)
  await page.getByRole('button',{name:'Show sign-in token'}).click()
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


test('account pages follow rotation, preserve album context and clear private tokens on Back', async ({ page }) => {
  await page.setViewportSize({width:320,height:568})
  const catalog = await prepareCatalog(page,{locale:'en'})
  await page.goto(catalog.album)
  await expect(page.locator('.scene-grid li')).toHaveCount(36)
  const trigger = page.getByRole('button',{name:'Account',exact:true})
  await expect(trigger).toHaveAccessibleDescription('128 Coins')
  await trigger.focus()
  await page.evaluate(async()=>{
    const {accountState}=await import('/src/account/browser.ts' as string) as typeof import('../../src/account/browser')
    if(accountState.value.status==='signed-in') accountState.value={...accountState.value,coin:1234567890123.75}
    window.scrollTo(0,110)
  })
  await expect(trigger).toHaveAccessibleDescription('1234567890123.75 Coins')
  await expect(trigger).toContainText('1234567890123.75')
  const position=()=>page.evaluate(()=>[window.scrollY,document.documentElement.scrollHeight,document.querySelector('main')!.getBoundingClientRect().top])
  const before=await position()
  expect(before[0]).toBe(110)
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL('/account?source='+catalog.sourceName)
  await expect(page.getByRole('main')).toBeFocused()
  const account=page.locator('.account-card')
  await expect(account.locator('.account-wallet strong')).toHaveText('1234567890123.75 coins')
  await expect(page.locator('dialog[open], .recovery-value, input, form')).toHaveCount(0)
  for(const [width,height] of [[320,568],[844,390],[768,1024],[1440,900],[320,568]]) {
    await page.setViewportSize({width,height})
    await expect.poll(()=>account.evaluate(el=>{
      const rect=el.getBoundingClientRect()
      return rect.left>=0 && rect.right<=innerWidth && el.scrollWidth<=el.clientWidth &&
        document.documentElement.scrollWidth<=innerWidth
    })).toBe(true)
    const link=account.getByRole('link',{name:'Account and Security'})
    await expect(link).toHaveAttribute('href','/account/security?source='+catalog.sourceName)
    expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(44)
  }
  const security=account.getByRole('link',{name:'Account and Security'})
  await security.press('Enter')
  await expect(page).toHaveURL('/account/security?source='+catalog.sourceName)
  await page.getByRole('button',{name:'Show sign-in token'}).click()
  await expect(page.locator('.recovery-value')).toHaveText('x'.repeat(32))
  await page.goBack()
  await expect(security).toBeFocused()
  expect(await page.evaluate(()=>document.body.textContent?.includes('x'.repeat(32)))).toBe(false)
  await page.getByRole('button',{name:'Back',exact:true}).click()
  await expect(page).toHaveURL(catalog.album)
  await expect.poll(position).toEqual(before)
  await expect(trigger).toBeFocused()
  expect(await page.evaluate(()=>localStorage.getItem('test-purchases'))).toBeNull()
  expect(catalog.outside).toEqual([])
})

test('switching requires the entire private ID and signing out offers a safe way back',async({page})=>{
  await page.addInitScript(()=>localStorage.setItem('otakuroom-language','en'))
  await page.setViewportSize({width:320,height:568})
  await prepare(page,'/');await start(page)
  await openAccountPage(page,'security')
  const panel=page.locator('.account-card')
  const button=(name:string)=>panel.getByRole('button',{name,exact:true})
  const login=panel.locator('#private-sign-in-id'),credential='Z3'.repeat(16)
  await button('Switch User').click()
  await expect(login).toBeFocused()
  await expect(login).toHaveAttribute('type','password')
  await expect(login).toHaveAccessibleDescription(/32 letters.*digits/)
  for(const invalid of [credential+'A',credential.slice(1),credential.slice(1)+'_',credential+' ']) {
    await login.fill(invalid)
    await expect(login).toHaveValue(invalid)
    await expect(login).toHaveAttribute('aria-invalid','true')
    await expect(button('Sign In')).toBeDisabled()
    await login.press('Enter')
    await expect(page).toHaveURL(/\/account\/security$/)
    expect(page.url()).not.toContain(encodeURIComponent(invalid))
    expect(await state(page)).toMatchObject({status:'signed-in',userId:'test-user'})
  }
  await login.fill(credential)
  expect(await pasteBlocked(login,credential+'\n')).toBe(true)
  await expect(login).toHaveValue('')
  await expect(login).toHaveAttribute('aria-invalid','true')
  await expect(button('Sign In')).toBeDisabled()
  await login.fill(credential)
  await button('Cancel').click()
  await expect(button('Switch User')).toBeFocused()
  await button('Switch User').click()
  await expect(login).toHaveValue('')
  await login.fill(credential)
  await login.press('Enter')
  await expect.poll(()=>state(page)).toMatchObject({status:'signed-in',userId:'test-second-user'})
  await expect(login).toHaveCount(0)
  expect(await page.evaluate(id=>[location.href,JSON.stringify({...localStorage,...sessionStorage}),document.body.textContent].every(v=>!v?.includes(id)),credential)).toBe(true)
  // Click the icon end of the row. Its center can overlap the preceding
  // Switch User click and correctly trigger the accidental double-tap guard.
  await button('Sign out').click({ position: { x: 24, y: 24 } })
  const dialog=page.getByRole('dialog',{name:'Sign out'})
  const cancel=dialog.getByRole('button',{name:'Cancel'})
  await expect(cancel).toBeFocused()
  await expect(cancel).toHaveAccessibleDescription(/saved it/)
  await cancel.press('Enter')
  await expect(button('Sign out')).toBeFocused()
  expect(await state(page)).toMatchObject({status:'signed-in',userId:'test-second-user'})
  await button('Sign out').click()
  await page.getByRole('dialog').getByRole('button',{name:'Sign out now'}).click()
  await expect(panel.getByText('Not signed in',{exact:true})).toBeVisible()
  await prepare(page,'/');await start(page)
  expect(await state(page)).toEqual({status:'signed-out'})
  expect(await page.evaluate(()=>localStorage.getItem('test-create-count'))).toBe('1')
})

test('initialization failure permits setup retry without requesting an ID',async({page})=>{
  await page.addInitScript(()=>localStorage.setItem('otakuroom-language','en'))
  await page.goto('/account/security')
  await expect(page.getByRole('button',{name:'Retry',exact:true})).toBeVisible()
  await expect(page.getByRole('button',{name:/Switch User|Sign in with token/})).toHaveCount(0)
  await expect(page.locator('input[type=password]')).toHaveCount(0)
  expect(await page.evaluate(()=>localStorage.getItem('test-create-count'))).toBeNull()
})

test('a failed switch never retries a different login and keeps the old account optional',async({page})=>{
  await page.addInitScript(()=>localStorage.setItem('otakuroom-language','en'))
  await page.setViewportSize({width:320,height:568})
  await prepare(page,'/account/security'); await start(page)
  const panel=page.locator('.account-card'),input=panel.locator('#private-sign-in-id')
  const button=(name:string)=>panel.getByRole('button',{name,exact:true})
  const credential='Y'.repeat(32)
  async function fail() {
    await page.evaluate(()=>localStorage.setItem('test-sign-in-offline','yes'))
    await button((await state(page)).status==='signed-out'?'Sign in with token':'Switch User').click()
    await input.fill(credential); await input.press('Enter')
    await expect(panel.getByRole('status')).toHaveText(/Sign-in failed.*again/)
    await expect(input).toHaveValue('')
    await expect(input).toBeFocused()
    await expect(button('Retry')).toHaveCount(0)
    expect(await state(page)).toMatchObject({status:'sign-in-failed'})
    await page.evaluate(()=>localStorage.removeItem('test-sign-in-offline'))
  }
  await fail()
  await expect(panel.getByText(/Reloading.*previous account/)).toBeVisible()
  await button('Return to previous account').press('Enter')
  await expect.poll(()=>state(page)).toMatchObject({status:'signed-in',userId:'test-user'})
  await fail()
  await prepare(page,'/account/security'); await start(page)
  expect(await state(page)).toMatchObject({status:'signed-in',userId:'test-user'})
  await button('Sign out').click(); await page.getByRole('dialog').getByRole('button',{name:'Sign out now'}).click()
  await expect(panel.getByText('Not signed in',{exact:true})).toBeVisible()
  await fail()
  await expect(button('Return to previous account')).toHaveCount(0)
  await input.fill(credential); await input.press('Enter')
  await expect.poll(()=>state(page)).toMatchObject({status:'signed-in',userId:'test-second-user'})
  expect(await page.evaluate(()=>localStorage.getItem('test-create-count'))).toBe('1')
})

// Simulate the output of the verified operation observer, never a live server.
async function setRewardRules(page:Page, seconds:number|'pending'=3600,changeAt?:'before'|'after') {
  await page.evaluate(async ({duration,changeAt})=>{
    const {observeInvitationRules}=await import('/src/account/browser.ts' as string) as typeof import('../../src/account/browser')
    const {p2p}=await import('/src/content/schema/user.static.js' as string) as typeof import('../../src/content/schema/user.static.js')
    const apply=(inviteeCoin:number)=>observeInvitationRules(duration==='pending'?'pending':p2p.Operation.encode({
      userServer:{inviterCoin:7,inviteeCoin,inviterFeedbackDuration:duration}
    }).finish())
    apply(8)
    if(changeAt) window.addEventListener('fixture-'+changeAt+'-invite',()=>apply(2),{once:true})
  },{duration:seconds,changeAt})
}

test('missing invitation info has one message and no reward claims in every language',async({page})=>{
  await page.setViewportSize({width:320,height:568})
  await prepare(page,'/account/invitations');await start(page)
  const panel=page.locator('.invitation-panel')
  for (const [language,message] of [
    ['cn','邀请码暂不可用，请稍后再试。'],['tw','邀請碼暫時無法使用，請稍後再試。'],
    ['ja','現在、招待コードは利用できません。しばらくしてからもう一度お試しください。'],
    ['en','Invitation codes are unavailable. Please try again later.'],
  ]) {
    await page.locator('.language select').selectOption(language)
    await expect(panel.getByRole('status')).toHaveText(message)
    await expect(panel.locator('p')).toHaveCount(1)
    await expect(panel.locator('details, input')).toHaveCount(0)
    await expect(panel.getByRole('button')).toHaveCount(1)
    expect(await panel.evaluate(e=>e.scrollWidth<=e.clientWidth)).toBe(true)
  }
  await setRewardRules(page)
  await expect(panel.locator('details')).toHaveCount(0)
})

async function confirmExchange(page: Page, code: string, attempts = 0) {
  const dialog = page.getByRole('dialog')
  await expect(dialog.locator('code')).toHaveText(code)
  await expect(dialog.getByText('test-user',{exact:true})).toBeVisible()
  const cancel = dialog.locator('button[autofocus]')
  await expect(cancel).toBeFocused()
  const confirm = dialog.locator('[data-intent="confirm-invitation"]')
  await expect(confirm).toHaveAccessibleDescription(/only once|只能兑换一次|只能兌換一次|1回だけ/)
  expect(await page.evaluate(()=>Number(localStorage.getItem('test-invite-count')))).toBe(attempts)
  expect(page.url()).not.toContain(code)
  await page.keyboard.press('Tab')
  await expect(confirm).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(dialog).toHaveCount(0)
}

test('invitation field rejects self and overlong codes and clears accidental sign-in tokens',async({page})=>{
  await page.addInitScript(()=>{
    localStorage.setItem('otakuroom-language','en')
    localStorage.setItem('test-invite-direct','yes')
  })
  await prepare(page,'/',true);await start(page)
  await openAccountPage(page,'invitations')
  const panel=page.getByRole('region',{name:'Invitation Code'}),input=panel.getByRole('textbox')
  const submit=panel.getByRole('button',{name:'Exchange Invitation Code Rewards'}),valid='io2r'+'b'.repeat(26)
  await input.fill(valid+'b')
  await expect(input).toHaveValue(valid+'b')
  await expect(submit).toBeDisabled()
  await input.press('Enter')
  await input.fill('io2r'+'a'.repeat(26))
  await expect(input).toHaveAccessibleDescription(/another person/)
  await expect(submit).toBeDisabled()
  expect(await pasteBlocked(input,'x'.repeat(32))).toBe(true)
  await expect(input).toHaveAccessibleDescription(/sign-in token.*cleared/)
  await expect(input).toHaveValue('')
  expect(await pasteBlocked(input,valid+'\n')).toBe(true)
  await expect(submit).toBeDisabled()
  await input.fill('x'.repeat(32))
  await expect(input).toHaveValue('')
  await expect(input).toHaveAccessibleDescription(/sign-in token.*cleared/)
  await expect(input).toHaveAttribute('aria-invalid','true')
  await expect(submit).toBeDisabled()
  expect(await page.evaluate(()=>localStorage.getItem('test-invite-count'))).toBeNull()
  await input.fill(valid)
  await expect(input).toHaveAttribute('aria-invalid','false')
  await input.press('Enter')
  const dialog=page.getByRole('dialog')
  await expect(dialog.getByRole('button',{name:'Cancel'})).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(dialog).toHaveCount(0)
  await expect(input).toHaveValue(valid)
  expect(await page.evaluate(()=>localStorage.getItem('test-invite-count'))).toBeNull()
  await submit.click()
  await confirmExchange(page,valid)
  await expect(panel.getByRole('status').locator('p')).toHaveText(['Redeemed successfully','Wallet · 17 coins'])
  expect(await page.evaluate(()=>localStorage.getItem('test-invite-count'))).toBe('1')
})

test('pasting an official invite fills only the code and still requires review', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('otakuroom-language', 'en'))
  await prepare(page, '/account/invitations', true)
  await start(page)
  await setRewardRules(page)
  const input = page.getByRole('textbox')
  const submit = page.locator('[data-intent="review-invitation"]')
  const code = 'io2r' + 'b'.repeat(26)
  // Canonical synthetic IPNS name. It must never become a subscription or part of the draft.
  const source = 'k2k4r8l1kcrswyjmh3p1u1wn01uhz4yvd7h9d3c1qeabov6izmly3801'
  const home = 'https://www.otakuroom.net'
  const link = home + '/download_last?dl=portable&invitation=' + code + '&source=' + source
  let external = 0
  const origin = new URL(page.url()).origin
  page.on('request', request => { if (new URL(request.url()).origin !== origin) external++ })
  await input.fill('unfinished')
  expect(await pasteBlocked(input, link)).toBe(true)
  await expect(input).toHaveValue(code)
  expect(await pasteBlocked(input, home + '?invitation=' + code)).toBe(true)
  await expect(input).toHaveValue(code)
  await expect(submit).toBeEnabled()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  expect(await page.evaluate(() => localStorage.getItem('test-invite-count'))).toBeNull()
  await input.press('Enter')
  const dialog = page.getByRole('dialog')
  await expect(dialog.locator('code')).toHaveText(code)
  await expect(dialog).toContainText('8 coins')
  await setRewardRules(page, 'pending')
  await expect(dialog).toHaveCount(0)
  await expect(input).toHaveValue(code)
  await input.press('Enter')
  await dialog.getByRole('button', { name: 'Cancel' }).click()
  await expect(input).toHaveValue(code)
  for (const bad of [
    link + '&invitation=' + code, link.replace('www.', 'go.'),
    home + '/?invitation=' + code + '&source=' + 'x'.repeat(32),
  ]) {
    expect(await pasteBlocked(input, bad)).toBe(true)
    await expect(input).toHaveValue('')
    await expect(submit).toBeDisabled()
  }
  const album = 'bafkreib6hy7d4pr6hy7d4pr6hy7d4pr6hy7d4pr6hy7d4pr6hy7d4pr6hy'
  for (const path of ['album/view/' + album, 'source/view/' + source]) {
    const regular = 'https://go.otakuroom.net/' + path + '?_invitation=' + code
    expect(await pasteBlocked(input, regular)).toBe(true)
    await expect(input).toHaveValue('')
    await expect(input).toHaveAccessibleDescription(/complete invitation link/)
    await expect(submit).toBeDisabled()
    expect(await pasteBlocked(input, regular + '&extra=' + 'x'.repeat(32))).toBe(true)
    await expect(input).toHaveAccessibleDescription(/sign-in token.*cleared/)
  }
  expect(await pasteBlocked(input, home + '/?invitation=' + 'io2r' + 'a'.repeat(26))).toBe(true)
  await expect(input).toHaveAccessibleDescription(/another person/)
  await expect(submit).toBeDisabled()
  expect(await pasteBlocked(input, 'x'.repeat(32))).toBe(true)
  await expect(input).toHaveAccessibleDescription(/sign-in token.*cleared/)
  expect(await pasteBlocked(input, code)).toBe(false)
  await input.fill(link)
  await expect(input).toHaveValue(code)
  await expect(page).toHaveURL('/account/invitations')
  expect(await page.evaluate(key => {
    const saved = JSON.stringify([localStorage, sessionStorage, history.state])
    return !saved.includes(key) && !saved.includes('www.otakuroom.net') && !localStorage.getItem('test-invite-count')
  }, source)).toBe(true)
  expect(external).toBe(0)
})

test('copy invite link uses the verified own code only and offers a local fallback', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('otakuroom-language', 'en')
    let copies = 0
    Object.defineProperty(navigator, 'clipboard', { value: {
      async writeText(value: string) {
        const code = 'io2r' + 'a'.repeat(26)
        if (++copies > 2) throw Error('Clipboard unavailable')
        document.documentElement.dataset.correctCopy = String(value === (copies === 1 ? code :
          'https://www.otakuroom.net/?invitation=' + code)) + '-' + copies
      },
    } })
  })
  await page.setViewportSize({ width: 320, height: 568 })
  await prepare(page, '/account/invitations?source=ignored', true)
  await start(page)
  const copyLink = page.getByRole('button', { name: 'Copy invite link' })
  await expect(page.locator('html')).not.toHaveAttribute('data-correct-copy')
  await page.locator('[data-intent="copy-invitation"]').click()
  await expect(page.locator('html')).toHaveAttribute('data-correct-copy', 'true-1')
  await copyLink.click()
  await expect(page.locator('html')).toHaveAttribute('data-correct-copy', 'true-2')
  const manual = page.getByRole('textbox', { name: 'Invite Link', exact: true })
  await expect(manual).toHaveCount(0)
  await copyLink.press('Enter')
  await expect(manual).toBeFocused()
  await expect(manual).not.toBeEditable()
  await expect(manual).toHaveAccessibleDescription(/copy it manually/)
  await expect(manual).toHaveValue('https://www.otakuroom.net/?invitation=io2r' + 'a'.repeat(26))
  expect(await manual.evaluate((field: HTMLTextAreaElement) => {
    const box = field.getBoundingClientRect()
    return field.selectionStart === 0 && field.selectionEnd === field.value.length &&
      field.scrollHeight <= field.clientHeight && field.scrollWidth <= field.clientWidth &&
      box.top >= document.querySelector('.site-header')!.getBoundingClientRect().bottom &&
      box.bottom <= document.querySelector('.site-nav')!.getBoundingClientRect().top
  })).toBe(true)
  await expect(page.locator('.basics a')).toHaveCount(0)
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { value: true, configurable: true })
    document.dispatchEvent(new Event('visibilitychange'))
    Reflect.deleteProperty(document, 'hidden')
  })
  await expect(manual).toHaveCount(0)
  expect(await page.evaluate(() => localStorage.getItem('test-invite-count'))).toBeNull()
})

test('an unverified copy or late clipboard denial after switching account never reveals a link', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('otakuroom-language', 'en')
    Object.defineProperty(navigator, 'clipboard', { value: {
      writeText() {
        document.documentElement.dataset.copyPending = 'yes'
        return new Promise<void>((_, reject) => {
          window.addEventListener('finish-copy', () => reject(Error('Clipboard denied')), { once: true })
        })
      },
    } })
  })
  await prepare(page, '/account/invitations', true)
  await start(page)
  const copyLink = page.getByRole('button', { name: 'Copy invite link' })
  const manual = page.locator('.basics textarea')
  await page.evaluate(async () => {
    const { accountSession } = await import('/src/account/browser.ts' as string) as typeof import('../../src/account/browser')
    const copy = accountSession.copyInvitationCode.bind(accountSession)
    accountSession.copyInvitationCode = async () => {
      accountSession.copyInvitationCode = copy
      throw Error('Cannot verify saved account.')
    }
  })
  await copyLink.click()
  await expect(copyLink).toBeEnabled()
  await expect(page.locator('html')).not.toHaveAttribute('data-copy-pending')
  await expect(page.locator('.basics')).toContainText('Invitation codes are unavailable')
  await expect(manual).toHaveCount(0)
  await copyLink.press('Enter')
  await expect(page.locator('html')).toHaveAttribute('data-copy-pending', 'yes')
  await page.evaluate(async () => {
    const { accountState } = await import('/src/account/browser.ts' as string) as typeof import('../../src/account/browser')
    if (accountState.value.status !== 'signed-in') throw Error('Missing fixture')
    // Preserve the code while switching owners to exercise the account guard.
    accountState.value = { ...accountState.value, userId: 'another-fixture' }
    window.dispatchEvent(new Event('finish-copy'))
  })
  await expect(copyLink).toBeEnabled()
  await expect(manual).toHaveCount(0)
  await expect(page.locator('.basics')).not.toContainText('otakuroom.net')
})

for (const format of ['link', 'code'] as const) {
  test(`pending invitation clipboard (${format}) leaves the other tab free to change accounts`, async ({ page, context }) => {
    await page.addInitScript(kind => {
      localStorage.setItem('otakuroom-language', 'en')
      Object.defineProperty(navigator, 'clipboard', { value: {
        writeText(value: string) {
          const code = 'io2r' + 'a'.repeat(26)
          const expected = kind === 'link' ? 'https://www.otakuroom.net/?invitation=' + code : code
          if (value !== expected) throw Error('Unexpected synthetic invitation')
          document.documentElement.dataset.copyPending = 'yes'
          return new Promise<void>((resolve, reject) => {
            window.addEventListener('finish-copy', () => {
              if (kind === 'link') reject(Error('Clipboard denied'))
              else resolve()
            }, { once: true })
          })
        },
      } })
    }, format)
    await prepare(page, '/account/invitations', true)
    await start(page)
    const other = await context.newPage()
    await prepare(other, '/account/security', true)
    await start(other)
    await expect(other.locator('.identity')).toContainText('test-user')
    await page.bringToFront()
    const copy = page.locator(format === 'link' ? '[data-intent=copy-invitation-link]' : '[data-intent=copy-invitation]')
    await copy.click()
    await expect(page.locator('html')).toHaveAttribute('data-copy-pending', 'yes')

    // Keep the original tab visible. Switching focus could mask a pending native prompt.
    const status = await other.evaluate(async kind => {
      const { accountSession, accountState } = await import('/src/account/browser.ts' as string) as typeof import('../../src/account/browser')
      if (kind === 'link') await accountSession.signOut()
      else await accountSession.signIn('z'.repeat(32))
      return accountState.value
    }, format)
    if (format === 'link') expect(status).toEqual({ status: 'signed-out' })
    else expect(status).toMatchObject({ status: 'signed-in', userId: 'test-second-user' })
    await expect(page.getByRole('status')).toHaveText('Not signed in')

    // Both synthetic users have the same code. A late rejection must not
    // reveal a manual link, and success must not be reported to the new user.
    await page.evaluate(async () => {
      const { accountSession } = await import('/src/account/browser.ts' as string) as typeof import('../../src/account/browser')
      await accountSession.signIn('z'.repeat(32))
    })
    await expect.poll(() => state(page)).toMatchObject({ status: 'signed-in', userId: 'test-second-user' })
    await expect(copy).toBeEnabled()
    await page.evaluate(async () => {
      window.dispatchEvent(new Event('finish-copy'))
      await new Promise<void>(done => requestAnimationFrame(() => done()))
    })
    await expect(page.locator('.basics [aria-live]')).toHaveText('')
    await expect(page.locator('.basics textarea')).toHaveCount(0)
    expect(await page.evaluate(() => localStorage.getItem('test-invite-count'))).toBeNull()
  })
}

test('a change of terms or account invalidates an open invitation confirmation',async({page,context})=>{
  await context.addInitScript(()=>localStorage.setItem('otakuroom-language','en'))
  await prepare(page,'/account/invitations',true)
  await start(page)
  await setRewardRules(page)
  const code='io2r'+'b'.repeat(26)
  const input=page.getByRole('textbox')
  const dialog=page.getByRole('dialog')
  await input.fill(code)
  await input.press('Enter')
  await expect(dialog).toContainText('8 coins')
  await setRewardRules(page,'pending')
  await expect(dialog).toHaveCount(0)
  await expect(input).toHaveValue(code)
  await setRewardRules(page)
  await input.press('Enter')
  await expect(dialog).toContainText('test-user')
  const other=await context.newPage()
  await prepare(other)
  await start(other)
  await other.evaluate(async()=>{
    const {accountSession}=await import('/src/account/browser.ts' as string) as typeof import('../../src/account/browser')
    await accountSession.signOut()
  })
  await expect(dialog).toHaveCount(0)
  await expect(page.getByRole('status')).toHaveText('Not signed in')
  await expect(input).toHaveCount(0)
  await expect(page.locator('body')).not.toContainText(code)
  expect(await page.evaluate(()=>localStorage.getItem('test-invite-count'))).toBeNull()
  await other.close()
})

for(const changeAt of ['before','after'] as const) {
  test(`invitation terms change ${changeAt} dispatch after confirmation`,async({page})=>{
    await page.addInitScript(()=>{
      localStorage.setItem('otakuroom-language','en')
      localStorage.setItem('test-invite-direct','yes')
    })
    await prepare(page,'/account/invitations',true)
    await start(page)
    await setRewardRules(page,3600,changeAt)
    const panel=page.getByRole('region',{name:'Invitation Code'})
    const code='io2r'+'b'.repeat(26),input=panel.getByRole('textbox')
    const count=()=>page.evaluate(()=>Number(localStorage.getItem('test-invite-count')))
    await input.fill(code)
    await input.press('Enter')
    await expect(page.getByRole('dialog')).toContainText('8 coins')
    await confirmExchange(page,code)
    await expect(panel.locator('details')).toContainText('The invitee gets 2 coins')
    if(changeAt==='before') {
      await expect(panel.getByRole('status')).toContainText('The terms changed before the request was sent')
      expect(await count()).toBe(0)
      await expect(input).toHaveValue(code)
      await expect(input).toBeEnabled()
      await input.press('Enter')
      await expect(page.getByRole('dialog')).toContainText('2 coins')
      await page.evaluate(()=>localStorage.setItem('test-invite-wallet','11'))
      await confirmExchange(page,code)
    }
    await expect(panel.getByRole('status').locator('p')).toHaveText([
      'Redeemed successfully',changeAt==='before'?'Wallet · 11 coins':'Wallet · 17 coins',
    ])
    await expect(input).toHaveCount(0)
    expect(await count()).toBe(1)
  })
}

test('invitation UI requires explicit redemption and confirms unknown results without repeating or changing the code',async({page})=>{
  await page.addInitScript(()=>localStorage.setItem('otakuroom-language','en'))
  await page.setViewportSize({width:390,height:844})
  await prepare(page,'/',true);await start(page)
  const accountButton=page.getByRole('button',{name:'Account',exact:true})
  await openAccountPage(page,'invitations')
  const panel=page.getByRole('region',{name:'Invitation Code'})
  const input=panel.getByRole('textbox'),submit=panel.getByRole('button',{name:'Exchange Invitation Code Rewards'})
  const code='io2r'+'b'.repeat(26)
  const count=()=>page.evaluate(()=>Number(localStorage.getItem('test-invite-count')??0))
  await expect(panel.getByText('Reward details are currently unavailable.')).toBeVisible()
  await expect(panel.locator('details')).toHaveCount(0)
  await setRewardRules(page)
  await expect(panel.getByText('The invitee gets 8 coins when they redeem the code.')).toBeVisible()
  await expect(panel.getByText(/qualifies for 7 coins only after.*more than 1\s+hour online in total/)).toBeVisible()
  for (const invalid of ['pending',-1] as const) {
    await setRewardRules(page,invalid)
    await expect(panel.locator('details')).toHaveCount(0)
    await expect(panel).not.toContainText(/coins|online in total/)
    await setRewardRules(page,0)
    await expect(panel.getByText(/more than 0\s+seconds online in total/)).toBeVisible()
  }
  await input.fill(code);await input.press('Enter')
  await confirmExchange(page,code)
  const result=panel.getByRole('status')
  await expect(result).toHaveText(/couldn’t confirm.*won’t retry automatically/)
  await expect(result).toBeFocused()
  const refresh=panel.getByRole('button',{name:'Check redemption status'})
  // The keyboard recovery action should be reachable beside the result.
  await expect(refresh).toBeInViewport({ratio:.99})
  expect((await refresh.boundingBox())!.height).toBeGreaterThanOrEqual(44)
  await expect(input).toBeDisabled()
  expect(await count()).toBe(1)
  await prepare(page,'/account/invitations',true);await start(page)
  await expect(input).toBeDisabled()
  expect(await count()).toBe(1)
  await refresh.click()
  await expect(result).toHaveText('No code has been redeemed. To retry, submit the same code.')
  await expect(result).toBeFocused()
  const changed='io2r'+'c'.repeat(26)
  await input.fill(changed);await submit.click()
  await confirmExchange(page,changed,1)
  await expect(submit).toBeEnabled()
  expect(await count()).toBe(1)
  await input.fill(code);await input.press('Enter')
  await confirmExchange(page,code,1)
  await expect(result.locator('p')).toHaveText(['Redeemed successfully','Wallet · 17 coins'])
  await expect(result).toBeFocused()
  await expect(result).toHaveCount(1)
  await expect(accountButton).toHaveAccessibleDescription('17 Coins')
  expect(await count()).toBe(2)
  await expect(input).toHaveCount(0)
})


test('lost committed invitation receipt resolves at the nearby keyboard refresh with no second redemption',async({page})=>{
  await page.addInitScript(()=>{
    localStorage.setItem('otakuroom-language','en')
    localStorage.setItem('test-invite-lost-committed','yes')
  })
  await page.setViewportSize({width:320,height:568})
  await prepare(page,'/',true);await start(page)
  const account=page.getByRole('button',{name:'Account',exact:true})
  await openAccountPage(page,'invitations')
  const panel=page.getByRole('region',{name:'Invitation Code'}),result=panel.getByRole('status')
  const input=panel.getByRole('textbox')
  const code='io2r'+'b'.repeat(26)
  await input.fill(code);await input.press('Enter')
  await confirmExchange(page,code)
  await expect(result).toHaveText(/couldn’t confirm.*won’t retry automatically/)
  await expect(result).toBeFocused()
  const refresh=panel.getByRole('button',{name:'Check redemption status'})
  await page.evaluate(()=>localStorage.setItem('test-balance-offline','yes'))
  for(let i=0;i<2;i++) {
    await refresh.click()
    await expect(result).toHaveText(/couldn’t confirm.*won’t retry automatically/)
    await expect(result).toBeFocused()
    await expect(refresh).toBeEnabled()
    await expect(page.locator('.account-card')).not.toContainText(/purchase|0 coins/)
    await expect(input).toHaveCount(0)
    expect(await page.evaluate(()=>localStorage.getItem('test-invite-count'))).toBe('1')
  }
  await page.evaluate(()=>localStorage.removeItem('test-balance-offline'))
  await expect(refresh).toBeInViewport({ratio:.99})
  await page.keyboard.press('Tab')
  await expect(refresh).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(result).toHaveText('Exchanged')
  await expect(result).toBeFocused()
  await expect(account).toHaveAccessibleDescription('17 Coins')
  await expect(input).toHaveCount(0)
  expect(await page.evaluate(()=>localStorage.getItem('test-invite-count'))).toBe('1')
})

for (const [language,title,accountName,rulesName,success,once,invitee,inviter] of [
  ['en','Invitation Code','Account','Invitation Code Rules','Redeemed successfully',
    'only once per account','The invitee gets 8 coins','qualifies for 7 coins only after the invitee spends more than 1 hour online in total'],
  ['cn','邀请码','账号','邀请码规则','兑换成功',
    '每个账号只能兑换一次','受邀者兑换后可获得 8 金币','累计在线超过 1小时，邀请者才有资格获得 7 金币'],
  ['tw','邀請碼','帳號','邀請碼規則','兌換成功',
    '每個帳號只能兌換一次','受邀者兌換後可獲得 8 金幣','累計上線時間超過 1 小時，邀請者才有資格獲得 7 金幣'],
  ['ja','招待コード','アカウント','招待コードルール','交換しました',
    '1アカウントにつき1回だけ','招待された人は交換後に8コイン','招待した人が7コインの対象になるのは、招待された人の累計オンライン時間が1 時間を超えた後です。'],
]) {
  test(`invitation account layout and keyboard result in ${language}`,async({page})=>{
    await page.addInitScript(lang=>{
      localStorage.setItem('otakuroom-language',lang)
      localStorage.setItem('test-invite-direct','yes')
    },language)
    await page.setViewportSize({width:320,height:568})
    await prepare(page,'/',true);await start(page)
    const trigger=page.getByRole('button',{name:accountName,exact:true})
    const triggerBox=(await trigger.boundingBox())!
    expect(triggerBox.width).toBeLessThanOrEqual(100)
    expect(triggerBox.height).toBe(44)
    await openAccountPage(page,'invitations')
    const card=page.locator('.account-card'),panel=page.getByRole('region',{name:title})
    await expect(page.getByRole('heading',{name:title})).toBeVisible()
    const bounds=(await card.boundingBox())!
    expect(bounds.x).toBeGreaterThanOrEqual(0)
    expect(bounds.x+bounds.width).toBeLessThanOrEqual(320)
    expect(await card.evaluate(e=>e.scrollWidth<=e.clientWidth)).toBe(true)
    expect(await panel.locator('.invitation-code').evaluate(el=>{
      const text=document.createRange()
      text.selectNodeContents(el)
      return text.getClientRects().length
    })).toBe(1)
    await expect(panel.locator('button[type="submit"]')).toHaveAccessibleDescription(new RegExp(once))
    await expect(panel.locator('details')).toHaveCount(0)
    await setRewardRules(page)
    const rules=panel.getByText(rulesName,{exact:true})
    await expect(panel.locator('details')).toHaveAttribute('open','')
    await expect(panel.getByText(invitee)).toBeVisible()
    await expect(panel.getByText(inviter)).toBeVisible()
    expect(await card.evaluate(e=>e.scrollWidth<=e.clientWidth)).toBe(true)
    await rules.click()
    await expect(panel.locator('details')).not.toHaveAttribute('open','')
    await rules.press('Enter')
    await expect(panel.locator('details')).toHaveAttribute('open','')
    const input=panel.getByRole('textbox')
    await expect(input).toHaveAccessibleDescription(/30.*io2r|io2r.*30/)
    const code='io2r'+'b'.repeat(26)
    await input.fill(code);await input.press('Enter')
    await confirmExchange(page,code)
    const result=panel.getByRole('status')
    await expect(result).toBeFocused()
    await expect(result.locator('p').first()).toHaveText(success)
    await expect(result.locator('p').nth(1)).toContainText('17')
    await expect(input).toHaveCount(0)
    expect(await page.evaluate(()=>localStorage.getItem('test-invite-count'))).toBe('1')
  })
}
