import { expect, test, type Page } from '@playwright/test'
import { confirmScene, fixtureModule, purchases, scenePath } from './reader-actions'

type Picture = {
  width: number
  height: number
  paint: [number, number, number, number]
  layout?: 'tileTop' | 'stack'
  layered?: boolean
}

async function readPicture(page: Page, picture: Picture, css = '') {
  const body = fixtureModule.replace("return {layout:'stack',actions:[{id:'one',media:await image()}]}", `
    const {width,height,paint,layout='stack',layered} = ${JSON.stringify(picture)}
    const canvas = document.createElement('canvas')
    canvas.width = width; canvas.height = height
    const ctx = canvas.getContext('2d')
    ctx.fillStyle = '#3465d9'
    ctx.fillRect(...paint)
    const media = await new Promise(resolve=>canvas.toBlob(resolve))
    if (!layered) return {layout,actions:[{id:'one',media}]}
    const texture = {id:'art',size:{width,height}}
    const transform = {position:{x:0,y:0},scale:{x:1,y:1},rotation:0}
    const layers = [{id:0,type:'image',isBackground:true,texture,transform}]
    const config = {configType:'build',canvasSize:{width,height},alignType:'center',layers}
    const textures = [{id:'art',width,height,source:media}]
    return {layout,actions:[{id:'one',canvas:{config,textures}}]}`)
  const context = page.context()
  await context.route('**/src/app/runtime.ts*', route => route.fulfill({contentType:'text/javascript',body}))
  await context.addInitScript(() => localStorage.setItem('otakuroom-language','en'))
  await page.goto(scenePath())
  if (css) await page.addStyleTag({ content: css })
  await confirmScene(page, 0)
}

async function decodedImage(page: Page) {
  const image = page.locator('.reader-stage img')
  await image.evaluate((el: HTMLImageElement) => el.decode())
  await afterPaint(page)
  return image
}

function afterPaint(page: Page) {
  return page.evaluate(()=>new Promise<void>(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))))
}

const progress = (page: Page) => page.evaluate(()=>Object.keys(localStorage).some(key=>key.startsWith('otakuroom-last-read-v1:')))

test('transparent screens of a paid long image keep the receipt until scrolling reaches its pixels', async ({page,context}) => {
  await page.setViewportSize({width:390,height:844})
  await readPicture(page, {width:390,height:3000,paint:[0,2000,390,1000],layout:'tileTop'})
  const image = await decodedImage(page)
  const below = () => image.evaluate(el => {
    const box = el.getBoundingClientRect()
    return box.top + box.height * 2 / 3 > el.closest('.reader-stage')!.getBoundingClientRect().bottom
  })
  expect(await below()).toBe(true)
  expect(await progress(page)).toBe(false)
  const other = await context.newPage()
  await other.goto(scenePath())
  await expect(other.getByText(/Access was granted in a different session/)).toBeVisible()
  await expect(other.getByRole('button',{name:'Read using coins'})).toHaveCount(0)
  await other.close()
  const stage = page.locator('.reader-stage')
  const width = await image.evaluate(el=>el.getBoundingClientRect().width)
  await page.locator('.scene-reader').press('=')
  await expect.poll(()=>image.evaluate(el=>el.getBoundingClientRect().width)).toBeGreaterThan(width)
  await stage.evaluate(el=>{el.scrollTop=el.clientHeight})
  await afterPaint(page)
  expect(await below()).toBe(true)
  expect(await progress(page)).toBe(false)
  await stage.evaluate(el=>{el.scrollTop=el.scrollHeight})
  await expect.poll(()=>progress(page)).toBe(true)
  expect(await purchases(page)).toBe(1)
})

test('exposing only the transparent area of a centered PNG does not count as reading', async ({page}) => {
  await page.setViewportSize({width:1440,height:900})
  await readPicture(page, {width:32,height:32,paint:[12,0,8,32]},
    '.reader-action:not(.revealed)::after {content:""; position:absolute; inset:0 36%; z-index:1; background:black}')
  const image = await decodedImage(page)
  expect(await image.evaluate(el=>{
    const box = el.getBoundingClientRect()
    return box.width > box.height && document.elementFromPoint(box.left+box.width/2, box.top+box.height/2) !== el
  })).toBe(true)
  expect(await progress(page)).toBe(false)
  await image.evaluate(el=>el.closest('.reader-action')!.classList.add('revealed'))
  await expect.poll(()=>progress(page)).toBe(true)
  expect(await purchases(page)).toBe(1)
})

for (const covered of [false, true]) test('a thin painted line on a transparent PNG is counted only when visible, covered=' + covered, async ({page}) => {
  await page.setViewportSize({width:390,height:844})
  const mask = '.reader-action:not(.revealed)::after {content:"";position:absolute;inset:0 47%;z-index:1;background:black}'
  await readPicture(page, {width:1024,height:1024,paint:[502,0,20,1024]}, covered ? mask : '')
  const image = await decodedImage(page)
  await expect(image).toBeInViewport({ratio:.99})
  const lineVisible = () => image.evaluate(el=>{
    const box = el.getBoundingClientRect()
    return document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2) === el
  })
  if (covered) {
    expect(await lineVisible()).toBe(false)
    expect(await progress(page)).toBe(false)
    await image.evaluate(el=>el.closest('.reader-action')!.classList.add('revealed'))
  }
  expect(await lineVisible()).toBe(true)
  await expect.poll(()=>progress(page)).toBe(true)
  expect(await purchases(page)).toBe(1)
})

test('a small opaque PNG still counts on first display', async ({page}) => {
  await page.setViewportSize({width:390,height:844})
  await readPicture(page, {width:8,height:6,paint:[0,0,8,6]})
  await expect(await decodedImage(page)).toBeInViewport()
  await expect.poll(()=>progress(page)).toBe(true)
  expect(await purchases(page)).toBe(1)
})

test('a layered canvas needs visible pixels and cannot complete without a renderer', async ({page}) => {
  await page.setViewportSize({width:390,height:844})
  const supported = await page.evaluate(()=>!!document.createElement('canvas').getContext('webgl'))
  await readPicture(page, {width:390,height:3000,paint:[0,2000,390,1000],layout:'tileTop',layered:true})
  if (!supported) {
    await expect(page.getByText('This page could not be decoded.',{exact:true})).toBeVisible()
    expect(await progress(page)).toBe(false)
    await page.reload()
    await expect(page.getByText(/Access was granted in a different session/)).toBeVisible()
    await expect(page.getByRole('button',{name:'Read using coins'})).toHaveCount(0)
  } else {
    await expect(page.locator('.shared-canvas[aria-busy="false"] canvas')).toBeVisible()
    await afterPaint(page)
    expect(await progress(page)).toBe(false)
    await page.locator('.reader-stage').evaluate(el=>{el.scrollTop=el.scrollHeight})
    await expect.poll(()=>progress(page)).toBe(true)
  }
  expect(await purchases(page)).toBe(1)
})
