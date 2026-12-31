import { expect, test } from '@playwright/test'
import { catalogModule, serveCatalog } from './catalog-fixture'
import { purchases } from './reader-actions'

test('an explicit preview retry survives a stale viewport observation', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 600 })
  // Observe the actual native intersection callback, without changing its entries.
  await page.addInitScript(() => {
    const Native = window.IntersectionObserver
    const observed = new WeakMap<Element, boolean>()
    Reflect.set(window, 'artworkIntersections', observed)
    window.IntersectionObserver = class extends Native {
      constructor(callback: IntersectionObserverCallback, options?: IntersectionObserverInit) {
        super((entries, observer) => {
          for (const entry of entries) observed.set(entry.target, entry.isIntersecting)
          callback(entries, observer)
        }, options)
      }
    }
  })
  const body = await catalogModule([{ name: 'Preview source', albums: [
    'Retry target', ...Array.from({ length: 23 }, (_, index) => 'Other album ' + index),
  ] }])
  const fixture = body.replace('export const loadSourceIcon=image,loadAlbumCover=image,loadSceneThumbnail=image', `
    export const loadSourceIcon=image,loadSceneThumbnail=image
    export const loadAlbumCover=async album=>{
      if(album.name==='Retry target') {
        window.targetPreviewReads=(window.targetPreviewReads??0)+1
        if(window.targetPreviewReads<=2) throw Error('Synthetic preview unavailable')
      }
      return image()
    }
  `)
  await serveCatalog(page, fixture)
  await page.goto('/search')
  const target = page.locator('.album-grid .album-tile').filter({ hasText: 'Retry target' })
  const artwork = target.locator('.card-artwork')
  const retry = artwork.locator('.thumbnail-retry')
  const reads = () => page.evaluate(() => Reflect.get(window, 'targetPreviewReads'))
  await expect(retry).toBeVisible()
  expect(await reads()).toBe(2)

  await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight))
  await page.waitForFunction(() => {
    const art = [...document.querySelectorAll('.album-grid .album-tile')]
      .find(card => card.textContent?.includes('Retry target'))?.querySelector('.card-artwork')
    return !!art && Reflect.get(window, 'artworkIntersections').get(art) === false
  })
  // Scroll/focus and activate in one task, before the native observer reports re-entry.
  const stale = await retry.evaluate(button => {
    const art = button.closest('.card-artwork')!
    const observed = Reflect.get(window, 'artworkIntersections') as WeakMap<Element, boolean>
    const control = button as HTMLButtonElement
    control.scrollIntoView({ block: 'center' })
    control.focus({ preventScroll: true })
    const before = observed.get(art) === false
    control.click()
    return before
  })
  expect(stale).toBe(true)
  await expect(artwork.locator('img')).toBeVisible()
  await expect(retry).toHaveCount(0)
  expect(await reads()).toBe(3)
  await expect(page).toHaveURL('/search')
  expect(await purchases(page)).toBe(0)
})
