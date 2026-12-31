import { expect, test, type Page } from '@playwright/test'
import { catalogModule, serveCatalog, sourcePath } from './catalog-fixture'
import { fixtureCid, purchases, sourceName } from './reader-actions'
import { waitForFixtureOwner } from './personal-fixture'

function entry(identity: string, name: string, category: number, sceneNum: number, publishedTimestamp: number, customTagKeys: string[] = []) {
  return {
    name, identity, sceneNum, publishedTimestamp, firstPublishedTimestamp: publishedTimestamp,
    rating: 4, ratingNum: 20, systemTagIds: [category, 200, 201], customTagKeys,
  }
}

const harbor = {
  name: 'Harbor',
  tags: { '/g/Night': { l10nName: { 0: 'Night', 1: '夜色', 2: '夜色', 3: '夜' } } },
  filters: [
    { identity: 'night', name: 'Moonlight', code: '#art/Night, @scene(5-80), Blue' },
    { identity: 'invalid', name: 'Unsupported preset', code: '@scene(10-1)' },
  ],
  albums: [entry('moon', 'Blue moon', 2, 12, 100, ['/g/Night']), entry('garden', 'Red garden', 0, 4, 200)],
}
const island = { name: 'Island', albums: [entry('dusk', 'Blue dusk', 2, 20, 300)] }

async function catalog(page: Page, path = '/search', delayed = false) {
  const body = await catalogModule([harbor, island], delayed ? `
    if (label === 'Island') await new Promise(resolve => addEventListener('next-source', resolve, {once:true}))
    return view
  ` : undefined)
  await serveCatalog(page, body)
  await page.goto(path)
  const titles = page.locator('.album-grid .card-meta strong')
  await expect(titles).toHaveCount(path === '/search' && !delayed ? 3 : 2)
  await expect(page.locator('.source-grid')).toHaveCount(0)
  const trigger = page.locator('.filter-trigger')
  const dialog = page.getByRole('dialog', { name: 'Advanced Search', exact: true })
  const apply = dialog.getByRole('button', { name: 'Apply', exact: true })
  return { titles, trigger, dialog, apply }
}

test.afterEach(async ({ page }) => {
  expect(await purchases(page)).toBe(0)
})

test('a long catalog name stays in place as the results narrow to one or none', async ({ page }) => {
  const name = 'Morning illustrations and evening photography'
  const body = await catalogModule([{ ...harbor, name }])
  await page.route('**/config.json', route => route.fulfill({ json: { sources: [sourceName] } }))
  await serveCatalog(page, body)
  await page.goto('/')
  await expect(page.getByRole('heading', { name })).toBeVisible()
  const shuffle = page.getByRole('button', { name:'Random album' })
  const search = page.getByRole('searchbox', { name:'Search albums' })
  await expect(shuffle).toBeVisible()
  for (const width of [320,390,1440]) {
    await page.setViewportSize({width,height:844})
    const before = await search.boundingBox()
    for (const [query, size] of [['Red garden',1],['无匹配记录',0],['',2]] as const) {
      await search.fill(query)
      await expect(page.locator('.album-grid .gallery-link')).toHaveCount(size)
      await expect(shuffle).toHaveCount(size > 1 ? 1 : 0)
      await expect(search).toBeFocused()
      expect(await search.boundingBox()).toEqual(before)
    }
  }
})

test('search edits stay in the anchored dialog until apply, and browser Back restores the selection', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  const { titles, trigger, dialog, apply } = await catalog(page)
  const sort = page.getByRole('combobox', { name: 'Sort by' })
  await expect(sort.locator('[value=popular]')).toHaveJSProperty('disabled', true)
  await sort.selectOption('published')
  await expect(titles).toHaveText(['Blue dusk', 'Red garden', 'Blue moon'])
  const original = await titles.first().boundingBox()
  await trigger.focus()
  const anchor = (await trigger.boundingBox())!
  await page.keyboard.press('Enter')
  await expect(dialog.getByRole('button', { name: 'Close' })).toBeFocused()
  const panel = (await dialog.boundingBox())!
  expect(panel.x + panel.width).toBeCloseTo(anchor.x + anchor.width, 0)
  expect(panel.y).toBeCloseTo(anchor.y + anchor.height + 8, 0)
  const manga = dialog.getByRole('button', { name: 'Manga' })
  const island = dialog.getByRole('checkbox', { name: 'Island' })
  await manga.click()
  await island.check()
  await dialog.getByRole('spinbutton', { name: 'Minimum scenes' }).fill('23')
  await dialog.getByRole('spinbutton', { name: 'Maximum scenes' }).fill('1')
  await expect(apply).toBeDisabled()
  expect(await titles.first().boundingBox()).toEqual(original)
  await page.keyboard.press('Escape')
  await expect(trigger).toBeFocused()
  await trigger.click()
  await expect(manga).toHaveAttribute('aria-pressed', 'false')
  await expect(island).not.toBeChecked()
  await expect(apply).toBeEnabled()
  await manga.click()
  await island.check()
  await apply.click()
  await expect(trigger).toBeFocused()
  await expect(titles).toHaveText(['Blue dusk'])
  const selected = await page.locator('.album-grid a').getAttribute('href')
  await page.locator('.album-grid a').click()
  const address = new URL(selected!, page.url()).searchParams.get('source')!
  await expect(page).toHaveURL('/album/view/' + fixtureCid(address + '/dusk') + '?source=' + address)
  await expect(page.locator('.album-info h2')).toHaveText('Blue dusk')
  await expect(page.locator('.breadcrumbs a')).toHaveText('Island')
  await expect(page.locator('.scene-grid li')).toHaveCount(20)
  await page.goBack()
  await expect(titles).toHaveText(['Blue dusk'])
  await expect(sort).toHaveValue('published')
  await page.getByRole('button', { name: 'Clear filters' }).click()
  await expect(titles).toHaveText(['Blue moon', 'Red garden', 'Blue dusk'])
})

test('sorts albums by scene count in both directions and restores that order on Back', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const outside: string[] = []
  page.on('request', request => {
    const url = new URL(request.url())
    if (['http:', 'https:'].includes(url.protocol) && url.hostname !== '127.0.0.1') outside.push(url.hostname)
  })
  await serveCatalog(page, await catalogModule([harbor, island],
    'globalThis.sceneCountDirectoryReads = (globalThis.sceneCountDirectoryReads ?? 0) + 1; return view'))
  await page.goto('/search')
  await waitForFixtureOwner(page)
  await expect(page.locator('.search-view')).toHaveAttribute('aria-busy', 'false')
  const titles = page.locator('.album-grid .card-meta strong')
  await expect(titles).toHaveCount(3)
  const readCount = () => page.evaluate(() => Number(Reflect.get(globalThis, 'sceneCountDirectoryReads') ?? 0))
  const reads = await readCount()
  expect(reads).toBeGreaterThan(0)
  const sort = page.getByRole('combobox', { name: 'Sort by' })
  await sort.selectOption({ label: 'Scene count · low to high' })
  await expect(titles).toHaveText(['Red garden', 'Blue moon', 'Blue dusk'])
  await sort.selectOption({ label: 'Scene count · high to low' })
  await expect(titles).toHaveText(['Blue dusk', 'Blue moon', 'Red garden'])
  expect(await readCount()).toBe(reads)
  expect(await purchases(page)).toBe(0)
  await page.locator('.album-grid a').first().click()
  await expect(page.locator('.album-info h2')).toHaveText('Blue dusk')
  await expect(page.locator('.scene-grid li')).toHaveCount(20)
  await expect(page.locator('.scene-reader')).toHaveCount(0)
  await page.goBack()
  await expect(sort).toHaveValue('sceneCountDesc')
  await expect(titles).toHaveText(['Blue dusk', 'Blue moon', 'Red garden'])
  const trigger = page.locator('.filter-trigger')
  const dialog = page.getByRole('dialog', { name: 'Advanced Search', exact: true })
  await trigger.click()
  await dialog.getByRole('button', { name: 'Manga', exact: true }).click()
  await dialog.getByRole('button', { name: 'Apply', exact: true }).click()
  await expect(titles).toHaveText(['Blue dusk', 'Blue moon'])
  await sort.selectOption({ label: 'Scene count · low to high' })
  await expect(titles).toHaveText(['Blue moon', 'Blue dusk'])
  await page.goto('/search?q=Blue')
  await waitForFixtureOwner(page)
  await expect(page.getByRole('searchbox')).toHaveValue('Blue')
  await expect(sort).toHaveValue('relevance')
  expect(outside).toEqual([])
})

test('does not offer scene-count sorting when every count is unknown', async ({ page }) => {
  const unknown = { ...harbor, albums: [
    entry('empty', 'Unknown one', 0, 0, 100),
    entry('unknown', 'Unknown two', 0, 0, 200),
  ] }
  await serveCatalog(page, await catalogModule([unknown]))
  await page.goto('/search')
  await waitForFixtureOwner(page)
  await expect(page.locator('.album-grid .card-meta strong')).toHaveText(['Unknown one', 'Unknown two'])
  const sort = page.getByRole('combobox', { name: 'Sort by' })
  await expect(sort).toHaveValue('relevance')
  await expect(sort.locator('[value=sceneCountAsc]')).toHaveJSProperty('disabled', true)
  await expect(sort.locator('[value=sceneCountDesc]')).toHaveJSProperty('disabled', true)
})

for (const [width, height] of [[390, 844], [1440, 900]]) {
  test('late sources keep the focused field and selection in place at width ' + width, async ({ page }) => {
    await page.setViewportSize({ width, height })
    const { titles, trigger, dialog } = await catalog(page, '/search', true)
    await trigger.click()
    const category = dialog.getByRole('button', { name: 'Manga' })
    const minimum = dialog.getByRole('spinbutton', { name: 'Minimum scenes' })
    await category.click()
    await minimum.fill('9')
    const position = await minimum.boundingBox()
    await page.evaluate(() => dispatchEvent(new Event('next-source')))
    await expect(page.locator('.search-view')).toHaveAttribute('aria-busy', 'false')
    await expect(minimum).toBeFocused()
    await expect(minimum).toHaveValue('9')
    await expect(category).toHaveAttribute('aria-pressed', 'true')
    expect(await minimum.boundingBox()).toEqual(position)
    await minimum.press('Enter')
    await expect(trigger).toBeFocused()
    await expect(titles).toHaveText(['Blue moon', 'Blue dusk'])
    await trigger.click()
    await expect(dialog.getByRole('checkbox', { name: 'Island' })).toBeVisible()
    await expect(minimum).toHaveValue('9')
    await page.keyboard.press('Escape')
  })
}

test('source presets populate editable fields and a tag can only be in one mode', async ({ page }) => {
  const { titles, trigger, dialog, apply } = await catalog(page, sourcePath)
  await trigger.click()
  await expect(dialog.getByRole('checkbox')).toHaveCount(0)
  await expect(dialog.getByText('Unsupported preset')).toHaveCount(0)
  await dialog.getByRole('button', { name: 'Moonlight' }).click()
  await expect(dialog.getByRole('spinbutton', { name: 'Minimum scenes' })).toHaveValue('5')
  await expect(dialog.getByRole('spinbutton', { name: 'Maximum scenes' })).toHaveValue('80')
  await expect(dialog.getByRole('button', { name: /Must include · Night/ })).toBeVisible()
  await apply.click()
  await expect(titles).toHaveText(['Blue moon'])
  await expect(page.locator('.catalog-search input')).toHaveValue('Blue')
  await trigger.click()
  await dialog.getByRole('combobox', { name: 'Tag', exact: true }).selectOption({ label: 'Night' })
  await dialog.getByRole('combobox', { name: 'Add tag' }).selectOption('excluded')
  await dialog.getByRole('button', { name: 'Add tag' }).click()
  await expect(dialog.getByText(/Must include · Night/)).toHaveCount(0)
  await expect(dialog.getByRole('button', { name: /Exclude · Night/ })).toBeVisible()
  await apply.click()
  await expect(page.getByText('No matching results.')).toBeVisible()
  await page.locator('.empty-state').getByRole('button', { name: 'Clear filters' }).click()
  await expect(titles).toHaveCount(2)
})

test('choosing a suggestion preserves its source filter and returns focus to the query', async ({ page }) => {
  const { titles, trigger, dialog, apply } = await catalog(page)
  await trigger.click()
  await dialog.getByRole('checkbox', { name: 'Harbor' }).check()
  await apply.click()
  const query = page.getByRole('searchbox', { name: 'Search albums' })
  await query.fill('Blue')
  const suggestions = page.getByRole('group', { name: 'Suggestions' })
  await expect(suggestions.getByRole('button')).toHaveText(['Blue moon'])
  await suggestions.getByRole('button').click()
  await expect(query).toBeFocused()
  await expect(query).toHaveValue('Blue moon')
  await expect(suggestions).toHaveCount(0)
  await expect(titles).toHaveText(['Blue moon'])
  await query.clear()
  await expect(titles).toHaveText(['Blue moon', 'Red garden'])
})

for (const [preedit, term, title] of [['lan', '蓝', '蓝色星空'], ['あお', '青', '青空日記']]) {
  test('synthetic composition keeps the previous filter until committing ' + term, async ({ page }) => {
    const body = await catalogModule([{ name: 'Harbor', albums: ['Blue moon', title] }])
    await serveCatalog(page, body)
    await page.goto('/search')
    const query = page.getByRole('searchbox')
    const titles = page.locator('.album-grid .card-meta strong')
    await query.fill('Blue')
    await expect(titles).toHaveText(['Blue moon'])
    const writes = await page.evaluateHandle(() => {
      const writes: string[] = []
      const replace = history.replaceState.bind(history)
      history.replaceState = (state, unused, url) => {
        if (state?.gallery) writes.push(state.gallery.name)
        replace(state, unused, url)
      }
      return writes
    })
    const unhandled = await query.evaluate((input: HTMLInputElement, value) => {
      input.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }))
      input.value = value
      input.dispatchEvent(new InputEvent('input', { bubbles: true, isComposing: true, data: value }))
      return ['ArrowDown', 'ArrowUp', 'Enter', 'Escape'].map(key =>
        input.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, isComposing: true })))
    }, preedit)
    expect(unhandled).toEqual([true, true, true, true])
    await expect(query).toHaveValue(preedit)
    await expect(query).toBeFocused()
    await expect(titles).toHaveText(['Blue moon'])
    await expect(page.locator('.suggestions')).toHaveCount(0)
    expect(await writes.jsonValue()).toEqual([])
    await query.evaluate((input: HTMLInputElement, value) => {
      input.value = value
      input.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true, data: value }))
      // Some engines also deliver a final input and report the IME Enter as key code 229.
      input.dispatchEvent(new InputEvent('input', { bubbles: true, data: value }))
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', keyCode: 229, bubbles: true }))
    }, term)
    await expect(query).toHaveValue(term)
    await expect(titles).toHaveText([title])
    await expect(page.locator('.suggestions button')).toHaveText([title])
    expect(await writes.jsonValue()).toEqual([term])
    await expect(page).toHaveURL('/search')
  })
}

test('cancelling synthetic composition preserves a linked query and the current page', async ({ page }) => {
  await serveCatalog(page, await catalogModule([harbor, island]))
  await page.goto('/search?q=Blue')
  const query = page.getByRole('searchbox')
  await expect(query).toHaveValue('Blue')
  await query.focus()
  await query.evaluate((input: HTMLInputElement) => {
    input.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }))
    input.value = 'Blue あ'
    input.dispatchEvent(new InputEvent('input', { bubbles: true, isComposing: true }))
    input.value = 'Blue'
    input.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true, data: '' }))
  })
  await expect(query).toBeFocused()
  await expect(query).toHaveValue('Blue')
  await expect(page.locator('.album-grid .card-meta strong')).toHaveText(['Blue moon', 'Blue dusk'])
  await expect(page).toHaveURL('/search?q=Blue')
})

test('suggestion keys move focus, dismiss without clearing and leave unmatched arrows to the browser', async ({ page }) => {
  const { titles } = await catalog(page)
  const query = page.getByRole('searchbox')
  const options = page.getByRole('group', { name: 'Suggestions' }).getByRole('button')
  await query.fill('Blue')
  await query.press('Escape')
  await expect(query).toHaveValue('Blue')
  await expect(options).toHaveCount(0)
  await query.press('ArrowDown')
  await expect(options.first()).toBeFocused()
  await page.keyboard.press('ArrowDown')
  await expect(options.last()).toBeFocused()
  await page.keyboard.press('ArrowUp')
  await expect(options.first()).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(query).toBeFocused()
  await expect(options).toHaveCount(0)
  await query.press('ArrowDown')
  await page.keyboard.press('ArrowUp')
  await expect(query).toBeFocused()
  await query.press('ArrowDown')
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Enter')
  await expect(query).toBeFocused()
  await expect(query).toHaveValue('Blue dusk')
  await expect(titles).toHaveText(['Blue dusk', 'Blue moon'])
  await expect(options).toHaveCount(0)
  expect(await query.evaluate(input => input.dispatchEvent(new KeyboardEvent('keydown', {
    key: 'ArrowDown', bubbles: true, cancelable: true,
  })))).toBe(true)
  await expect(page).toHaveURL('/search')
})

test('hover and keyboard focus reveal the whole album name without moving the card or opening the edition', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  const title = 'Field notes on the island at the end of the coastal railway'
  const body = await catalogModule([{ ...harbor, albums: [{ ...harbor.albums[0], name: title }] }])
  await serveCatalog(page, body.replace('const found=albums.find', 'window.readEdition=true; const found=albums.find'))
  await page.goto('/search')
  const tile = page.locator('.album-tile')
  const link = tile.getByRole('link')
  const tip = page.getByRole('tooltip')
  await expect(link).toHaveText(title)
  const position = await tile.boundingBox()
  expect(await link.boundingBox()).toEqual(position)
  await link.hover()
  await expect(tip).toBeInViewport()
  await expect(tip).toContainText(title)
  await expect(tip).toContainText('Harbor')
  await expect(tip).toContainText('Scene 12')
  expect(await tile.boundingBox()).toEqual(position)
  await page.keyboard.press('Escape')
  await expect(tip).toHaveCount(0)
  await page.mouse.move(0, 0)
  await page.locator('.filter-trigger').focus()
  await page.keyboard.press('Tab')
  await expect(link).toBeFocused()
  await expect(tip).toBeInViewport()
  await expect(link).toHaveAccessibleDescription(new RegExp(title))
  await page.keyboard.press('Escape')
  await expect(tip).toHaveCount(0)
  await expect(link).toBeFocused()
  await expect(page).toHaveURL('/search')
  expect(await page.evaluate(() => Reflect.has(window, 'readEdition'))).toBe(false)
})

test.describe('phone filters', () => {
  test.use({ hasTouch: true })
  test('localized lookups stay reachable and retire a superseded large search', async ({ page }) => {
    const customTagKeys = Array.from({ length: 20000 }, (_, i) => '/g/Note' + i)
    const sources = Array.from({ length: 25 }, (_, i) => ({
      name: 'Studio ' + i, albums: [{ name: 'Print ' + i, customTagKeys: i ? [] : customTagKeys }],
    }))
    await serveCatalog(page, await catalogModule(sources))
    await page.goto('/search')
    await expect(page.locator('.search-view')).toHaveAttribute('aria-busy', 'false')
    const panel = page.getByRole('dialog')
    for (const [code, source, tag] of [
      ['en', 'Find a source', 'Find a tag'], ['cn', '查找来源', '查找标签'],
      ['tw', '尋找來源', '尋找標籤'], ['ja', 'ソースを探す', 'タグを探す'],
    ]) {
      await page.locator('.language select').selectOption(code)
      await page.locator('.filter-trigger').tap()
      const input = panel.getByRole('searchbox', { name: tag })
      await expect(panel.getByRole('searchbox', { name: source })).toBeVisible()
      await expect(input).toBeVisible()
      for (const width of [320, 390, 1440]) {
        await page.setViewportSize({ width, height: 844 })
        expect(await panel.evaluate(el => el.querySelector('.sheet-content')!.scrollWidth <= el.clientWidth &&
          [...el.querySelectorAll('.criteria :is(input[type=search], label, button, select)')].every(control => {
            const box = control.getBoundingClientRect()
            return box.height >= 44 && box.width >= 44
          }))).toBe(true)
      }
      const options = panel.locator('option[value^="source:"]')
      await expect(options).toHaveCount(24)
      const before = await panel.evaluate(el => ({ nodes: el.querySelectorAll('*').length, time: performance.now() }))
      await input.evaluate(async (el: HTMLInputElement) => {
        for (const term of ['missing', 'note19999']) {
          el.value = term
          el.dispatchEvent(new InputEvent('input', { bubbles: true }))
          await Promise.resolve()
        }
      })
      await expect(options).toHaveText(['Note19999 · Studio 0'])
      const elapsed = await page.evaluate(start => performance.now() - start, before.time)
      console.log('20k tag lookup', code, { nodes: before.nodes, observedMs: elapsed })
      await input.press('Escape')
      await expect(options).toHaveCount(24)
      await input.press('Escape')
      await expect(panel).toHaveCount(0)
    }
  })

  test('four locales keep a single toolbar row, a reachable footer and a stationary page on cancellation', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 })
    const { trigger, titles } = await catalog(page)
    for (const [code, label, submit, english, chinese] of [
      ['en', 'Advanced Search', 'Apply', 'English', 'Chinese'], ['cn', '进阶搜索', '应用', '英文', '中文'],
      ['tw', '進階搜尋', '套用', '英文', '中文'], ['ja', '詳細検索', '適用', '英語', '中国語'],
    ]) {
      await page.locator('.language select').selectOption(code)
      await page.setViewportSize({ width: 320, height: 568 })
      await expect(trigger).toHaveAccessibleName(label)
      const bar = page.locator('.catalog-search')
      expect(await bar.evaluate(el => el.scrollWidth <= el.clientWidth && el.clientHeight <= 46 &&
        [...el.querySelectorAll('input, button, select')].every(control => {
          const box = control.getBoundingClientRect()
          return box.height >= 44 && box.width >= 44
        }))).toBe(true)
      await page.evaluate(() => scrollTo(0, 25))
      const before = await bar.boundingBox()
      // Use the visible part of the control. Locator.tap would scroll it out from under the sticky header.
      const box = (await trigger.boundingBox())!
      await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height - 8)
      const sheet = page.getByRole('dialog', { name: label, exact: true })
      await expect(sheet).toBeVisible()
      await expect(sheet.locator('option[value="system:200"]')).toHaveText(english)
      await expect(sheet.locator('option[value="system:201"]')).toHaveText(chinese)
      expect(await bar.boundingBox()).toEqual(before)
      await sheet.getByRole('checkbox', { name: 'Island' }).check()
      for (const [width, height] of [[320, 568], [667, 375], [390, 844]]) {
        await page.setViewportSize({ width, height })
        const box = (await sheet.boundingBox())!
        expect(box.y + box.height).toBeCloseTo(height, 0)
        expect(await sheet.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
        const apply = sheet.getByRole('button', { name: submit, exact: true })
        expect(await apply.evaluate(el => {
          const rect = el.getBoundingClientRect()
          return rect.height >= 44 && el.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2))
        })).toBe(true)
      }
      await page.touchscreen.tap(5, 5)
      await expect(sheet).toHaveCount(0)
      await expect(trigger).toBeFocused()
      await expect(titles).toHaveCount(3)
    }
  })
})

test('local lookup pages sources and tags without changing the draft until explicit selection', async ({ page }) => {
  const keys = Array.from({ length: 129 }, (_, i) => '/g/Dock:' + (i + 1))
  const names = ['Twin', 'Twin', 'Studio A', ' Studio  A ']
  const tags = {
    '/g/Dock:1': { l10nName: { 0: 'Night sky' } },
    '/g/Dock:2': { l10nName: { 0: ' Night   sky ' } },
  }
  const sources = Array.from({ length: 25 }, (_, i) => ({
    name: names[i] ?? 'Harbor ' + (i + 1), tags: i === 24 ? tags : undefined,
    albums: [{ name: 'Work ' + (i + 1), customTagKeys: i === 24 ? keys : [] }],
  }))
  await serveCatalog(page, await catalogModule(sources))
  await page.setViewportSize({ width: 320, height: 700 })
  await page.goto('/search')
  await expect(page.locator('.search-view')).toHaveAttribute('aria-busy', 'false')
  const panel = page.getByRole('dialog')
  await page.locator('.filter-trigger').click()
  const source = panel.getByRole('searchbox', { name: 'Find a source' })
  const tag = panel.getByRole('searchbox', { name: 'Find a tag' })
  const field = panel.getByRole('combobox', { name: 'Tag', exact: true })
  const add = panel.getByRole('button', { name: 'Add tag' })
  await expect(source).toBeVisible()
  await expect(panel.getByRole('checkbox')).toHaveCount(24)
  await expect(panel.getByRole('checkbox', { name: /Twin · k/ })).toHaveCount(2)
  await expect(panel.getByRole('checkbox', { name: /Studio A · k/ })).toHaveCount(2)
  const matches = field.getByRole('option', { name: /Night sky · Harbor 25 · source:k/ })
  await expect(matches).toHaveCount(2)
  await field.selectOption({ label: await matches.last().innerText() })
  await expect(field).toHaveValue(/:\/g\/Dock:2$/)
  await expect(panel.locator('p').filter({ hasText: /Night sky · Harbor 25 · source:k.*Dock:2$/ })).toBeVisible()
  await field.selectOption('')
  await panel.getByRole('button', { name: 'Sources · Next page' }).press('Enter')
  const last = panel.getByRole('checkbox', { name: 'Harbor 25' })
  await expect(last).not.toBeChecked()
  await last.check()
  await source.fill('twin')
  await expect(panel.getByRole('checkbox')).toHaveCount(2)
  await expect(panel.getByRole('button', { name: /Remove.*Harbor 25/ })).toBeVisible()
  await source.press('Enter')
  await expect(panel).toBeVisible()
  await expect(field.locator('option')).toHaveCount(25)
  for (let i = 0; i < 5; i++) await panel.getByRole('button', { name: 'Tag · Next page' }).click()
  await expect(field.locator('option')).toHaveCount(10)
  await tag.fill('ｄＯＣＫ:１２９')
  await expect(field.locator('option')).toHaveCount(2)
  await tag.press('Enter')
  await expect(add).toBeDisabled()
  await field.selectOption({ label: 'Dock:129 · Harbor 25' })
  await tag.fill('no matches')
  await expect(panel.getByText('No matches')).toBeVisible()
  await expect(field.locator('option')).toHaveCount(2)
  await expect(field).toHaveValue(/:\/g\/Dock:129$/)
  await tag.press('Escape')
  await expect(tag).toHaveValue('')
  await expect(tag).toBeFocused()
  await expect(field.locator('option')).toHaveCount(26)
  await tag.fill('Dock:129')
  await expect(field.locator('option')).toHaveCount(2)
  await add.press('Enter')
  await expect(field).toBeFocused()
  await expect(panel.getByRole('button', { name: /Must include · Dock:129/ })).toBeVisible()
  await panel.getByRole('button', { name: 'Apply' }).click()
  await expect(page.locator('.album-grid .card-meta strong')).toHaveText(['Work 25'])
  await page.locator('.album-grid a').click()
  await expect(page.locator('.album-info h2')).toHaveText('Work 25')
  await page.goBack()
  await expect(page.locator('.album-grid .card-meta strong')).toHaveText(['Work 25'])
  await page.locator('.filter-trigger').click()
  await expect(source).toHaveValue('')
  await expect(tag).toHaveValue('')
  await expect(panel.getByRole('button', { name: /Must include · Dock:129/ })).toBeVisible()
})

test('a withdrawn publisher retires pending choices and both lookups at twelve, preserving removals', async ({ page }) => {
  const sources = Array.from({ length: 13 }, (_, i) => ({
    name: 'Gallery ' + i, albums: [{ name: 'View ' + i, customTagKeys: ['/g/Key:' + i] }],
  }))
  await serveCatalog(page, await catalogModule(sources, `
    if (label !== 'Gallery 12') return view
    progress({ ...view, partial: true })
    await new Promise(resolve => addEventListener('retire', resolve, { once: true }))
    throw Error('Withdrawn')
  `))
  await page.goto('/search')
  await expect(page.locator('.album-grid a')).toHaveCount(13)
  await page.locator('.filter-trigger').click()
  const panel = page.getByRole('dialog')
  await panel.getByRole('searchbox', { name: 'Find a source' }).fill('Gallery 12')
  await panel.getByRole('checkbox').check()
  const lookup = panel.getByRole('searchbox', { name: 'Find a tag' })
  const field = panel.getByRole('combobox', { name: 'Tag', exact: true })
  const add = panel.getByRole('button', { name: 'Add tag' })
  await lookup.fill('Key:12')
  await field.selectOption({ label: 'Key:12 · Gallery 12' })
  await add.click()
  await field.selectOption({ label: 'Key:12 · Gallery 12' })
  await lookup.focus()
  await page.evaluate(() => dispatchEvent(new Event('retire')))
  await expect(panel.getByRole('searchbox')).toHaveCount(0)
  await expect(panel.getByRole('checkbox')).toHaveCount(12)
  await expect(field).toBeFocused()
  await expect(field).toHaveValue('')
  await expect(add).toBeDisabled()
  await expect(panel).not.toContainText(/Gallery 12|Key:12/)
  const missing = panel.getByRole('button', { name: /Unavailable/ })
  await expect(missing).toHaveCount(2)
  await missing.first().click()
  await expect(panel.getByRole('checkbox').first()).toBeFocused()
  await missing.click()
  await expect(field).toBeFocused()
  await panel.getByRole('button', { name: 'Apply' }).click()
  await expect(page.locator('.album-grid a')).toHaveCount(12)
})
