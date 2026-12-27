import { expect, test, type Locator, type Page } from '@playwright/test'

async function sample(page: Page, canvas: Locator, x: number, y: number) {
  const screenshot = await canvas.screenshot({scale:'css'})
  return page.evaluate(async ({data,x,y})=>{
    const bytes = Uint8Array.from(atob(data),value=>value.charCodeAt(0))
    const bitmap = await createImageBitmap(new Blob([bytes],{type:'image/png'}))
    try {
      const canvas = document.createElement('canvas')
      canvas.width=bitmap.width;canvas.height=bitmap.height
      const context=canvas.getContext('2d')!
      context.drawImage(bitmap,0,0)
      return [...context.getImageData(Math.floor(bitmap.width*x),Math.floor(bitmap.height*y),1,1).data]
    } finally { bitmap.close() }
  },{data:screenshot.toString('base64'),x,y})
}
function closeColor(actual:number[],expected:number[]) {
  return actual.every((value,index)=>Math.abs(value-expected[index])<8)
}

test('read-only shared renderer handles real layered pixels, resize and lifetime under strict CSP', async ({ page, baseURL }) => {
  const origin = new URL(baseURL!).origin
  const requests:string[]=[]
  const consoleErrors:string[]=[]
  page.on('request', request=>{ if(new URL(request.url()).origin !== origin && !request.url().startsWith('data:') && !request.url().startsWith('blob:'))requests.push(request.url()) })
  page.on('pageerror',error=>consoleErrors.push(error.message))
  await page.goto('/tests/media/shared-canvas-browser.html')
  await page.waitForFunction(()=>!!window.canvasHarness)
  await page.evaluate(()=>window.canvasHarness.mount())
  const host=page.locator('.shared-canvas')
  await expect(host).toHaveAttribute('aria-busy','false',{timeout:20_000})
  const canvas=host.locator('canvas')
  await expect(canvas).toBeVisible()
  await expect.poll(async()=>closeColor(await sample(page,canvas,.1,.1),[240,25,40,255])).toBe(true)
  await expect.poll(async()=>closeColor(await sample(page,canvas,.5,.5),[130,42,135,255])).toBe(true)
  await page.evaluate(()=>window.canvasHarness.size(192,1.25))
  await expect.poll(()=>canvas.evaluate(element=>Math.round(element.getBoundingClientRect().width))).toBe(192)
  await expect.poll(async()=>closeColor(await sample(page,canvas,.5,.5),[130,42,135,255])).toBe(true)
  const initial=await page.evaluate(()=>window.canvasHarness.stats())
  await page.evaluate(()=>window.canvasHarness.mount('second'))
  await expect(host).toHaveAttribute('aria-busy','false',{timeout:20_000})
  await expect.poll(async()=>closeColor(await sample(page,canvas,.1,.1),[240,170,25,255])).toBe(true)
  expect((await page.evaluate(()=>window.canvasHarness.stats())).destroyed).toBeGreaterThanOrEqual(initial.destroyed+2)

  await page.evaluate(()=>window.canvasHarness.mount('particle'))
  await expect(host).toHaveAttribute('aria-busy','false',{timeout:20_000})
  await expect.poll(async()=>closeColor(await sample(page,canvas,12/64,52/64),[255,255,255,255])).toBe(true)

  await page.evaluate(()=>window.canvasHarness.mount('two'))
  await expect(page.locator('.shared-canvas[aria-busy="false"]')).toHaveCount(2)
  await page.evaluate(()=>window.canvasHarness.removeSecond())
  await expect(page.locator('.shared-canvas canvas')).toHaveCount(1)
  await expect.poll(async()=>closeColor(await sample(page,canvas,.1,.1),[240,25,40,255])).toBe(true)
  await page.evaluate(()=>window.canvasHarness.clear())
  await expect(page.locator('.shared-canvas canvas')).toHaveCount(0)
  await expect.poll(()=>page.evaluate(()=>window.canvasHarness.stats().live)).toBe(0)

  await page.evaluate(()=>window.canvasHarness.mount('mismatch'))
  await expect.poll(()=>page.evaluate(()=>window.canvasHarness.stats().errors)).toBe(1)
  await expect(page.locator('.shared-canvas canvas')).toHaveCount(0)
  await expect.poll(()=>page.evaluate(()=>window.canvasHarness.stats().live)).toBe(0)
  expect(consoleErrors).toEqual([])
  expect(requests).toEqual([])
})
