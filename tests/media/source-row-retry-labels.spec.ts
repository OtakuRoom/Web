import { expect, test } from '@playwright/test'
import { prepareCatalog } from './app-catalog'
import { purchases } from './reader-actions'

test('failed source rows have distinct retry names and keyboard retry affects only the chosen row', async ({ page }) => {
  const catalog = await prepareCatalog(page, { locale: 'en', fixed: 'multiple' })
  const [unnamed, first, second, long, missing, ordinary] = [0, 1, 2, 3, 6, 7].map(index => catalog.names[index])
  const longTitle = 'Long catalog '.repeat(14)
  const names = [unnamed, first, second, long, missing, ordinary]
  await page.route(url => url.hostname === '127.0.0.1' && url.pathname === '/config.json', route =>
    route.fulfill({ json: { sources: names } }))
  await page.route('**/tests/media/app-art/network.ts', route => route.fulfill({
    contentType: 'text/javascript',
    body: `
      import { localClient as fixture } from '/tests/media/app-art/network.ts?fixture'
      const titles = ['', 'Shared library', 'Shared library', ${JSON.stringify(longTitle)}]
      export const localClient = issues => {
        const missing = issues[6].manifest.sourceAddress
        window.failedRetryRows = [missing]
        window.retryRowCalls = {}
        return class extends fixture(issues.map((issue, index) => ({
          ...issue, name: titles[index] ?? issue.name,
        }))) {
          async resolveName(name, options) {
            window.retryRowCalls[name] = (window.retryRowCalls[name] ?? 0) + 1
            if (window.failedRetryRows.includes(name)) throw new DOMException('Synthetic timeout', 'TimeoutError')
            return super.resolveName(name, options)
          }
        }
      }
    `,
  }))
  await page.goto('/')
  const directory = page.locator('.subscriptions .source-grid')
  const links = directory.locator('a.source-name')
  const retry = (label: string) => directory.getByRole('button', { name: label, exact: true })
  const title = catalog.titles[7]
  await expect(directory).toHaveAttribute('aria-busy', 'false')
  await expect(links).toHaveText([unnamed, 'Shared library', 'Shared library', longTitle, title])
  await expect(retry('Retry · ' + missing)).toBeVisible()

  await page.evaluate(addresses => Reflect.set(window, 'failedRetryRows', addresses), names)
  await page.locator('.subscriptions').getByRole('button', { name: 'Refresh', exact: true }).click()
  await expect(directory).toHaveAttribute('aria-busy', 'false')
  const labels = [
    'Retry · ' + unnamed, 'Retry · Shared library · ' + first, 'Retry · Shared library · ' + second,
    'Retry · ' + long, 'Retry · ' + missing, 'Retry · ' + title,
  ]
  for (const label of labels) {
    await expect(retry(label)).toHaveCount(1)
    await expect(retry(label)).toBeVisible()
  }

  const reads = () => page.evaluate(() => Reflect.get(window, 'retryRowCalls') as Record<string, number>)
  const before = await reads()
  await page.evaluate(address => Reflect.set(window, 'failedRetryRows',
    (Reflect.get(window, 'failedRetryRows') as string[]).filter(value => value !== address)), second)
  await retry(labels[2]).press('Enter')
  await expect(directory).toHaveAttribute('aria-busy', 'false')
  await expect(retry(labels[2])).toHaveCount(0)
  for (const label of labels.filter((_, index) => index !== 2)) await expect(retry(label)).toBeVisible()
  expect(await reads()).toEqual({ ...before, [second]: before[second] + 1 })
  expect(await purchases(page)).toBe(0)
  expect(catalog.outside).toEqual([])
})
