import { test, expect } from '@playwright/test'

test('the same navigation and account controls remain reachable across layouts and languages', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('otakuroom-language', 'en'))
  await page.goto('/')
  const nav = page.locator('.site-nav')
  const links = nav.getByRole('link')
  const language = page.locator('.language select')
  await expect(links).toHaveCount(4)
  // 640 CSS px also exercises the reflow width of a 1280px desktop at 200% zoom.
  for (const [width,height] of [[320,568],[390,844],[621,800],[640,800],[768,1024],
    [844,390],[1024,768],[1280,800],[1440,900],[1920,1080]]) {
    await page.setViewportSize({ width, height })
    for (const locale of ['en', 'cn', 'tw', 'ja']) {
      await language.selectOption(locale)
      const geometry = await nav.evaluate(element => ({
        position: getComputedStyle(element).position,
        fits: document.documentElement.scrollWidth <= window.innerWidth,
        links: [...element.querySelectorAll('a')].map(link => {
          const r = link.getBoundingClientRect()
          return r.left >= 0 && r.right <= window.innerWidth && r.top >= 0 && r.bottom <= window.innerHeight && r.width >= 44 && r.height >= 44 && link.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))
        }),
      }))
      expect(geometry).toEqual({ position: width <= 620 ? 'fixed' : 'sticky', fits: true, links: [true, true, true, true] })
    }
  }
  await page.setViewportSize({ width: 320, height: 568 })
  await language.selectOption('en')
  const account = page.locator('.account-panel > button')
  await account.click()
  const popover = page.locator('.account-popover')
  await expect(popover).toBeVisible()
  const bounds = (await popover.boundingBox())!
  expect(bounds.x).toBeGreaterThanOrEqual(0)
  expect(bounds.x + bounds.width).toBeLessThanOrEqual(320)
  expect(bounds.y + bounds.height).toBeLessThanOrEqual(568)
  await page.keyboard.press('Escape')
  await expect(popover).toHaveCount(0)
  await expect(account).toBeFocused()
  await links.first().focus()
  await page.keyboard.press('Tab')
  await expect(links.nth(1)).toBeFocused()
  await links.nth(2).click()
  await expect(page).toHaveURL(/\/favorites$/)
  await expect(links.nth(2)).toHaveAttribute('aria-current', 'page')
  await links.nth(3).click()
  await expect(page).toHaveURL(/\/history$/)
  await expect(links.nth(3)).toHaveAttribute('aria-current', 'page')
})
