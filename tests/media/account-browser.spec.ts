import { expect, test, type Page } from '@playwright/test'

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
        if (installationId!==localStorage.getItem('test-device')) throw Error('Wrong fixture device')
        return {userId:signInId===id?'test-user':'test-second-user',signInId,coin:9,...(withInvitations?reward():{})}
      },
      async reauthenticate(_installationId,signInId,userId) { return {userId,signInId,coin:9} },
      async disconnect() {},
      async userDetail(){return withInvitations?reward():{coin:9}},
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


test('invitation UI requires explicit redemption and confirms unknown results without repeating or changing the code',async({page})=>{
  await page.addInitScript(()=>localStorage.setItem('otakuroom-language','en'))
  await page.setViewportSize({width:390,height:844})
  await prepare(page,'/',true);await start(page)
  const accountButton=page.getByRole('button',{name:/^Account ·/})
  await accountButton.click()
  const panel=page.getByRole('region',{name:'Invitation code'})
  const input=panel.getByRole('textbox'),submit=panel.getByRole('button',{name:'Confirm redemption'})
  const code='io2r'+'b'.repeat(26)
  const count=()=>page.evaluate(()=>Number(localStorage.getItem('test-invite-count')??0))
  await expect(panel.getByText('Current signed reward amounts unavailable.')).toBeVisible()
  await page.evaluate(async()=>{
    const {observeInvitationRules}=await import('/src/account/browser.ts' as string) as typeof import('../../src/account/browser')
    const {p2p}=await import('/src/content/schema/user.static.js' as string) as typeof import('../../src/content/schema/user.static.js')
    observeInvitationRules(p2p.Operation.encode({userServer:{inviterCoin:7,inviteeCoin:8,inviterFeedbackDuration:3600}}).finish())
  })
  await expect(panel.getByText('Invitee / inviter coins: 8 / 7')).toBeVisible()
  await input.fill(code);await input.press('Enter')
  const result=panel.getByRole('status')
  await expect(result).toHaveText(/last redemption result is unknown/)
  await expect(result).toBeFocused()
  const refresh=panel.getByRole('button',{name:'Refresh balance'})
  // The recovery action is adjacent and accessible without scrolling to the wallet above.
  await expect(refresh).toBeInViewport()
  expect((await refresh.boundingBox())!.height).toBeGreaterThanOrEqual(44)
  await expect(input).toBeDisabled()
  expect(await count()).toBe(1)
  await prepare(page,'/',true);await start(page);await accountButton.click()
  await expect(input).toBeDisabled()
  expect(await count()).toBe(1)
  await refresh.click()
  await expect(result).toHaveText(/explicitly submit the same code again/)
  await expect(result).toBeFocused()
  await input.fill('io2r'+'c'.repeat(26));await submit.click()
  expect(await count()).toBe(1)
  await input.fill(code);await input.press('Enter')
  await expect(result).toHaveText('Invitation code successfully bound.')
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
  await account.click()
  const panel=page.getByRole('region',{name:'Invitation code'}),result=panel.getByRole('status')
  const input=panel.getByRole('textbox')
  await input.fill('io2r'+'b'.repeat(26));await input.press('Enter')
  await expect(result).toHaveText(/last redemption result is unknown/)
  await expect(result).toBeFocused()
  await page.keyboard.press('Tab')
  const refresh=panel.getByRole('button',{name:'Refresh balance'})
  await expect(refresh).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(result).toHaveText('Invitation code already bound.')
  await expect(result).toBeFocused()
  await expect(account).toContainText('17 Coins')
  await expect(input).toHaveCount(0)
  expect(await page.evaluate(()=>localStorage.getItem('test-invite-count'))).toBe('1')
})

for (const [language,title,accountName,rulesName,success] of [
  ['en','Invitation code','Account','Reward rules','Invitation code successfully bound.'],
  ['cn','推荐码','账户','奖励规则','推荐码绑定成功。'],
  ['tw','推薦碼','帳戶','獎勵規則','推薦碼綁定成功。'],
  ['ja','招待コード','アカウント','報酬ルール','招待コードを登録しました。'],
]) {
  test(`invitation account layout and keyboard result in ${language}`,async({page})=>{
    await page.addInitScript(lang=>{
      localStorage.setItem('otakuroom-language',lang)
      localStorage.setItem('test-invite-direct','yes')
    },language)
    await page.setViewportSize({width:320,height:568})
    await prepare(page,'/',true);await start(page)
    await page.getByRole('button',{name:new RegExp('^'+accountName+' ·')}).click()
    const popover=page.locator('.account-popover'),panel=page.getByRole('region',{name:title})
    const bounds=(await popover.boundingBox())!
    expect(bounds.x).toBeGreaterThanOrEqual(0)
    expect(bounds.x+bounds.width).toBeLessThanOrEqual(320)
    expect(await popover.evaluate(e=>e.scrollWidth<=e.clientWidth)).toBe(true)
    const rules=panel.getByText(rulesName,{exact:true})
    await rules.click()
    await expect(panel.locator('details')).toHaveAttribute('open','')
    await rules.click()
    const input=panel.getByRole('textbox')
    await input.fill('io2r'+'b'.repeat(26));await input.press('Enter')
    const result=panel.getByRole('status')
    await expect(result).toBeFocused()
    await expect(result).toHaveText(success)
    await expect(input).toHaveCount(0)
    expect(await page.evaluate(()=>localStorage.getItem('test-invite-count'))).toBe('1')
  })
}
