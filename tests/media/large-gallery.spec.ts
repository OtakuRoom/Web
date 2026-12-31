import { expect, test, type Page } from '@playwright/test'
import { catalogModule, serveCatalog } from './catalog-fixture'
import { purchases } from './reader-actions'
import { waitForFixtureOwner } from './personal-fixture'

const directory = {
  name: '小岛',
  albums: Array.from({ length: 4200 }, (_, i) => ({
    name: i < 4000 ? '海港 ' + i : '雪山 ' + i,
    systemTagIds: [i < 4100 ? 2 : 0],
  })),
}
const links = (page: Page) => page.locator('.album-grid a')
const settled = (page: Page) => expect(page.locator('.search-view')).toHaveAttribute('aria-busy', 'false')

// The directory exceeds one full batch. Hold just its first posted continuation
// until a newer user action has settled, even on a fast machine.
async function holdSearch(page: Page, text = '海港') {
  const input = page.getByRole('searchbox')
  await input.evaluate((field, expected) => {
    field.addEventListener('input', () => {
      if (!(field instanceof HTMLInputElement) || field.value !== expected) return
      const Native = MessageChannel
      window.MessageChannel = class extends Native {
        constructor() {
          super()
          window.MessageChannel = Native
          this.port1.addEventListener('message', event => {
            event.stopImmediatePropagation()
            Reflect.set(window, 'resumeSearch', () => {
              Reflect.deleteProperty(window, 'resumeSearch')
              this.port1.dispatchEvent(new MessageEvent('message'))
            })
          }, { once: true })
        }
      }
    }, { capture: true, once: true })
  }, text)
  await input.fill(text)
  await page.waitForFunction(() => Reflect.has(window, 'resumeSearch'))
  await expect(page.locator('.search-view')).toHaveAttribute('aria-busy', 'true')
}

async function resumeSearch(page: Page) {
  await page.evaluate(() => Reflect.get(window, 'resumeSearch')())
  await settled(page)
}

test.afterEach(async ({ page }) => {
  expect(await page.pageErrors()).toEqual([])
  expect(await purchases(page)).toBe(0)
})

test('a superseded search cannot replace the newer page or its return position', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await serveCatalog(page, await catalogModule([directory]), 'cn')
  await page.goto('/search')
  await waitForFixtureOwner(page)
  await settled(page)
  await expect(page.locator('.grid-heading .muted')).toHaveText('4200')
  await holdSearch(page)
  const input = page.getByRole('searchbox')
  await input.fill('雪')
  await input.fill('雪山')
  await input.press('Enter')
  await settled(page)
  await expect(links(page).first()).toHaveText('雪山 4000')
  await page.getByRole('button', { name: '下一页', exact: true }).click()
  await expect(page).toHaveURL('/search?page=2')
  await settled(page)
  await resumeSearch(page)
  await expect(page.locator('.grid-heading .muted')).toHaveText('200')
  const titles = Array.from({ length: 60 }, (_, i) => '雪山 ' + (4060 + i))
  await expect(links(page)).toHaveText(titles)
  const card = links(page).nth(27)
  await card.evaluate(el => el.scrollIntoView({ block: 'center' }))
  const before = (await card.boundingBox())!.y
  await card.press('Enter')
  await expect(page.locator('.album-info h2')).toHaveText('雪山 4087')
  await page.goBack()
  await expect(page).toHaveURL('/search?page=2')
  await settled(page)
  await expect(input).toHaveValue('雪山')
  await expect(links(page)).toHaveText(titles)
  await expect(card).toBeFocused()
  expect(Math.abs((await card.boundingBox())!.y - before)).toBeLessThanOrEqual(2)
})

test('leaving a busy category preserves the new category and its independent query', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await serveCatalog(page, await catalogModule([directory]), 'cn')
  await page.goto('/categories/manga')
  await waitForFixtureOwner(page)
  await expect(page.locator('.grid-heading .muted')).toHaveText('4100')
  await settled(page)
  await holdSearch(page)
  await expect(page.locator('[data-shelf=relevance]')).toHaveCount(0)
  await page.getByRole('button', { name: /分类$/ }).click()
  await page.getByRole('link', { name: '相册', exact: true }).click()
  await expect(page).toHaveURL('/categories/album')
  await settled(page)
  await resumeSearch(page)
  await expect(page.getByRole('searchbox')).toHaveValue('')
  await expect(page.locator('.grid-heading .muted')).toHaveText('100')
  await expect(links(page).first()).toHaveText('雪山 4100')
  await page.goBack()
  await expect(page.getByRole('searchbox')).toHaveValue('海港')
  await settled(page)
  await expect(page.locator('.grid-heading .muted')).toHaveText('4000')
})

test('a failed source verification withdraws provisional matches during search', async ({ page }) => {
  const body = await catalogModule([directory, { name: '留存', albums: ['海港余晖'] }], `
    if (label === '留存') return view
    progress({ ...view, partial: true })
    await new Promise(resolve => addEventListener('reject-source', resolve, { once: true }))
    throw Error('Synthetic signature failure')
  `)
  await serveCatalog(page, body, 'cn')
  await page.goto('/search')
  await expect(page.locator('.grid-heading .muted')).toHaveText('4201')
  await holdSearch(page)
  await page.evaluate(() => dispatchEvent(new Event('reject-source')))
  await settled(page)
  await expect(links(page)).toHaveText(['海港余晖'])
  await resumeSearch(page)
  await expect(page.locator('.catalog-warning')).toBeVisible()
  await expect(links(page)).toHaveText(['海港余晖'])
  await expect(page.locator('.suggestions button')).toHaveText(['海港余晖'])
})

test('a stale relevance shelf cannot open an empty search while clearing a large category', async ({ page }) => {
  await serveCatalog(page, await catalogModule([directory]), 'cn')
  await page.goto('/categories/manga')
  await settled(page)
  await page.getByRole('searchbox').fill('海港')
  const all = page.locator('[data-place=all-relevance]')
  await expect(all).toBeVisible()
  await settled(page)
  await holdSearch(page, '')
  await expect(all).toHaveCount(0)
  await resumeSearch(page)
  await expect(page).toHaveURL('/categories/manga')
  await expect(page.locator('.grid-heading .muted')).toHaveText('4100')
})

test('a new public query entered before identity settles belongs only to its browser visit', async ({ page }) => {
  const matches = Array.from({ length: 9 }, (_, i) => i === 0 ? '海港' : '海港 ' + i)
  const body = await catalogModule([{ name: '小岛', albums: [
    ...matches.map(name => ({ name, systemTagIds: [2] })),
    { name: '雪山', systemTagIds: [2] },
    { name: '浮岛', systemTagIds: [0] },
  ] }])
  const delayed = body.replace('await accountSession.start()', `
    await new Promise(done => window.finishLogin = done)
    await accountSession.start()
  `)
  await serveCatalog(page, delayed, 'cn')
  await page.goto('/categories/manga')
  await page.waitForFunction(() => Reflect.has(window, 'finishLogin'))
  await expect(links(page)).toHaveCount(matches.length + 1)
  const input = page.getByRole('searchbox')
  await input.fill('海港')
  await expect(links(page)).toHaveText(matches)
  const seeAll = page.locator('[data-place=all-relevance]')
  await seeAll.press('Enter')
  await expect(page).toHaveURL('/categories/manga?section=relevance')
  await expect(input).toHaveValue('海港')
  await expect(links(page)).toHaveText(matches)
  await page.goBack()
  await expect(page).toHaveURL('/categories/manga')
  await expect(input).toHaveValue('海港')
  await expect(seeAll).toBeFocused()
  await expect(links(page)).toHaveText(matches)
  await page.getByRole('button', { name: /分类$/ }).click()
  await page.getByRole('link', { name: '相册', exact: true }).click()
  await expect(page).toHaveURL('/categories/album')
  await expect(input).toHaveValue('')
  await page.evaluate(() => Reflect.get(window, 'finishLogin')())
  await waitForFixtureOwner(page)
  await page.goBack()
  await expect(page).toHaveURL('/categories/manga')
  await expect(input).toHaveValue('海港')
  await expect(links(page)).toHaveText(matches)
  await page.evaluate(async () => {
    const { accountSession } = await import('/src/account/browser.ts' as string) as typeof import('../../src/account/browser')
    await accountSession.signIn('z'.repeat(32))
  })
  await waitForFixtureOwner(page, 'test-second-user')
  await expect(input).toHaveValue('')
  await expect(links(page)).toHaveCount(matches.length + 1)
})
