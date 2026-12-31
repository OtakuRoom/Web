import { expect, test } from '@playwright/test'
import { serveCatalog, sourcePath } from './catalog-fixture'
import { albumPath, fixtureModule, purchases, scenePath, sourceName } from './reader-actions'
import { fixtureAccountKey } from './personal-fixture'

const images = fixtureModule.replace('red.png', 'cover.jpg')
const key = 'otakuroom-cover-blur'

test('cover blur retains its level when off and applies before the first album image appears', async ({ page }) => {
  await serveCatalog(page, images)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/settings')
  const toggle = page.getByRole('switch', { name: 'Cover blur' })
  const level = page.getByRole('slider', { name: 'Blur strength' })
  await expect(toggle).not.toBeChecked()
  await expect(level).toBeDisabled()
  await expect(level).toHaveValue('6')
  await toggle.press('Space')
  await level.press('Home')
  await expect(level).toHaveValue('0')
  await level.press('End')
  await expect(level).toHaveValue('20')
  await level.press('ArrowLeft')
  await expect(level).toHaveValue('18')
  await toggle.uncheck()
  await page.reload()
  await expect(level).toBeDisabled()
  await expect(level).toHaveValue('18')
  await toggle.check()

  await page.addInitScript(() => {
    new MutationObserver(() => {
      const image = document.querySelector('.card-artwork.album img')
      if (image) document.documentElement.dataset.firstFilter ??= getComputedStyle(image).filter
    }).observe(document, { childList: true, subtree: true })
  })
  await page.goto(sourcePath)
  await expect(page.locator('html')).toHaveAttribute('data-first-filter', 'blur(18px)')
  await expect(page.locator('.card-artwork.source img')).toHaveCSS('filter', 'none')
  const album = page.locator('.album-tile')
  await album.locator('a').focus()
  await album.hover()
  await expect(album.locator('img')).toHaveCSS('filter', 'blur(18px)')
  await expect(album.locator('.badges')).toHaveCSS('filter', 'none')
  await album.locator('a').click()
  await expect(page).toHaveURL(albumPath)
  await expect(page.locator('.cover img')).toHaveCSS('filter', 'blur(18px)')
  await expect(page.locator('.scene-grid img').first()).toHaveCSS('filter', 'none')
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('data-first-filter', 'blur(18px)')
  expect(await purchases(page)).toBe(0)
})

test('dedicated site keeps fallback album art blurred in history and watchlist', async ({ page }) => {
  await serveCatalog(page, images)
  await page.route('**/config.json', route => route.fulfill({ json: { sources: [sourceName] } }))
  await page.addInitScript(({ key, path, favoriteKey, historyKey }) => {
    localStorage.setItem(key, JSON.stringify({ enabled: true, strength: 5 }))
    const rows = JSON.stringify([{ path, title: 'Earlier scene' }])
    localStorage.setItem(favoriteKey, rows)
    localStorage.setItem(historyKey, rows)
  }, { key, path: scenePath('earlier'), favoriteKey: fixtureAccountKey('otakuroom-favorites'), historyKey: fixtureAccountKey('otakuroom-history') })
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.goto(albumPath)
  await expect(page.locator('.cover img')).toHaveCSS('filter', 'blur(6px)')
  await page.locator('[data-place="album-history"]').click()
  await page.locator('.history-tabs button').nth(1).click()
  const fallback = page.locator('.record').filter({ hasText: 'Earlier scene' })
  await expect(fallback.locator('.album img')).toHaveCSS('filter', 'blur(6px)')
  await page.locator('a[href="/favorites"]').click()
  await expect(page).toHaveURL('/favorites')
  await expect(fallback.locator('.album img')).toHaveCSS('filter', 'blur(6px)')
  await expect(fallback.locator('.caption')).toHaveCSS('filter', 'none')
})

test('denied preference storage keeps the tab usable and the cover retry clear', async ({ page }) => {
  await serveCatalog(page, images.replace('loadAlbumCover=image', 'loadAlbumCover=async()=>new Blob(["bad"])'))
  await page.addInitScript(key => {
    localStorage.setItem(key, JSON.stringify({ enabled: false, strength: 6 }))
    const original = Storage.prototype.setItem
    Storage.prototype.setItem = function (name, value) {
      if (name === key) throw new DOMException('Denied', 'SecurityError')
      original.call(this, name, value)
    }
  }, key)
  await page.goto('/settings')
  await page.getByRole('switch').check()
  await expect(page.getByText(/Cover settings could not be saved/)).toBeVisible()
  await page.getByRole('slider').press('End')
  await page.evaluate(key => {
    dispatchEvent(new StorageEvent('storage', { key, storageArea: localStorage }))
    dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }))
    document.dispatchEvent(new Event('visibilitychange'))
  }, key)
  await expect(page.getByRole('switch')).toBeChecked()
  await expect(page.getByRole('slider')).toHaveValue('20')
  await expect(page.getByText(/Cover settings could not be saved/)).toBeVisible()
  await page.locator('.site-nav a[href="/"]').click()
  await page.locator('a[href="/search"]').click()
  const retry = page.locator('.card-artwork.album .thumbnail-retry')
  await expect(retry).toHaveCSS('filter', 'none')
  await expect(retry.locator('..')).toHaveCSS('filter', 'none')
  await page.locator('.site-nav a[href="/settings"]').click()
  await expect(page.getByRole('switch')).toBeChecked()
  await expect(page.getByRole('slider')).toBeEnabled()
})

test('another tab changes the displayed cover without a reload or write echo', async ({ page, context }) => {
  await context.addInitScript(key => {
    const set = Storage.prototype.setItem
    Storage.prototype.setItem = function (name, value) {
      if (name === key) Reflect.set(window, 'coverWrites', (Reflect.get(window, 'coverWrites') ?? 0) + 1)
      set.call(this, name, value)
    }
  }, key)
  const settings = await context.newPage()
  await serveCatalog(page, images)
  await serveCatalog(settings, images)
  await page.goto(sourcePath)
  const cover = page.locator('.album-tile img')
  await expect(cover).toHaveCSS('filter', 'none')
  const url = await cover.getAttribute('src')
  await settings.goto('/settings')
  const toggle = settings.getByRole('switch', { name: 'Cover blur' })
  const level = settings.getByRole('slider', { name: 'Blur strength' })
  await page.bringToFront()
  await toggle.check()
  await expect(cover).toHaveCSS('filter', 'blur(6px)')
  await level.press('End')
  await expect(cover).toHaveCSS('filter', 'blur(20px)')
  await toggle.uncheck()
  await expect(cover).toHaveCSS('filter', 'none')
  await toggle.check()
  await expect(cover).toHaveCSS('filter', 'blur(20px)')
  await level.press('Home')
  await expect(cover).toHaveCSS('filter', 'none')
  await level.press('ArrowRight')
  await expect(cover).toHaveCSS('filter', 'blur(2px)')
  await expect(cover).toHaveAttribute('src', url!)
  await expect(page.locator('.card-artwork.source img')).toHaveCSS('filter', 'none')
  expect(await page.evaluate(() => Reflect.get(window, 'coverWrites') ?? 0)).toBe(0)
  expect(await settings.evaluate(() => Reflect.get(window, 'coverWrites'))).toBe(6)
  expect(await purchases(page)).toBe(0)
})

test('restored and visible tabs use the current stored pair even after missed or delayed events', async ({ page }) => {
  await serveCatalog(page, images)
  await page.goto(albumPath)
  const cover = page.locator('.cover img')
  await expect(cover).toHaveCSS('filter', 'none')
  // A same-document write simulates an update made while storage events were suspended.
  await page.evaluate(key => {
    localStorage.setItem(key, JSON.stringify({ enabled: true, strength: 12 }))
    dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }))
  }, key)
  await expect(cover).toHaveCSS('filter', 'blur(12px)')
  await page.evaluate(key => {
    localStorage.setItem(key, JSON.stringify({ enabled: true, strength: 16 }))
    document.dispatchEvent(new Event('visibilitychange'))
  }, key)
  await expect(cover).toHaveCSS('filter', 'blur(16px)')
  await page.evaluate(key => {
    const newValue = JSON.stringify({ enabled: false, strength: 6 })
    dispatchEvent(new StorageEvent('storage', { key, newValue, storageArea: localStorage }))
    localStorage.setItem(key, '{broken')
    document.dispatchEvent(new Event('visibilitychange'))
    localStorage.removeItem(key)
    dispatchEvent(new StorageEvent('storage', { key, storageArea: localStorage }))
  }, key)
  await expect(cover).toHaveCSS('filter', 'blur(16px)')
  await expect(page.locator('.scene-grid img').first()).toHaveCSS('filter', 'none')
  expect(await purchases(page)).toBe(0)
})
