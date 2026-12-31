import { expect, test, type Page } from '@playwright/test'
import { prepareCatalog } from './app-catalog'
import { holdAccount, purchases } from './reader-actions'
import { fixtureAccountKey, waitForFixtureOwner } from './personal-fixture'

async function subscriptions(page: Page) {
  const catalog = await prepareCatalog(page)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  const links = page.locator('.source-grid a')
  await expect(links).toHaveText(catalog.titles.slice(0, 6))
  await expect(page.locator('.subscriptions')).toHaveAttribute('data-loading', 'false')
  // Count actual name lookups, including cache hits, at the synthetic transport.
  await page.evaluate(async () => {
    const { network } = await import('/src/app/connection.ts' as string) as typeof import('../../src/app/connection')
    const client = await network()
    const resolve = client.resolveName.bind(client)
    const reads: string[] = []
    client.resolveName = (name, options) => {
      reads.push(name)
      return resolve(name, options)
    }
    Reflect.set(window, 'reads', reads)
  })
  const reads = () => page.evaluate(() => Reflect.get(window, 'reads') as string[])
  return { ...catalog, links, reads }
}

for (const mode of ['read', 'parse']) test('a subscription ' + mode + ' failure is not an empty saved list', async ({ page }) => {
  const catalog = await prepareCatalog(page)
  const key = fixtureAccountKey('otakuroom-custom-sources-v1')
  await page.addInitScript(({ key, mode }) => {
    Reflect.set(window, 'unreadableSubscriptions', true)
    const get = Storage.prototype.getItem
    Storage.prototype.getItem = function (name) {
      if (name === key && Reflect.get(window, 'unreadableSubscriptions')) {
        if (mode === 'read') throw new DOMException('Unavailable', 'SecurityError')
        return '{'
      }
      return get.call(this, name)
    }
  }, { key, mode })
  await page.goto('/')
  await waitForFixtureOwner(page)
  const links = page.locator('.source-grid a')
  const notice = page.getByRole('status').filter({ hasText: '暂时无法读取本机订阅。' })
  const add = page.getByRole('button', { name: '添加来源' })
  const manage = page.getByRole('button', { name: '管理订阅' })
  await expect(notice).toBeVisible()
  await expect(links).toHaveText(catalog.titles.slice(0, 1))
  await expect(add).toBeDisabled()
  await expect(manage).toHaveCount(0)

  const retry = notice.getByRole('button', { name: '重试读取订阅' })
  await retry.focus()
  await retry.press('Enter')
  await expect(retry).toBeFocused()
  await expect(notice).toBeVisible()
  await expect(add).toBeDisabled()

  await page.evaluate(() => Reflect.set(window, 'unreadableSubscriptions', false))
  await retry.press('Enter')
  await expect(notice).toHaveCount(0)
  await expect(links).toHaveText(catalog.titles.slice(0, 6))
  await expect(add).toBeEnabled()
  await expect(add).toBeFocused()
  await expect(manage).toBeVisible()
  expect(await page.evaluate(key => JSON.parse(localStorage.getItem(key)!), key)).toEqual(catalog.names.slice(1, 6))

  // An actually empty saved list is distinct from the unreadable snapshot.
  await page.evaluate(async key => {
    localStorage.removeItem(key)
    const { refreshSubscriptions } = await import('/src/catalog/subscriptions.ts' as string)
    refreshSubscriptions()
  }, key)
  await expect(links).toHaveText(catalog.titles.slice(0, 1))
  await expect(notice).toHaveCount(0)
  await expect(add).toBeEnabled()
  await expect(manage).toHaveCount(0)
  expect(await purchases(page)).toBe(0)
  expect(catalog.outside).toEqual([])
})

test('editing a subscription rechecks only added names and drops even permitted off-grid observations', async ({ page }) => {
  const { names, titles, links, reads, outside } = await subscriptions(page)
  const removed = names[5]
  const suggested = names[6]
  await page.evaluate(async name => {
    const { loadSourceSummary } = await import('/src/app/runtime.ts' as string)
    await loadSourceSummary(name, new AbortController().signal)
  }, suggested)
  await page.getByRole('button', { name: '管理订阅' }).click()
  await page.locator('[data-intent="forget-' + removed + '"]').click()
  await page.locator('[data-intent="confirm-remove"]').click()
  await expect(links).toHaveText(titles.slice(0, 5))
  await expect(page.locator('.subscriptions')).toHaveAttribute('data-loading', 'false')
  expect(await reads()).toEqual([suggested])
  expect(await page.evaluate(async ([removed, suggested]) => {
    const { previewSourceNames } = await import('/src/app/runtime.ts' as string)
    const { observedPublication } = await import('/src/catalog/snapshots.ts' as string)
    return [removed, suggested].map(name => [previewSourceNames().includes(name), observedPublication(name)])
  }, [removed, suggested])).toEqual([[false, undefined], [true, undefined]])

  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: '添加来源' }).click()
  await page.getByRole('textbox').fill(removed)
  await page.locator('[data-intent="commit-add-source"]').click()
  await expect(links).toHaveText(titles.slice(0, 6))
  expect(await reads()).toEqual([suggested, removed])
  expect(await purchases(page)).toBe(0)
  expect(outside).toEqual([])
})

// Apply the latest stored list through the same synchronization used by
// cross-tab storage events, without requiring a second network client.
async function synchronize(page: Page, subscriptions: string[]) {
  return page.evaluate(async ({ key, names }) => {
    const { refreshSubscriptions } = await import('/src/catalog/subscriptions.ts' as string)
    const { sourceCatalogRevision } = await import('/src/app/runtime.ts' as string)
    const before = sourceCatalogRevision.value
    localStorage.setItem(key, JSON.stringify(names))
    refreshSubscriptions()
    return sourceCatalogRevision.value - before
  }, { key: fixtureAccountKey('otakuroom-custom-sources-v1'), names: subscriptions })
}

test('a removed recommendation stays allowed but resubscribing must resolve it again', async ({ page }) => {
  const { names, titles, links, reads, outside } = await subscriptions(page)
  const featured = names[1]
  expect(await synchronize(page, names.slice(2, 6))).toBe(0)
  await expect(links).toHaveText([titles[0], ...titles.slice(2, 6)])
  expect(await reads()).toEqual([])
  expect(await page.evaluate(async name => {
    const { observedPublication } = await import('/src/catalog/snapshots.ts' as string)
    return observedPublication(name)?.verified
  }, featured)).toBe(true)
  expect(await synchronize(page, names.slice(1, 6))).toBe(0)
  await expect(links).toHaveText(titles.slice(0, 6))
  expect(await reads()).toEqual([featured])
  expect(await purchases(page)).toBe(0)
  expect(outside).toEqual([])
})

async function holdLookups(page: Page, active: string[]) {
  await page.evaluate(async held => {
    const { network } = await import('/src/app/connection.ts' as string) as typeof import('../../src/app/connection')
    const client = await network()
    const resolve = client.resolveName.bind(client)
    const signals = new Map<string, AbortSignal>()
    const gate = new Promise<void>(release => Reflect.set(window, 'releaseReads', release))
    Reflect.set(window, 'heldReads', signals)
    client.resolveName = async (name, options) => {
      const path = await resolve(name, options)
      if (held.includes(name)) {
        if (!options?.signal) throw Error('Missing lookup signal')
        signals.set(name, options.signal)
        await gate
      }
      return path
    }
  }, active)
  return {
    ready: () => page.waitForFunction(count => Reflect.get(window, 'heldReads').size === count, active.length),
    aborted: () => page.evaluate(keys => keys.map(key => Reflect.get(window, 'heldReads').get(key).aborted), active),
    release: () => page.evaluate(() => Reflect.get(window, 'releaseReads')()),
  }
}

test('detaching recommendations cancels only their active and queued reads without revising the catalog', async ({ page }) => {
  const { names, titles, links, reads, outside } = await subscriptions(page)
  const custom = names.slice(4, 6)
  expect(await synchronize(page, custom)).toBe(0)
  const active = [...names.slice(1, 4), names[6]]
  const queued = names.slice(7)
  const held = await holdLookups(page, active)
  expect(await synchronize(page, [...custom, ...active, ...queued])).toBe(0)
  await held.ready()
  expect((await reads()).sort()).toEqual([...active].sort())

  // One freed slot must serve the last publisher even while all three
  // neighbors are held. The first queued name is no longer selected.
  expect(await synchronize(page, [...custom, ...active.slice(1), queued[1]])).toBe(0)
  expect(await held.aborted()).toEqual([true, false, false, false])
  await expect(links).toHaveText([titles[0], titles[4], titles[5], titles[8]])
  expect((await reads()).sort()).toEqual([...active, queued[1]].sort())
  await held.release()
  await expect(page.locator('.subscriptions')).toHaveAttribute('data-loading', 'false')
  await expect(links).toHaveText([titles[0], titles[4], titles[5], titles[2], titles[3], titles[6], titles[8]])

  expect(await synchronize(page, [...custom, ...active, ...queued])).toBe(0)
  await expect(links).toHaveCount(9)
  expect((await reads()).sort()).toEqual([...active, ...queued, active[0]].sort())
  expect(await purchases(page)).toBe(0)
  expect(outside).toEqual([])
})

test('changing membership during an unresolved lookup cancels it and rechecks the directory', async ({ page }) => {
  const { names, titles, links, reads, outside } = await subscriptions(page)
  const held = await holdLookups(page, [names[6]])
  expect(await synchronize(page, names.slice(1, 7))).toBe(0)
  await held.ready()
  expect(await synchronize(page, names.slice(1, 5))).toBe(1)
  expect(await held.aborted()).toEqual([true])
  await held.release()
  await expect(links).toHaveText(titles.slice(0, 5))
  await expect(page.locator('.subscriptions')).toHaveAttribute('data-loading', 'false')
  expect((await reads()).sort()).toEqual([names[6], ...names.slice(0, 5)].sort())
  expect(await purchases(page)).toBe(0)
  expect(outside).toEqual([])
})

test('after leaving subscriptions a changed catalog cancels an ordinary selection waiting for the account lock', async ({ page }) => {
  const { names, links, albumTitle, scene, outside } = await subscriptions(page)
  await links.first().click()
  await page.getByRole('link', { name: albumTitle }).first().click()
  const card = page.locator('.scene-grid a[href="' + scene + '"]')
  await expect(card).toBeVisible()
  const release = await holdAccount(page)
  await card.press('Enter')
  await expect(page).toHaveURL(scene)
  await expect(page.locator('.reader-access [role=status]')).toBeVisible()
  expect(await synchronize(page, names.slice(1, 5))).toBe(1)
  await release()
  await expect(page.getByTestId('confirm-scene')).toBeEnabled()
  expect(await purchases(page)).toBe(0)
  expect(outside).toEqual([])
})

test('dropping and re-adding a custom publisher at home cannot revive a revoked grant on Forward', async ({ page }) => {
  const { names, links, outside } = await subscriptions(page)
  await links.nth(5).press('Enter')
  await page.locator('.album-tile a').first().press('Enter')
  await page.locator('.scene-grid a').first().press('Enter')
  const image = page.locator('.reader-stage img')
  await expect(image).toBeInViewport()
  const scene = page.url()
  await expect.poll(() => page.evaluate(() => localStorage.getItem('otakuroom-last-read-v1:"test-user"'))).toContain('/scene/')
  expect(await purchases(page)).toBe(1)
  await page.goBack()
  await page.goBack()
  await page.goBack()
  await expect(links).toHaveCount(6)
  await expect(page.locator('.subscriptions')).toHaveAttribute('data-loading', 'false')
  expect(await synchronize(page, names.slice(1, 5))).toBe(1)
  await expect(links).toHaveCount(5)
  expect(await synchronize(page, names.slice(1, 6))).toBe(1)
  await expect(links).toHaveCount(6)
  await page.goForward()
  await page.goForward()
  await page.goForward()
  await expect(page).toHaveURL(scene)
  await expect(page.getByTestId('confirm-scene')).toBeEnabled()
  await expect(image).toHaveCount(0)
  expect(await purchases(page)).toBe(1)
  expect(outside).toEqual([])
})
