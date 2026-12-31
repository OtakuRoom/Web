import { expect, test, type Page } from '@playwright/test'
import { accountStorageKey } from '../../src/account/storage'
import { prepareCatalog } from './app-catalog'
import { sourceName as outsideSource } from './reader-actions'
import { fixtureAccountKey } from './personal-fixture'

// Observe only synthetic method names. The fixture has already debited the
// wallet when the test withholds a receipt from the real account client.
async function setup(page: Page, hold?: 'buy_scene' | 'user_detail') {
  const catalog = await prepareCatalog(page)
  const methods: string[] = []
  let deliver = () => {}
  const gate = new Promise<void>(resolve => { deliver = resolve })
  await page.exposeFunction('accountRequest', (method: string) => { methods.push(method) })
  await page.exposeFunction('accountReply', (method: string) => method === hold ? gate : undefined)
  await page.route('**/tests/media/app-art/network.ts', route => route.fulfill({
    contentType: 'text/javascript',
    body: `
      import { localClient as fixture } from '/tests/media/app-art/network.ts?fixture'
      export function localClient(issues) {
        return class extends fixture(issues) {
          async openUserChannel() {
            const channel = await super.openUserChannel()
            return { async request(method, ...args) {
              await window.accountRequest(method)
              const reply = await channel.request(method, ...args)
              if (method === 'buy_scene' || method === 'user_detail') await window.accountReply(method)
              return reply
            } }
          }
        }
      }
    `,
  }))
  return { catalog, methods, deliver }
}

async function blockAccount(page: Page) {
  const other = await page.context().newPage()
  await other.goto('/tests/media/fixtures/red.png')
  await other.evaluate(key => new Promise<void>((ready, reject) => {
    navigator.locks.request(key, () => new Promise<void>(release => {
      window.addEventListener('release-account', () => release(), { once: true })
      ready()
    })).catch(reject)
  }), accountStorageKey)
  await page.bringToFront()
  return async () => {
    // Drain any request queued before release, so a late sign-in or purchase
    // cannot be hidden behind a passing assertion.
    await other.evaluate(key => {
      window.dispatchEvent(new Event('release-account'))
      return navigator.locks.request(key, () => {})
    }, accountStorageKey)
    await other.close()
  }
}

const waiting = (page: Page) => page.evaluate(async key =>
  (await navigator.locks.query()).pending?.filter(lock => lock.name === key).length, accountStorageKey)
const purchases = (page: Page) => page.evaluate(() => Number(localStorage.getItem('test-purchases')))

async function expireWait(page: Page) {
  await expect.poll(() => waiting(page)).toBe(1)
  await page.clock.fastForward(5_500)
}

async function signOut(page: Page) {
  await page.locator('[data-intent=open-sign-out]').click()
  await page.locator('[data-intent=sign-out]').click()
}

test('a blocked startup creates no wallet until retry, and an expired switch cannot run later', async ({ page }) => {
  await page.clock.install()
  const { methods, catalog } = await setup(page)
  const releaseStartup = await blockAccount(page)
  await page.goto('/account/security')
  await expireWait(page)
  const retry = page.locator('[data-intent=retry-account]')
  await expect(retry).toBeEnabled()
  await releaseStartup()
  expect(methods).toEqual([])
  await retry.click()
  await expect(page.locator('.identity')).toContainText('test-user')
  expect(methods).toEqual(['connect', 'sign_in'])

  const releaseSwitch = await blockAccount(page)
  await page.locator('[data-intent=open-switch]').click()
  const input = page.locator('#private-sign-in-id')
  await input.fill('M'.repeat(32))
  await input.press('Enter')
  await expireWait(page)
  await expect(input).toBeFocused()
  await expect(input).toHaveValue('')
  await expect(page.locator('.identity')).toHaveCount(0)
  const resume = page.locator('[data-intent=resume-saved]')
  await expect(resume).toBeEnabled()
  await releaseSwitch()
  expect(methods).toEqual(['connect', 'sign_in'])
  await resume.click()
  await expect(page.locator('.identity')).toContainText('test-user')
  expect(await page.evaluate(async () => {
    const { accountStorage, accountStorageKey } = await import('/src/account/storage.ts' as string) as typeof import('../../src/account/storage')
    return JSON.parse((await accountStorage.getItem(accountStorageKey))!).account.signInId === 'x'.repeat(32)
  })).toBe(true)
  expect(catalog.outside).toEqual([])
})

test('an expired reading confirmation cannot debit when the other tab releases the lock', async ({ page }) => {
  await page.clock.install()
  const { methods, catalog } = await setup(page)
  await page.goto(catalog.scene)
  const read = page.getByTestId('confirm-scene')
  await expect(read).toBeEnabled()
  const release = await blockAccount(page)
  await read.click()
  await expireWait(page)
  // A failed authorization rechecks the ledger before offering recovery.
  await expireWait(page)
  const retry = page.getByRole('button', { name: '重试', exact: true })
  await expect(retry).toBeEnabled()
  await release()
  expect(methods).toEqual(['connect', 'sign_in'])
  expect(await purchases(page)).toBe(0)
  await retry.click()
  await expect(read).toBeEnabled()
  expect(await purchases(page)).toBe(0)
  await read.click()
  await expect(page.locator('.reader-action img')).toBeVisible()
  expect(await purchases(page)).toBe(1)
  expect(catalog.outside).toEqual([])
})

test('leaving the reader cancels a queued purchase without waiting for the lock deadline', async ({ page }) => {
  await page.clock.install()
  const { methods, catalog } = await setup(page)
  await page.goto(catalog.scene)
  const read = page.getByTestId('confirm-scene')
  await expect(read).toBeEnabled()
  const release = await blockAccount(page)
  await read.click()
  await expect.poll(() => waiting(page)).toBe(1)
  await page.getByRole('button', { name: '返回相册' }).click()
  await expect(page).toHaveURL(catalog.album + '&scene=' + catalog.sceneId)
  await expect.poll(() => waiting(page), { timeout: 2_000 }).toBe(0)
  await release()
  expect(methods).toEqual(['connect', 'sign_in'])
  expect(await purchases(page)).toBe(0)
})

test('a timed-out sign-out cannot disconnect an admitted purchase or revive a stale reader', async ({ page }) => {
  await page.clock.install()
  const { methods, catalog, deliver } = await setup(page, 'buy_scene')
  await page.goto(catalog.scene)
  await page.getByTestId('confirm-scene').click()
  await expect.poll(() => purchases(page)).toBe(1)
  await page.locator('.reader-balance').click()
  await page.locator('[data-place=security]').click()
  await signOut(page)
  await expireWait(page)
  const retry = page.locator('[data-intent=retry-account]')
  await expect(retry).toBeEnabled()
  expect(methods).toEqual(['connect', 'sign_in', 'ping', 'user_detail', 'buy_scene'])
  expect(await page.evaluate(key => navigator.locks.request(key, { ifAvailable: true }, lock => !!lock), accountStorageKey)).toBe(false)
  deliver()
  await page.evaluate(key => navigator.locks.request(key, () => {}), accountStorageKey)
  await expect(retry).toBeEnabled()
  expect(await purchases(page)).toBe(1)
  await retry.click()
  await expect(page.locator('.identity')).toContainText('test-user')
  await page.goto(catalog.scene)
  await expect(page.getByText(/此前已授权/)).toBeVisible()
  await expect(page.getByTestId('confirm-scene')).toHaveCount(0)
  expect(await purchases(page)).toBe(1)
  expect(catalog.outside).toEqual([])
})

test('a grant delivered before an overdue timer cannot sign out the user without a new confirmation', async ({ page }) => {
  await page.clock.install()
  const { methods } = await setup(page)
  await page.goto('/account/security')
  const identity = page.locator('.identity')
  await expect(identity).toContainText('test-user')
  const release = await blockAccount(page)
  await signOut(page)
  await expect.poll(() => waiting(page)).toBe(1)
  // Simulate a suspended tab resuming on the lock callback's task before
  // timers run. Neither the LockManager nor its abort handling is mocked.
  await page.evaluate(() => {
    const now = performance.now.bind(performance)
    Object.defineProperty(performance, 'now', { value: () => now() + 6_000 })
  })
  await release()
  const retry = page.locator('[data-intent=retry-account]')
  await expect(retry).toBeEnabled()
  expect(methods).toEqual(['connect', 'sign_in'])
  await retry.click()
  await expect(identity).toContainText('test-user')
  await signOut(page)
  const status = page.locator('.account-notice [role=status]')
  await expect(status).toHaveText('尚未登录')
  await page.reload()
  await expect(status).toHaveText('尚未登录')
  expect(methods.slice(-2)).toEqual(['sign_out', 'disconnect'])
})

test('removing a custom source in another tab narrows the open wallet without a balance request', async ({ page, context }) => {
  const manager = await context.newPage()
  const other = await setup(manager)
  const { catalog, methods } = await setup(page)
  // These two synthetic publishers are available only through explicit subscriptions.
  const [removed, retained] = catalog.names.slice(4, 6)
  await manager.goto('/tests/media/fixtures/red.png')
  await manager.evaluate(key => localStorage.removeItem(key), fixtureAccountKey('otakuroom-custom-sources-v1'))
  await manager.goto('/')
  await expect(manager.locator('.source-grid .source-name')).toHaveCount(1)
  for (const source of [removed, retained]) {
    await manager.getByRole('button', { name: '添加来源' }).click()
    await manager.getByRole('textbox', { name: '来源链接或 IPNS 地址' }).fill(source)
    await manager.getByRole('dialog').getByRole('button', { name: '添加', exact: true }).click()
    await expect(manager.locator('[data-place="' + source + '"]')).toBeVisible()
  }

  const key = 'otakuroom-pending-purchases-v1'
  const marker = (source: string, user = 'test-user') => JSON.stringify([user, source, 'marker-scene', 'marker-cid', 'scene'])
  const entries = JSON.stringify([marker(removed), marker(retained), marker(retained, 'other-user'), marker(outsideSource)])
  await manager.evaluate(async ({ key, entries }) => {
    const { accountStorage } = await import('/src/account/storage.ts' as string) as typeof import('../../src/account/storage')
    await accountStorage.setItem(key, entries)
  }, { key, entries })
  await manager.getByRole('button', { name: '管理订阅' }).click()
  await manager.locator('[data-intent="forget-' + removed + '"]').click()
  const confirm = manager.getByRole('dialog', { name: '取消订阅？' }).getByRole('button', { name: '取消订阅', exact: true })
  await expect(confirm).toBeEnabled()

  await page.bringToFront()
  await page.goto('/account')
  const wallet = page.locator('.account-wallet')
  await expect(page.locator('.profile')).toContainText('test-user')
  await expect(wallet).toContainText('本浏览器有 2 笔消费结果待确认')
  await confirm.click()
  await expect(confirm).toHaveCount(0)
  await expect(wallet).toContainText('本浏览器有 1 笔消费结果待确认')
  await expect(wallet).not.toContainText(/暂时无法读取|other-user|marker-scene|marker-cid|k51qzi/)
  expect(await page.evaluate(async key => {
    const { accountStorage } = await import('/src/account/storage.ts' as string) as typeof import('../../src/account/storage')
    return accountStorage.getItem(key)
  }, key)).toBe(entries)
  expect(methods).toEqual(['connect', 'sign_in'])
  expect(other.methods).toEqual(['connect', 'sign_in'])
  expect(await purchases(page)).toBe(0)
  expect([...catalog.outside, ...other.catalog.outside]).toEqual([])
  await manager.close()
})

const displayKey = 'otakuroom-undisplayed-grants-v1:test-user'
const displayMarkers = (page: Page) => page.evaluate(async key => {
  const { accountStorage } = await import('/src/account/storage.ts' as string) as typeof import('../../src/account/storage')
  return JSON.parse((await accountStorage.getItem(key)) ?? 'null') as string[] | null
}, displayKey)

async function queueDisplay(page: Page, { failures = 0, twoPages = false } = {}) {
  const reader = await setup(page)
  if (twoPages) {
    await page.route('**/_native-test/codec.js', route => route.fulfill({
      contentType: 'text/javascript',
      body: `
        window.decodeNativeTestScene = (_, bytes) => {
          const scene = JSON.parse(new TextDecoder().decode(bytes))
          scene.actions.push({ ...scene.actions[0], id: '1' })
          return JSON.stringify(scene)
        }
        window.resolveNativeTestAttachment = () => { throw Error('No synthetic attachments') }
      `,
    }))
  }
  await page.goto(reader.catalog.scene)
  const confirm = page.getByTestId('confirm-scene')
  await expect(confirm).toBeEnabled()
  const other = await page.context().newPage()
  const wallet = await setup(other, 'user_detail')
  await other.goto('/account')
  const balance = other.locator('.account-wallet strong')
  await expect(balance).toContainText('128')
  await page.bringToFront()
  for (const tab of [page, other]) expect(await tab.evaluate(() => document.visibilityState)).toBe('visible')
  const frames = failures ? await interceptDisplayWrites(page, failures) : []
  await confirm.click()
  await expect.poll(() => wallet.methods).toEqual(['connect', 'sign_in', 'ping', 'user_detail'])
  await expect(page.locator('.reader-action img')).toBeInViewport()
  await expect.poll(() => waiting(page)).toBe(1)
  const markers = await displayMarkers(page)
  expect(markers).toHaveLength(1)
  expect(JSON.parse(markers![0])).toEqual([
    'test-user', reader.catalog.sourceName, reader.catalog.sceneId, expect.any(String), 'scene',
  ])
  return { reader, wallet, other, balance, markers, frames }
}

test('one static frame settles after a visible second tab spends over five seconds refreshing its wallet', async ({ page }) => {
  const { reader, wallet, balance } = await queueDisplay(page)
  // Keep the real wallet RPC outstanding beyond the ordinary lock deadline.
  // No second frame, scroll or interaction should be needed to settle the first.
  await new Promise(resolve => setTimeout(resolve, 6_500))
  wallet.deliver()
  await expect(balance).toContainText('127')
  await expect.poll(() => displayMarkers(page)).toEqual([])
  await expect(page.locator('.reader-action img')).toBeInViewport()
  expect(reader.methods).toEqual(['connect', 'sign_in', 'ping', 'user_detail', 'buy_scene'])
  expect(await purchases(page)).toBe(1)
  await page.getByRole('button', { name: '返回相册' }).click()
  await expect(page).toHaveURL(reader.catalog.album + '&scene=' + reader.catalog.sceneId)
  expect([...reader.catalog.outside, ...wallet.catalog.outside]).toEqual([])
})

test('a changed credential for the same user cannot settle the original queued receipt', async ({ page }) => {
  const { wallet, other, markers } = await queueDisplay(page)
  // Simulate an identity commit in the current lock owner before a notification
  // reaches the reader. Matching the visible user ID alone is insufficient.
  await other.evaluate(async () => {
    const { accountStorage, accountStorageKey } = await import('/src/account/storage.ts' as string) as typeof import('../../src/account/storage')
    const record = JSON.parse((await accountStorage.getItem(accountStorageKey))!)
    record.account.signInId = 'Z'.repeat(32)
    await accountStorage.setItem(accountStorageKey, JSON.stringify(record))
  })
  wallet.deliver()
  await page.evaluate(key => navigator.locks.request(key, () => {}), accountStorageKey)
  expect(await displayMarkers(page)).toEqual(markers)
  expect(await purchases(page)).toBe(1)
})

test('a queued frame cannot settle a revoked source', async ({ page }) => {
  const { reader, wallet, markers } = await queueDisplay(page)
  await page.evaluate(async source => {
    const { accountSession } = await import('/src/account/browser.ts' as string) as typeof import('../../src/account/browser')
    accountSession.revokeReadingGrants(source)
  }, reader.catalog.sourceName)
  wallet.deliver()
  await page.evaluate(key => navigator.locks.request(key, () => {}), accountStorageKey)
  expect(await displayMarkers(page)).toEqual(markers)
  expect(await purchases(page)).toBe(1)
})

test('a display request expires after five minutes and cannot clear its hold on a late lock grant', async ({ page }) => {
  await page.clock.install()
  const { wallet, markers } = await queueDisplay(page)
  await page.clock.fastForward(4 * 60_000)
  expect(await waiting(page)).toBe(1)
  await page.clock.fastForward(61_000)
  await expect.poll(() => waiting(page)).toBe(0)
  wallet.deliver()
  await page.evaluate(key => navigator.locks.request(key, () => {}), accountStorageKey)
  expect(await displayMarkers(page)).toEqual(markers)
  expect(await purchases(page)).toBe(1)
})

async function failDisplayWrites(page: Page, failures: number, signOutOnFailure = false) {
  const { catalog, methods } = await setup(page)
  await page.goto(catalog.scene)
  const read = page.getByTestId('confirm-scene')
  await expect(read).toBeEnabled()
  const frames = await interceptDisplayWrites(page, failures, signOutOnFailure)
  await read.click()
  return { methods, frames }
}

async function interceptDisplayWrites(page: Page, failures: number, signOutOnFailure = false) {
  const frames: number[] = []
  await page.exposeFunction('failDisplayWrite', (frame: number) => frames.push(frame) <= failures)
  await page.evaluate(async ({ key, signOutOnFailure }) => {
    const { accountSession } = await import('/src/account/browser.ts' as string) as typeof import('../../src/account/browser')
    const { accountStorage } = await import('/src/account/storage.ts' as string) as typeof import('../../src/account/storage')
    // Observe frame captures without transferring any grant or identity data.
    const capture = accountSession.displayConfirmation.bind(accountSession)
    let frame = 0
    accountSession.displayConfirmation = (...args) => {
      frame++
      return capture(...args)
    }
    const save = accountStorage.setItem
    const fixture = window as typeof window & { failDisplayWrite(frame: number): Promise<boolean> }
    accountStorage.setItem = async (name, value) => {
      if (name === key && value === '[]' && await fixture.failDisplayWrite(frame)) {
        if (signOutOnFailure) void accountSession.signOut()
        throw Error('Temporary write failure.')
      }
      await save(name, value)
    }
  }, { key: displayKey, signOutOnFailure })
  return frames
}

test('a transient display write failure retries only the original receipt without another purchase', async ({ page }) => {
  const { methods, frames } = await failDisplayWrites(page, 1)
  await expect(page.locator('.reader-action img')).toBeInViewport()
  await expect.poll(() => displayMarkers(page)).toEqual([])
  expect(frames).toEqual([1, 1])
  expect(methods).toEqual(['connect', 'sign_in', 'ping', 'user_detail', 'buy_scene'])
  expect(await purchases(page)).toBe(1)
})

test('signing out during a failed display write prevents stale cleanup on retry', async ({ page }) => {
  const { methods, frames } = await failDisplayWrites(page, 1, true)
  await expect.poll(() => methods.at(-1)).toBe('disconnect')
  await page.evaluate(key => navigator.locks.request(key, () => {}), accountStorageKey)
  expect(await displayMarkers(page)).toHaveLength(1)
  expect(frames).toEqual([1])
  expect(await purchases(page)).toBe(1)
})

test('repeated display write failures preserve the page and offer a local-only manual retry', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const { methods, frames } = await failDisplayWrites(page, 2)
  const warning = page.locator('.receipt-warning[role=alert]')
  await expect(warning).toContainText('请保留此标签页')
  const retry = warning.getByRole('button', { name: '重试保存' })
  await expect(retry).toBeInViewport({ ratio: 1 })
  await expect(page.locator('.reader-action img')).toBeInViewport()
  expect(frames).toEqual([1, 1])
  expect(await displayMarkers(page)).toHaveLength(1)
  await retry.click()
  await expect(warning).toHaveCount(0)
  expect(await displayMarkers(page)).toEqual([])
  expect(frames).toEqual([1, 1, 1])
  expect(methods).toEqual(['connect', 'sign_in', 'ping', 'user_detail', 'buy_scene'])
  expect(await purchases(page)).toBe(1)
})

async function startPaidSlides(page: Page) {
  const play = page.getByRole('button', { name: '幻灯片', exact: true })
  await play.click()
  const sheet = page.getByRole('dialog', { name: '幻灯片' })
  await sheet.getByRole('checkbox').check()
  await sheet.getByRole('button', { name: '开始播放' }).click()
  await expect(page.getByRole('button', { name: '停止幻灯片' })).toBeVisible()
  return { play, sheet }
}

test('a paid slideshow cannot leave a scene before its visible receipt is saved', async ({ page }) => {
  await page.clock.install()
  const { reader, wallet, balance, markers, frames } = await queueDisplay(page, { failures: 2 })
  const { play, sheet } = await startPaidSlides(page)
  // Hold the wallet RPC beyond the default four-second slide duration.
  await new Promise(resolve => setTimeout(resolve, 6_500))
  wallet.deliver()
  await expect(balance).toContainText('127')
  await expect.poll(() => frames).toEqual([1, 1])
  await expect(page).toHaveURL(reader.catalog.scene)
  expect(await displayMarkers(page)).toEqual(markers)
  expect(await purchases(page)).toBe(1)
  const warning = page.locator('.receipt-warning[role=alert]')
  await expect(warning).toContainText('请保留此标签页')
  await warning.getByRole('button', { name: '重试保存' }).click()
  await expect(warning).toHaveCount(0)
  await expect(play).toHaveAttribute('aria-pressed', 'false')
  await page.clock.fastForward(9_000)
  await expect(page).toHaveURL(reader.catalog.scene)
  await expect(page.locator('.reader-action img')).toBeInViewport()
  expect(await displayMarkers(page)).toEqual([])
  expect(frames).toEqual([1, 1, 1])
  expect(reader.methods).toEqual(['connect', 'sign_in', 'ping', 'user_detail', 'buy_scene'])
  expect(await purchases(page)).toBe(1)
  await play.click()
  await expect(sheet.getByRole('checkbox')).not.toBeChecked()
})

test('a pending save permits same-scene slideshow and manual page turns but stops at the boundary', async ({ page }) => {
  await page.clock.install()
  const { reader, wallet } = await queueDisplay(page, { twoPages: true })
  const position = page.locator('.reader-progress')
  await expect(position).toHaveText('1 / 2')
  const { play } = await startPaidSlides(page)
  await page.clock.fastForward(4_300)
  await expect(position).toHaveText('2 / 2')
  await expect(page.locator('.reader-action img')).toBeInViewport()
  await page.clock.runFor(4_300)
  await expect(page).toHaveURL(reader.catalog.scene)
  await expect(play).toHaveAttribute('aria-pressed', 'false')
  await page.locator('[data-intent=previous-page]').click()
  await expect(position).toHaveText('1 / 2')
  await page.locator('[data-intent=next-page]').click()
  await expect(position).toHaveText('2 / 2')
  wallet.deliver()
  await expect.poll(() => displayMarkers(page)).toEqual([])
  await page.clock.fastForward(9_000)
  await expect(page).toHaveURL(reader.catalog.scene)
  expect(await purchases(page)).toBe(1)
})

test('the local wallet check reports a slow lock and only retries the ledger', async ({ page }) => {
  await page.clock.install()
  const { methods, catalog } = await setup(page)
  await page.goto(catalog.album)
  await expect(page.locator('.scene-grid li')).toHaveCount(36)
  await expect(page.locator('.account-enter')).toContainText('128')
  const release = await blockAccount(page)
  await page.locator('.account-enter').click()
  await expect(page.locator('.account-wallet')).toBeVisible()
  await expect.poll(() => waiting(page)).toBe(1)
  await page.clock.fastForward(2_000)
  await expect(page.getByText('正在核对本浏览器的消费状态…')).toBeVisible()
  await page.clock.fastForward(3_500)
  await expect(page.getByText('暂时无法读取本浏览器的消费状态。')).toBeVisible()
  await release()
  await page.locator('.account-wallet').getByRole('button', { name: '重试' }).click()
  await expect(page.locator('.account-wallet [role=status]')).toHaveCount(0)
  expect(methods).toEqual(['connect', 'sign_in'])
  expect(await purchases(page)).toBe(0)
  expect(catalog.outside).toEqual([])
})
