import { expect, test, type Page } from '@playwright/test'
import { CID } from 'multiformats/cid'
import { sha256 } from 'multiformats/hashes/sha2'

const source = 'k51qzi5uqu5diwt9jtoj58nc0scd99g9jo8qruewwx8xyiybpqmdgv4horfgm6'
const cid = CID.createV1(0x55, await sha256.digest(new TextEncoder().encode('share dialog fixture'))).toString()
const album = '/album/view/' + cid
const scene = album + '/scene/page-2'

// Exercise the real routes and actions with no live account, publication or social provider.
async function prepare(page: Page) {
  await page.route('**/src/browse-content.ts*', route => route.fulfill({
    contentType: 'text/javascript',
    body: `
      const source = {sourceName:'${source}', name:'Test source', tags:{}, filters:[], tagIds:[]}
      const album = {ipfsHash:'${cid}', name:'Test album', systemTagIds:[], customTagKeys:[], sceneNum:24}
      const scenes = Array.from({length:24}, (_,i) => ({identity:'page-'+(i+1), bookmark:'Sample '+(i+1), actionNum:1, kind:i===3?2:0}))
      export const isProductionReading=()=>true, isPublicMetadataOnly=()=>false, canReadScenes=()=>true
      export const currentPolicy={__v_isRef:true,value:undefined}
      export const previewSourceNames=()=>[source.sourceName], loadSourceNames=async()=>previewSourceNames()
      export const sourceCatalogRevision={__v_isRef:true,value:0}, initializeConfiguredAccount=async()=>{}
      export const loadSourceSummary=async()=>source, loadSource=async()=>({source,albums:[album]})
      export const loadAlbum=async()=>({source,album,scenes})
      export const loadSourceIcon=async()=>{}, loadAlbumCover=loadSourceIcon, loadSceneThumbnail=loadSourceIcon
      export async function loadSceneContent(){ throw Error('Sharing must never read a scene') }
    `,
  }))
  await page.addInitScript(() => {
    localStorage.setItem('otakuroom-language', 'en')
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (url: string) => {
      if (sessionStorage.getItem('deny')) throw new DOMException('Denied', 'NotAllowedError')
      sessionStorage.setItem('copied', url)
    } } })
    Object.defineProperty(navigator, 'canShare', { value: () => !sessionStorage.getItem('unsupported') })
    Object.defineProperty(navigator, 'share', { value: async (data: ShareData) => {
      sessionStorage.setItem('shared', JSON.stringify(data))
      throw new DOMException('User cancelled', 'AbortError')
    } })
  })
}

test('source, album and scene share the exact verified location and keep the desktop list in place', async ({ page }) => {
  await prepare(page)
  await page.setViewportSize({ width: 1280, height: 720 })
  for (const path of ['/source/view/' + source, album + '?source=' + source, scene + '?source=' + source]) {
    await page.goto(path + (path.includes('?') ? '&' : '?') + '_invitation=private&token=fake#secret')
    const trigger = page.locator('button.publication-share')
    const dialog = page.getByRole('dialog', { name: 'Share', exact: true })
    await expect(trigger).toBeVisible()
    if (path.startsWith(album + '?')) await page.evaluate(() => window.scrollBy(0, 35))
    const position = () => trigger.evaluate(el => {
      const box = el.getBoundingClientRect()
      return { right: box.right, bottom: box.bottom, scroll: window.scrollY, documentHeight: document.documentElement.scrollHeight }
    })
    await trigger.focus()
    const before = await position()
    await page.keyboard.press('Enter')
    await expect(dialog).toBeVisible()
    const box = (await dialog.boundingBox())!
    expect(Math.abs(box.x + box.width - before.right)).toBeLessThanOrEqual(1)
    expect(Math.abs(box.y - before.bottom - 8)).toBeLessThanOrEqual(1)
    await expect(dialog.getByRole('button', { name: 'Copy link' })).toBeFocused()
    await page.keyboard.press('Enter')
    const url = 'https://web.otakuroom.net' + path
    await expect(dialog.getByRole('status')).toHaveText('Link copied.')
    expect(await page.evaluate(() => sessionStorage.getItem('copied'))).toBe(url)
    for (const [name, key] of [['X', 'url'], ['Telegram', 'url'], ['Facebook', 'u']]) {
      const link = dialog.getByRole('link', { name, exact: true })
      expect([...new URL((await link.getAttribute('href'))!).searchParams]).toEqual([[key, url]])
      await expect(link).toHaveAttribute('rel', 'noopener noreferrer')
    }
    await page.mouse.move(1, 1)
    await page.mouse.wheel(0, 200)
    expect(await position()).toEqual(before)
    await page.keyboard.press('Escape')
    await expect(dialog).toHaveCount(0)
    await expect(trigger).toBeFocused()
    expect(await position()).toEqual(before)
  }
})

test('wide desktop sharing leaves every visible scene card and the scroll offset unchanged',async({page})=>{
  await prepare(page)
  await page.goto(album+'?source='+source)
  const trigger=page.locator('.publication-share'), grid=page.locator('.scene-grid')
  await expect(grid.locator('li')).toHaveCount(24)
  for(const [width,height] of [[1440,900],[1920,1080],[2560,1440]]){
    await page.setViewportSize({width,height})
    await trigger.focus()
    const layout=()=>grid.evaluate(el=>({scroll:scrollY,cards:[...el.children].map(card=>{
      const r=card.getBoundingClientRect();return [card.querySelector('a')?.getAttribute('href'),r.x,r.y,r.width,r.height]
    })}))
    const before=await layout()
    await trigger.press('Enter')
    await expect(page.getByRole('dialog',{name:'Share',exact:true})).toBeVisible()
    expect(await layout()).toEqual(before)
    await page.keyboard.press('Escape')
    await expect(trigger).toBeFocused()
    expect(await layout()).toEqual(before)
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
  }
})

test('fullscreen menu restores focus and ignores a late clipboard rejection after reopening', async ({ page }) => {
  await prepare(page)
  await page.goto(scene + '?source=' + source)
  const trigger = page.locator('button.publication-share')
  const dialog = page.getByRole('dialog')
  await trigger.evaluate(el => {
    navigator.clipboard.writeText = () => new Promise<void>((_, reject) => {
      window.addEventListener('reject-copy', () => reject(new Error('Permission denied')), { once: true })
    })
    return el.closest('main')!.requestFullscreen()
  })
  await trigger.click()
  await dialog.getByRole('button', { name: 'Copy link' }).click()
  await page.keyboard.press('Escape')
  await expect(trigger).toBeFocused()
  expect(await page.evaluate(() => document.fullscreenElement === document.querySelector('main'))).toBe(true)
  await trigger.click()
  await page.evaluate(() => window.dispatchEvent(new Event('reject-copy')))
  await expect(dialog.getByRole('button', { name: 'Copy link' })).toBeFocused()
  await expect(dialog.getByRole('textbox')).toHaveCount(0)
})

test.describe('touch sharing', () => {
  test.use({ hasTouch: true })
  test('four locales keep dialog names and touch targets usable on narrow screens', async ({ page }) => {
    await prepare(page)
    await page.setViewportSize({ width: 320, height: 568 })
    await page.goto(scene + '?source=' + source)
    for (const [code, name, close] of [['en', 'Share', 'Close'], ['cn', '分享', '关闭'],
      ['tw', '分享', '關閉'], ['ja', '共有', '閉じる']]) {
      await page.locator('.language select').selectOption(code)
      await page.getByRole('button', { name, exact: true }).tap()
      const dialog = page.getByRole('dialog', { name, exact: true })
      await expect(dialog).toBeVisible()
      expect(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth &&
        [...el.querySelectorAll('button,a')].every(control => {
          const { width, height } = control.getBoundingClientRect()
          return width >= 44 && height >= 44
        }))).toBe(true)
      await dialog.getByRole('button', { name: close, exact: true }).tap()
    }
  })

  test('album actions stay compact while the share dialog keeps readable full-size buttons', async ({ page }) => {
    await prepare(page)
    await page.goto(album+'?source='+source)
    const trigger=page.locator('.publication-share')
    const grid=page.locator('ul.scene-grid')
    const dialog=page.locator('.share-dialog')
    for(const [width,height] of [[320,568],[390,844],[621,375],[844,390],[768,1024]]) {
      await page.setViewportSize({width,height})
      for(const lang of ['cn','en','tw','ja']) {
        await page.locator('.language select').selectOption(lang)
        await expect(trigger).toBeVisible()
        const position=()=>grid.evaluate(el=>{
          const {top,width}=el.getBoundingClientRect()
          return [top,scrollY,width]
        })
        const before=await position()
        expect(before[0]).toBeLessThan(Math.min(300,height-80))
        await trigger.tap()
        const copy=dialog.locator('.share-methods button').first()
        await expect(copy).toBeVisible()
        expect(await copy.evaluate(el=>{
          const style=getComputedStyle(el), box=el.getBoundingClientRect()
          return box.width>=124 && box.height>=44 && box.height<=72 && el.scrollWidth<=el.clientWidth &&
            style.backgroundColor!=='rgba(0, 0, 0, 0)' && style.color!==style.backgroundColor
        })).toBe(true)
        expect(await position()).toEqual(before)
        await page.keyboard.press('Escape')
        await expect(trigger).toBeFocused()
        expect(await position()).toEqual(before)
      }
    }
  })

  test('bottom sheet survives rotation, cancellation, manual copy, and backdrop dismissal', async ({ page }) => {
    await prepare(page)
    await page.setViewportSize({ width: 320, height: 568 })
    const path = scene + '?source=' + source
    await page.goto(path)
    const trigger = page.locator('button.publication-share')
    const dialog = page.getByRole('dialog')
    await trigger.tap()
    await dialog.getByRole('button', { name: 'Share with another app' }).tap()
    expect(await page.evaluate(() => JSON.parse(sessionStorage.getItem('shared')!))).toEqual({ url: 'https://web.otakuroom.net' + path })
    await expect(dialog.getByRole('textbox')).toHaveCount(0)
    await page.evaluate(() => sessionStorage.setItem('deny', 'yes'))
    await dialog.getByRole('button', { name: 'Copy link' }).tap()
    const field = dialog.getByRole('textbox')
    await expect(field).toBeFocused()
    expect(await field.evaluate((el: HTMLInputElement) => el.value.slice(el.selectionStart!, el.selectionEnd!))).toBe('https://web.otakuroom.net' + path)
    for (const [width, height] of [[320, 568], [568, 320], [667, 375], [390, 844]]) {
      await page.setViewportSize({ width, height })
      const box = (await dialog.boundingBox())!
      expect(Math.abs(box.y + box.height - height)).toBeLessThanOrEqual(1)
      expect(box.y).toBeGreaterThan(0)
      expect(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight)).toBe(true)
    }
    await page.touchscreen.tap(5, 5)
    await expect(dialog).toHaveCount(0)
    await expect(trigger).toBeFocused()
    await trigger.tap()
    await expect(dialog.getByRole('textbox')).toHaveCount(0)
    await page.evaluate(() => sessionStorage.setItem('unsupported', 'yes'))
    await dialog.getByRole('button', { name: 'Share with another app' }).tap()
    await expect(field).toBeFocused()
    await dialog.getByRole('button', { name: 'Close', exact: true }).tap()
    await expect(trigger).toBeFocused()
  })
})
