import { expect, test, type Locator, type Page } from '@playwright/test'
import { prepareCatalog } from './app-catalog'
import { purchases } from './reader-actions'

const key = 'otakuroom-album-grid-ratio'
const notice = 'Grid size could not be saved and may reset on reload.'

async function choose(slider: Locator, value: string, commit = true) {
  await expect(slider).toBeVisible()
  await expect(slider).toBeEnabled()
  await slider.evaluate((element, { value, commit }) => {
    const input = element as HTMLInputElement
    input.value = value
    input.dispatchEvent(new Event('input', { bubbles: true }))
    if (commit) input.dispatchEvent(new Event('change', { bubbles: true }))
  }, { value, commit })
}

async function observeNext(tab: Page) {
  await tab.evaluate(key => {
    Reflect.set(window, 'gridStorageSeen', false)
    function seen(event: StorageEvent) {
      if (event.key !== key || event.storageArea !== localStorage) return
      Reflect.set(window, 'gridStorageSeen', true)
      window.removeEventListener('storage', seen)
    }
    window.addEventListener('storage', seen)
  }, key)
}

const sawUpdate = (tab: Page) => tab.waitForFunction(() => Reflect.get(window, 'gridStorageSeen') === true)
const writes = (tab: Page) => tab.evaluate(() => Reflect.get(window, 'gridWriteAttempts')())
const gap = (tab: Page) => tab.locator('.album-grid').evaluate(element => getComputedStyle(element).getPropertyValue('--album-gap').trim())

test('open catalog tabs share committed grid size without overriding a local draft or failed save', async ({ page, context }) => {
  await context.addInitScript(key => {
    const original = Storage.prototype.setItem
    let attempts = 0
    Reflect.set(window, 'gridWriteAttempts', () => attempts)
    Storage.prototype.setItem = function (name, value) {
      if (this === localStorage && name === key) {
        attempts++
        if (Reflect.get(window, 'blockGridSave')) throw new DOMException('Quota', 'QuotaExceededError')
      }
      return original.call(this, name, value)
    }
  }, key)
  const other = await context.newPage()
  const catalogs = await Promise.all([page, other].map(tab => prepareCatalog(tab, { fixed: 'single', locale: 'en' })))
  const sliders = await Promise.all([page, other].map(async tab => {
    await tab.setViewportSize({ width: 1440, height: 900 })
    await tab.goto('/')
    await expect(tab.locator('.album-grid')).toBeVisible()
    await tab.locator('.album-layout').click()
    const slider = tab.getByRole('dialog').getByRole('slider', { name: 'Grid Size', exact: true })
    await expect(slider).toBeVisible()
    await expect(slider).toBeEnabled()
    await expect(slider).toHaveValue('0.4')
    return slider
  }))
  const [a, b] = sliders
  const originalGap = await gap(other)

  await a.press('End')
  await expect(a).toHaveValue('1')
  await expect(b).toHaveValue('1')
  await expect.poll(() => gap(other)).not.toBe(originalGap)
  expect([await writes(page), await writes(other)]).toEqual([1, 0])

  await choose(b, '0.2', false)
  await observeNext(other)
  await choose(a, '0.9')
  await sawUpdate(other)
  await expect(b).toHaveValue('0.2')
  expect([await writes(page), await writes(other)]).toEqual([2, 0])
  await choose(b, '0.2')
  await expect(a).toHaveValue('0.2')
  expect([await writes(page), await writes(other)]).toEqual([2, 1])

  await other.evaluate(() => Reflect.set(window, 'blockGridSave', true))
  await choose(b, '0.5')
  await expect(other.getByRole('status').filter({ hasText: notice })).toBeVisible()
  await observeNext(other)
  await choose(a, '0.8')
  await sawUpdate(other)
  await expect(b).toHaveValue('0.5')
  await expect(other.getByRole('status').filter({ hasText: notice })).toBeVisible()
  expect([await writes(page), await writes(other)]).toEqual([3, 2])
  await other.evaluate(() => Reflect.set(window, 'blockGridSave', false))
  await choose(b, '0.55')
  await expect(a).toHaveValue('0.55')
  await expect(other.getByRole('status').filter({ hasText: notice })).toHaveCount(0)
  expect([await writes(page), await writes(other)]).toEqual([3, 3])
  expect(await purchases(page)).toBe(0)
  expect(await purchases(other)).toBe(0)
  for (const catalog of catalogs) expect(catalog.outside).toEqual([])
  await other.close()
})
