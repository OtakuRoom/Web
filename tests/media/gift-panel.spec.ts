import { expect, test, type Page } from '@playwright/test'

// Mount the actual header with an in-memory account. No adapter, sign-in or peer is needed.
async function prepare(page: Page) {
  const unexpected: string[] = []
  await page.context().route('**/*', route => {
    const req = route.request()
    if (new URL(req.url()).hostname === '127.0.0.1' && req.method() === 'GET') return route.continue()
    unexpected.push(req.resourceType())
    return route.abort()
  })
  await page.route('**/src/browse-content.ts*', route => route.fulfill({
    contentType: 'text/javascript',
    body: `
      import { accountState } from '/src/account/browser.ts'
      export function initializeConfiguredAccount() {
        accountState.value = { status: 'signed-in', userId: 'fixture-reader' }
        window.addEventListener('fixture-sign-out', () => { accountState.value = { status: 'signed-out' } })
      }
      export const isProductionReading=()=>true, isPublicMetadataOnly=()=>false, canReadScenes=()=>true
      export const currentPolicy={__v_isRef:true,value:undefined}
export const previewSourceNames=()=>[], loadSourceNames=async()=>[], sourceCatalogRevision={__v_isRef:true,value:0}
      export const loadSource=async()=>{}, loadSourceSummary=loadSource, loadSourceIcon=loadSource
      export const loadAlbum=loadSource, loadAlbumCover=loadSource, loadSceneThumbnail=loadSource, loadSceneContent=loadSource
    `,
  }))
  await page.addInitScript(() => localStorage.setItem('otakuroom-language', 'en'))
  await page.goto('/')
  await expect(page.getByRole('button', { name: 'Gifts' })).toBeVisible()
  page.on('popup', () => unexpected.push('popup'))
  page.on('request', req => {
    if (['fetch', 'xhr', 'image', 'media', 'document'].includes(req.resourceType())) unexpected.push(req.resourceType())
  })
  return unexpected
}

test('gift sample preserves scroll and focus, makes no claim and closes on sign-out', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 })
  const unexpected = await prepare(page)
  await page.addStyleTag({ content: 'main { min-height: 180vh }' })
  await page.evaluate(() => window.scrollTo(0, 140))
  const trigger = page.getByRole('button', { name: 'Gifts', exact: true })
  const dialog = page.getByRole('dialog', { name: 'Gifts' })
  // The modal makes the header inert, including its accessible button roles.
  const position = () => page.locator('.gift-trigger').evaluate(el => {
    const { x, y, width, height } = el.getBoundingClientRect()
    return { x, y, width, height, scroll: window.scrollY }
  })
  await trigger.focus()
  const before = await position()
  expect(before).toMatchObject({ width: 44, height: 44, scroll: 140 })
  await page.keyboard.press('Enter')
  await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeFocused()
  await expect(dialog).toHaveAccessibleDescription(/not available.*no rewards/)
  await expect(dialog.locator('a, iframe, script, form, video, img')).toHaveCount(0)
  const box = (await dialog.boundingBox())!
  expect(Math.abs(box.x + box.width / 2 - 640)).toBeLessThanOrEqual(1)
  expect(Math.abs(box.y + box.height / 2 - 360)).toBeLessThanOrEqual(1)
  await page.mouse.move(5, 5)
  await page.mouse.wheel(0, 200)
  expect(await position()).toEqual(before)
  await page.keyboard.press('Escape')
  await expect(trigger).toBeFocused()
  expect(await position()).toEqual(before)
  await trigger.click()
  await expect(dialog).toBeVisible()
  await page.evaluate(() => window.dispatchEvent(new Event('fixture-sign-out')))
  await expect(trigger).toHaveCount(0)
  await expect(dialog).toHaveCount(0)
  expect(unexpected).toEqual([])
})

test.describe('touch gift sample', () => {
  test.use({ hasTouch: true })
  test('localized sheet survives rotation, cancel, close and backdrop taps', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 })
    const unexpected = await prepare(page)
    for (const [language, title, sample, cancel, close, notice] of [
      ['en', 'Gifts', 'Sample ad', 'Cancel', 'Close', 'no rewards'],
      ['cn', '礼物', '示例广告', '取消', '关闭', '不会发放奖励'],
      ['tw', '禮物', '範例廣告', '取消', '關閉', '不會發放獎勵'],
      ['ja', 'ギフト', 'サンプル広告', 'キャンセル', '閉じる', '報酬は付与されません'],
    ]) {
      await page.getByRole('combobox').first().selectOption(language)
      const trigger = page.getByRole('button', { name: title, exact: true })
      const dialog = page.getByRole('dialog', { name: title })
      await trigger.tap()
      await expect(dialog.getByText(sample, { exact: true })).toBeVisible()
      await expect(dialog).toContainText(notice)
      await expect(dialog).not.toContainText(/\d/)
      for (const [width, height] of [[320, 568], [844, 390], [390, 844]]) {
        await page.setViewportSize({ width, height })
        const box = (await dialog.boundingBox())!
        expect(Math.abs(box.y + box.height - height)).toBeLessThanOrEqual(1)
        expect(box.y).toBeGreaterThan(0)
        expect(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
      }
      await dialog.getByRole('button', { name: cancel }).tap()
      await expect(trigger).toBeFocused()
      await trigger.tap()
      await dialog.getByRole('button', { name: close }).tap()
      await expect(trigger).toBeFocused()
      await trigger.tap()
      await page.touchscreen.tap(4, 4)
      await expect(dialog).toHaveCount(0)
      await expect(trigger).toBeFocused()
    }
    expect(unexpected).toEqual([])
  })
})
