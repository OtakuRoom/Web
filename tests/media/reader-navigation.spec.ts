import { expect, test, type Locator, type Page } from '@playwright/test'
import { base36 } from 'multiformats/bases/base36'
import { CID } from 'multiformats/cid'
import { expectAccountWithoutResume, fixtureCid, fixtureModule, ordinaryScene, purchases, scenePath, sourceName } from './reader-actions'

const pageSlider = (page: Page) => page.getByRole('slider', { name: '页码' })
const progressSlider = (page: Page) => page.getByRole('slider', { name: '阅读进度' })
const saved = (page: Page) => page.evaluate(() =>
  JSON.parse(localStorage.getItem('otakuroom-last-read-v1:"test-user"') ?? 'null')?.viewport?.hint)
const longPages = Array.from({ length: 128 }, (_, i) => i === 63 ? 960 : i === 64 ? 120 : 240)

async function displayed(page: Page, n: number) {
  await expect(page.getByAltText('第 ' + n + ' 页', { exact: true })).toBeInViewport()
  await expect.poll(() => saved(page)).toMatchObject({ action: 'sheet_' + n })
}

async function open(page: Page, heights = [240, 240, 240, 240, 240], layout: 'stack' | 'tileTop' = 'stack') {
  const reads: string[] = []
  await page.exposeFunction('recordRead', (id: string) => { reads.push(id) })
  const body = fixtureModule
    .replace('await accountSession.authorizer', 'await window.recordRead(scene.identity);await accountSession.authorizer')
    .replace("return {layout:'stack',actions:[{id:'one',media:await image()}]}", `
      const actions=await Promise.all(${JSON.stringify(heights)}.map(async(height,n)=>{
        const art=new OffscreenCanvas(240,height)
        const ctx=art.getContext('2d')
        ctx.fillStyle='hsl('+(n*64)+' 65% 46%)'
        ctx.fillRect(0,0,art.width,height)
        return {id:'sheet_'+(n+1),media:await art.convertToBlob()}
      }))
      return {layout:'${layout}',actions}`) + `
    album.signer='${CID.parse(sourceName, base36).toString()}'
    scenes[0].actionNum=${heights.length}
    scenes.unshift({...scenes[1],identity:'before',bookmark:'Earlier scene',ipfsHash:'${fixtureCid('before')}'})
    album.sceneNum=scenes.length`
  await page.route('**/*', route => {
    const url = new URL(route.request().url())
    if (url.protocol === 'blob:' && url.origin === new URL(page.url()).origin) return route.continue()
    if (!['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname)) return route.abort()
    return url.pathname === '/src/app/runtime.ts' ? route.fulfill({ contentType: 'text/javascript', body }) : route.continue()
  })
  await page.addInitScript(() => localStorage.setItem('otakuroom-language', 'cn'))
  await page.goto(scenePath())
  await expect(page.getByTestId('confirm-scene')).toBeEnabled()
  await expect(page.getByRole('slider')).toHaveCount(0)
  expect(await purchases(page)).toBe(0)
  await page.getByTestId('confirm-scene').click()
  await displayed(page, 1)
  return async (count = 1) => {
    await expect(page).toHaveURL(scenePath())
    await expect(page.locator('.reader-balance')).toHaveText('8')
    expect(reads).toEqual(Array(count).fill('one'))
    expect(await purchases(page)).toBe(1)
  }
}

async function atPercent(page: Page, target: number) {
  await expect.poll(() => page.locator('.reader-stage').evaluate(el =>
    Math.round(100 * el.scrollTop / (el.scrollHeight - el.clientHeight)))).toBe(target)
}

test.describe('inline reader navigation', () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  test('scrubbing previews a page until release and keyboard steps stay inside the scene', async ({ page }) => {
    const checkLedger = await open(page)
    const slider = pageSlider(page)
    await expect(slider).toHaveAttribute('min', '1')
    await expect(slider).toHaveAttribute('max', '5')
    await expect(slider).toHaveAttribute('aria-valuetext', '第 1 页，共 5 页')
    const box = (await slider.boundingBox())!
    const y = box.y + box.height / 2
    for (const cancel of [true, false]) {
      await page.mouse.move(box.x + 7, y)
      await page.mouse.down()
      await page.mouse.move(box.x + box.width / 2, y, { steps: 6 })
      await expect(slider).toHaveAttribute('aria-valuetext', '第 3 页，共 5 页')
      await displayed(page, 1)
      if (cancel) await page.keyboard.press('Escape')
      await page.mouse.up()
      await expect(slider).toHaveValue(cancel ? '1' : '3')
      await displayed(page, cancel ? 1 : 3)
    }
    await slider.press('ArrowRight')
    await displayed(page, 4)
    await slider.press('End')
    await slider.press('ArrowRight')
    await displayed(page, 5)
    await slider.press('Home')
    await slider.press('ArrowLeft')
    await displayed(page, 1)
    await checkLedger()
  })

  test('jump to the end follows the final image as it loads and releases when scrolling back', async ({ page }) => {
    const checkLedger = await open(page, [240, 720, 400, 240, 960], 'tileTop')
    const slider = progressSlider(page)
    await slider.press('End')
    await expect(page.getByAltText('第 5 页', { exact: true })).toHaveJSProperty('naturalHeight', 960)
    await displayed(page, 5)
    await expect(slider).toHaveAttribute('aria-valuetext', '100%')
    await atPercent(page, 100)
    await page.locator('.reader-stage').evaluate(el => el.scrollTo(0, 0))
    await displayed(page, 1)
    await expect(slider).toHaveAttribute('aria-valuetext', '0%')
    await atPercent(page, 0)
    await checkLedger()
  })

  test('waterfall progress follows scroll distance across unequal image heights', async ({ page }) => {
    const checkLedger = await open(page, [240, 720], 'tileTop')
    const slider = progressSlider(page)
    await expect(slider).toHaveAttribute('aria-valuetext', '0%')
    await page.getByAltText('第 2 页', { exact: true }).evaluate((img: HTMLImageElement) => img.decode())
    await slider.fill('50')
    await atPercent(page, 50)
    await displayed(page, 2)
    await slider.press('End')
    await expect(slider).toHaveAttribute('aria-valuetext', '100%')
    await atPercent(page, 100)
    await page.locator('.reader-stage').evaluate(el => el.scrollTo(0, (el.scrollHeight - el.clientHeight) / 4))
    await expect(slider).toHaveAttribute('aria-valuetext', '25%')
    await slider.press('Home')
    await atPercent(page, 0)
    await displayed(page, 1)
    await checkLedger()
  })
})

test.describe('compact reader navigation', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })

  test('a multi-image waterfall uses the same percentage in the toolbar and directory', async ({ page }) => {
    const ledger = await open(page, Array(7).fill(240), 'tileTop')
    const counter = page.locator('.reader-counter')
    await page.locator('.reader-stage').evaluate(el => { el.scrollTop = .6 * (el.scrollHeight - el.clientHeight) })
    await atPercent(page, 60)
    await displayed(page, 5)
    await expect(counter).toHaveText('60%')
    await expect(counter).toHaveAccessibleName(/阅读进度 60%/)
    await counter.tap()
    await expect(progressSlider(page)).toHaveValue('60')
    await expect(page.locator('.reader-thumb[aria-current=true]')).toHaveAccessibleName('第 5 页')
    await page.keyboard.press('Escape')
    await atPercent(page, 60)
    await ledger()
  })

  test('the directory discards a draft on Escape and jumps only after explicit approval', async ({ page }) => {
    const checkLedger = await open(page)
    const counter = page.locator('.reader-counter')
    const sheet = page.getByRole('dialog')
    const slider = pageSlider(page)
    const jump = sheet.getByRole('button', { name: '跳转', exact: true })
    await expect(slider).toHaveCount(0)
    await expect(counter).toHaveAccessibleName(/第 1 页，共 5 页/)
    await counter.press('Enter')
    await slider.press('End')
    await expect(slider).toHaveValue('5')
    await expect(sheet.getByRole('button', { name: '第 1 页' })).toHaveAttribute('aria-current', 'true')
    await page.keyboard.press('Escape')
    await expect(sheet).toHaveCount(0)
    await expect(counter).toBeFocused()
    await displayed(page, 1)
    await counter.tap()
    await expect(slider).toHaveValue('1')
    await expect(jump).toBeDisabled()
    await slider.tap()
    await expect(slider).toHaveValue('3')
    await expect(jump).toBeEnabled()
    await jump.tap()
    await expect(sheet).toHaveCount(0)
    await displayed(page, 3)
    await expect(counter).toHaveAccessibleName(/第 3 页，共 5 页/)
    await counter.tap()
    await slider.press('End')
    await slider.press('Enter')
    await expect(sheet).toHaveCount(0)
    await displayed(page, 5)
    await checkLedger()
  })

  test('a single long image still has a percentage jump in the directory', async ({ page }) => {
    const checkLedger = await open(page, [1440], 'tileTop')
    const counter = page.locator('.reader-counter')
    await expect(counter).toHaveText('0%')
    await expect(counter).toHaveAccessibleName(/阅读进度 0%/)
    await counter.tap()
    await progressSlider(page).press('End')
    await expect(progressSlider(page)).toHaveAttribute('aria-valuetext', '100%')
    await atPercent(page, 0)
    await page.getByRole('button', { name: '跳转', exact: true }).tap()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await atPercent(page, 100)
    await expect(counter).toHaveText('100%')
    await expect(counter).toHaveAccessibleName(/阅读进度 100%/)
    await checkLedger()
  })
})

async function visible(page: Page) {
  return page.locator('.reader-stage').evaluate(el => {
    const box = el.getBoundingClientRect()
    const cy = box.top + box.height / 2
    const image = document.elementFromPoint(box.left + box.width / 2, cy)
    if (!(image instanceof HTMLImageElement) || !image.naturalWidth) return
    const frame = image.getBoundingClientRect()
    return {
      n: 1 + Number(image.closest<HTMLElement>('[data-page]')?.dataset.page),
      y: (cy - frame.top) / frame.height,
      percent: 100 * el.scrollTop / (el.scrollHeight - el.clientHeight),
    }
  })
}

async function centerAndSave(page: Page, n: number, y: number) {
  await expect.poll(() => visible(page)).toMatchObject({ n, y: expect.closeTo(y, 2) })
  await expect.poll(() => saved(page)).toMatchObject({ action: 'sheet_' + n, y: expect.closeTo(y, 2) })
  const text = page.viewportSize()!.width < 1024 ? Math.round((await visible(page))!.percent) + '%' : n + ' / 128'
  await expect(page.locator('.reader-counter')).toHaveText(text)
}

async function startPaidSlidesAtEnd(page: Page) {
  await pageSlider(page).press('End')
  await expect.poll(() => saved(page)).toMatchObject({ action: 'sheet_128' })
  await page.getByRole('button', { name: '幻灯片', exact: true }).click()
  const sheet = page.getByRole('dialog')
  await sheet.getByRole('combobox').selectOption('2')
  await sheet.getByRole('checkbox').check()
  await sheet.getByRole('button', { name: '开始播放' }).click()
  await expect(page.getByRole('button', { name: '停止幻灯片' })).toBeVisible()
}

test.describe('long reader navigation', () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  test('keeps keyboard focus usable when the reader directory disappears', async ({ page }) => {
    await open(page, [240, 240, 240])
    const sidebar = page.locator('.reader-aside')
    const listButton = page.locator('.reader-counter')
    const reader = page.locator('.scene-reader')
    const item = sidebar.getByRole('button', { name: '第 2 页', exact: true })

    await item.focus()
    await expect(item).toBeFocused()
    await page.setViewportSize({ width: 390, height: 844 })
    await expect(sidebar).toHaveCount(0)
    await expect(listButton).toBeVisible()
    await expect(listButton).toHaveAttribute('aria-haspopup', 'dialog')
    await expect(listButton).toBeFocused()
    await displayed(page, 1)

    await page.setViewportSize({ width: 1440, height: 900 })
    await expect(sidebar).toBeVisible()
    await reader.focus()
    await expect(reader).toBeFocused()
    await page.setViewportSize({ width: 390, height: 844 })
    await expect(sidebar).toHaveCount(0)
    await expect(reader).toBeFocused()
    await displayed(page, 1)
  })

  test('Tab reaches the slider before a long directory and still opens thumbnails and scenes', async ({ page }) => {
    const ledger = await open(page, longPages)
    const slider = pageSlider(page)
    const sidebar = page.locator('.reader-aside')
    await expect(sidebar.locator('.reader-thumb')).toHaveCount(128)
    await expect(page.locator('.scene-reader')).toBeFocused()
    await expect(page.locator('.skip')).toBeHidden()

    async function tabTo(target: Locator, key = 'Tab') {
      for (let i = 0; i < 16; i++) {
        await page.keyboard.press(key)
        if (await target.evaluate(el => el.matches(':focus-visible'))) break
      }
      await expect(target).toBeFocused()
      await expect(target).toBeInViewport()
    }

    await tabTo(slider)
    await page.keyboard.press('End')
    await displayed(page, 128)
    await expect(slider).toBeFocused()
    await tabTo(sidebar.getByRole('button', { name: '第 2 页', exact: true }))
    await page.keyboard.press('Enter')
    await displayed(page, 2)
    await ledger()

    await tabTo(sidebar.getByRole('button', { name: '场景', exact: true }), 'Shift+Tab')
    await page.keyboard.press('Enter')
    await tabTo(sidebar.getByRole('button', { name: /Earlier scene/ }))
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL(scenePath('before'))
    await ordinaryScene(page, 1)
  })

  test('waterfall midpoint in unequal pages survives an account detour and a hidden sidebar', async ({ page }) => {
    const ledger = await open(page, longPages, 'tileTop')
    const slider = progressSlider(page)
    await slider.fill('50')
    // The chapter is 130.5 widths high. Its center falls 2.25 widths into page 64.
    await centerAndSave(page, 64, .5625)
    await expect(slider).toHaveValue('50')
    expect((await visible(page))?.percent).toBeCloseTo(50, 2)
    await page.locator('.reader-aside .spread button').click()
    await expect(page.locator('.reader-aside')).toHaveCount(0)
    await centerAndSave(page, 64, .5625)
    await ledger()
    await page.locator('.reader-balance').click()
    await expectAccountWithoutResume(page, scenePath())
    await page.goBack()
    await centerAndSave(page, 64, .5625)
    await slider.press('End')
    await expect.poll(() => visible(page)).toMatchObject({ n: 128, percent: 100 })
    await expect.poll(() => saved(page)).toMatchObject({ action: 'sheet_128' })
    await slider.press('Home')
    await expect.poll(() => visible(page)).toMatchObject({ n: 1, percent: 0 })
    await expect.poll(() => saved(page)).toMatchObject({ action: 'sheet_1' })
    await ledger(2)
  })

  test('an outward keyboard step on the last page cancels automatic paid advancement', async ({ page }) => {
    const ledger = await open(page, longPages)
    const slider = pageSlider(page)
    await startPaidSlidesAtEnd(page)
    await slider.press('ArrowRight')
    // Let the two-second slideshow deadline expire with the slider at its boundary.
    await page.waitForTimeout(2500)
    await ledger()
    await expect(page.getByRole('button', { name: '幻灯片', exact: true })).toBeVisible()
  })
})

test.describe('full view', () => {
  test.use({ viewport: { width: 1440, height: 900 } })
  test('full view retains the scrubber through auto-hide and cancels paid slides before release', async ({ page }) => {
    const ledger = await open(page, longPages)
    const slider = pageSlider(page)
    await page.getByRole('button', { name: '全屏模式', exact: true }).click()
    await expect(page.locator('.scene-reader')).toHaveClass(/\bfull\b/)
    await startPaidSlidesAtEnd(page)
    const box = (await slider.boundingBox())!
    await page.mouse.move(box.x + box.width - 5, box.y + box.height / 2)
    await page.mouse.down()
    await page.mouse.move(box.x + 5, box.y + box.height / 2, { steps: 8 })
    // Wait past both the consent timer (2s) and the fullscreen toolbar timer (2.5s).
    await page.waitForTimeout(3000)
    await expect(slider).toBeVisible()
    await expect(slider).toHaveValue('1')
    await expect(page.getByRole('button', { name: '幻灯片', exact: true })).toBeVisible()
    await expect(page.getByAltText('第 128 页', {exact: true })).toBeInViewport()
    expect(await saved(page)).toMatchObject({ action: 'sheet_128' })
    await ledger()
    await page.mouse.up()
    await expect.poll(() => saved(page)).toMatchObject({ action: 'sheet_1' })
    await slider.press('End')
    await slider.press('ArrowRight')
    await expect.poll(() => saved(page)).toMatchObject({ action: 'sheet_128' })
    await page.getByRole('button', { name: '退出全屏模式' }).click()
    await expect(page.locator('.scene-reader')).not.toHaveClass(/\bfull\b/)
    await ledger()
  })
})

test.describe('landscape with touch', () => {
  test.use({ viewport: { width: 844, height: 390 }, hasTouch: true })
  test('touch previews 50% in a sheet before jumping; rotation keeps the visible position', async ({ page }) => {
    const ledger = await open(page, longPages, 'tileTop')
    const counter = page.locator('.reader-counter')
    await counter.tap()
    const slider = progressSlider(page)
    await expect(slider).toBeInViewport()
    await slider.tap()
    await expect(slider).toHaveValue('50')
    expect((await visible(page))?.n).toBeUndefined()
    expect(await saved(page)).toMatchObject({ action: 'sheet_1' })
    await page.getByRole('button', { name: '跳转', exact: true }).tap()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await centerAndSave(page,64,.5625)
    await page.setViewportSize({ width: 390, height: 844 })
    await centerAndSave(page,64,.5625)
    await counter.tap()
    await expect(slider).toHaveValue('50')
    const box = (await slider.boundingBox())!
    await slider.tap({position:{x:box.width - 4, y:box.height / 2 }})
    await expect(slider).toHaveValue('100')
    await page.getByRole('button', { name: '跳转', exact: true }).tap()
    await expect.poll(() => visible(page)).toMatchObject({ n: 128, percent: 100 })
    await expect.poll(() => saved(page)).toMatchObject({ action: 'sheet_128' })
    await ledger()
  })

  test('a horizontal native touch drag stays a draft until Jump', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'Trusted move and cancellation use the Chromium input protocol.')
    const ledger = await open(page, longPages)
    const counter = page.locator('.reader-counter')
    await counter.tap()
    const slider = pageSlider(page)
    const box = (await slider.boundingBox())!
    const cdp = await page.context().newCDPSession(page)
    const x = box.x + 7, y = box.y + box.height / 2
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints:[{x, y }]})
    for (let i=1;i<=10;i++) {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints:[{x:x + (box.width - 14) * i / 10, y }]})
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints:[]})
    await cdp.detach()
    await expect(slider).toHaveValue('128')
    expect(await saved(page)).toMatchObject({ action: 'sheet_1' })
    await page.getByRole('button', { name: '跳转', exact: true }).tap()
    await expect(page.getByAltText('第 128 页', {exact: true })).toBeInViewport()
    await expect.poll(() => saved(page)).toMatchObject({ action: 'sheet_128' })
    await ledger()
  })
})

test.describe('waterfall progress', () => {
  test.use({ viewport: { width: 390, height: 844 } })

  test('scrolling over 15 pages records the last visible one without a write for every page', async ({ page }) => {
    const ledger = await open(page, longPages, 'tileTop')
    const writes: string[] = []
    await page.exposeFunction('recordProgress', (action: string) => { writes.push(action) })
    await page.evaluate(() => {
      const save = Storage.prototype.setItem
      Storage.prototype.setItem = function (key, value) {
        if (this === localStorage && key.startsWith('otakuroom-last-read-')) {
          Reflect.get(window, 'recordProgress')(JSON.parse(value).viewport?.hint.action)
        }
        return save.call(this, key, value)
      }
    })
    await page.locator('.reader-stage').evaluate(async stage => {
      for (let index = 3; index < 18; index++) {
        const frame = stage.querySelector('[data-page="' + index + '"]')!.getBoundingClientRect()
        const view = stage.getBoundingClientRect()
        stage.scrollBy(0, frame.y - view.y + (frame.height - view.height) / 2)
        await new Promise(resolve => setTimeout(resolve, 75))
      }
    })
    await centerAndSave(page, 18, .5)
    await expect.poll(() => writes.at(-1)).toBe('sheet_18')
    expect(writes.length).toBeLessThanOrEqual(3)
    await ledger()
  })

  test('leaving during a scroll saves the displayed page before the delayed write', async ({ page }) => {
    const ledger = await open(page, longPages, 'tileTop')
    await page.locator('.reader-stage').evaluate(async stage => {
      const frame = stage.querySelector('[data-page="7"]')!.getBoundingClientRect()
      const view = stage.getBoundingClientRect()
      stage.scrollBy(0, frame.y - view.y + (frame.height - view.height) / 2)
      await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())))))
    })
    await page.locator('.reader-balance').click()
    await expectAccountWithoutResume(page, scenePath())
    await expect.poll(() => saved(page)).toMatchObject({ action: 'sheet_8' })
    await page.goBack()
    await centerAndSave(page, 8, .5)
    await ledger(2)
  })
})

for (const compact of [true, false]) {
  test('the first and last fraction of a long scroll stay reachable at ' + (compact ? 390 : 1440), async ({ page }) => {
    await page.setViewportSize(compact ? { width: 390, height: 844 } : { width: 1440, height: 900 })
    const ledger = await open(page, longPages, 'tileTop').catch(async error => {
      if (!compact) throw error
      let clearDiagnosticTimeout = () => {}
      try {
        const snapshot = await Promise.race([
          page.evaluate(() => {
            const stage = document.querySelector('.reader-stage')
            const first = stage?.querySelector('[data-page="0"]')
            const image = first?.querySelector('img')
            return {
              headerMounted: !!document.querySelector('.reader-toolbar'),
              expectedLocale: document.documentElement.lang === 'zh-Hans',
              stageMounted: !!stage,
              accessLoading: !!document.querySelector('.reader-surface .loading-reader'),
              frameCount: stage?.querySelectorAll('.reader-action').length ?? 0,
              firstMounted: !!first,
              firstNear: !!first && !first.classList.contains('distant'),
              firstProblem: !!first?.querySelector('.reader-message'),
              firstLoading: !!first?.querySelector('.spinner'),
              imageMounted: !!image,
              expectedTitle: image?.alt === '第 1 页',
              imageReady: !!image && image.complete && image.naturalWidth > 0,
              confirmMounted: !!document.querySelector('[data-testid="confirm-scene"]'),
            }
          }),
          new Promise<undefined>(resolve => {
            const timeout = setTimeout(() => resolve(undefined), 1000)
            clearDiagnosticTimeout = () => clearTimeout(timeout)
          }),
        ])
        console.info('Compact long-scroll initial failure (post-error):', snapshot ?? 'unavailable')
      } catch { /* Preserve the original failure even if diagnostics fail. */ }
      finally { clearDiagnosticTimeout() }
      throw error
    })
    const stage = page.locator('.reader-stage')
    const slider = progressSlider(page)
    for (const end of [false, true]) {
      await stage.evaluate((el, end) => {
        const distance = el.scrollHeight - el.clientHeight
        el.scrollTop = distance * (end ? .997 : .003)
      }, end)
      if (compact) await page.locator('.reader-counter').click()
      await expect(slider).toHaveValue(end ? '99' : '1')
      await slider.press(end ? 'End' : 'Home')
      if (compact) await page.getByRole('button', { name: '跳转', exact: true }).click()
      await expect.poll(() => stage.evaluate((el, end) => Math.abs(
        (end ? el.scrollHeight - el.clientHeight : 0) - el.scrollTop), end)).toBeLessThanOrEqual(1)
      await expect.poll(() => saved(page)).toMatchObject({ action: end ? 'sheet_128' : 'sheet_1' })
    }
    await ledger()
  })
}
