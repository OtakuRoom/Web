import { expect, test, type Locator, type Page } from '@playwright/test'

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
    return !el.dispatchEvent(new ClipboardEvent('paste', { clipboardData, cancelable: true, bubbles: true }))
  }, value)
}

async function prepare(page:Page, url='/tests/media/fixtures/red.png',withInvitations=false) {
  await page.goto(url)
  await page.evaluate(async(withInvitations)=>{
    const account=await import('/src/account/browser.ts' as string) as typeof import('../../src/account/browser')
    const id='x'.repeat(32)
    const reward=()=>{
      const bound=localStorage.getItem('test-invite-bound')==='yes'
      return {coin:bound?17:9,invitation:{code:'io2r'+'a'.repeat(26),invitedCount:0,bound}}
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
      ...(withInvitations?{async exchangeInvitation(code:string){
        if(code!=='io2r'+'b'.repeat(26)) throw Error('unexpected fixture code')
        const n=Number(localStorage.getItem('test-invite-count')??0)+1
        localStorage.setItem('test-invite-count',String(n))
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


async function openAccountPage(page:Page, path:'security'|'invitations'|'gifts') {
  await page.locator('.account-panel > button').click()
  await expect(page).toHaveURL(/\/account$/)
  await expect(page.locator('.account-popover, .recovery-value, .invitation-panel')).toHaveCount(0)
  const target=path==='gifts'?'/gifts':'/account/'+path
  await page.locator('.account-links a[href="'+target+'"]').click()
  await expect(page.locator('main h1')).toBeFocused()
  await expect.poll(()=>new URL(page.url()).pathname).toBe(target)
}

test('a failed balance read announces a retry without suggesting a purchase',async({page})=>{
  await page.addInitScript(()=>localStorage.setItem('otakuroom-language','en'))
  await prepare(page,'/account'); await start(page)
  await page.evaluate(()=>localStorage.setItem('test-balance-offline','yes'))
  const refresh=page.getByRole('button',{name:'Refresh balance'})
  await refresh.click()
  await expect(page.getByRole('status')).toHaveText('Couldn’t refresh the balance. Please try again.')
  await expect(page.getByText('Balance unavailable')).toBeVisible()
  await expect(page.locator('main')).not.toContainText(/purchase|0 Coins/)
  await page.evaluate(()=>localStorage.removeItem('test-balance-offline'))
  await refresh.click()
  await expect(page.locator('.account-wallet strong')).toHaveText('9 Coins')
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
  await expect(page.getByText('User ID: test-user')).toBeVisible()
  const value=page.locator('.recovery-value')
  const noSecret=()=>page.evaluate(()=>!document.body.textContent?.includes('x'.repeat(32)))
  await expect(value).toContainText('••••••••')
  expect(await noSecret()).toBe(true)
  await page.getByRole('button',{name:'Show login ID'}).click()
  await expect.poll(noSecret).toBe(false)
  await expect(page.getByRole('button',{name:'Hide login ID'})).toBeFocused()
  await page.getByRole('button',{name:'Copy login ID'}).click()
  await expect(page.locator('html')).toHaveAttribute('data-fixture-copied','true')
  await expect(page.getByText('Copied.',{exact:true})).toBeVisible()
  expect(await page.evaluate(()=>!JSON.stringify({...localStorage,...sessionStorage}).includes('x'.repeat(32)) && !location.href.includes('x'.repeat(32)))).toBe(true)
  await page.getByRole('button',{name:'Back',exact:true}).click()
  await expect(security).toHaveCount(0)
  expect(await noSecret()).toBe(true)
  await page.goForward()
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
  await expect(value).toContainText('••••••••')
  expect(await noSecret()).toBe(true)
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


test('account popover keeps the page still, follows rotation and clears secrets on Back',async({page})=>{
  await page.addInitScript(()=>localStorage.setItem('otakuroom-language','en'))
  await page.setViewportSize({width:320,height:568})
  await prepare(page,'/album/view/fixture',true);await start(page)
  await page.addStyleTag({content:'main { min-height: 200vh; }'})
  await page.evaluate(async()=>{
    const {accountState}=await import('/src/account/browser.ts' as string) as typeof import('../../src/account/browser')
    if(accountState.value.status==='signed-in') accountState.value={...accountState.value,coin:1234567890123.75}
    window.scrollTo(0,110)
  })
  const trigger=page.locator('.account-panel > button'),panel=page.locator('.account-popover')
  const pagePosition=()=>page.evaluate(()=>[window.scrollY,document.documentElement.scrollHeight,document.querySelector('main')!.getBoundingClientRect().top])
  const before=await pagePosition()
  await expect(trigger).toHaveAccessibleName('Account · 1234567890123.75 Coins')
  await expect(trigger).toContainText('1234567890123.75 Coins')
  expect((await page.locator('.account-panel').boundingBox())!.width).toBeLessThanOrEqual(100)
  await trigger.press('Enter')
  await expect(panel.locator('.account-close')).toBeFocused()
  expect(await pagePosition()).toEqual(before)
  await page.keyboard.press('Escape')
  await expect(panel).toHaveCount(0)
  await expect(trigger).toBeFocused()
  expect(await pagePosition()).toEqual(before)
  await trigger.click()
  await page.mouse.click(2,2)
  await expect(panel).toHaveCount(0)
  expect(await pagePosition()).toEqual(before)
  await trigger.click()
  for(const [width,height] of [[320,568],[844,390],[768,1024],[1280,720],[320,568]]) {
    await page.setViewportSize({width,height})
    await expect.poll(()=>panel.evaluate(el=>{
      const rect=el.getBoundingClientRect()
      return rect.top>=document.querySelector('header')!.getBoundingClientRect().bottom && rect.bottom<=innerHeight &&
        rect.left>=0 && rect.right<=innerWidth && el.scrollWidth<=el.clientWidth && document.documentElement.scrollWidth<=innerWidth
    })).toBe(true)
  }
  await panel.locator('.account-close').click()
  await expect(trigger).toBeFocused()
  await trigger.click()
  await expect(panel.locator('.recovery-value, input, form')).toHaveCount(0)
  await panel.getByRole('link',{name:'Sign-in & security'}).click()
  await expect(panel).toHaveCount(0)
  await page.getByRole('button',{name:'Show login ID'}).click()
  await expect(page.locator('.recovery-value')).toHaveText('x'.repeat(32))
  await page.goBack()
  await expect(page).toHaveURL(/\/album\/view\/fixture$/)
  await expect(panel).toHaveCount(0)
  expect(await page.evaluate(()=>document.body.textContent?.includes('x'.repeat(32)))).toBe(false)
})

test('switching requires the entire private ID and signing out offers a safe way back',async({page})=>{
  await page.addInitScript(()=>localStorage.setItem('otakuroom-language','en'))
  await page.setViewportSize({width:320,height:568})
  await prepare(page,'/');await start(page)
  await openAccountPage(page,'security')
  const panel=page.locator('.account-card')
  const button=(name:string)=>panel.getByRole('button',{name,exact:true})
  const login=panel.locator('#private-sign-in-id'),credential='Z3'.repeat(16)
  await button('Sign in with an existing ID').click()
  await expect(login).toBeFocused()
  await expect(login).toHaveAttribute('type','password')
  await expect(login).toHaveAccessibleDescription(/32 letters.*digits/)
  for(const invalid of [credential+'A',credential.slice(1),credential.slice(1)+'_',credential+' ']) {
    await login.fill(invalid)
    await expect(login).toHaveValue(invalid)
    await expect(login).toHaveAttribute('aria-invalid','true')
    await expect(button('Sign in')).toBeDisabled()
    await login.press('Enter')
    await expect(page).toHaveURL(/\/account\/security$/)
    expect(page.url()).not.toContain(encodeURIComponent(invalid))
    expect(await state(page)).toMatchObject({status:'signed-in',userId:'test-user'})
  }
  await login.fill(credential)
  expect(await pasteBlocked(login,credential+'\n')).toBe(true)
  await expect(login).toHaveValue('')
  await expect(login).toHaveAttribute('aria-invalid','true')
  await expect(button('Sign in')).toBeDisabled()
  await login.fill(credential)
  await button('Cancel').click()
  await expect(button('Sign in with an existing ID')).toBeFocused()
  await button('Sign in with an existing ID').click()
  await expect(login).toHaveValue('')
  await login.fill(credential)
  await login.press('Enter')
  await expect.poll(()=>state(page)).toMatchObject({status:'signed-in',userId:'test-second-user'})
  await expect(login).toHaveCount(0)
  expect(await page.evaluate(id=>[location.href,JSON.stringify({...localStorage,...sessionStorage}),document.body.textContent].every(v=>!v?.includes(id)),credential)).toBe(true)
  await button('Sign out').click()
  await expect(button('Cancel')).toBeFocused()
  await expect(button('Cancel')).toHaveAccessibleDescription(/saved it/)
  await button('Cancel').click()
  await expect(button('Sign out')).toBeFocused()
  expect(await state(page)).toMatchObject({status:'signed-in',userId:'test-second-user'})
  await button('Sign out').click()
  await button('Sign out now').click()
  await expect(panel.getByText('Not signed in',{exact:true})).toBeVisible()
  await prepare(page,'/');await start(page)
  expect(await state(page)).toEqual({status:'signed-out'})
  expect(await page.evaluate(()=>localStorage.getItem('test-create-count'))).toBe('1')
})

test('initialization failure permits setup retry without requesting an ID',async({page})=>{
  await page.addInitScript(()=>localStorage.setItem('otakuroom-language','en'))
  await page.goto('/account/security')
  await expect(page.getByRole('button',{name:'Retry',exact:true})).toBeVisible()
  await expect(page.getByRole('button',{name:'Sign in with an existing ID'})).toHaveCount(0)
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
    await button('Sign in with an existing ID').click()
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
  await button('Return to previous account').click()
  await expect.poll(()=>state(page)).toMatchObject({status:'signed-in',userId:'test-user'})
  await fail()
  await prepare(page,'/account/security'); await start(page)
  expect(await state(page)).toMatchObject({status:'signed-in',userId:'test-user'})
  await button('Sign out').click(); await button('Sign out now').click()
  await expect(panel.getByText('Not signed in',{exact:true})).toBeVisible()
  await fail()
  await expect(button('Return to previous account')).toHaveCount(0)
  await input.fill(credential); await input.press('Enter')
  await expect.poll(()=>state(page)).toMatchObject({status:'signed-in',userId:'test-second-user'})
  expect(await page.evaluate(()=>localStorage.getItem('test-create-count'))).toBe('1')
})

// Simulate the output of the verified operation observer, never a live server.
async function setRewardRules(page:Page, seconds:number|'pending'=3600) {
  await page.evaluate(async duration=>{
    const {observeInvitationRules}=await import('/src/account/browser.ts' as string) as typeof import('../../src/account/browser')
    const {p2p}=await import('/src/content/schema/user.static.js' as string) as typeof import('../../src/content/schema/user.static.js')
    observeInvitationRules(duration==='pending'?'pending':p2p.Operation.encode({
      userServer:{inviterCoin:7,inviteeCoin:8,inviterFeedbackDuration:duration}
    }).finish())
  },seconds)
}

test('missing invitation info has one message and no reward claims in every language',async({page})=>{
  await page.setViewportSize({width:320,height:568})
  await prepare(page,'/account/invitations');await start(page)
  const panel=page.locator('.invitation-panel')
  for (const [language,message] of [
    ['cn','推荐码暂不可用，请稍后再试。'],['tw','推薦碼暫時無法使用，請稍後再試。'],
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

test('invitation field rejects self and overlong codes and clears accidental login IDs',async({page})=>{
  await page.addInitScript(()=>{
    localStorage.setItem('otakuroom-language','en')
    localStorage.setItem('test-invite-direct','yes')
  })
  await prepare(page,'/',true);await start(page)
  await openAccountPage(page,'invitations')
  const panel=page.getByRole('region',{name:'Invitation code'}),input=panel.getByRole('textbox')
  const submit=panel.getByRole('button',{name:'Link code'}),valid='io2r'+'b'.repeat(26)
  await input.fill(valid+'b')
  await expect(input).toHaveValue(valid+'b')
  await expect(submit).toBeDisabled()
  await input.press('Enter')
  await input.fill('io2r'+'a'.repeat(26))
  await expect(input).toHaveAccessibleDescription(/another person/)
  await expect(submit).toBeDisabled()
  expect(await pasteBlocked(input,'x'.repeat(32))).toBe(true)
  await expect(input).toHaveAccessibleDescription(/login ID.*cleared/)
  await expect(input).toHaveValue('')
  expect(await pasteBlocked(input,valid+'\n')).toBe(true)
  await expect(submit).toBeDisabled()
  await input.fill('x'.repeat(32))
  await expect(input).toHaveValue('')
  await expect(input).toHaveAccessibleDescription(/login ID.*cleared/)
  await expect(input).toHaveAttribute('aria-invalid','true')
  await expect(submit).toBeDisabled()
  expect(await page.evaluate(()=>localStorage.getItem('test-invite-count'))).toBeNull()
  await input.fill(valid)
  await expect(input).toHaveAttribute('aria-invalid','false')
  await input.press('Enter')
  await expect(panel.getByRole('status')).toHaveText('Invitation code linked.')
  expect(await page.evaluate(()=>localStorage.getItem('test-invite-count'))).toBe('1')
})

test('invitation UI requires explicit redemption and confirms unknown results without repeating or changing the code',async({page})=>{
  await page.addInitScript(()=>localStorage.setItem('otakuroom-language','en'))
  await page.setViewportSize({width:390,height:844})
  await prepare(page,'/',true);await start(page)
  const accountButton=page.getByRole('button',{name:/^Account ·/})
  await openAccountPage(page,'invitations')
  const panel=page.getByRole('region',{name:'Invitation code'})
  const input=panel.getByRole('textbox'),submit=panel.getByRole('button',{name:'Link code'})
  const code='io2r'+'b'.repeat(26)
  const count=()=>page.evaluate(()=>Number(localStorage.getItem('test-invite-count')??0))
  await expect(panel.getByText('Reward details are currently unavailable.')).toBeVisible()
  await expect(panel.locator('details')).toHaveCount(0)
  await setRewardRules(page)
  await expect(panel.getByText('The invitee gets 8 coins when they link the code.')).toBeVisible()
  await expect(panel.getByText(/qualifies for 7 coins only after.*more than 1\s+hour online in total/)).toBeVisible()
  for (const invalid of ['pending',-1] as const) {
    await setRewardRules(page,invalid)
    await expect(panel.locator('details')).toHaveCount(0)
    await expect(panel).not.toContainText(/coins|online in total/)
    await setRewardRules(page,0)
    await expect(panel.getByText(/more than 0\s+seconds online in total/)).toBeVisible()
  }
  await input.fill(code);await input.press('Enter')
  const result=panel.getByRole('status')
  await expect(result).toHaveText(/couldn’t confirm.*won’t retry automatically/)
  await expect(result).toBeFocused()
  const refresh=panel.getByRole('button',{name:'Check link status'})
  // The recovery action is adjacent and accessible without scrolling to the wallet above.
  await expect(refresh).toBeInViewport({ratio:.99})
  expect((await refresh.boundingBox())!.height).toBeGreaterThanOrEqual(44)
  await expect(input).toBeDisabled()
  expect(await count()).toBe(1)
  await prepare(page,'/account/invitations',true);await start(page)
  await expect(input).toBeDisabled()
  expect(await count()).toBe(1)
  await refresh.click()
  await expect(result).toHaveText('No code is linked. To try again, submit the same code.')
  await expect(result).toBeFocused()
  await input.fill('io2r'+'c'.repeat(26));await submit.click()
  expect(await count()).toBe(1)
  await input.fill(code);await input.press('Enter')
  await expect(result).toHaveText('Invitation code linked.')
  await expect(result).toBeFocused()
  await expect(result).toHaveCount(1)
  await expect(accountButton).toContainText('17 Coins')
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
  const account=page.getByRole('button',{name:/^Account ·/})
  await openAccountPage(page,'invitations')
  const panel=page.getByRole('region',{name:'Invitation code'}),result=panel.getByRole('status')
  const input=panel.getByRole('textbox')
  await input.fill('io2r'+'b'.repeat(26));await input.press('Enter')
  await expect(result).toHaveText(/couldn’t confirm.*won’t retry automatically/)
  await expect(result).toBeFocused()
  const refresh=panel.getByRole('button',{name:'Check link status'})
  await page.evaluate(()=>localStorage.setItem('test-balance-offline','yes'))
  for(let i=0;i<2;i++) {
    await refresh.click()
    await expect(result).toHaveText(/couldn’t confirm.*won’t retry automatically/)
    await expect(result).toBeFocused()
    await expect(refresh).toBeEnabled()
    await expect(page.locator('.account-card')).not.toContainText(/purchase|0 Coins/)
    await expect(input).toHaveCount(0)
    expect(await page.evaluate(()=>localStorage.getItem('test-invite-count'))).toBe('1')
  }
  await page.evaluate(()=>localStorage.removeItem('test-balance-offline'))
  await expect(refresh).toBeInViewport({ratio:.99})
  await page.keyboard.press('Tab')
  await expect(refresh).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(result).toHaveText('An invitation code is already linked.')
  await expect(result).toBeFocused()
  await expect(account).toContainText('17 Coins')
  await expect(input).toHaveCount(0)
  expect(await page.evaluate(()=>localStorage.getItem('test-invite-count'))).toBe('1')
})

for (const [language,title,accountName,rulesName,success,once,invitee,inviter] of [
  ['en','Invitation code','Account','Reward rules','Invitation code linked.',
    'only once per account','The invitee gets 8 coins','qualifies for 7 coins only after the invitee spends more than 1 hour online in total'],
  ['cn','推荐码','账户','奖励规则','推荐码绑定成功。',
    '每个账户只能绑定一次','受邀者绑定后可获得 8 金币','累计在线超过 1小时，邀请者才有资格获得 7 金币'],
  ['tw','推薦碼','帳戶','獎勵規則','推薦碼綁定成功。',
    '每個帳戶只能綁定一次','受邀者綁定後可獲得 8 金幣','累計上線時間超過 1 小時，邀請者才有資格獲得 7 金幣'],
  ['ja','招待コード','アカウント','報酬ルール','招待コードを登録しました。',
    '1アカウントにつき1回だけ','招待された人は登録後に8コイン','招待した人が7コインの対象になるのは、招待された人の累計オンライン時間が1 時間を超えた後です。'],
]) {
  test(`invitation account layout and keyboard result in ${language}`,async({page})=>{
    await page.addInitScript(lang=>{
      localStorage.setItem('otakuroom-language',lang)
      localStorage.setItem('test-invite-direct','yes')
    },language)
    await page.setViewportSize({width:320,height:568})
    await prepare(page,'/',true);await start(page)
    const trigger=page.getByRole('button',{name:new RegExp('^'+accountName+' ·')})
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
    await input.fill('io2r'+'b'.repeat(26));await input.press('Enter')
    const result=panel.getByRole('status')
    await expect(result).toBeFocused()
    await expect(result).toHaveText(success)
    await expect(input).toHaveCount(0)
    expect(await page.evaluate(()=>localStorage.getItem('test-invite-count'))).toBe('1')
  })
}
