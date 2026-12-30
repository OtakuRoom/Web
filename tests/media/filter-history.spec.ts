import { expect, test, type Page } from '@playwright/test'
import { catalogModule, serveCatalog, sourcePath } from './catalog-fixture'
import { fixtureCid, purchases } from './reader-actions'

const publisher = {
  name: '灯塔',
  tags: { '/g/Night': { l10nName: { 1: '夜色' } } },
  filters: [{ identity: 'day', name: '白昼', code: '#t/manga,-#art/Night' }],
  albums: [
    { name: '雨港暮色', systemTagIds: [2], customTagKeys: ['/g/Night'] },
    { name: '山间清晨', systemTagIds: [2] },
  ],
}
const manga = ['雨港暮色', '山间清晨']
const albums = (page: Page) => page.locator('.album-grid a')
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })

async function applyDaylight(page: Page, body: string) {
  await serveCatalog(page, body, 'cn')
  await page.goto(sourcePath)
  await expect(albums(page)).toHaveText(manga)
  await button(page, '进阶搜索').click()
  await button(page, '白昼').click()
  await button(page, '应用').click()
  await expect(albums(page)).toHaveText(['山间清晨'])
}

test.use({ viewport: { width: 1440, height: 900 } })
test.afterEach(async ({ page }) => {
  expect(await page.pageErrors()).toEqual([])
  expect(await purchases(page)).toBe(0)
})

test('a retired source exclusion keeps results empty until the reader clears filters', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const body = await catalogModule([publisher], `
    if (!sessionStorage.getItem('retire-tag')) return view
    return {
      source: { ...view.source, name: '灯塔新刊', signedPath: '/ipfs/${fixtureCid('retired')}', tags: {}, filters: [] },
      albums: view.albums.map(item => ({ ...item, customTagKeys: [] })),
    }
  `)
  await applyDaylight(page, body)
  await Promise.all([page.waitForEvent('domcontentloaded'), page.evaluate(() => {
    sessionStorage.setItem('retire-tag', 'yes')
    location.reload()
  })])
  await expect(page.getByRole('heading', { name: '灯塔新刊' })).toBeVisible()
  await expect(page.locator('.search-view')).toHaveAttribute('aria-busy', 'false')
  await expect(albums(page)).toHaveCount(0)
  await button(page, '清除筛选').click()
  await expect(albums(page)).toHaveText(manga)
})

test('Back keeps the 129th exclusion of an applied source filter', async ({ page }) => {
  const names = [...Array.from({ length: 128 }, (_, i) => 'Tag' + i), 'Night']
  const tags = Object.fromEntries(names.map(name => ['/g/' + name, { l10nName: { 1: name } }]))
  const code = ['#t/manga', ...names.map(name => '-#art/' + name)].join(',')
  await applyDaylight(page, await catalogModule([{ ...publisher, tags, filters: [{ ...publisher.filters[0], code }] }]))
  await albums(page).click()
  await expect(page.locator('.album-info h2')).toHaveText('山间清晨')
  await page.goBack()
  await expect(page).toHaveURL(sourcePath)
  await expect(albums(page)).toHaveText(['山间清晨'])
  await button(page, '进阶搜索').click()
  const panel = page.getByRole('dialog')
  const removals = panel.getByRole('button', { name: /^移除 / })
  await expect(removals).toHaveCount(24)
  await expect(panel.getByText('已选 · 130')).toBeVisible()
  const next = button(page, '已选标签 · 下一页')
  for (let i = 0; i < 5; i++) await next.click()
  await expect(removals).toHaveCount(10)
  await expect(removals.last()).toContainText('Night')
  // One final removal on this page should return to the preceding slice.
  for (let i = 0; i < 10; i++) await removals.first().click()
  await expect(removals).toHaveCount(24)
  await expect(next).toBeDisabled()
  await expect(panel.getByRole('combobox', { name: '标签', exact: true })).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(albums(page)).toHaveText(['山间清晨'])
})

test('Back to an untouched category restores its initial query before a later search', async ({ page }) => {
  const body = await catalogModule([{ ...publisher, albums: [...publisher.albums, { name: '海滨图集', systemTagIds: [0] }] }])
  await serveCatalog(page, body, 'cn')
  await page.goto('/categories/manga')
  await expect(albums(page)).toHaveText(manga)
  for (const name of ['相册', '漫画']) {
    await page.getByRole('button', { name: /分类$/ }).click()
    await page.getByRole('link', { name, exact: true }).click()
    await expect(albums(page)).toHaveText(name === '相册' ? ['海滨图集'] : manga)
  }
  const search = page.getByRole('searchbox')
  await search.fill('清晨')
  await expect(albums(page)).toHaveText(['山间清晨'])
  await page.goBack()
  await expect(albums(page)).toHaveText(['海滨图集'])
  await page.goBack()
  await expect(page).toHaveURL('/categories/manga')
  await expect(search).toHaveValue('')
  await expect(albums(page)).toHaveText(manga)
})

test('a second publisher completing its manifest preserves keyboard focus on the first offer', async ({ page }) => {
  const other = {
    name: '山谷', albums: [{ name: '林海', systemTagIds: [2] }],
    filters: [{ identity: 'day', name: '远山', code: '#t/manga,@scene(2-0)' }],
  }
  const body = await catalogModule([publisher, other], `
    if (label !== '山谷') return view
    progress({ ...view, partial: true })
    await new Promise(resolve => addEventListener('finish-manifest', resolve, { once: true }))
    return { ...view, source: { ...view.source, signedPath: '/ipfs/${fixtureCid('new valley')}' } }
  `)
  await serveCatalog(page, body, 'cn')
  await page.goto('/categories/manga')
  await expect(albums(page)).toHaveText([...manga, '林海'])
  await button(page, '编辑过滤项').click()
  const panel = page.getByRole('dialog')
  const choice = panel.getByRole('checkbox', { name: '白昼 灯塔' })
  await choice.focus()
  await expect(choice).toBeFocused()
  await page.evaluate(() => dispatchEvent(new Event('finish-manifest')))
  await expect(panel.getByRole('checkbox', { name: '远山 山谷' })).toBeVisible()
  await expect(choice).toBeFocused()
  await page.keyboard.press('Space')
  await expect(choice).toBeChecked()
})
