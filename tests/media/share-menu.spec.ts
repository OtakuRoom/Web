import { expect, test, type Page } from '@playwright/test'
import { prepareCatalog } from './app-catalog'
import { purchases } from './reader-actions'

async function prepare(page: Page) {
  const catalog = await prepareCatalog(page, { locale: 'en' })
  // Use signed publications and the real app. Keep clipboard and OS sharing inside this tab.
  await page.addInitScript(() => {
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
  return catalog
}

test('opening a pasted Markdown share requires submit and only locates the selected card', async ({ page }) => {
  const catalog = await prepareCatalog(page)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/history')
  await page.getByRole('button', { name: '御宅室分享链接' }).click()
  const dialog = page.getByRole('dialog', { name: '御宅室分享链接' })
  const field = dialog.getByRole('textbox')
  const subscriptions = () => page.evaluate(() => localStorage.getItem('otakuroom-custom-sources-v1'))
  const before = await subscriptions()
  const reads = await page.evaluateHandle(async () => {
    const { network } = await import('/src/app/connection.ts' as string) as typeof import('../../src/app/connection')
    const client = await network()
    const read = client.readFile.bind(client)
    const paths: string[] = []
    client.readFile = (path, options) => {
      paths.push(path)
      return read(path, options)
    }
    return paths
  })

  // Synthetic events do not edit the field. Emulate the default insertion only when permitted.
  async function transfer(text: string, kind = 'paste') {
    const allowed = await field.evaluate((el, { text, kind }) => {
      const data = new DataTransfer()
      data.setData('text/plain', text)
      const event = new Event(kind, { bubbles: true, cancelable: true })
      Object.defineProperty(event, kind === 'paste' ? 'clipboardData' : 'dataTransfer', { value: data })
      return el.dispatchEvent(event)
    }, { text, kind })
    if (allowed) await page.keyboard.insertText(text)
  }

  const path = '/album/view/' + catalog.cid + '?scene=edition-0-27'
  const share = '[画报](https://go.otakuroom.net' + path + '&_invitation=ignore)'
  const full = share.replace('画报', '画报' + 'x'.repeat(4096 - share.length))
  for (const [text, kind] of [[share + '\n', 'paste'], [full + '!', 'paste'], [share + '\n', 'drop']]) {
    await field.fill(catalog.source)
    await field.selectText()
    await transfer(text, kind)
    await expect(field).toHaveValue('')
    await field.press('Enter')
    await expect(dialog.getByRole('alert')).toBeVisible()
    await expect(page).toHaveURL('/history')
  }
  await field.fill('[')
  await transfer(full.slice(1) + '!')
  await expect(field).toHaveValue('')
  await transfer(share + share)
  await field.press('Enter')
  await expect(dialog.getByRole('alert')).toBeVisible()
  await field.selectText()
  await transfer(full)
  await expect(field).toHaveValue(full)
  await expect(dialog.getByRole('alert')).toHaveCount(0)
  await expect(page).toHaveURL('/history')
  expect(await reads.jsonValue()).toEqual([])
  expect(await purchases(page)).toBe(0)
  await dialog.getByRole('button', { name: '打开链接' }).click()
  await expect(page).toHaveURL(path)
  await expect(page.locator('.scene-grid li').nth(26)).toBeFocused()
  expect(await reads.jsonValue()).toContain('/ipfs/' + catalog.cid + '/scene_meta_list')
  expect((await reads.jsonValue()).some(path => path.endsWith('/data_box.hive'))).toBe(false)
  expect(await subscriptions()).toBe(before)
  expect(await purchases(page)).toBe(0)
  expect(catalog.outside).toEqual([])
})

test('source, album and scene share only the verified location and keep the desktop list in place', async ({ page }) => {
  const catalog = await prepare(page)
  await page.setViewportSize({ width: 1440, height: 900 })
  for (const path of [catalog.source, catalog.album, catalog.scene]) {
    await page.goto(path + (path.includes('?') ? '&' : '?') + '_invitation=private&token=fake#secret')
    const trigger = page.locator('button.publication-share')
    const dialog = page.getByRole('dialog', { name: 'Share', exact: true })
    await expect(trigger).toBeVisible()
    if (path === catalog.source) await expect(page.locator('.search-view')).toHaveAttribute('aria-busy', 'false')
    if (path === catalog.album) await page.evaluate(() => window.scrollBy(0, 35))
    if (path === catalog.scene) await expect(page.getByTestId('confirm-scene')).toBeEnabled()
    const position = () => trigger.evaluate(el => {
      const box = el.getBoundingClientRect()
      return { right: box.right, bottom: box.bottom, scroll: scrollY, height: document.documentElement.scrollHeight }
    })
    await trigger.focus()
    const before = await position()
    if (path === catalog.album) expect(before.scroll).toBeGreaterThan(0)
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
    for (const [name, key, origin] of [
      ['X', 'url', 'https://twitter.com/intent/tweet'],
      ['Telegram', 'url', 'https://t.me/share/url'],
      ['Facebook', 'u', 'https://www.facebook.com/sharer/sharer.php'],
    ]) {
      const link = dialog.getByRole('link', { name, exact: true })
      await expect(link).toHaveAttribute('href', origin + '?' + key + '=' + encodeURIComponent(url))
      await expect(link).toHaveAttribute('rel', 'noopener noreferrer')
      await expect(link).toHaveAttribute('target', '_blank')
    }
    await page.mouse.move(1, 1)
    await page.mouse.wheel(0, 200)
    await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))
    expect(await position()).toEqual(before)
    await page.keyboard.press('Escape')
    await expect(dialog).toHaveCount(0)
    await expect(trigger).toBeFocused()
    expect(await position()).toEqual(before)
    expect(await purchases(page)).toBe(0)
  }
  expect(catalog.outside).toEqual([])
})

test('wide desktop sharing leaves every scene card and the scroll offset unchanged', async ({ page }) => {
  const catalog = await prepare(page)
  // Choose a signed directory long enough to scroll even on an ultrawide monitor.
  await page.goto(catalog.source)
  await page.locator('.album-grid').getByRole('link', { name: /岛屿间的蓝鲸/ }).click()
  const trigger = page.locator('.publication-share')
  const grid = page.locator('.scene-grid')
  await expect(grid.locator('li')).toHaveCount(87)
  for (const [width, height] of [[1440, 900], [1920, 1080], [2560, 1440]]) {
    await page.setViewportSize({ width, height })
    await page.evaluate(() => window.scrollTo(0, 145))
    await trigger.focus()
    const layout = () => grid.evaluate(el => ({ scroll: scrollY, cards: [...el.children].map(card => {
      const r = card.getBoundingClientRect()
      return [card.querySelector('a')!.getAttribute('href'), r.x, r.y, r.width, r.height]
    }) }))
    const before = await layout()
    expect(before.scroll).toBe(145)
    await trigger.press('Enter')
    await expect(page.getByRole('dialog', { name: 'Share', exact: true })).toBeVisible()
    expect(await layout()).toEqual(before)
    await page.keyboard.press('Escape')
    await expect(trigger).toBeFocused()
    expect(await layout()).toEqual(before)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
  }
  expect(await purchases(page)).toBe(0)
})

test('fullscreen menu restores focus and ignores a late clipboard rejection after reopening', async ({ page }) => {
  const catalog = await prepare(page)
  await page.goto(catalog.scene)
  const trigger = page.locator('.reader-toolbar button.publication-share')
  const dialog = page.getByRole('dialog')
  await expect(page.getByTestId('confirm-scene')).toBeEnabled()
  await trigger.evaluate(el => {
    navigator.clipboard.writeText = () => new Promise<void>((_, reject) => {
      window.addEventListener('reject-copy', () => reject(new Error('Permission denied')), { once: true })
    })
    return el.closest('main')!.requestFullscreen()
  })
  await trigger.click()
  const copy = dialog.getByRole('button', { name: 'Copy link' })
  await copy.click()
  await expect(copy).toHaveAttribute('aria-disabled', 'true')
  // Some browsers reserve Escape for exiting fullscreen. Close the sheet
  // with its keyboard control while the page remains in native fullscreen.
  await dialog.getByRole('button', { name: 'Close' }).press('Enter')
  await expect(trigger).toBeFocused()
  expect(await page.evaluate(() => document.fullscreenElement === document.querySelector('main'))).toBe(true)
  await trigger.click()
  await page.evaluate(() => window.dispatchEvent(new Event('reject-copy')))
  await expect(copy).toBeFocused()
  await expect(copy).toBeEnabled()
  await expect(dialog.getByRole('textbox')).toHaveCount(0)
  expect(await purchases(page)).toBe(0)
})

test.describe('touch sharing', () => {
  test.use({ hasTouch: true })
  test('four locales keep dialog names and touch targets usable on narrow screens', async ({ page }) => {
    const catalog = await prepare(page)
    await page.setViewportSize({ width: 320, height: 568 })
    await page.goto(catalog.scene)
    await page.locator('.reader-options').tap()
    const options = page.locator('dialog:has(.reader-actions)')
    for (const [code, name, close] of [['en', 'Share', 'Close'], ['cn', '分享', '关闭'],
      ['tw', '分享', '關閉'], ['ja', '共有', '閉じる']]) {
      await options.locator('.language select').selectOption(code)
      const trigger = options.getByRole('button', { name, exact: true })
      await trigger.tap()
      const dialog = page.getByRole('dialog', { name, exact: true })
      await expect(dialog).toBeVisible()
      expect(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth &&
        [...el.querySelectorAll('button,a')].every(control => {
          const { width, height } = control.getBoundingClientRect()
          return width >= 44 && height >= 44
        }))).toBe(true)
      await dialog.getByRole('button', { name: close, exact: true }).tap()
      await expect(trigger).toBeFocused()
    }
    await page.keyboard.press('Escape')
    await expect(page.locator('.reader-options')).toBeFocused()
    expect(await purchases(page)).toBe(0)
  })

  test('album actions stay compact while the share dialog keeps readable full-size buttons', async ({ page }) => {
    const catalog = await prepare(page)
    await page.goto(catalog.album)
    const trigger = page.locator('.publication-share')
    const grid = page.locator('ul.scene-grid')
    const dialog = page.locator('.share-dialog')
    for (const [width, height] of [[320, 568], [390, 844], [621, 375], [844, 390], [768, 1024]]) {
      await page.setViewportSize({ width, height })
      for (const lang of ['cn', 'en', 'tw', 'ja']) {
        await page.locator('.language select').selectOption(lang)
        await expect(trigger).toBeVisible()
        await trigger.scrollIntoViewIfNeeded()
        const position = () => grid.evaluate(el => {
          const { top, width } = el.getBoundingClientRect()
          return [top, scrollY, width, document.querySelector('.album-info')!.scrollTop]
        })
        const before = await position()
        expect(before[0]).toBeLessThan(Math.min(420, height - 108))
        await trigger.tap()
        const copy = dialog.locator('.share-methods button').first()
        await expect(copy).toBeVisible()
        expect(await copy.evaluate(el => {
          const style = getComputedStyle(el), box = el.getBoundingClientRect()
          return box.width >= 124 && box.height >= 44 && box.height <= 72 && el.scrollWidth <= el.clientWidth &&
            style.backgroundColor !== 'rgba(0, 0, 0, 0)' && style.color !== style.backgroundColor
        })).toBe(true)
        expect(await position()).toEqual(before)
        await page.keyboard.press('Escape')
        await expect(trigger).toBeFocused()
        expect(await position()).toEqual(before)
      }
    }
    expect(await purchases(page)).toBe(0)
  })

  test('bottom sheet survives rotation, cancellation, manual copy, and backdrop dismissal', async ({ page }) => {
    const catalog = await prepare(page)
    await page.setViewportSize({ width: 320, height: 568 })
    await page.goto(catalog.scene)
    await page.locator('.reader-options').tap()
    const trigger = page.locator('.reader-compact-menu button.publication-share')
    const dialog = page.locator('.share-dialog')
    const app = dialog.getByRole('button', { name: 'Share with another app' })
    const url = 'https://web.otakuroom.net' + catalog.scene
    await trigger.tap()
    await app.tap()
    expect(await page.evaluate(() => JSON.parse(sessionStorage.getItem('shared')!))).toEqual({ url })
    await expect(dialog.getByRole('textbox')).toHaveCount(0)
    await page.evaluate(() => sessionStorage.setItem('deny', 'yes'))
    await dialog.getByRole('button', { name: 'Copy link' }).tap()
    const field = dialog.getByRole('textbox')
    await expect(field).toBeFocused()
    expect(await field.evaluate((el: HTMLInputElement) => el.value.slice(el.selectionStart!, el.selectionEnd!))).toBe(url)
    for (const [width, height] of [[320, 568], [568, 320], [667, 375], [390, 844]]) {
      await page.setViewportSize({ width, height })
      const box = (await dialog.boundingBox())!
      expect(Math.abs(box.y + box.height - height)).toBeLessThanOrEqual(1)
      expect(box.y).toBeGreaterThan(0)
      expect(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight)).toBe(true)
      await expect(field).toHaveValue(url)
    }
    await page.touchscreen.tap(5, 5)
    await expect(dialog).toHaveCount(0)
    await expect(trigger).toBeFocused()
    await page.evaluate(() => sessionStorage.setItem('unsupported', 'yes'))
    await trigger.tap()
    await expect(app).toHaveCount(0)
    await expect(field).toHaveCount(0)
    await dialog.getByRole('button', { name: 'Copy link' }).tap()
    await expect(field).toBeFocused()
    await expect(field).toHaveValue(url)
    await dialog.getByRole('button', { name: 'Close', exact: true }).tap()
    await expect(trigger).toBeFocused()
    expect(await purchases(page)).toBe(0)
    expect(catalog.outside).toEqual([])
  })
})
