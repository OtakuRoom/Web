import { expect, test, type BrowserContext, type Page } from '@playwright/test'
import { fixtureModule } from './reader-fixture'

const path = '/album/view/fixture/scene/one'
const buy = (page: Page) => page.getByRole('button', {name:'Read using coins'})
const balance = (page: Page) => page.locator('.account-panel > button')
const interrupted = (page: Page) => page.getByText(/Access was granted in a different session/)

// This ledger outlives tabs and reloads. Sending a request, charging the wallet
// and presenting a readable image are three separate observations.
async function setup(context: BrowserContext, mode: 'fail'|'hold'|'delay'|'lost'|'no-charge'|'normal'|'unsent') {
  const counts = { requests:0, debits:0, balance:100, frames:0 }
  let release = () => {}
  const gate = new Promise<void>(resolve => { release = resolve })
  await context.exposeFunction('wallet', () => counts.balance)
  await context.exposeFunction('debit', async () => {
    counts.requests++
    if (mode !== 'no-charge') {
      counts.balance -= 10
      counts.debits++
    }
    if (mode === 'delay') await gate
    if (mode === 'lost' || mode === 'no-charge') throw Error('No receipt')
    return counts.balance
  })
  await context.exposeFunction('visibleFrame', () => { counts.frames++ })
  await context.addInitScript(() => {
    localStorage.setItem('otakuroom-language','en')
    document.addEventListener('load', async event => {
      const image = event.target
      if (!(image instanceof HTMLImageElement) || !image.matches('.reader-stage img')) return
      await image.decode()
      requestAnimationFrame(() => {
        const rect = image.getBoundingClientRect()
        if (!document.hidden && rect.width && rect.height &&
            document.elementFromPoint(rect.x + rect.width/2, rect.y + rect.height/2) === image) {
          Reflect.get(window,'visibleFrame')()
        }
      })
    }, true)
  })
  const body = fixtureModule
    .replace('coinInfo:{coin:9}', "coinInfo:{coin:id==='x'.repeat(32)?await window.wallet():200}")
    .replace('coinInfo:{coin:7}', 'coinInfo:{coin:await window.wallet()}')
    .replace('coinInfo:{coin:8},costCoin:1', 'coinInfo:{coin:await window.debit()},costCoin:10')
    .replace('const n=Number(', mode === 'unsent' ? `
      if (!window.blockedOnce) {
        window.blockedOnce = true
        const {PurchaseBlockedBeforeSend} = await import('/src/account/session.ts')
        throw new PurchaseBlockedBeforeSend()
      }
      const n=Number(` : 'const n=Number(')
    .replace('return {layout:', mode === 'hold'
      ? 'await new Promise(resolve=>window.deliver=resolve);return {layout:'
      : mode === 'fail' ? "if(intent==='open') throw Error('Synthetic read failure'); return {layout:" : 'return {layout:')
  await context.route('**/src/browse-content.ts*', route=>route.fulfill({contentType:'text/javascript',body}))
  return {counts,release}
}

test('a confirmed 100 → 90 purchase only reloads content, even with a second tab', async ({page,context}) => {
  const {counts} = await setup(context,'fail')
  await page.setViewportSize({width:390,height:844})
  await page.goto(path)
  await expect(balance(page)).toHaveText(/100 Coins/)
  const other = await context.newPage()
  await other.goto('/album/view/fixture')
  await expect(balance(other)).toHaveText(/100 Coins/)
  await buy(page).click()
  const retry = page.getByRole('button',{name:'Reload content'})
  await expect(retry).toBeVisible()
  await expect(page.getByText(/Don’t refresh or close this tab/)).toBeVisible()
  await expect(buy(page)).toHaveCount(0)
  await expect(balance(page)).toHaveText(/90 Coins/)
  expect(counts).toEqual({requests:1,debits:1,balance:90,frames:0})
  await expect(balance(other)).toHaveText(/90 Coins/)
  await other.goto(path)
  await expect(interrupted(other)).toBeVisible()
  await expect(buy(other)).toHaveCount(0)
  await other.reload()
  await expect(interrupted(other)).toBeVisible()
  await other.close()
  await retry.click()
  await expect.poll(()=>counts.frames).toBe(1)
  await expect(balance(page)).toHaveText(/90 Coins/)
  expect(counts).toEqual({requests:1,debits:1,balance:90,frames:1})
})

for (const leave of ['reload','close']) test(leave+' before the first frame blocks another purchase without restoring access', async ({page,context}) => {
  const {counts} = await setup(context,'hold')
  await page.clock.install()
  await page.goto(path)
  await buy(page).click()
  await page.waitForFunction(()=>!!Reflect.get(window,'deliver'))
  await expect(balance(page)).toHaveText(/90 Coins/)
  await page.clock.fastForward(6200)
  await expect(page.getByText(/Keep this tab open/)).toBeVisible()
  if (leave==='close') {
    await page.close()
    page = await context.newPage()
    await page.goto(path)
  } else await page.reload()
  await expect(interrupted(page)).toBeVisible()
  await page.getByRole('button',{name:'Check access'}).click()
  await expect(interrupted(page)).toBeVisible()
  await expect(buy(page)).toHaveCount(0)
  await expect(page.locator('.reader-stage')).toHaveCount(0)
  expect(counts).toEqual({requests:1,debits:1,balance:90,frames:0})
})

for (const mode of ['lost','no-charge'] as const) test('missing receipt, '+mode+' allows only a balance check',async({page,context})=>{
  const {counts} = await setup(context,mode)
  await page.goto(path)
  await buy(page).click()
  const check = page.getByRole('button',{name:/Check balance/})
  await check.click()
  await expect(check).toContainText(mode==='lost'?'90':'100')
  await page.reload()
  await expect(check).toBeVisible()
  await expect(buy(page)).toHaveCount(0)
  await expect(page.locator('.reader-stage')).toHaveCount(0)
  expect(counts).toEqual({requests:1,debits:mode==='lost'?1:0,balance:mode==='lost'?90:100,frames:0})
})

test('a stream that never opened permits a new gesture without automatically retrying',async({page,context})=>{
  const {counts} = await setup(context,'unsent')
  await page.goto(path)
  await buy(page).click()
  await expect(page.getByText(/No purchase was sent/)).toBeVisible()
  expect(counts).toEqual({requests:0,debits:0,balance:100,frames:0})
  await buy(page).click()
  await expect.poll(()=>counts.frames).toBe(1)
  expect(counts).toEqual({requests:1,debits:1,balance:90,frames:1})
})

test('refresh while the receipt is in transit cannot resubmit the debit',async({page,context})=>{
  const {counts,release} = await setup(context,'delay')
  await page.goto(path)
  await buy(page).click()
  await expect.poll(()=>counts.debits).toBe(1)
  await page.reload()
  release()
  await page.getByRole('button',{name:/Check balance/}).click()
  await expect(buy(page)).toHaveCount(0)
  await expect(page.locator('.reader-stage')).toHaveCount(0)
  expect(counts).toEqual({requests:1,debits:1,balance:90,frames:0})
})

test('a delayed receipt cannot queue a purchase in another window',async({page,context})=>{
  const {counts,release} = await setup(context,'delay')
  const other = await context.newPage()
  for (const tab of [page,other]) {
    await tab.goto(path)
    await expect(buy(tab)).toBeVisible()
  }
  await buy(page).click()
  await expect.poll(()=>counts.debits).toBe(1)
  await buy(other).click()
  await expect(other.getByText(/open in another tab/)).toBeVisible()
  expect(counts).toEqual({requests:1,debits:1,balance:90,frames:0})
  release()
  await expect.poll(()=>counts.frames).toBe(1)
  await expect(balance(other)).toHaveText(/90 Coins/)
  await expect(buy(other)).toHaveCount(0)
  expect(counts).toEqual({requests:1,debits:1,balance:90,frames:1})
})

test('a paid response arriving after an account switch cannot display for another reader',async({page,context})=>{
  const {counts} = await setup(context,'hold')
  await page.goto(path)
  await buy(page).click()
  await page.waitForFunction(()=>!!Reflect.get(window,'deliver'))
  async function switchTo(id:string, coins:number) {
    await balance(page).click()
    await page.getByRole('button',{name:'Sign in with an existing ID'}).click()
    const input = page.locator('#private-sign-in-id')
    await input.fill(id)
    await input.press('Enter')
    await expect(balance(page)).toContainText(String(coins))
    await page.keyboard.press('Escape')
  }
  await switchTo('z'.repeat(32),200)
  await page.evaluate(()=>Reflect.get(window,'deliver')())
  await expect(buy(page)).toBeVisible()
  await expect(page.locator('.reader-stage')).toHaveCount(0)
  await switchTo('x'.repeat(32),90)
  await expect(interrupted(page)).toBeVisible()
  await expect(buy(page)).toHaveCount(0)
  expect(counts).toEqual({requests:1,debits:1,balance:90,frames:0})
})

test('decoding outside the reading area is not a displayed frame', async ({page,context}) => {
  const {counts} = await setup(context,'normal')
  await page.goto(path)
  await page.addStyleTag({content:'.reader-stage img { transform:translateY(200vh) }'})
  await buy(page).click()
  const image = page.locator('.reader-stage img')
  await image.evaluate((img:HTMLImageElement)=>img.decode())
  await expect(image).not.toBeInViewport()
  await page.evaluate(()=>new Promise<void>(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))))
  expect(await page.evaluate(()=>Object.keys(localStorage).some(key=>key.startsWith('otakuroom-last-read-v1')))).toBe(false)
  await page.reload()
  await expect(interrupted(page)).toBeVisible()
  await expect(buy(page)).toHaveCount(0)
  expect(counts).toEqual({requests:1,debits:1,balance:90,frames:0})
})
