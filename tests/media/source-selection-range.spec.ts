import { expect, test } from '@playwright/test'
import { prepareCatalog } from './app-catalog'
import { fixtureAccountKey, waitForFixtureOwner } from './personal-fixture'
import { purchases } from './reader-actions'

test('Shift selects a range of current saved subscriptions, without removing or carrying a stale anchor', async ({ page, context }) => {
  const catalog = await prepareCatalog(page, { locale: 'en' })
  const initial = catalog.names.slice(1, 6)
  const [a, restricted, b, c, d] = initial
  const key = fixtureAccountKey('otakuroom-custom-sources-v1')
  // The synthetic restriction hides the catalog card, not the user's saved address.
  await page.route('**/tests/media/app-art/network.ts', route => route.fulfill({
    contentType: 'text/javascript',
    body: `
      import { localClient as fixture } from '/tests/media/app-art/network.ts?fixture'
      import { p2p as policy } from '/src/content/schema/user.static.js'
      export const localClient = issues => class extends fixture(issues) {
        observeOperation(listener) {
          super.observeOperation(bytes => {
            if (!bytes) return listener(bytes)
            const operation = policy.Operation.decode(bytes)
            operation.source.blockedViewAndAdd = [...operation.source.blockedViewAndAdd, issues[2].manifest.sourceAddress]
            listener(policy.Operation.encode(operation).finish())
          })
        }
      }
    `,
  }))
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/')
  await waitForFixtureOwner(page)
  const grid = page.locator('.source-grid')
  await expect(grid).toHaveAttribute('aria-busy', 'false')
  await expect(grid.locator('a.source-name')).toHaveText([catalog.titles[0], catalog.titles[1], catalog.titles[3], catalog.titles[4], catalog.titles[5]])
  const trigger = page.getByRole('button', { name: 'Manage subscriptions', exact: true })
  await trigger.click()
  const dialog = page.getByRole('dialog', { name: 'Manage subscriptions', exact: true })
  const boxes = dialog.getByRole('checkbox')
  const box = (id: string) => dialog.locator('input[type="checkbox"][value="' + id + '"]')
  const listed = () => boxes.evaluateAll(items => items.map(item => (item as HTMLInputElement).value))
  const chosen = () => boxes.evaluateAll(items => items.filter(item => (item as HTMLInputElement).checked)
    .map(item => (item as HTMLInputElement).value))
  const saved = () => page.evaluate(key => JSON.parse(localStorage.getItem(key)!), key)
  const clear = dialog.getByRole('button', { name: 'Clear selection', exact: true })
  const confirmation = page.getByRole('dialog', { name: 'Unsubscribe?', exact: true })
  const shift = (id: string) => box(id).click({ modifiers: ['Shift'] })

  await expect(dialog.getByRole('button', { name: 'Select all', exact: true })).toBeEnabled()
  await expect.poll(listed).toEqual(initial)
  await expect(box(restricted)).toBeEnabled()
  await box(a).press('Space')
  await expect.poll(chosen).toEqual([a])
  await shift(c)
  await expect.poll(chosen).toEqual([a, restricted, b, c])
  await expect(box(c)).toBeFocused()
  // A selected endpoint must remain selected when the visible range shrinks.
  await shift(b)
  await expect.poll(chosen).toEqual([a, restricted, b])
  await expect(box(b)).toBeChecked()
  await expect(confirmation).toHaveCount(0)
  expect(await saved()).toEqual(initial)

  await dialog.getByRole('button', { name: 'Unsubscribe (3)', exact: true }).press('Enter')
  await expect(confirmation).toContainText('Unsubscribe from 3 sources?')
  await expect(confirmation.getByText(restricted, { exact: true })).toBeVisible()
  await confirmation.getByRole('button', { name: 'Cancel', exact: true }).press('Enter')
  await expect(confirmation).toHaveCount(0)
  await shift(d)
  await expect.poll(chosen).toEqual([a, restricted, b, d])
  expect(await saved()).toEqual(initial)

  await clear.click()
  await expect.poll(chosen).toEqual([])
  await shift(c)
  await expect.poll(chosen).toEqual([c])
  await box(a).click()
  await expect.poll(chosen).toEqual([a, c])
  // Simulate another tab's ordinary saved-list change, including the old
  // anchor returning in a different position. It must not become the anchor again.
  const other = await context.newPage()
  const otherCatalog = await prepareCatalog(other, { locale: 'en' })
  await other.goto('/config.json')
  const save = (rows: string[]) => other.evaluate(({ key, rows }) => localStorage.setItem(key, JSON.stringify(rows)), { key, rows })
  await save([restricted, b, c, d])
  await expect.poll(listed).toEqual([restricted, b, c, d])
  await expect.poll(chosen).toEqual([c])
  const reordered = [restricted, b, c, d, a]
  await save(reordered)
  await expect.poll(listed).toEqual(reordered)
  await expect.poll(chosen).toEqual([c])
  await shift(b)
  await expect.poll(chosen).toEqual([b, c])
  await expect(confirmation).toHaveCount(0)
  expect(await saved()).toEqual(reordered)

  await dialog.getByRole('button', { name: 'Done', exact: true }).click()
  await expect(dialog).toHaveCount(0)
  await trigger.click()
  await expect.poll(chosen).toEqual([])
  await shift(d)
  await expect.poll(chosen).toEqual([d])
  expect(await saved()).toEqual(reordered)
  expect(await purchases(page)).toBe(0)
  expect(catalog.outside).toEqual([])
  expect(otherCatalog.outside).toEqual([])
  await other.close()
})
