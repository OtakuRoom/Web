import { expect, test, type Locator, type Page } from '@playwright/test'
import { prepareCatalog } from './app-catalog'
import { catalogModule, serveCatalog } from './catalog-fixture'
import { purchases } from './reader-actions'

async function filteredCatalog(page: Page) {
  const titles = Array.from({ length: 54 }, (_, i) => '海岸手记 ' + (i + 1))
  const albums = titles.map(name => ({ name, systemTagIds: [201], sceneNum: 182 }))
  // Each control independently excludes a different album.
  const body = await catalogModule([
    { name: '灯塔', albums: [...albums, { ...albums[0], name: '远山' }, '海岸外篇'] },
    { name: '小岛', albums: [{ ...albums[0], name: '海岸别册' }] },
  ])
  await serveCatalog(page, body + `
    Object.assign(scenes[1], {kind:3, bookmark:'北岸 2'})
    extras.forEach((scene, i) => {scene.bookmark='北岸 '+(i+3)})
  `, 'cn')
  return titles
}

const top = (card: Locator) => card.evaluate(el => el.getBoundingClientRect().top)
async function center(card: Locator) {
  await card.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
  await expect(card).toBeInViewport({ ratio: 1 })
  expect(await card.evaluate(() => scrollY)).toBeGreaterThan(100)
  return top(card)
}

let outside: string[]
test.beforeEach(async ({ page, baseURL }) => {
  outside = []
  const origin = new URL(baseURL!).origin
  page.on('request', request => {
    const url = new URL(request.url())
    if (/^https?:$/.test(url.protocol) && url.origin !== origin) outside.push(url.origin)
  })
})
test.afterEach(async ({ page }) => {
  expect(outside).toEqual([])
  expect(await purchases(page)).toBe(0)
  expect(await page.pageErrors()).toEqual([])
})

for (const viewport of [{ width: 390, height: 844 }, { width: 1440, height: 900 }]) {
  test.describe('destination visits at ' + viewport.width, () => {
    const touch = viewport.width === 390
    test.use({ viewport, hasTouch: touch })
    const activate = (link: Locator) => touch ? link.tap() : link.press('Enter')

    test('the album and security page keep their own Back paths, filters and scroll', async ({ page }) => {
      const titles = await filteredCatalog(page)
      await page.goto('/')
      const nav = page.locator('.site-nav')
      const selected = nav.locator('[aria-current]')
      const settings = nav.getByRole('link', { name: '设置' })
      const workshop = nav.getByRole('link', { name: '创意工坊' })
      const back = page.getByRole('button', { name: '返回', exact: true })
      const account = page.getByRole('link', { name: '账号', exact: true })
      const security = page.getByRole('link', { name: '账号与安全', exact: true })
      await expect(nav.getByRole('link')).toHaveText(['创意工坊', '设置'])
      await expect(page.locator('.account-enter')).toHaveAttribute('title', 'test-user')
      await activate(page.getByRole('link', { name: '全局搜索' }))
      const grid = page.locator('.album-grid a')
      const search = page.getByRole('searchbox', { name: '搜索相册' })
      await expect(grid).toHaveCount(titles.length + 3)
      await search.fill('海岸')
      await search.press('Enter')
      await expect(grid).toHaveCount(titles.length + 2)
      const advanced = page.getByRole('button', { name: '进阶搜索' })
      const sheet = page.getByRole('dialog', { name: '进阶搜索' })
      const publisher = sheet.getByRole('checkbox', { name: '灯塔' })
      await activate(advanced)
      await publisher.check()
      await sheet.getByRole('combobox', { name: '标签', exact: true }).selectOption({ label: '中文' })
      await activate(sheet.getByRole('button', { name: '添加标签' }))
      await activate(sheet.getByRole('button', { name: '应用' }))
      await expect(grid).toHaveText(titles)
      const album = grid.filter({ hasText: '海岸手记 42' })
      const albumTop = await center(album)
      const path = (await album.getAttribute('href'))!
      await activate(album)
      await expect(page).toHaveURL(path)
      const query = page.getByRole('searchbox', { name: '搜索书签或场景编号' })
      const image = page.getByRole('button', { name: '图片', exact: true })
      const pages = page.getByRole('combobox', { name: '场景分页' })
      await query.fill('北岸')
      await activate(image)
      await pages.selectOption('1')
      const scene = page.locator('.scene-grid li').filter({ hasText: '北岸 147' })
      const sceneTop = await center(scene)
      await activate(settings)
      await expect(page).toHaveURL('/settings')
      await activate(account)
      await activate(security)
      const masked = page.locator('.recovery-value')
      await expect(masked).toHaveText('••••••••')

      async function checkAlbum() {
        await expect(page).toHaveURL(path)
        await expect(selected).toHaveText('创意工坊')
        await expect(query).toHaveValue('北岸')
        await expect(image).toHaveAttribute('aria-pressed', 'true')
        await expect(pages).toHaveValue('1')
        await expect(page.locator('.scene-grid li')).toHaveCount(84)
        await expect.poll(async () => Math.abs(await top(scene) - sceneTop)).toBeLessThan(3)
      }
      async function checkSecurity() {
        await expect(page).toHaveURL('/account/security')
        await expect(selected).toHaveText('设置')
        await expect(masked).toHaveText('••••••••')
      }
      await activate(workshop)
      await checkAlbum()
      // Browser traversal visits the previous destination. In-page Back pops the active branch.
      await page.goBack()
      await checkSecurity()
      await page.goForward()
      await checkAlbum()
      await activate(back)
      await expect(page).toHaveURL('/search')
      await expect(search).toHaveValue('海岸')
      await expect(grid).toHaveText(titles)
      await expect.poll(async () => Math.abs(await top(album) - albumTop)).toBeLessThan(3)
      if (!touch) await expect(album).toBeFocused()
      await activate(advanced)
      await expect(publisher).toBeChecked()
      await expect(sheet.getByRole('button', { name: /必须包含 · 中文/ })).toBeVisible()
      await page.keyboard.press('Escape')

      await activate(settings)
      await checkSecurity()
      await activate(back)
      await expect(page).toHaveURL('/account')
      await expect(selected).toHaveText('设置')
      await expect(security).toBeVisible()
      await activate(back)
      await expect(page).toHaveURL('/settings')
      await expect(account).toBeVisible()
      await activate(workshop)
      await expect(page).toHaveURL('/search')
      await expect(search).toHaveValue('海岸')
      await expect(grid).toHaveText(titles)
    })

    test('two visits to the same account URL retain distinct parents', async ({ page }) => {
      await prepareCatalog(page)
      await page.goto('/')
      const nav = page.locator('.site-nav')
      const selected = nav.locator('[aria-current]')
      const back = page.getByRole('button', { name: '返回', exact: true })
      await activate(page.getByRole('link', { name: '历史记录' }))
      await expect(page).toHaveURL('/history')
      await activate(page.locator('.account-enter'))
      await expect(page).toHaveURL('/account')
      await expect(page.locator('.profile')).toContainText('test-user')
      await expect(selected).toHaveText('创意工坊')
      await activate(nav.getByRole('link', { name: '设置' }))
      await activate(page.getByRole('link', { name: '账号', exact: true }))
      await expect(page).toHaveURL('/account')
      await expect(selected).toHaveText('设置')
      await activate(nav.getByRole('link', { name: '创意工坊' }))
      await expect(selected).toHaveText('创意工坊')
      await expect(page).toHaveURL('/account')
      await expect(page.locator('.profile')).toContainText('test-user')
      await activate(back)
      await expect(page).toHaveURL('/history')
      await activate(nav.getByRole('link', { name: '设置' }))
      await expect(page).toHaveURL('/account')
      await expect(selected).toHaveText('设置')
      await activate(back)
      await expect(page).toHaveURL('/settings')
    })
  })
}
