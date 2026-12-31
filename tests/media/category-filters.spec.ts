import { expect, test, type Locator, type Page } from '@playwright/test'
import { catalogModule, serveCatalog } from './catalog-fixture'
import { holdAccount, purchases } from './reader-actions'
import { waitForFixtureOwner } from './personal-fixture'

const harbor = {
  name: '海港',
  albums: [
    { name: '雨港长卷', systemTagIds: [2], sceneNum: 9 },
    { name: '雨港短笺', systemTagIds: [2], sceneNum: 2 },
    { name: '雪山日记', systemTagIds: [2], sceneNum: 12 },
    { name: '雨港图集', systemTagIds: [0], sceneNum: 9 },
    { name: '雪峰摄影', systemTagIds: [0], sceneNum: 2 },
    { name: '高原速记', systemTagIds: [0], sceneNum: 2 },
  ],
}
const manga = ['雨港长卷', '雨港短笺', '雪山日记']
const albums = (page: Page) => page.locator('.album-grid').getByRole('link')
const button = (owner: Page | Locator, name: string) => owner.getByRole('button', { name, exact: true })
const checkbox = (panel: Locator, name: string) => panel.getByRole('checkbox', { name, exact: true })

// Use the document's Reload action. A new navigation via about:blank would
// create a different history entry and would not test restoring this entry.
async function reload(page: Page) {
  await Promise.all([page.waitForEvent('domcontentloaded'), page.evaluate(() => location.reload())])
}

async function openManga(page: Page) {
  await serveCatalog(page, await catalogModule([harbor]), 'cn')
  await page.goto('/categories/manga')
  await expect(albums(page)).toHaveText(manga)
}

async function createRange(panel: Locator, title: string, field: '最少场景数' | '最多场景数', count: number) {
  await button(panel, '添加过滤项').click()
  await panel.getByRole('textbox', { name: '名称', exact: true }).fill(title)
  await panel.getByRole('spinbutton', { name: field }).fill(String(count))
  await button(panel, '创建').click()
  await expect(checkbox(panel, title)).toBeChecked()
}

async function enableLong(page: Page) {
  await button(page, '编辑过滤项').click()
  const panel = page.getByRole('dialog')
  await createRange(panel, '长篇', '最少场景数', 8)
  await button(panel, '完成').click()
  await button(page, '长篇').click()
  await expect(button(page, '长篇')).toHaveAttribute('aria-pressed', 'true')
}

test.afterEach(async ({ page }) => {
  expect(await purchases(page)).toBe(0)
})

test.describe('phone category filters', () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } })

  test('lookup respects the locked category, composition and editor discard boundary', async ({ page }) => {
    const customTagKeys = Array.from({ length: 13 }, (_, i) => '/g/码头:' + i)
    const tags = Object.fromEntries(customTagKeys.slice(0, 2).map(key => [key, { l10nName: { 1: '同名' } }]))
    const body = await catalogModule([{ name: '海港', tags, albums: [{ name: '灯塔', systemTagIds: [2], customTagKeys }] }])
    await serveCatalog(page, body, 'cn')
    await page.goto('/categories/manga')
    await expect(albums(page)).toHaveText(['灯塔'])
    await button(page, '编辑过滤项').tap()
    const panel = page.getByRole('dialog')
    const create = button(panel, '添加过滤项')
    await create.tap()
    await expect(panel.getByText('固定分类 · 漫画')).toBeVisible()
    const lookup = panel.getByRole('searchbox', { name: '查找标签' })
    const field = panel.getByRole('combobox', { name: '标签', exact: true })
    await expect(field.locator('option[value="system:2"]')).toHaveCount(0)
    await expect(field.getByRole('option', { name: /同名.*码头:[01]/ })).toHaveCount(2)
    await lookup.tap()
    await lookup.evaluate((input: HTMLInputElement) => {
      input.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }))
      input.value = 'ma'
      input.dispatchEvent(new InputEvent('input', { bubbles: true, isComposing: true }))
    })
    await expect(field.locator('option')).toHaveCount(14)
    await lookup.dispatchEvent('keydown', { key: 'Escape', isComposing: true })
    await lookup.dispatchEvent('keydown', { key: 'Enter', keyCode: 229 })
    await expect(lookup).toHaveValue('ma')
    await lookup.evaluate((input: HTMLInputElement) => {
      input.value = '码头:12'
      input.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true }))
    })
    await expect(field.locator('option')).toHaveCount(2)
    await lookup.dispatchEvent('keydown', { key: 'Escape', keyCode: 229 })
    await expect(lookup).toHaveValue('码头:12')
    await lookup.press('Enter')
    await expect(button(panel, '添加标签')).toBeDisabled()
    await page.keyboard.down('Escape')
    await page.keyboard.down('Escape')
    await page.keyboard.up('Escape')
    await expect(lookup).toHaveValue('')
    await lookup.press('Escape')
    await expect(create).toBeVisible()
    await create.tap()
    await panel.getByRole('textbox', { name: '名称' }).fill('海景')
    await lookup.fill('码头')
    await lookup.press('Escape')
    await expect(lookup).toBeFocused()
    await lookup.press('Escape')
    await expect(button(panel, '丢弃修改')).toBeVisible()
  })

  test('deleting the search in a linked relevance section keeps the selected preset and input focus', async ({ page }) => {
    await serveCatalog(page, await catalogModule([harbor]), 'cn')
    await page.goto('/categories/manga?section=relevance&q=雨港')
    const search = page.getByRole('searchbox')
    await expect(search).toHaveValue('雨港')
    await enableLong(page)
    await expect(page).toHaveURL('/categories/manga?section=relevance')
    await expect(albums(page)).toHaveText(['雨港长卷'])
    await search.clear()
    await expect(search).toBeFocused()
    await expect(page).toHaveURL('/categories/manga')
    await expect(albums(page)).toHaveText(['雨港长卷', '雪山日记'])
    await reload(page)
    await expect(button(page, '长篇')).toHaveAttribute('aria-pressed', 'true')
    await expect(albums(page)).toHaveText(['雨港长卷', '雪山日记'])
  })

  test('a relevance link without a saved search opens the category', async ({ page }) => {
    await serveCatalog(page, await catalogModule([harbor]), 'cn')
    await page.goto('/categories/manga?section=relevance')
    await expect(albums(page)).toHaveText(manga)
    await expect(page).toHaveURL('/categories/manga')
  })

  test('a filter with no matches can be cleared without deleting it or leaving the category', async ({ page }) => {
    await openManga(page)
    await button(page, '编辑过滤项').tap()
    const panel = page.getByRole('dialog')
    await createRange(panel, '超长篇', '最少场景数', 99)
    await button(panel, '完成').tap()
    const preset = button(page, '超长篇')
    await preset.tap()
    await expect(page.getByText('没有匹配的相册')).toBeVisible()
    await expect(page.getByText('暂无相册')).toHaveCount(0)
    await reload(page)
    await expect(preset).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByText('没有匹配的相册')).toBeVisible()
    await button(page, '清除筛选').tap()
    await expect(button(page, '全部')).toHaveAttribute('aria-pressed', 'true')
    await expect(preset).toHaveAttribute('aria-pressed', 'false')
    await expect(albums(page)).toHaveText(manga)
    await reload(page)
    await expect(albums(page)).toHaveText(manga)
    await expect(preset).toBeVisible()
  })

  test('a saved range intersects the category and current text, including after Back', async ({ page }) => {
    await openManga(page)
    const search = page.getByRole('searchbox')
    await search.fill('雨港')
    await search.press('Enter')
    await expect(albums(page)).toHaveText(['雨港长卷', '雨港短笺'])
    await button(page, '编辑过滤项').tap()
    const panel = page.getByRole('dialog')
    await button(panel, '添加过滤项').tap()
    await expect(panel.getByText('固定分类 · 漫画')).toBeVisible()
    await panel.getByRole('textbox', { name: '名称', exact: true }).fill('长篇')
    await expect(button(panel, '创建')).toBeDisabled()
    await panel.getByRole('spinbutton', { name: '最少场景数' }).fill('8')
    await button(panel, '创建').tap()
    await expect(checkbox(panel, '长篇')).toBeChecked()
    await button(panel, '完成').tap()
    await expect(button(page, '长篇')).toBeInViewport()
    await button(page, '长篇').tap()
    await expect(albums(page)).toHaveText(['雨港长卷'])
    await albums(page).tap()
    await expect(page.getByRole('heading', { name: '雨港长卷' })).toBeVisible()
    await page.goBack()
    await expect(page).toHaveURL('/categories/manga')
    await expect(button(page, '长篇')).toHaveAttribute('aria-pressed', 'true')
    await expect(search).toHaveValue('雨港')
    await expect(albums(page)).toHaveText(['雨港长卷'])
    await search.clear()
    await expect(albums(page)).toHaveText(['雨港长卷', '雪山日记'])
    await button(page, '全部').tap()
    await expect(albums(page)).toHaveText(manga)
  })
})

test.describe('desktop category filters', () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  test('clearing an empty relevance section restores the category and keeps Back on the original search', async ({ page }) => {
    const matches = Array.from({ length: 9 }, (_, i) => '雨港 ' + i)
    const titles = [...matches, '雪山日记']
    const rows = titles.map(name => ({ name, systemTagIds: [2] }))
    await serveCatalog(page, await catalogModule([{ ...harbor, albums: [...rows, { name: '雨港图集', systemTagIds: [0] }] }]), 'cn')
    await page.goto('/categories/manga')
    const search = page.getByRole('searchbox')
    await search.fill('雨港')
    await search.press('Enter')
    const seeAll = page.locator('[data-place=all-relevance]')
    await seeAll.press('Enter')
    await expect(page).toHaveURL('/categories/manga?section=relevance')
    await expect(albums(page)).toHaveText(matches)
    await enableLong(page)
    await expect(page.getByText('没有匹配的相册')).toBeVisible()
    await button(page, '清除筛选').press('Enter')
    await expect(button(page, '全部')).toBeFocused()
    await expect(button(page, '全部')).toHaveAttribute('aria-pressed', 'true')
    await expect(search).toHaveValue('')
    await expect(albums(page)).toHaveText(titles)
    await expect(page).toHaveURL('/categories/manga')
    await page.goBack()
    await expect(search).toHaveValue('雨港')
    await expect(seeAll).toBeFocused()
    await expect(albums(page)).toHaveText(matches)
    await page.goForward()
    await expect(albums(page)).toHaveText(titles)
    await reload(page)
    await expect(search).toHaveValue('')
    await expect(albums(page)).toHaveText(titles)
  })

  test('toolbar reset keeps the preset, but clearing an empty intersection removes both layers', async ({ page }) => {
    await openManga(page)
    await enableLong(page)
    const search = page.getByRole('searchbox')
    const panel = page.getByRole('dialog')
    const limit = async (max: number) => {
      await button(page, '进阶搜索').click()
      await panel.getByRole('spinbutton', { name: '最多场景数' }).fill(String(max))
      await button(panel, '应用').click()
    }
    await limit(10)
    await expect(albums(page)).toHaveText(['雨港长卷'])
    await button(page, '清除筛选').click()
    await expect(button(page, '长篇')).toHaveAttribute('aria-pressed', 'true')
    await expect(albums(page)).toHaveText(['雨港长卷', '雪山日记'])

    await search.fill('雨港')
    await limit(3)
    await expect(page.getByText('没有匹配的相册')).toBeVisible()
    const all = button(page, '全部')
    await all.click()
    await expect(search).toHaveValue('雨港')
    await expect(albums(page)).toHaveText(['雨港短笺'])
    await button(page, '长篇').click()
    await expect(page.getByText('没有匹配的相册')).toBeVisible()
    await button(page, '清除筛选').press('Enter')
    await expect(all).toBeFocused()
    await expect(all).toHaveAttribute('aria-pressed', 'true')
    await expect(search).toHaveValue('')
    await expect(albums(page)).toHaveText(manga)
    await reload(page)
    await expect(albums(page)).toHaveText(manga)
  })

  test('retiring the current owner discards an uncommitted advanced filter without claiming it', async ({ page }) => {
    await openManga(page)
    await waitForFixtureOwner(page)
    const advanced = button(page, '进阶搜索')
    const panel = page.getByRole('dialog')
    const minimum = panel.getByRole('spinbutton', { name: '最少场景数' })
    await advanced.click()
    await minimum.fill('8')
    await expect(minimum).toHaveValue('8')

    // Identity revalidation retires the personal scope even if the same
    // account is ultimately confirmed and the browser visit stays mounted.
    const release = await holdAccount(page)
    try {
      const revision = await page.evaluate(async () => {
        const { accountRevision, accountSession } = await import('/src/account/browser.ts' as string) as typeof import('../../src/account/browser')
        const before = accountRevision.value
        void accountSession.storageChanged()
        return before
      })
      await expect(panel).toHaveCount(0, { timeout: 2000 })
      expect(await page.evaluate(async before => {
        const { accountRevision } = await import('/src/account/browser.ts' as string) as typeof import('../../src/account/browser')
        const { personalScope } = await import('/src/account/personalScope.ts' as string) as typeof import('../../src/account/personalScope')
        return !personalScope.value && accountRevision.value === before
      }, revision)).toBe(true)
    } finally { await release() }
    await waitForFixtureOwner(page)
    await advanced.click()
    await expect(minimum).toHaveValue('')
    await minimum.fill('9')

    await page.evaluate(async () => {
      const { accountSession } = await import('/src/account/browser.ts' as string) as typeof import('../../src/account/browser')
      await accountSession.signIn('z'.repeat(32))
    })
    await waitForFixtureOwner(page, 'test-second-user')
    await expect(panel).toHaveCount(0)
    await advanced.click()
    await expect(minimum).toHaveValue('')
    await minimum.fill('8')
    await button(panel, '应用').click()
    await expect(panel).toHaveCount(0)
    await expect(albums(page)).toHaveText(['雨港长卷', '雪山日记'])
  })

  test('a sorted empty preset offers just one clear action', async ({ page }) => {
    const dated = harbor.albums.map((item, index) => ({ ...item, publishedTimestamp: 100 + index }))
    await serveCatalog(page, await catalogModule([{ ...harbor, albums: dated }]), 'cn')
    await page.goto('/categories/manga')
    await expect(albums(page)).toHaveText(manga)
    await page.getByRole('combobox', { name: '排序' }).selectOption('published')
    await button(page, '编辑过滤项').click()
    const panel = page.getByRole('dialog')
    await createRange(panel, '超长篇', '最少场景数', 99)
    await button(panel, '完成').click()
    await button(page, '超长篇').click()
    await expect(page.getByText('没有匹配的相册')).toBeVisible()
    const clear = button(page, '清除筛选')
    await expect(clear).toHaveCount(1)
    await clear.click()
    await expect(button(page, '全部')).toHaveAttribute('aria-pressed', 'true')
    await expect(albums(page)).toHaveText(manga)
  })

  test('Cancel preserves created definitions but discards enablement and ordering', async ({ page }) => {
    await openManga(page)
    const edit = button(page, '编辑过滤项')
    const panel = page.getByRole('dialog')
    const chips = page.getByRole('button', { name: /^(全部|长篇|短篇)$/ })
    await expect(edit).toBeEnabled()
    await edit.press('Enter')
    await createRange(panel, '长篇', '最少场景数', 8)
    await createRange(panel, '短篇', '最多场景数', 3)
    await button(panel, '取消').click()
    await expect(edit).toBeFocused()
    await reload(page)
    await expect(chips).toHaveText(['全部'])
    await edit.click()
    for (const name of ['长篇', '短篇']) {
      await expect(checkbox(panel, name)).not.toBeChecked()
      await checkbox(panel, name).check()
    }
    await button(panel, '上移 · 短篇').press('Enter')
    await button(panel, '完成').click()
    await expect(chips).toHaveText(['全部', '短篇', '长篇'])
    await edit.click()
    await button(panel, '上移 · 长篇').click()
    await checkbox(panel, '短篇').uncheck()
    await button(panel, '取消').click()
    await expect(chips).toHaveText(['全部', '短篇', '长篇'])
    await button(page, '短篇').click()
    await expect(albums(page)).toHaveText(['雨港短笺'])
  })

  test('each category remembers its own text and selection without narrowing global search', async ({ page }) => {
    await openManga(page)
    const search = page.getByRole('searchbox')
    const category = async (name: string) => {
      await page.getByRole('button', { name: /分类$/ }).click()
      await page.getByRole('link', { name, exact: true }).click()
    }
    await enableLong(page)
    await search.fill('雨港')
    await expect(albums(page)).toHaveText(['雨港长卷'])
    await category('相册')
    await expect(albums(page)).toHaveText(['雨港图集', '雪峰摄影', '高原速记'])
    await expect(search).toHaveValue('')
    await button(page, '编辑过滤项').click()
    const panel = page.getByRole('dialog')
    await expect(button(panel, '添加过滤项')).toBeVisible()
    await expect(checkbox(panel, '长篇')).toHaveCount(0)
    await createRange(panel, '短篇', '最多场景数', 3)
    await button(panel, '完成').click()
    await button(page, '短篇').click()
    await search.fill('雪峰')
    await expect(albums(page)).toHaveText(['雪峰摄影'])
    await page.getByRole('link', { name: '全局搜索' }).click()
    await expect(page).toHaveURL('/search')
    await expect(search).toHaveValue('')
    await expect(albums(page)).toHaveCount(6)
    await expect(button(page, '编辑过滤项')).toHaveCount(0)
    await search.fill('雨港')
    await expect(albums(page)).toHaveText(['雨港长卷', '雨港短笺', '雨港图集'])
    await category('漫画')
    await expect(button(page, '长篇')).toHaveAttribute('aria-pressed', 'true')
    await expect(search).toHaveValue('雨港')
    await expect(albums(page)).toHaveText(['雨港长卷'])
    await category('相册')
    await expect(button(page, '短篇')).toHaveAttribute('aria-pressed', 'true')
    await expect(search).toHaveValue('雪峰')
    await expect(albums(page)).toHaveText(['雪峰摄影'])
  })

  test('another tab can rename a selected filter but deletion requires an explicit return to All', async ({ page, context }) => {
    await openManga(page)
    await enableLong(page)
    await expect(albums(page)).toHaveText(['雨港长卷', '雪山日记'])
    const other = await context.newPage()
    await openManga(other)
    await button(other, '编辑过滤项').click()
    const panel = other.getByRole('dialog')
    await button(panel, '编辑 · 长篇').click()
    await panel.getByRole('textbox', { name: '名称', exact: true }).fill('长卷')
    await button(panel, '保存').click()
    // This tab still holds its original selection. Replacing the ID on rename would orphan it.
    await expect(button(page, '长卷')).toHaveAttribute('aria-pressed', 'true')
    await expect(albums(page)).toHaveText(['雨港长卷', '雪山日记'])
    await button(panel, '编辑 · 长卷').click()
    await button(panel, '删除').click()
    await expect(panel.getByText('分类 · 漫画', { exact: true })).toBeVisible()
    await button(panel, '取消').click()
    await expect(panel.getByRole('textbox', { name: '名称', exact: true })).toHaveValue('长卷')
    await button(panel, '删除').click()
    await button(panel, '删除').click()
    await expect(button(page, '长卷')).toHaveCount(0)
    await expect(albums(page)).toHaveCount(0)
    await expect(button(page, '全部')).toHaveAttribute('aria-pressed', 'false')
    await button(page, '全部').click()
    await expect(albums(page)).toHaveText(manga)
  })

  test('only Done copies a publisher filter and a missing exclusion never widens its results', async ({ page }) => {
    const publisher = {
      name: '灯塔',
      tags: { '/g/Night': { l10nName: { 1: '夜色' } } },
      filters: [
        { identity: 'day', name: '白昼', code: '#t/manga, -#art/Night, 雨港' },
        { identity: 'photos', name: '摄影集', code: '#t/album, @scene(2-9)' },
      ],
      albums: [
        { name: '雨港暮色', systemTagIds: [2], customTagKeys: ['/g/Night'] },
        { name: '雨港清晨', systemTagIds: [2] },
      ],
    }
    await serveCatalog(page, await catalogModule([harbor, publisher]), 'cn')
    await page.goto('/categories/manga')
    await expect(albums(page)).toHaveText([...manga, '雨港暮色', '雨港清晨'])
    const panel = page.getByRole('dialog')
    const offered = panel.getByRole('checkbox', { name: /白昼/ })
    await button(page, '编辑过滤项').click()
    await offered.check()
    await expect(panel.getByRole('checkbox', { name: /摄影集/ })).toHaveCount(0)
    await button(panel, '取消').click()
    await button(page, '编辑过滤项').click()
    await expect(offered).not.toBeChecked()
    await expect(button(panel, '编辑 · 白昼')).toHaveCount(0)
    await offered.check()
    await button(panel, '完成').click()
    await button(page, '白昼').click()
    await expect(albums(page)).toHaveText(['雨港长卷', '雨港短笺', '雨港清晨'])

    // Retiring an advertised filter must not retire the reader's own copy.
    const retired = await catalogModule([harbor, { ...publisher, filters: [] }])
    await serveCatalog(page, retired, 'cn')
    await reload(page)
    await expect(button(page, '白昼')).toHaveAttribute('aria-pressed', 'true')
    await expect(albums(page)).toHaveText(['雨港长卷', '雨港短笺', '雨港清晨'])
    await button(page, '编辑过滤项').click()
    await expect(button(panel, '编辑 · 白昼')).toBeVisible()
    await button(panel, '取消').click()

    // Removing the second source leaves the first one's identity and albums unchanged.
    await serveCatalog(page, await catalogModule([harbor]), 'cn')
    await reload(page)
    await expect(page.locator('.search-view')).toHaveAttribute('aria-busy', 'false')
    await expect(button(page, '全部')).toHaveAttribute('aria-pressed', 'false')
    await expect(albums(page)).toHaveCount(0)
    await button(page, '全部').click()
    await expect(albums(page)).toHaveText(manga)
    await serveCatalog(page, retired, 'cn')
    await reload(page)
    await expect(albums(page)).toHaveText([...manga, '雨港暮色', '雨港清晨'])
    await button(page, '白昼').click()
    await expect(albums(page)).toHaveText(['雨港长卷', '雨港短笺', '雨港清晨'])
  })
})
