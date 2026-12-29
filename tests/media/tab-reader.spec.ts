import { expect, test, type Locator } from '@playwright/test'
import { base36 } from 'multiformats/bases/base36'
import { CID } from 'multiformats/cid'
import { serveCatalog } from './catalog-fixture'
import { albumPath, fixtureCid, fixtureModule, holdAccount, ordinaryScene, purchases, scenePath, sourceName } from './reader-actions'

// The query excludes the prologue and the image filter excludes scene 2.
// Scene 194 therefore ends page two and scene 195 starts page three.
const scenes = Array.from({ length: 270 }, (_, i) => ({
  identity: 'card-' + (i + 1), ipfsHash: fixtureCid('card-' + (i + 1)), version: 1,
  actionNum: 1, kind: i === 1 ? 3 : 0, bookmark: i ? '河畔 ' + (i + 1) : '序章',
}))
const directory = fixtureModule + `
  scenes.splice(0, scenes.length, ...${JSON.stringify(scenes)})
  Object.assign(album, { signer: '${CID.parse(sourceName, base36)}', name: '长河拾光', sceneNum: scenes.length })
`
const path = (n: number) => scenePath('card-' + n)

for (const viewport of [{ width: 390, height: 844 }, { width: 1440, height: 900 }]) {
  test.describe('filtered reader at ' + viewport.width, () => {
    const touch = viewport.width === 390
    test.use({ viewport, hasTouch: touch })

    test('a second tab switch keeps the last displayed scene across a page boundary', async ({ page }) => {
      await serveCatalog(page, directory, 'cn')
      const activate = (control: Locator) => touch ? control.tap() : control.click()
      const button = (name: string) => page.getByRole('button', { name, exact: true })
      const nav = page.locator('.site-nav')
      const workshop = nav.getByRole('link', { name: '创意工坊' })
      const pagination = page.getByRole('combobox', { name: '场景分页' })
      const query = page.getByRole('searchbox', { name: '搜索书签或场景编号' })
      const search = page.getByRole('searchbox', { name: '搜索相册' })
      const card = (n: number) => page.locator('.scene-grid li[aria-posinset="' + n + '"]')
      const next = page.locator('[data-intent=next-scene]')
      const consent = button('使用金币阅读')
      const last = () => page.evaluate(() =>
        JSON.parse(localStorage.getItem('otakuroom-last-read-v1:"test-user"') ?? '{}').path)

      async function displayed(n: number, count: number) {
        await expect(page).toHaveURL(path(n))
        await expect(page.locator('.reader-stage img')).toBeInViewport()
        await expect.poll(last).toBe(path(n))
        expect(await purchases(page)).toBe(count)
      }

      async function checkAlbum() {
        await expect(page).toHaveURL(albumPath)
        await expect(query).toHaveValue('河畔')
        await expect(button('图片')).toHaveAttribute('aria-pressed', 'true')
        await expect(pagination).toHaveValue('2')
        await expect(card(195)).toBeInViewport({ ratio: 1 })
        await expect(card(195).getByRole('link')).toHaveAttribute('aria-current', 'location')
        expect(await last()).toBe(path(195))
        expect(await purchases(page)).toBe(2)
      }

      await page.goto('/')
      await expect(page.locator('.account-enter')).toHaveAttribute('title', 'test-user')
      await activate(page.getByRole('link', { name: '全局搜索' }))
      await search.fill('长河')
      await search.press('Enter')
      await activate(page.locator('.album-grid a').filter({ hasText: '长河拾光' }))
      await query.fill('河畔')
      await activate(button('图片'))
      await pagination.selectOption('1')
      await expect(page.locator('.scene-grid li').last()).toHaveAttribute('aria-posinset', '194')
      expect(await purchases(page)).toBe(0)
      await activate(card(194).getByRole('link'))
      await ordinaryScene(page, 0)
      await displayed(194, 1)

      await activate(button('更多'))
      await expect(page.getByRole('dialog')).toBeVisible()
      await page.evaluate(() => history.back())
      await expect(page.getByRole('dialog')).toHaveCount(0)
      await displayed(194, 1)
      await activate(button('全屏模式'))
      await expect(page.locator('.scene-reader')).toHaveClass(/\bfull\b/)
      await page.evaluate(() => history.back())
      await expect(page.locator('.scene-reader')).not.toHaveClass(/\bfull\b/)
      await displayed(194, 1)

      await activate(button('更多'))
      await activate(page.getByRole('dialog').getByRole('link', { name: '设置', exact: true }))
      await expect(page).toHaveURL('/settings')
      await activate(workshop)
      await displayed(194, 1)
      await activate(next)
      await expect(page).toHaveURL(path(195))
      await ordinaryScene(page, 1)
      await displayed(195, 2)

      // Cancel a new selection while it is still waiting on the real account
      // lock. It must not replace the visible position or send a later debit.
      const release = await holdAccount(page)
      // The preceding scene used a tap/click. A separate keyboard activation
      // expresses a new selection rather than a coincident repeat.
      await next.press('Enter')
      await expect(page).toHaveURL(path(196))
      await activate(button('返回相册'))
      await release()
      await checkAlbum()
      await expect(card(195)).toBeFocused()
      const top = () => card(195).evaluate(el => el.getBoundingClientRect().top)
      const before = await top()
      await activate(nav.getByRole('link', { name: '设置' }))
      await expect(page).toHaveURL('/settings')
      await activate(workshop)
      await checkAlbum()
      await expect.poll(async () => Math.abs(await top() - before)).toBeLessThan(3)

      await activate(button('返回'))
      await expect(page).toHaveURL('/search')
      await expect(search).toHaveValue('长河')
      await expect(page.locator('.album-grid a')).toContainText('长河拾光')
      expect(await purchases(page)).toBe(2)
      expect(await page.pageErrors()).toEqual([])
    })
  })
}
