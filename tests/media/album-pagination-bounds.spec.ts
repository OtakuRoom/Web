import { expect, test } from '@playwright/test'
import { catalogModule, serveCatalog } from './catalog-fixture'
import { waitForFixtureOwner } from './personal-fixture'
import { purchases } from './reader-actions'

test('one last album on page two returns to a full first page and filters down to exactly 60', async ({ page }) => {
  const albums = Array.from({ length: 61 }, (_, i) => ({
    identity: 'boundary-' + i,
    name: 'Boundary album ' + (i + 1),
    sceneNum: i === 60 ? 1 : 2,
    systemTagIds: [0],
  }))
  const names = albums.map(album => album.name)
  const outside: string[] = []
  page.on('request', request => {
    const url = new URL(request.url())
    if (['http:', 'https:'].includes(url.protocol) && url.hostname !== '127.0.0.1') outside.push(url.hostname)
  })
  await serveCatalog(page, await catalogModule([{ name: 'Boundary catalog', albums }]))
  await page.goto('/search')
  await waitForFixtureOwner(page)
  await expect(page.locator('.search-view')).toHaveAttribute('aria-busy', 'false')

  const titles = page.locator('.album-grid .card-meta strong')
  const heading = page.locator('.grid-heading')
  const pagination = page.locator('.pagination')
  const previous = pagination.getByRole('button', { name: 'Previous page', exact: true })
  const next = pagination.getByRole('button', { name: 'Next page', exact: true })
  await expect(heading.locator('.muted')).toHaveText('61')
  await expect(titles).toHaveText(names.slice(0, 60))
  await expect(pagination.locator(':scope > span')).toHaveText('1 / 2')
  await expect(previous).toBeDisabled()
  await next.click()
  await expect(page).toHaveURL('/search?page=2')
  await expect(titles).toHaveText([names[60]])
  await expect(pagination.locator(':scope > span')).toHaveText('2 / 2')
  await expect(next).toBeDisabled()
  await expect(previous).toBeEnabled()
  await expect(heading).toBeFocused()

  await previous.click()
  await expect(page).toHaveURL('/search')
  await expect(titles).toHaveText(names.slice(0, 60))
  await expect(heading).toBeFocused()
  await next.click()
  await expect(page).toHaveURL('/search?page=2')
  await expect(titles).toHaveText([names[60]])

  const trigger = page.locator('.filter-trigger')
  await trigger.click()
  const dialog = page.getByRole('dialog', { name: 'Advanced Search', exact: true })
  await dialog.getByRole('spinbutton', { name: 'Minimum scenes' }).fill('2')
  await dialog.getByRole('button', { name: 'Apply', exact: true }).click()
  await expect(page).toHaveURL('/search')
  await expect(titles).toHaveText(names.slice(0, 60))
  await expect(pagination).toHaveCount(0)
  await expect(trigger).toBeFocused()
  expect(await purchases(page)).toBe(0)
  expect(outside).toEqual([])
})
