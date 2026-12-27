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

test('an unknown scene path cannot enter history, open the App with an unverified scene, or spend',async({page})=>{
  await page.goto('/album/view/fixture/scene/absent')
  await expect(page.getByText('This scene could not be found in the album.')).toBeVisible()
  await expect(page.locator('.open-client')).toHaveCount(0)
  expect(await page.evaluate(()=>[localStorage.getItem('otakuroom-history'),localStorage.getItem('test-purchases')])).toEqual([null,null])
})

test('only visible pages leave a position in each album, scoped to the reader and behind explicit shares',async({page})=>{
  const body=fixture.replace("loadAlbum=async()=>({source,album,scenes})",
    "loadAlbum=async cid=>({source,album:{...album,ipfsHash:cid,name:cid},scenes:scenes.map(s=>({...s,ipfsHash:cid+s.ipfsHash}))})")
  await page.route('**/src/browse-content.ts*',route=>route.fulfill({contentType:'text/javascript',body}))
  await page.setViewportSize({width:390,height:844})
  const purchases=()=>page.evaluate(()=>Number(localStorage.getItem('test-purchases')))
  const read=page.getByRole('button',{name:'Read using coins'})
  const scene=(index:number)=>page.locator('.scene-grid a').nth(index)
  const account=async(id:string)=>page.evaluate(async id=>{
    const {accountSession}=await import('/src/account/browser.ts' as string) as typeof import('../../src/account/browser')
    await accountSession.signIn(id.repeat(32))
  },id)

  await page.goto('/album/view/First/scene/item31')
  await read.click()
  await expect(page.locator('.reader-stage img')).toBeVisible()
  await page.locator('.scene-reader').press('PageDown')
  await expect(page).toHaveURL(/scene\/item32/)
  await expect(page.locator('.reader-stage img')).toBeVisible()
  await page.getByRole('button',{name:'Back to album'}).click()
  await expect(scene(32)).toBeFocused({timeout:3000})
  await expect(scene(32)).toBeInViewport()
  expect(await purchases()).toBe(2)
  await page.goto('/album/view/Second/scene/item11')
  await read.click()
  await expect(page.locator('.reader-stage img')).toBeVisible()
  await expect.poll(()=>page.evaluate(()=>Object.keys(localStorage).filter(key=>key.startsWith('otakuroom-last-read-v1'))
    .some(key=>localStorage.getItem(key)?.includes('/Second/scene/item11')))).toBe(true)
  await page.goto('/album/view/First')
  await expect(scene(32)).toBeFocused({timeout:3000})
  await page.goto('/album/view/First?scene=item8')
  await expect(scene(8)).toBeFocused()
  await page.goto('/history')
  await expect(page.locator('.saved-list a[href*="/First/scene/item32"]')).toContainText('Page 33')
  await expect(page.locator('.saved-list a[href*="/First/scene/item31"]')).toContainText('Page 32')
  await account('z')
  await page.goto('/album/view/First')
  await expect(scene(0)).toBeInViewport()
  await expect(page.locator('.scene-grid [aria-current]')).toHaveCount(0)
  await account('x')
  await page.goto('/album/view/First')
  await expect(scene(32)).toBeFocused()
  await page.goto('/history')
  await page.getByRole('button',{name:'Clear history',exact:true}).click()
  await page.goto('/album/view/First')
  await expect(scene(0)).toBeInViewport()
  await expect(page.locator('.scene-grid [aria-current]')).toHaveCount(0)
  expect(await purchases()).toBe(3)
})
