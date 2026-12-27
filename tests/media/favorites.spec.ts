import { expect, test } from '@playwright/test'
import { fixtureModule } from './reader-fixture'

const key='otakuroom-favorites'
test.beforeEach(async({page})=>{
  await page.route('**/src/browse-content.ts*',route=>route.fulfill({contentType:'text/javascript',body:fixtureModule}))
  await page.addInitScript(()=>localStorage.setItem('otakuroom-language','en'))
  await page.setViewportSize({width:390,height:844})
})

test('adding the 101st favorite never discards the first',async({page})=>{
  await page.addInitScript(key=>{
    if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(Array.from({length:100},(_,i)=>({
      path:'/album/view/old'+i,title:'Garden '+i
    }))))
  },key)
  await page.goto('/album/view/fixture')
  await page.locator('.bookmark').click()
  await expect(page.locator('.bookmark')).toHaveAttribute('aria-pressed','true')
  await page.goto('/favorites')
  await expect(page.locator('.saved-list a')).toHaveCount(101,{timeout:1300})
  await expect(page.getByRole('link',{name:'Garden 99'})).toBeVisible()
})

test('quota errors keep the previous state and retry the same action across tabs',async({page,context})=>{
  await page.addInitScript(key=>{
    const original=Storage.prototype.setItem
    Storage.prototype.setItem=function(k,v){
      if(k===key && !sessionStorage.getItem('space'))throw new DOMException('Full','QuotaExceededError')
      original.call(this,k,v)
    }
  },key)
  await page.goto('/album/view/fixture')
  const save=page.locator('.bookmark')
  await save.click()
  await expect(page.getByRole('button',{name:'Retry',exact:true})).toBeVisible({timeout:1300})
  await expect(save).toHaveAttribute('aria-pressed','false')
  const other=await context.newPage()
  await other.route('**/src/browse-content.ts*',route=>route.fulfill({contentType:'text/javascript',body:fixtureModule}))
  await other.goto('/album/view/fixture')
  await other.locator('.bookmark').click()
  await expect(save).toHaveAttribute('aria-pressed','true')
  await page.evaluate(()=>sessionStorage.setItem('space','yes'))
  await page.getByRole('button',{name:'Retry',exact:true}).click()
  await expect(page.locator('.favorite-notice')).toHaveCount(0)
  await expect(save).toHaveAttribute('aria-pressed','true')
  expect(await page.evaluate(key=>JSON.parse(localStorage.getItem(key)!).length,key)).toBe(1)
  await page.evaluate(()=>sessionStorage.removeItem('space'))
  await save.click()
  await expect(page.getByRole('button',{name:'Retry',exact:true})).toBeVisible()
  await expect(save).toHaveAttribute('aria-pressed','true')
  await page.evaluate(()=>sessionStorage.setItem('space','yes'))
  await page.getByRole('button',{name:'Retry',exact:true}).click()
  await expect(save).toHaveAttribute('aria-pressed','false')
  await expect(other.locator('.bookmark')).toHaveAttribute('aria-pressed','false')
  await other.close()
})

test('remove and undo unavailable favorites without opening or paying for them',async({page})=>{
  await page.addInitScript(key=>localStorage.setItem(key,JSON.stringify([
    {path:'/album/view/retired',title:'Gone'},{path:'/album/view/still',title:'Still here'}
  ])),key)
  await page.goto('/favorites')
  const remove=page.locator('.saved-list button')
  await expect(remove).toHaveCount(2,{timeout:1300})
  await remove.first().press('Enter')
  await expect(page.locator('.saved-list a')).toHaveCount(1)
  await expect(page.getByRole('link',{name:'Still here'})).toBeFocused()
  await page.getByRole('button',{name:'Undo'}).click()
  await expect(page.locator('.saved-list a')).toHaveText(['Gone','Still here'])
  await expect(page).toHaveURL(/\/favorites$/)
  expect(await page.evaluate(()=>localStorage.getItem('test-purchases'))).toBeNull()
})

test('a fixed site can remove and restore only visible favorites, also when the catalog is offline',async({page})=>{
  const source='k51qzi5uqu5diwt9jtoj58nc0scd99g9jo8qruewwx8xyiybpqmdgv4horfgm6'
  const hidden={path:'/album/view/another',title:'Outside'}
  const visible={path:'/album/view/retired?source='+source,title:'Local'}
  await page.route('**/config.json',route=>route.fulfill({json:{sources:[source]}}))
  await page.addInitScript(({key,hidden,visible})=>localStorage.setItem(key,JSON.stringify([hidden,visible])),{key,hidden,visible})
  await page.goto('/favorites')
  await expect(page.locator('.saved-list a')).toHaveText(['Local'])
  await page.context().setOffline(true)
  await page.locator('.remove-favorite').click()
  await expect(page.locator('.saved-list a')).toHaveCount(0)
  await expect(page.locator('.list-filter')).toBeFocused()
  expect(await page.evaluate(key=>JSON.parse(localStorage.getItem(key)!),key)).toEqual([hidden])
  await page.getByRole('button',{name:'Undo'}).click()
  await expect(page.locator('.saved-list a')).toHaveText(['Local'])
  expect(await page.evaluate(key=>JSON.parse(localStorage.getItem(key)!),key)).toEqual([hidden,visible])
})

test('a storage read failure has a recovery action and never reports an empty library',async({page})=>{
  await page.addInitScript(key=>{
    localStorage.setItem(key,JSON.stringify([{path:'/album/view/retired',title:'Local'}]))
    const read=Storage.prototype.getItem
    Storage.prototype.getItem=function(k){
      if(k===key && !sessionStorage.getItem('available'))throw new DOMException('Blocked','SecurityError')
      return read.call(this,k)
    }
  },key)
  await page.goto('/favorites')
  await expect(page.getByText('Couldn’t load favorites.')).toBeVisible()
  await expect(page.locator('.library-view .empty-state')).toHaveCount(0)
  await page.evaluate(()=>sessionStorage.setItem('available','yes'))
  await page.getByRole('button',{name:'Retry'}).click()
  await expect(page.locator('.saved-list a')).toHaveText(['Local'])
})
