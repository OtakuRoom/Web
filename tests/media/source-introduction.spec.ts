import { expect, test } from '@playwright/test'
import { prepareCatalog } from './app-catalog'
import { purchases } from './reader-actions'

for (const [width, height] of [[390, 844], [1440, 900]]) {
  test('opens and closes a long source introduction as plain text at ' + width, async ({ page }) => {
    const catalog = await prepareCatalog(page, { locale: 'en' })
    const intro = Array.from({ length: 24 }, (_, i) => 'Line ' + (i + 1) + ': An introduction to a local catalog.').join('\n') +
      '\n<img src="https://example.invalid/cover.png"> [Link](https://example.invalid/intro)\nEnd of introduction.'
    const short = 'Short introduction.'
    const resizeIntro = Array.from({ length: 6 }, () => 'A locally published catalog introduction explains this source and its collection in ordinary text.').join('\n')
    await page.route('**/tests/media/app-art/network.ts', route => route.fulfill({
      contentType: 'text/javascript',
      body: `
        import { localClient as fixture } from '/tests/media/app-art/network.ts?fixture'
        export const localClient = issues => {
          const descriptions = { 1: ${JSON.stringify(intro)}, 2: ${JSON.stringify(short)}, 3: '', 6: ${JSON.stringify(resizeIntro)} }
          const manifests = new Set(issues.flatMap(issue => [issue.manifest.metaIpfsHash, issue.manifest.extendIpfsHash]))
          const reads = window.sourceIntroReads = { sources: 0, manifests: 0 }
          return class extends fixture(issues.map((issue, i) => ({
            ...issue, description: descriptions[i] ?? issue.description,
          }))) {
            async resolveName(name, options) {
              reads.sources++
              return super.resolveName(name, options)
            }
            async readFile(path, options) {
              if (manifests.has(path)) reads.manifests++
              return super.readFile(path, options)
            }
          }
        }
      `,
    }))
    await page.setViewportSize({ width, height })
    await page.goto('/explore')
    await expect(page.locator('.source-list')).toHaveAttribute('aria-busy', 'false')
    const choose = (index: number) => page.locator('.source-list .details').filter({ hasText: catalog.titles[index] }).click()
    const preview = page.locator('.source-preview')
    const section = preview.locator('.source-description')
    const description = section.locator('.description')
    const more = section.getByRole('button', { name: 'More', exact: true })
    const less = section.getByRole('button', { name: 'Show less', exact: true })
    await choose(1)
    await expect(preview).toHaveAttribute('data-loading', 'false')
    await expect(preview.locator('.album-tile')).toHaveCount(8)
    const previewUrl = '/explore?preview=' + catalog.names[1]
    await expect(page).toHaveURL(previewUrl)
    expect(await preview.evaluate(el => !!el.closest('dialog'))).toBe(width === 390)
    await expect(description).toHaveText(intro)
    await expect(description.locator('img, a')).toHaveCount(0)
    await expect(more).toHaveAttribute('aria-expanded', 'false')
    const heightLimited = () => description.evaluate(el => el.scrollHeight > el.clientHeight + 1)
    expect(await heightLimited()).toBe(true)
    await expect(description).toHaveCSS('overflow-y', 'hidden')
    const reads = () => page.evaluate(() => Reflect.get(window, 'sourceIntroReads'))
    const before = await reads()

    await more.press('Enter')
    await expect(less).toHaveAttribute('aria-expanded', 'true')
    await expect(less).toBeFocused()
    await expect.poll(heightLimited).toBe(false)
    await expect(page).toHaveURL(previewUrl)
    await expect(description).toHaveText(intro)
    await expect(description.locator('img, a')).toHaveCount(0)
    await less.press('Enter')
    await expect(more).toHaveAttribute('aria-expanded', 'false')
    await expect(more).toBeFocused()
    await expect.poll(heightLimited).toBe(true)
    expect(await reads()).toEqual(before)
    await expect(page).toHaveURL(previewUrl)

    if (width === 390) {
      await page.keyboard.press('Escape')
      await expect(page).toHaveURL('/explore')
    }
    await choose(2)
    await expect(description).toHaveText(short)
    await expect(more).toHaveCount(0)
    await expect(less).toHaveCount(0)
    if (width === 390) {
      await page.keyboard.press('Escape')
      await expect(page).toHaveURL('/explore')
    }
    await choose(3)
    await expect(preview.locator('.source-heading h2')).toHaveText(catalog.titles[3])
    await expect(description).toHaveCount(0)
    await expect(more).toHaveCount(0)
    await expect(less).toHaveCount(0)
    await expect(page).toHaveURL('/explore?preview=' + catalog.names[3])
    if (width === 1440) {
      await page.setViewportSize({ width: 960, height })
      await choose(6)
      await expect(description).toHaveText(resizeIntro)
      await expect(more).toHaveAttribute('aria-expanded', 'false')
      await more.focus()
      await expect(more).toBeFocused()
      const originalDescription = await description.elementHandle()
      const resizeUrl = '/explore?preview=' + catalog.names[6]
      await expect(page).toHaveURL(resizeUrl)
      await page.setViewportSize({ width: 1920, height })
      await expect(more).toHaveCount(0)
      await expect(description).toBeFocused()
      expect(await originalDescription?.evaluate(el => el.isConnected && el === document.activeElement)).toBe(true)
      await expect(page).toHaveURL(resizeUrl)
    }
    expect(await purchases(page)).toBe(0)
    expect(catalog.outside).toEqual([])
  })
}
