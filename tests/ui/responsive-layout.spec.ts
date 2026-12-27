import { test, expect } from '@playwright/test'

test('workshop tabs, application navigation and account stay reachable in all languages', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('otakuroom-language', 'en'))
  await page.goto('/')
  const nav = page.locator('.site-nav')
  const links = nav.getByRole('link')
  const language = page.locator('.language select')
  const tabs = page.locator('.workshop-tabs')
  await expect(links).toHaveCount(2)
  await expect(tabs.locator('.tab')).toHaveCount(6)
  // 640 CSS px exercises the reflow width of a 1280px desktop at 200% zoom.
  for (const [width, height] of [[320, 568], [390, 844], [620, 800], [621, 800], [640, 800], [719, 900],
    [720, 900], [768, 1024], [844, 390], [1024, 768], [1280, 800], [1440, 900], [1920, 1080]]) {
    await page.setViewportSize({ width, height })
    for (const locale of ['en', 'cn', 'tw', 'ja']) {
      await language.selectOption(locale)
      const geometry = await page.evaluate(() => {
        const controls = document.querySelectorAll<HTMLElement>('.site-nav a, .workshop-tabs .tab, .account-enter, .language')
        const problems: string[] = []
        for (const control of controls) {
          const r = control.getBoundingClientRect()
          const point = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)
          if (r.left < 0 || r.right > innerWidth || r.top < 0 || r.bottom > innerHeight || r.width < 44 ||
              r.height < 44 || !point || !control.contains(point)) problems.push(control.outerHTML.slice(0, 100))
          for (const text of control.querySelectorAll<HTMLElement>('span:not(.sr-only)')) {
            if (text.clientWidth && text.scrollWidth > text.clientWidth + 1 &&
                !control.getAttribute('aria-label')) problems.push('truncated label ' + control.innerText)
          }
        }
        return { problems, fits: document.documentElement.scrollWidth <= window.innerWidth }
      })
      expect(geometry, width + '×' + height + ' ' + locale).toEqual({ problems: [], fits: true })
      const r = (await nav.boundingBox())!
      if (width < 720 && height > width) expect(r.y + r.height).toBe(height)
      else expect(r.x + r.width).toBeLessThanOrEqual(144)
    }
  }

  await page.setViewportSize({ width: 320, height: 568 })
  await language.selectOption('en')
  await page.goto('/album/view/example')
  const account = page.locator('.account-enter')
  await account.click()
  await expect(page).toHaveURL('/account?source=')
  const bounds = (await page.locator('.account-card').boundingBox())!
  expect(bounds.x).toBeGreaterThanOrEqual(0)
  expect(bounds.x + bounds.width).toBeLessThanOrEqual(320)
  expect(bounds.y + bounds.height).toBeLessThanOrEqual(568)
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await expect(account).toBeFocused()
  await links.first().focus()
  await page.keyboard.press('Tab')
  await expect(links.nth(1)).toBeFocused()
  await links.first().click()
  await tabs.locator('a[href="/favorites"]').click()
  await expect(page).toHaveURL('/favorites')
  await expect(tabs.locator('a[href="/favorites"]')).toHaveAttribute('aria-current', 'page')
  await tabs.locator('a[href="/history"]').click()
  await expect(page).toHaveURL('/history')
  await expect(tabs.locator('a[href="/history"]')).toHaveAttribute('aria-current', 'page')
})

test('selection has a shape, supports forced colors and never shifts neighboring actions', async ({ page }) => {
  await page.goto('/')
  const nav = page.locator('.site-nav')
  const tabs = page.locator('.workshop-tabs')
  await expect(nav).toBeVisible()
  for (const width of [320, 768, 1440]) {
    await page.setViewportSize({ width, height: 740 })
    const positions = () => page.locator('.site-nav svg, .workshop-tabs svg').evaluateAll(icons => icons.map(icon => {
      const { x, y, width, height } = icon.getBoundingClientRect()
      return [x, y, width, height]
    }))
    const before = await positions()
    for (const path of ['/favorites', '/history', '/search', '/explore', '/']) {
      await tabs.locator('a[href="' + path + '"]').click()
      const active = tabs.locator('[aria-current]')
      await expect(active).toHaveAttribute('href', path)
      expect(await active.evaluate(el => getComputedStyle(el, '::after').height)).toBe('3px')
      await expect(nav.locator('[aria-current] i')).not.toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
      expect(await positions()).toEqual(before)
    }
    await nav.locator('a[href="/settings"]').click()
    await expect(nav.locator('[aria-current]')).toHaveAttribute('href', '/settings')
    await nav.locator('a[href="/"]').click()
    await expect(tabs).toBeVisible()
  }
  await page.emulateMedia({ forcedColors: 'active' })
  await page.goto('/album/view/test/scene/example')
  const parent = nav.locator('[aria-current="location"]')
  await expect(parent).toHaveAttribute('href', '/')
  await expect(parent.locator('i')).toHaveCSS('outline-style', 'solid')
})
