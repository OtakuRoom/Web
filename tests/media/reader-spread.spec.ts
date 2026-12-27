import { expect, test } from '@playwright/test'
import { base36 } from 'multiformats/bases/base36'
import { CID } from 'multiformats/cid'
import { fixtureModule, purchases, scenePath, sourceName } from './reader-actions'

for (const layout of ['tileLeft', 'tileRight']) {
  test(layout + ' keeps the selected image when reversing a wide spread', async ({ page }) => {
    const left = layout === 'tileLeft'
    await page.setViewportSize(left ? { width: 390, height: 844 } : { width: 1440, height: 900 })
    const body = fixtureModule.replaceAll('actionNum:1', 'actionNum:7')
      .replace("identity:'fixture'", "identity:'fixture',signer:'" + CID.parse(sourceName, base36).toString() + "'")
      .replace("return {layout:'stack',actions:[{id:'one',media:await image()}]}", `
        const media=await image()
        return {layout:'${layout}',actions:Array.from({length:7},(_,n)=>({id:'tile_'+n,media}))}`)
    await page.route('**/src/app/runtime.ts*', route => route.fulfill({ contentType: 'text/javascript', body }))
    await page.addInitScript(() => localStorage.setItem('otakuroom-language', 'cn'))
    await page.goto(scenePath())
    await page.getByTestId('confirm-scene').click()
    const reader = page.locator('.scene-reader')
    const stage = page.locator('.reader-stage')
    const reverse = left ? 'right' : 'left'
    async function check(n: number, direction: string, zoom = 1) {
      const image = stage.locator('[data-page="' + (n - 1) + '"] img')
      await expect(image).toBeInViewport({ ratio: .95 })
      const reversed = await stage.locator('[data-page]').evaluateAll(nodes =>
        nodes[0].getBoundingClientRect().left > nodes[1].getBoundingClientRect().left)
      expect(reversed).toBe(direction === 'auto' ? !left : direction === 'right')
      await expect.poll(() => page.evaluate(() =>
        JSON.parse(localStorage.getItem('otakuroom-last-read-v1:"test-user"') ?? 'null')?.viewport?.hint,
      )).toMatchObject({ action: 'tile_' + (n - 1), direction, zoom })
      await expect(page.locator('.reader-progress')).toHaveText(n + ' / 7')
    }
    async function flip(n: number, direction: string, zoom = 1) {
      await page.locator('.reader-options').click()
      await page.getByLabel('阅读方向').selectOption(direction)
      await page.keyboard.press('Escape')
      await check(n, direction, zoom)
    }

    await check(1, 'auto')
    await flip(1, reverse)
    await reader.press('End')
    await check(7, reverse)
    await flip(7, 'auto')
    await reader.press('Home')
    await check(1, 'auto')
    await reader.press('=')
    await flip(1, reverse, 1.25)
    await stage.evaluate(el => { el.scrollLeft = (el.scrollWidth - el.clientWidth) / 2 })
    await check(4, reverse, 1.25)
    await page.locator('[data-intent=previous-page]').click()
    await check(3, reverse, 1.25)
    await flip(3, 'auto', 1.25)
    await flip(3, reverse, 1.25)
    await expect(page).toHaveURL(scenePath())
    expect(await purchases(page)).toBe(1)
  })
}

test('RTL retry reveals the painted image even when the empty margin already overlaps the stage', async ({ page }) => {
  await page.setViewportSize({ width: 844, height: 390 })
  const body = fixtureModule.replaceAll('actionNum:1', 'actionNum:2')
    .replace("identity:'fixture'", "identity:'fixture',signer:'" + CID.parse(sourceName, base36).toString() + "'")
    .replace("return {layout:'stack',actions:[{id:'one',media:await image()}]}", `
      async function picture(height) {
        const canvas = new OffscreenCanvas(240, height)
        canvas.getContext('2d').fillRect(0, 0, 240, height)
        return canvas.convertToBlob()
      }
      return {layout:'tileRight',actions:[
        {id:'one',media:intent==='reload' ? await picture(360) : new Blob(['bad'],{type:'image/png'})},
        {id:'two',media:await picture(1800)}
      ]}`)
  await page.route('**/src/app/runtime.ts*', route => route.fulfill({ contentType: 'text/javascript', body }))
  await page.addInitScript(() => localStorage.setItem('otakuroom-language', 'cn'))
  await page.goto(scenePath())
  await page.getByTestId('confirm-scene').click()
  const retry = page.locator('.reader-message button')
  await expect(retry).toBeVisible()
  for (let n = 0; n < 12; n++) await page.locator('.scene-reader').press('=')
  await expect(retry).toBeInViewport()
  await retry.click()
  await expect.poll(() => page.locator('.reader-stage [data-page="0"] img').evaluate((img: HTMLImageElement) => {
    const box = img.getBoundingClientRect()
    const width = Math.min(box.width, box.height * img.naturalWidth / img.naturalHeight)
    const stage = img.closest('.reader-stage')!.getBoundingClientRect()
    return Math.abs(box.left + box.width / 2 - stage.left - stage.width / 2) < width / 2
  })).toBe(true)
  await expect.poll(() => page.evaluate(() =>
    JSON.parse(localStorage.getItem('otakuroom-last-read-v1:"test-user"') ?? 'null')?.viewport?.hint,
  )).toMatchObject({ action: 'one', zoom: 4 })
  await expect(page.locator('.reader-progress')).toHaveText('1 / 2')
  expect(await purchases(page)).toBe(1)
})
