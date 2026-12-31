import { expect, test } from '@playwright/test'
import { catalogModule, serveCatalog } from './catalog-fixture'

test('the long title preview keeps the distinguishing suffix visible', async ({ page }) => {
  const prefix = 'Northern coast studies '.repeat(10)
  const suffix = 'Final lantern'
  const name = prefix + suffix
  await page.setViewportSize({ width: 320, height: 740 })
  await serveCatalog(page, await catalogModule([
    { name: 'Local catalog', albums: [name, prefix + 'Final lighthouse'] },
  ]))
  await page.goto('/search')
  const link = page.locator('.album-grid .gallery-link').filter({ hasText: name })
  await expect(link).toBeVisible()
  await link.hover()

  const tip = page.getByRole('tooltip')
  const title = tip.locator('strong')
  await expect(tip).toBeVisible()
  await expect(title).toHaveText(name)
  await expect.poll(() => title.evaluate((element, ending) => {
    const node = element.firstChild
    const container = element.parentElement
    if (!(node instanceof Text) || !node.data.endsWith(ending) || !container) throw new Error('Expected tooltip title text')
    const whole = document.createRange()
    whole.selectNodeContents(element)
    const lines = new Set(Array.from(whole.getClientRects(), rect => Math.round(rect.top))).size
    const tail = document.createRange()
    tail.setStart(node, node.data.length - ending.length)
    tail.setEnd(node, node.data.length)
    const bounds = element.getBoundingClientRect()
    const preview = container.getBoundingClientRect()
    const rects = Array.from(tail.getClientRects())
    return {
      longEnough: lines > 4,
      unclipped: element.scrollHeight <= element.clientHeight + 1,
      previewFits: preview.left >= -1 && preview.right <= innerWidth + 1 &&
        preview.top >= -1 && preview.bottom <= innerHeight + 1,
      suffixVisible: rects.length > 0 && rects.every(rect => rect.width > 0 && rect.height > 0 &&
        rect.left >= Math.max(bounds.left, preview.left) - 1 &&
        rect.right <= Math.min(bounds.right, preview.right) + 1 &&
        rect.top >= Math.max(bounds.top, preview.top) - 1 &&
        rect.bottom <= Math.min(bounds.bottom, preview.bottom) + 1),
    }
  }, suffix)).toEqual({ longEnough: true, unclipped: true, previewFits: true, suffixVisible: true })

  await page.keyboard.press('Escape')
  await expect(tip).toHaveCount(0)
  expect(new URL(page.url()).pathname).toBe('/search')
})
