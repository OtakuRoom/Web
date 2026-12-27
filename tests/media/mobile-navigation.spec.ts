import { expect, test } from '@playwright/test'
import { fixtureModule } from './reader-fixture'

const fixture = fixtureModule.replace(/const scenes=\[.*\]/,
  "const scenes=Array.from({length:42},(_,i)=>({identity:'item'+i,bookmark:'Page '+(i+1),ipfsHash:'ipfs'+i,version:1,kind:0,actionNum:1}))")

test.beforeEach(async ({page}) => {
  await page.route('**/src/browse-content.ts*', route => route.fulfill({contentType:'text/javascript',body:fixture}))
  await page.addInitScript(() => localStorage.setItem('otakuroom-language','en'))
})

for (const direct of [true,false]) test('opening a mobile album share locates the verified scene without reading it: '+(direct?'direct':'paste'),async({page})=>{
  await page.setViewportSize(direct ? {width:390,height:844} : {width:844,height:390})
  const path='/album/view/fixture?scene=item26'
  const link='https://go.otakuroom.net'+path
  if (direct) await page.goto(path)
  else {
    await page.goto('/')
    await page.locator('.share-link').click()
    await page.locator('dialog input').fill(link)
    await page.locator('dialog input').press('Enter')
  }
  const target=page.locator('.scene-grid .gallery-link').nth(26)
  await expect(target).toBeFocused({timeout:3500})
  await expect(target).toBeInViewport()
  await expect(page.locator('.open-client')).toHaveAttribute('href',link)
  expect(await page.evaluate(()=>localStorage.getItem('test-purchases'))).toBeNull()
  await page.goto('/album/view/fixture?scene=absent')
  await expect(page.getByText('This scene could not be found in the album.')).toBeVisible()
  await expect(page.locator('.scene-grid .gallery-link')).toHaveCount(42)
  await expect(page.locator('.open-client[href*="absent"]')).toHaveCount(0)
  expect(await page.evaluate(()=>localStorage.getItem('test-purchases'))).toBeNull()
})

for (const section of ['favorites','history']) test('filter, focus and scroll survive an account visit in '+section,async({page})=>{
  await page.setViewportSize({width:390,height:640})
  await page.addInitScript(section => {
    const entries=Array.from({length:32},(_,i)=>({path:'/album/view/album'+i,title:'Garden '+String(i).padStart(2,'0')}))
    localStorage.setItem('otakuroom-'+section,JSON.stringify(entries))
  },section)
  await page.goto('/'+section)
  const filter=page.locator('main .list-filter')
  await filter.fill('Garden 04')
  const links=page.locator('.saved-list a')
  await expect(links).toHaveCount(1)
  await page.locator('.account-panel > button').click()
  await page.locator('.account-page .back').click()
  await expect(filter).toHaveValue('Garden 04',{timeout:3000})
  await expect(links).toHaveCount(1)
  await expect(links.first()).toBeFocused()
  await filter.clear()
  await links.nth(22).evaluate(node=>node.scrollIntoView({block:'center'}))
  const before=await links.nth(22).evaluate(node=>node.getBoundingClientRect().top)
  await page.locator('.account-panel > button').click()
  await page.locator('.account-page .back').click()
  await expect.poll(async()=>Math.abs((await links.nth(22).evaluate(node=>node.getBoundingClientRect().top))-before)).toBeLessThan(2)
})
