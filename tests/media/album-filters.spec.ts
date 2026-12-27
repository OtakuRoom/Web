import { expect, test, type Page } from '@playwright/test'
import { fixtureModule } from './reader-fixture'

const fixture = fixtureModule
  .replace('loadSourceNames=async()=>[name]', 'loadSourceNames=async()=>[name,"other"]')
  .replace('loadSource=async()=>({source,albums:[album]})', 'loadSource=async address=>address==="other" ? second : first') + `
    source.name = 'Harbor'
    source.tags = {'/g/Night': {l10nName:{0:'Night',1:'夜色',2:'夜色',3:'夜'}}}
    source.filters = [
      {identity:'night',name:'Moonlight',code:'#art/Night, @scene(5-80), Blue'},
      {identity:'invalid',name:'Unsupported preset',code:'@scene(10-1)'},
    ]
    const entry = (id, title, category, count, published, tags=[]) => ({
      ...album, name:title, identity:id, ipfsHash:id, sceneNum:count, publishedTimestamp:published,
      firstPublishedTimestamp:published, rating:4, ratingNum:20, systemTagIds:[category,200,201], customTagKeys:tags
    })
    const first = { source, albums:[
      entry('moon','Blue moon',2,12,100,['/g/Night']),
      entry('garden','Red garden',0,4,200),
    ]}
    const second = { source:{...source,sourceName:'other',name:'Island'}, albums:[
      {...entry('dusk','Blue dusk',2,20,300),sourceName:'other'},
    ]}
  `

async function catalog(page: Page, path = '/search', delayed = false) {
  const body = delayed ? fixture.replace('? second : first',
    '? new Promise(done => addEventListener("next-source", () => done(second), {once:true})) : first') : fixture
  await page.route('**/src/browse-content.ts*', route => route.fulfill({ contentType: 'text/javascript', body }))
  await page.addInitScript(() => localStorage.setItem('otakuroom-language', 'en'))
  await page.goto(path)
  const titles = page.locator('.album-grid .card-meta strong')
  await expect(titles).toHaveCount(path === '/search' && !delayed ? 3 : 2)
  const trigger = page.locator('.filter-trigger')
  const dialog = page.getByRole('dialog', { name: 'Filters', exact: true })
  const apply = dialog.getByRole('button', { name: 'Apply', exact: true })
  return { titles, trigger, dialog, apply }
}

test('a long catalog name stays in place as the results narrow to one or none', async ({ page }) => {
  const name = fixture.match(/const name='([^']+)'/)![1]
  const body = fixture.replace('Harbor', 'Morning illustrations and evening photography')
    .replace('[name,"other"]','[name]')
  await page.route('**/config.json', route => route.fulfill({json:{sources:[name]}}))
  await page.route('**/src/browse-content.ts*', route => route.fulfill({contentType:'text/javascript',body}))
  await page.goto('/')
  const shuffle = page.getByRole('button', { name:'Random album' })
  const search = page.getByRole('searchbox', { name:'Search albums' })
  await expect(shuffle).toBeVisible()
  for (const width of [320,390,1280]) {
    await page.setViewportSize({width,height:844})
    const top = (await search.boundingBox())!.y
    for (const [query, size] of [['Red garden',1],['no matches here',0],['',2]] as const) {
      await search.fill(query)
      await expect(page.locator('.album-grid .gallery-link')).toHaveCount(size)
      await expect(shuffle).toHaveCount(size > 1 ? 1 : 0)
      await expect(search).toBeFocused()
      expect((await search.boundingBox())!.y).toBe(top)
    }
  }
})

test('search edits stay in the anchored dialog until apply, and browser Back restores the selection', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 })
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
  await titles.first().click()
  await expect(page).toHaveURL(/\/album\/view\/dusk/)
  await page.goBack()
  await expect(titles).toHaveText(['Blue dusk'])
  await expect(sort).toHaveValue('published')
  await page.getByRole('button', { name: 'Clear filters' }).click()
  await expect(titles).toHaveText(['Blue moon', 'Red garden', 'Blue dusk'])
})

for (const [width, height] of [[390, 844], [1280, 800]]) {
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
    await expect(dialog.getByRole('checkbox', { name: 'Island' })).toBeVisible()
    await expect(minimum).toBeFocused()
    await expect(minimum).toHaveValue('9')
    await expect(category).toHaveAttribute('aria-pressed', 'true')
    expect(await minimum.boundingBox()).toEqual(position)
    await minimum.press('Enter')
    await expect(trigger).toBeFocused()
    await expect(titles).toHaveText(['Blue moon', 'Blue dusk'])
  })
}

test('source presets populate editable fields and a tag can only be in one mode', async ({ page }) => {
  const { titles, trigger, dialog, apply } = await catalog(page, '/source/view/fixture')
  await trigger.click()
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
  await page.getByRole('button', { name: 'Clear filters' }).click()
  await expect(titles).toHaveCount(2)
})

test.describe('phone filters', () => {
  test.use({ hasTouch: true })
  test('four locales keep a single toolbar row, a reachable footer and a stationary page on cancellation', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 })
    const { trigger, titles } = await catalog(page)
    for (const [code, label, submit, english, chinese] of [
      ['en', 'Filters', 'Apply', 'English', 'Chinese'], ['cn', '筛选条件', '应用', '英文', '中文'],
      ['tw', '篩選條件', '套用', '英文', '中文'], ['ja', '絞り込み条件', '適用', '英語', '中国語'],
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
      await trigger.tap()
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
