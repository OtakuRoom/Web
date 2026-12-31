import { expect, test, type Locator, type Page } from '@playwright/test'
import { prepareCatalog } from './app-catalog'
import { catalogModule, serveCatalog } from './catalog-fixture'
import { purchases } from './reader-actions'
import { fixtureAccountKey } from './personal-fixture'

const button = (owner: Page | Locator, name: string) => owner.getByRole('button', { name, exact: true })
const title = (panel: Locator) => panel.getByRole('textbox', { name: '名称', exact: true })
const minimum = (panel: Locator) => panel.getByRole('spinbutton', { name: '最少场景数' })
const albums = (page: Page) => page.locator('.album-grid').getByRole('link')
const normalKey = fixtureAccountKey('otakuroom-presets-v1:normal')
const saved = (page: Page) => page.evaluate(key => localStorage.getItem(key), normalKey)

async function openManga(page: Page) {
  const body = await catalogModule([{
    name: '山居',
    albums: [
      { name: '窗前', systemTagIds: [2], sceneNum: 2 },
      { name: '林间', systemTagIds: [2], sceneNum: 6 },
      { name: '谷底', systemTagIds: [2], sceneNum: 12 },
    ],
  }])
  await serveCatalog(page, body, 'cn')
  await page.goto('/categories/manga')
  await expect(albums(page)).toHaveText(['窗前', '林间', '谷底'])
}

async function openPanel(page: Page) {
  await button(page, '编辑过滤项').click()
  const panel = page.getByRole('dialog')
  await expect(button(panel, '添加过滤项')).toBeVisible()
  return panel
}

async function fillDraft(panel: Locator, name: string, count: number) {
  await title(panel).fill(name)
  await minimum(panel).fill(String(count))
}

async function createAndEnable(panel: Locator, name: string, count: number) {
  await button(panel, '添加过滤项').click()
  await fillDraft(panel, name, count)
  await button(panel, '创建').click()
  await expect(panel.getByRole('checkbox', { name, exact: true })).toBeChecked()
  await button(panel, '完成').click()
  await expect(panel).toHaveCount(0)
}

test.use({ viewport: { width: 1440, height: 900 } })

test.afterEach(async ({ page }) => {
  expect(await purchases(page)).toBe(0)
})

test('an unreadable personal filter list reports the error and can recover without editing', async ({ page }) => {
  await openManga(page)
  const problem = page.locator('.preset-bar + [role="alert"]')
  await expect(problem).toHaveCount(0)
  await expect(button(page, '全部')).toHaveAttribute('aria-pressed', 'true')
  expect(await saved(page)).toBeNull()

  await createAndEnable(await openPanel(page), '选集', 6)
  await button(page, '选集').click()
  await expect(albums(page)).toHaveText(['林间', '谷底'])
  const before = await saved(page)
  expect(before).toContain('选集')

  await page.evaluate(key => {
    const original = Storage.prototype.getItem
    let mode = 'blocked'
    Storage.prototype.getItem = function (name) {
      if (this === localStorage && name === key) {
        if (mode === 'blocked') throw new DOMException('Blocked', 'SecurityError')
        if (mode === 'invalid') return '{'
      }
      return original.call(this, name)
    }
    window.addEventListener('invalid-filter-read', () => { mode = 'invalid' }, { once: true })
    window.addEventListener('restore-filter-read', () => { Storage.prototype.getItem = original }, { once: true })
    window.dispatchEvent(new StorageEvent('storage', { key, storageArea: localStorage }))
  }, normalKey)

  await expect(problem).toContainText('无法在此浏览器中读写过滤项')
  await expect(button(page, '选集')).toHaveCount(0)
  await expect(button(page, '全部')).toHaveAttribute('aria-pressed', 'false')
  await expect(albums(page)).toHaveCount(0)

  const retry = button(problem, '重试')
  await retry.focus()
  await retry.press('Enter')
  await expect(problem).toContainText('无法在此浏览器中读写过滤项')
  await expect(retry).toBeFocused()
  await page.evaluate(() => window.dispatchEvent(new Event('invalid-filter-read')))
  await retry.click()
  await expect(problem).toContainText('无法确认过滤条件，已保留原设置')
  await expect(albums(page)).toHaveCount(0)
  await expect(page.getByRole('dialog')).toHaveCount(0)

  await page.evaluate(() => window.dispatchEvent(new Event('restore-filter-read')))
  await retry.press('Enter')
  await expect(problem).toHaveCount(0)
  await expect(button(page, '选集')).toBeFocused()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(button(page, '选集')).toHaveAttribute('aria-pressed', 'true')
  await expect(albums(page)).toHaveText(['林间', '谷底'])
  expect(await saved(page)).toBe(before)

  await button(page, '全部').click()
  await expect(albums(page)).toHaveText(['窗前', '林间', '谷底'])
})

test('a stale editor keeps both draft fields and cannot overwrite a newer save in another tab', async ({ page, context }) => {
  await openManga(page)
  await createAndEnable(await openPanel(page), '选集', 6)
  const draft = await openPanel(page)
  await button(draft, '编辑 · 选集').click()
  await fillDraft(draft, '我的草稿', 2)

  const other = await context.newPage()
  await openManga(other)
  const newer = await openPanel(other)
  await button(newer, '编辑 · 选集').click()
  await fillDraft(newer, '新选集', 12)
  await button(newer, '保存').click()
  await expect(button(newer, '编辑 · 新选集')).toBeVisible()
  const committed = await saved(other)
  expect(committed).toContain('新选集')

  await page.bringToFront()
  await button(draft, '保存').click()
  await expect(draft.getByRole('alert')).toContainText('其他页面更改')
  await expect(title(draft)).toHaveValue('我的草稿')
  await expect(minimum(draft)).toHaveValue('2')
  expect(await saved(page)).toBe(committed)
  await button(draft, '取消').click()
  await button(draft, '丢弃修改').click()
  await expect(button(draft, '添加过滤项')).toBeVisible()
  await button(draft, '取消').click()
  await openPanel(page)
  await button(draft, '编辑 · 新选集').click()
  await expect(title(draft)).toHaveValue('新选集')
  await expect(minimum(draft)).toHaveValue('12')
  await button(draft, '取消').click()
  await button(draft, '取消').click()
  await button(page, '新选集').click()
  await expect(albums(page)).toHaveText(['谷底'])
})

test('category controls survive subscription changes without broadening a missing source', async ({ page }) => {
  const { names, titles, outside } = await prepareCatalog(page)
  // Only subscriptions make these two publishers part of the signed catalog.
  const [selected, added] = names.slice(4, 6)
  await page.goto('/tests/media/fixtures/red.png')
  await page.evaluate(({ key, name }) => localStorage.setItem(key, JSON.stringify([name])),
    { key: fixtureAccountKey('otakuroom-custom-sources-v1'), name: selected })
  await page.goto('/categories/manga')
  await expect(page.locator('.search-view')).toHaveAttribute('aria-busy', 'false')
  await createAndEnable(await openPanel(page), '选集', 2)
  const preset = button(page, '选集')
  await preset.click()
  const search = page.getByRole('searchbox')
  await search.fill('夏')
  await button(page, '进阶搜索').click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('checkbox', { name: titles[4] }).check()
  await button(dialog, '应用').click()
  await expect(albums(page)).toHaveText(['夏至小屋'])

  const subscriptions = page.getByRole('link', { name: '订阅', exact: true })
  async function reopen() {
    await button(page, '分类').click()
    await page.getByRole('link', { name: '漫画', exact: true }).click()
    await expect(search).toHaveValue('夏')
    await expect(preset).toHaveAttribute('aria-pressed', 'true')
  }

  await subscriptions.click()
  await button(page, '添加来源').click()
  await dialog.getByRole('textbox', { name: '来源链接或 IPNS 地址' }).fill(added)
  await button(dialog, '添加').click()
  await expect(page.locator('.source-grid a')).toHaveText([titles[0], titles[4], titles[5]])
  await reopen()
  await expect(albums(page)).toHaveText(['夏至小屋'])

  await subscriptions.click()
  await button(page, '管理订阅').click()
  await button(dialog, '取消订阅 · ' + titles[4]).click()
  const confirm = page.getByRole('dialog', { name: '取消订阅？' })
  await button(confirm, '取消订阅').click()
  await expect(confirm).toHaveCount(0)
  await expect(page.locator('.source-grid a')).toHaveText([titles[0], titles[5]])
  await button(page.getByRole('dialog', { name: '管理订阅' }), '完成').click()
  await expect(dialog).toHaveCount(0)
  await reopen()
  await expect(page.getByText('部分筛选条件已不可用。请修改或清除筛选。')).toBeVisible()
  await expect(albums(page)).toHaveCount(0)
  await button(page, '进阶搜索').click()
  await expect(dialog).toContainText('暂不可用')
  await expect(dialog).not.toContainText(titles[4])
  await expect(dialog).not.toContainText(selected)
  await page.keyboard.press('Escape')
  await button(page, '清除筛选').click()
  await expect(preset).toHaveAttribute('aria-pressed', 'true')
  await expect(albums(page).first()).toBeVisible()
  expect(outside).toEqual([])
  expect(await page.pageErrors()).toEqual([])
})

test('one origin keeps normal and dedicated libraries separate by source set, independent of order', async ({ page }) => {
  const { names, titles, outside } = await prepareCatalog(page)
  let sources: string[] | undefined
  await page.route('**/config.json', route => route.fulfill({ json: sources ? { sources } : {} }))
  const normal = '普通选集', single = '单站选集', multi = '双站选集'
  const chips = page.getByRole('group', { name: '过滤项', exact: true }).getByRole('button')
  const explore = page.getByRole('link', { name: '探索' })

  async function visit(indices: number[] | undefined, previous?: string) {
    sources = indices?.map(i => names[i])
    await page.goto('/categories/all')
    await expect(page.locator('.search-view')).toHaveAttribute('aria-busy', 'false')
    await expect(explore).toHaveCount(indices ? 0 : 1)
    await expect(chips).toHaveText(previous ? ['全部', previous] : ['全部'])
    if (!previous) await expect(button(page, '全部')).toHaveAttribute('aria-pressed', 'true')
    const panel = await openPanel(page)
    // Every publisher advertises the same title. Only subscriptions (or the configured set) qualify.
    await expect(panel.getByRole('checkbox', { name: /长篇精选/ })).toHaveCount(indices?.length ?? 6)
    if (indices) await expect(panel).not.toContainText(titles[3])
    for (const name of [normal, single, multi]) {
      await expect(panel.getByRole('checkbox', { name, exact: true })).toHaveCount(name === previous ? 1 : 0)
    }
    return panel
  }

  await createAndEnable(await visit(undefined), normal, 80)
  await button(page, normal).click()
  await expect(button(page, normal)).toHaveAttribute('aria-pressed', 'true')
  const ordinary = await saved(page)
  expect(ordinary).toContain(normal)

  for (const indices of [[0], [1, 0]]) {
    const panel = await visit(indices)
    await createAndEnable(panel, indices.length === 1 ? single : multi, 70)
  }

  await visit([0, 1], multi)
  await visit([1, 2])
  await visit([0], single)
  await visit(undefined, normal)
  expect(await saved(page)).toBe(ordinary)
  expect(outside).toEqual([])
})

test('dedicated deployments redirect exploration and reject foreign source links', async ({ page }) => {
  const { names, titles, outside } = await prepareCatalog(page)
  let sources: string[] | undefined
  await page.route('**/config.json', route => route.fulfill({ json: sources ? { sources } : {} }))
  const explore = page.getByRole('link', { name: '探索' })
  const tools = page.getByRole('button', { name: /^(添加来源|管理订阅)$/ })

  await page.goto('/')
  await expect(tools).toHaveCount(2)
  for (const indices of [[0], [1, 0]]) {
    sources = indices.map(i => names[i])
    await page.goto('/explore')
    await expect(page).toHaveURL('/')
    if (indices.length === 1) await expect(page.locator('.source-heading h2')).toHaveText(titles[0])
    else await expect(page.locator('.source-grid a')).toHaveText(indices.map(i => titles[i]))
    await expect(tools).toHaveCount(0)
    await expect(explore).toHaveCount(0)
    await page.goto('/source/view/' + names[3])
    await expect(page.getByRole('alert')).toContainText('此链接的来源不在本站范围内')
    await expect(page.getByRole('button', { name: /添加来源/ })).toHaveCount(0)
  }
  expect(outside).toEqual([])
})

test('personal filter ordering keeps its boundaries and retries an unsaved order explicitly', async ({ page }) => {
  await openManga(page)
  await createAndEnable(await openPanel(page), '短篇', 2)
  await createAndEnable(await openPanel(page), '长篇', 8)
  const chips = page.getByRole('group', { name: '过滤项', exact: true }).getByRole('button')
  await expect(chips).toHaveText(['全部', '短篇', '长篇'])
  const panel = await openPanel(page)
  const rows = panel.getByRole('listitem')
  const first = button(panel, '上移 · 短篇')
  const last = button(panel, '下移 · 长篇')
  const done = button(panel, '完成')
  await expect(rows).toHaveText(['短篇', '长篇'])
  await expect(first).toHaveAttribute('aria-disabled', 'true')
  await expect(last).toHaveAttribute('aria-disabled', 'true')
  await first.press('Enter')
  await last.press('Enter')
  await expect(rows).toHaveText(['短篇', '长篇'])
  const before = await saved(page)
  expect(before).not.toBeNull()

  await button(panel, '上移 · 长篇').press('Enter')
  await expect(rows).toHaveText(['长篇', '短篇'])
  expect(await saved(page)).toBe(before)
  await page.evaluate(key => {
    const original = Storage.prototype.setItem
    Storage.prototype.setItem = function (name, value) {
      if (this === localStorage && name === key) throw new DOMException('Full', 'QuotaExceededError')
      original.call(this, name, value)
    }
    window.addEventListener('space-freed', () => { Storage.prototype.setItem = original }, { once: true })
  }, normalKey)
  try {
    await done.press('Enter')
    await expect(panel.getByRole('alert')).toContainText('存储权限和可用空间')
    await expect(done).toBeFocused()
    await expect(rows).toHaveText(['长篇', '短篇'])
    expect(await saved(page)).toBe(before)
  } finally {
    await page.evaluate(() => window.dispatchEvent(new Event('space-freed')))
  }

  await done.press('Enter')
  await expect(panel).toHaveCount(0)
  await expect(button(page, '编辑过滤项')).toBeFocused()
  await expect(chips).toHaveText(['全部', '长篇', '短篇'])
  await page.reload()
  await expect(chips).toHaveText(['全部', '长篇', '短篇'])
})

test('identical published titles remain distinguishable after moving, saving and removing a filter', async ({ page }) => {
  const { titles, outside } = await prepareCatalog(page)
  await page.goto('/categories/all')
  await expect(page.locator('.search-view')).toHaveAttribute('aria-busy', 'false')
  const panel = await openPanel(page)
  const sources = titles.slice(0, 3)
  const label = (n: number) => '旅行手记 · ' + sources[n]
  for (const source of sources) await panel.getByRole('checkbox', { name: '旅行手记 ' + source, exact: true }).check()
  const rows = panel.getByRole('listitem')
  await expect(rows).toHaveText([label(0), label(1), label(2)])
  const up = button(panel, '上移 · ' + label(1))
  await up.press('Enter')
  await expect(up).toBeFocused()
  await expect(rows).toHaveText([label(1), label(0), label(2)])
  await button(panel, '完成').click()
  const chips = page.getByRole('group', { name: '过滤项', exact: true }).getByRole('button')
  await expect(chips).toHaveText(['全部', label(1), label(0), label(2)])
  await openPanel(page)
  await button(panel, '移除 · ' + label(0)).press('Enter')
  await expect(button(panel, '移除 · ' + label(2))).toBeFocused()
  await button(panel, '取消').click()
  await expect(chips).toHaveText(['全部', label(1), label(0), label(2)])
  expect(outside).toEqual([])
})

test.describe('phone category editor', () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } })

  test('browser Back asks before discarding an unsaved definition', async ({ page }) => {
    await prepareCatalog(page)
    await page.goto('/')
    await page.getByRole('button', { name: /分类$/ }).tap()
    await page.getByRole('link', { name: '漫画', exact: true }).tap()
    const panel = await openPanel(page)
    await button(panel, '添加过滤项').tap()
    await fillDraft(panel, '未保存的草稿', 6)
    await page.evaluate(() => history.back())
    const discard = button(panel, '丢弃修改')
    await expect(discard).toBeVisible()
    await expect(page).toHaveURL('/categories/manga')
    await button(panel, '取消').tap()
    await expect(title(panel)).toHaveValue('未保存的草稿')
    await expect(minimum(panel)).toHaveValue('6')
    await page.keyboard.press('Escape')
    await discard.tap()
    await button(panel, '取消').tap()
    await page.evaluate(() => history.back())
    await expect(page).toHaveURL('/')
    expect(await saved(page)).toBeNull()
  })

  test('a queued filter save times out without losing the draft or writing after release', async ({ page }) => {
    await openManga(page)
    const panel = await openPanel(page)
    await button(panel, '添加过滤项').tap()
    await fillDraft(panel, '林间选集', 6)
    const create = button(panel, '创建')
    await page.evaluate(key => new Promise<void>(held => {
      void navigator.locks.request(key, () => new Promise<void>(release => {
        window.addEventListener('release-save', () => release(), { once: true })
        held()
      }))
    }), normalKey)
    try {
      await create.press('Enter')
      const progress = panel.getByRole('status').filter({ hasText: '正在等待保存过滤项' })
      await expect(progress).toBeFocused()
      await expect(create).toBeDisabled()
      await page.keyboard.press('Escape')
      await expect(progress).toBeVisible()
      expect(await saved(page)).toBeNull()
      await expect(panel.getByRole('alert')).toContainText('等待保存超时', { timeout: 8_000 })
      await expect(panel.getByRole('alert')).not.toContainText('存储权限')
      await expect(progress).toHaveCount(0)
      await expect(create).toBeFocused()
      await expect(title(panel)).toHaveValue('林间选集')
      await expect(minimum(panel)).toHaveValue('6')
    } finally {
      await page.evaluate(() => window.dispatchEvent(new Event('release-save')))
    }
    expect(await page.evaluate(key => navigator.locks.request(key, () => localStorage.getItem(key)), normalKey)).toBeNull()
    await page.keyboard.press('Enter')
    await expect(panel.getByRole('checkbox', { name: '林间选集' })).toBeChecked()
    await expect(panel.getByRole('alert')).toHaveCount(0)
    await button(panel, '完成').tap()
    await expect(panel).toHaveCount(0)
    await expect(button(page, '编辑过滤项')).toBeFocused()
    await button(page, '林间选集').tap()
    await expect(albums(page)).toHaveText(['林间', '谷底'])
  })

  test('a blocked write keeps a new draft for one explicit retry without duplicating it', async ({ page }) => {
    await openManga(page)
    await createAndEnable(await openPanel(page), '原有选集', 12)
    const panel = await openPanel(page)
    await button(panel, '添加过滤项').tap()
    await fillDraft(panel, '林间选集', 6)
    const before = await saved(page)
    expect(before).toContain('原有选集')
    await page.evaluate(key => {
      const original = Storage.prototype.setItem
      Storage.prototype.setItem = function (name, value) {
        if (this === localStorage && name === key) throw new DOMException('Full', 'QuotaExceededError')
        original.call(this, name, value)
      }
      window.addEventListener('space-freed', () => { Storage.prototype.setItem = original }, { once: true })
    }, normalKey)
    await page.setViewportSize({ width: 390, height: 456 })
    await minimum(panel).press('Enter')
    await expect(panel.getByRole('alert')).toContainText('存储权限和可用空间')
    await expect(minimum(panel)).toBeFocused()
    for (const height of [456, 844]) {
      await page.setViewportSize({ width: 390, height })
      for (const action of ['创建', '取消']) {
        await expect.poll(() => button(panel, action).evaluate(el => {
          const box = el.getBoundingClientRect()
          return el.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2))
        })).toBe(true)
      }
    }
    await expect(title(panel)).toHaveValue('林间选集')
    await expect(minimum(panel)).toHaveValue('6')
    expect(await saved(page)).toBe(before)
    await page.evaluate(() => window.dispatchEvent(new Event('space-freed')))
    await button(panel, '创建').tap()
    await expect(panel.getByRole('checkbox', { name: '林间选集', exact: true })).toBeChecked()
    await expect(panel.getByRole('alert')).toHaveCount(0)
    await button(panel, '完成').tap()
    await expect(panel).toHaveCount(0)
    await page.reload()
    await expect(button(page, '原有选集')).toBeVisible()
    await button(page, '林间选集').tap()
    await expect(albums(page)).toHaveText(['林间', '谷底'])
    await openPanel(page)
    await expect(button(panel, '编辑 · 林间选集')).toHaveCount(1)
  })
})
