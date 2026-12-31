import { expect, test } from '@playwright/test'
import { prepareCatalog } from './app-catalog'
import { fixtureAccountKey, waitForFixtureOwner } from './personal-fixture'
import { purchases } from './reader-actions'

test('a public album menu explains how to access watchlist actions after settling', async ({ page }) => {
  const catalog = await prepareCatalog(page, { fixed: 'single' })
  await page.route('**/tests/media/app-art/network.ts', route => route.fulfill({
    contentType: 'text/javascript',
    body: `
      import { localClient as fixture } from '/tests/media/app-art/network.ts?fixture'
      export const localClient = issues => class extends fixture(issues) {
        async openUserChannel() {
          const channel = await super.openUserChannel()
          return { ...channel, request: async (...args) => {
            if (args[0] === 'sign_in') await new Promise(resolve => window.releaseGalleryOwner = resolve)
            return channel.request(...args)
          } }
        }
      }
    `,
  }))
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  await page.waitForFunction(() => Reflect.has(window, 'releaseGalleryOwner'))
  const trigger = page.locator('.album-grid .album-more').first()
  await trigger.click()
  const dialog = page.locator('dialog.album-actions')
  const message = dialog.getByText('如需操作关注列表，请关闭并重新打开菜单。', { exact: true })
  await expect(dialog.locator('.menu-items button')).toHaveText(['生成分享链接'])
  await expect(message).toHaveCount(0)

  await page.evaluate(() => Reflect.get(window, 'releaseGalleryOwner')())
  await waitForFixtureOwner(page)
  await expect(message).toBeVisible()
  await expect(message).toHaveAttribute('role', 'status')
  await expect(dialog.locator('.menu-items button')).toHaveText(['生成分享链接'])

  await dialog.getByRole('button', { name: '关闭', exact: true }).click()
  await expect(dialog).toHaveCount(0)
  await expect(trigger).toBeFocused()
  await trigger.click()
  await expect(dialog.locator('.menu-items button')).toHaveText(['生成分享链接', '添加到关注列表'])
  await expect(message).toHaveCount(0)
  expect(await page.evaluate(key => localStorage.getItem(key), fixtureAccountKey('otakuroom-favorites'))).toBeNull()
  expect(await purchases(page)).toBe(0)
  expect(catalog.outside).toEqual([])
})
