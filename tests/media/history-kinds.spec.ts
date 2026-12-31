import { expect, test, type Page } from '@playwright/test'
import { peerIdFromString } from '@libp2p/peer-id'
import { base36 } from 'multiformats/bases/base36'
import { CID } from 'multiformats/cid'
import { prepareCatalog } from './app-catalog'
import { holdAccount, ordinaryScene, purchases } from './reader-actions'
import { fixtureAccountKey } from './personal-fixture'

const key = fixtureAccountKey('otakuroom-history')
const progress = 'otakuroom-last-read-v1:"test-user"'

async function openHistory(page: Page) {
  await page.locator('.reader-options').click()
  await page.getByRole('dialog').getByRole('link', { name: '历史记录' }).click()
  await expect(page).toHaveURL('/history')
}

test('a locked visit opens its album for free and only explicit selection unlocks the scene', async ({ page }) => {
  const catalog = await prepareCatalog(page)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(catalog.scene)
  const consent = page.getByTestId('confirm-scene')
  await expect(consent).toBeEnabled()
  await openHistory(page)
  const card = page.locator('.saved-list .record a')
  const visit = page.locator('.saved-list details a')
  await expect(card).toHaveAttribute('href', catalog.album)
  await expect(card).toHaveText(catalog.albumTitle)
  await expect(visit).toHaveAttribute('href', catalog.scene)
  await expect(visit).toBeHidden()
  await expect(page.getByText('继续阅读')).toHaveCount(0)
  await card.press('Enter')
  await expect(page).toHaveURL(catalog.album)
  await expect(page.locator('.scene-grid li')).toHaveCount(36)
  await expect(consent).toHaveCount(0)
  expect(await purchases(page)).toBe(0)
  await page.goBack()
  await expect(card).toBeFocused()
  await page.locator('.saved-list summary').click()
  await expect(visit).toBeVisible()
  await visit.press('Enter')
  await expect(page).toHaveURL(catalog.scene)
  await ordinaryScene(page, 0)
  await expect.poll(() => page.evaluate(key => JSON.parse(localStorage.getItem(key) ?? '{}').path, progress)).toBe(catalog.scene)
  await page.goBack()
  await expect(visit).toBeFocused()
  await page.getByRole('button', { name: '场景历史记录' }).click()
  await expect(card).toHaveAttribute('href', catalog.scene)
  await expect(card).toContainText(catalog.sceneTitle)
  await expect(page.getByText('继续阅读')).toHaveCount(0)
  expect(await page.evaluate(key => [JSON.parse(localStorage.getItem(key) ?? '{}').path, localStorage.getItem('test-purchases')], progress))
    .toEqual([catalog.scene, '1'])
  expect(catalog.outside).toEqual([])
})

test('history separates the last displayed page from a newer unpurchased scene and the album', async ({ page }) => {
  const catalog = await prepareCatalog(page)
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto(catalog.scene)
  const consent = page.getByTestId('confirm-scene')
  await consent.click()
  const image = page.locator('.reader-action img')
  await expect(image).toHaveJSProperty('naturalWidth', 864)
  const ledger = () => page.evaluate(key => [
    JSON.parse(localStorage.getItem(key) ?? '{}').path, Number(localStorage.getItem('test-purchases')),
  ], progress)
  await expect.poll(ledger).toEqual([catalog.scene, 1])
  const release = await holdAccount(page)
  await page.locator('.scene-reader').press('PageDown')
  const next = catalog.scene.replace(catalog.sceneId, catalog.sceneId.replace(/-1$/, '-2'))
  await expect(page).toHaveURL(next)
  await page.locator('.reader-options').click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await release()
  await page.keyboard.press('Escape')
  await expect(consent).toBeEnabled()
  await openHistory(page)
  const resume = page.locator('.resume-link a')
  const card = page.locator('.saved-list .record a')
  await expect(resume).toHaveAttribute('href', catalog.scene)
  await expect(page.locator('.resume-link')).toContainText('继续阅读')
  await expect(card).toHaveAttribute('href', catalog.album)
  await expect(card).toHaveText(catalog.albumTitle)
  await page.locator('.saved-list summary').click()
  const visits = page.locator('.saved-list details a')
  await expect(visits).toHaveCount(2)
  await expect(visits.first()).toHaveAttribute('href', next)
  await expect(visits.last()).toHaveAttribute('href', catalog.scene)
  await visits.last().press('Enter')
  await expect(image).toBeVisible()
  await page.goBack()
  await expect(page.locator('.saved-list details a[href="' + catalog.scene + '"]')).toBeFocused()
  await resume.press('Enter')
  await expect(page).toHaveURL(catalog.scene)
  await expect(image).toBeVisible()
  await expect(consent).toHaveCount(0)
  await page.goBack()
  await expect(resume).toBeFocused()
  expect(await ledger()).toEqual([catalog.scene, 1])
  expect(catalog.outside).toEqual([])
})

test('album history keeps full titles, source and edition boundaries, and exact links through filtering and undo', async ({ page }) => {
  const catalog = await prepareCatalog(page, { fixed: 'multiple' })
  await page.setViewportSize({ width: 390, height: 844 })
  const title = '半岛 · 候鸟 · 归来'
  const alias = catalog.album.replace(catalog.sourceName, peerIdFromString(catalog.sourceName).toString())
  const other = catalog.album.replace(catalog.sourceName, catalog.names[1])
  const version = 'bafkreigvlgljc3eemrjyrozyuzw67rpg2jenvjsfrq3qlh7wrxdhwabvuy'
  const otherVersion = catalog.album.replace(catalog.cid, version)
  const visits = [
    { title: title + ' · 旧信', path: 'https://web.otakuroom.net' + catalog.scene },
    { title, path: catalog.scene.replace(catalog.sourceName, catalog.names[1]) },
    { title: '场景标题', path: catalog.scene.replace(catalog.cid, version) },
    { title, path: alias },
  ]
  await page.addInitScript(({ key, visits, favorite, favoriteKey }) => {
    localStorage.setItem(key, JSON.stringify(visits))
    localStorage.setItem(favoriteKey, JSON.stringify([favorite]))
  }, { key, visits, favoriteKey: fixtureAccountKey('otakuroom-favorites'), favorite: { title, path: otherVersion, album: {
    signer: CID.parse(catalog.sourceName, base36).toString(), identity: 'edition-0', version: 2,
  } } })
  await page.goto('/history')
  const cards = page.locator('.saved-list .record a')
  await expect(cards).toHaveText([title, title, title])
  await expect(cards.nth(0)).toHaveAttribute('href', catalog.album)
  await expect(cards.nth(1)).toHaveAttribute('href', other)
  await expect(cards.nth(2)).toHaveAttribute('href', otherVersion)
  const hints = page.locator('.saved-list .edition')
  await expect(hints.nth(0)).toContainText(catalog.sourceName.slice(-6))
  await expect(hints.nth(1)).toContainText(catalog.names[1].slice(-6))
  await expect(hints.nth(2)).toContainText(version.slice(-6))
  expect(new Set(await hints.allTextContents()).size).toBe(3)
  await page.getByRole('button', { name: '列表视图' }).click()
  await page.locator('.list-filter').fill('旧信')
  await expect(cards).toHaveText([title])
  await page.locator('.saved-list summary').click()
  const links = page.locator('.saved-list details a')
  await expect(links).toHaveCount(2)
  await expect(links.first()).toHaveAttribute('href', catalog.scene)
  await expect(links.last()).toHaveAttribute('href', alias)
  await page.getByRole('button', { name: '移除本相册记录 · ' + title }).click()
  await expect(page.getByRole('dialog').locator('dd')).toHaveText([catalog.sourceName, catalog.cid])
  await page.getByRole('dialog').getByRole('button', { name: '移除', exact: true }).click()
  const saved = () => page.evaluate(key => JSON.parse(localStorage.getItem(key)!), key)
  await expect(cards).toHaveCount(0)
  expect(await saved()).toEqual(visits.slice(1, 3))
  await page.getByRole('button', { name: '撤销' }).click()
  await expect(cards).toHaveAttribute('href', catalog.album)
  expect(await saved()).toEqual(visits)
  expect(await page.evaluate(() => localStorage.getItem('test-purchases'))).toBeNull()
  expect(catalog.outside).toEqual([])
})

test('two tabs hide unsupported records while clearing and restoring signed progress for one account', async ({ page, context }) => {
  const catalog = await prepareCatalog(page)
  await page.setViewportSize({ width: 390, height: 844 })
  const edition = { signer: CID.parse(catalog.sourceName, base36).toString(), identity: 'edition-0', version: 1 }
  const signed = { title: catalog.sceneTitle, path: catalog.scene, edition }
  const unsigned = { title: '未签名进度', path: catalog.scene }
  const otherKey = 'otakuroom-last-read-v1:"test-second-user"'
  const other = { ...signed, title: '另一账号的进度' }
  const retired = [{ title: '旧的来源访问', path: catalog.source },
    { title: '无法定位的场景', path: catalog.scene.split('?')[0] }]
  const visits = [...retired, { title: catalog.sceneTitle, path: catalog.scene },
    { title: catalog.albumTitle, path: catalog.album }]
  await page.addInitScript(({ key, progress, otherKey, visits, signed, unsigned, other }) => {
    localStorage.setItem(key, JSON.stringify(visits))
    localStorage.setItem(progress, JSON.stringify({ ...signed, previous: [unsigned] }))
    localStorage.setItem(otherKey, JSON.stringify(other))
  }, { key, progress, otherKey, visits, signed, unsigned, other })
  await page.goto('/history')
  const peer = await context.newPage()
  await peer.setViewportSize({ width: 1440, height: 900 })
  const peerCatalog = await prepareCatalog(peer)
  await peer.goto('/history')

  const tabs = page.locator('.history-tabs button')
  await expect(tabs).toHaveText(['相册历史记录', '场景历史记录'])
  await expect(page.locator('.resume-link a')).toHaveText(catalog.sceneTitle)
  await expect(peer.locator('.resume-link a')).toHaveText(catalog.sceneTitle)
  await page.getByRole('button', { name: '场景历史记录' }).click()
  await expect(page.locator('.saved-list a')).toHaveText([catalog.sceneTitle])
  await peer.getByRole('button', { name: '清除历史' }).click()
  await peer.getByRole('dialog').getByRole('button', { name: '全部清除' }).click()
  await expect(page.locator('.saved-list a')).toHaveCount(0)
  await page.getByRole('button', { name: '相册历史记录' }).click()
  await expect(page.locator('.resume-link a')).toHaveCount(0)
  const saved = () => page.evaluate(({ key, progress, otherKey }) => [key, progress, otherKey].map(name =>
    JSON.parse(localStorage.getItem(name)!)), { key, progress, otherKey })
  expect(await saved()).toEqual([retired, unsigned, other])
  await peer.getByRole('button', { name: '撤销' }).click()
  await expect(page.locator('.resume-link a')).toHaveText(catalog.sceneTitle)
  await expect(page.locator('.saved-list .record a')).toHaveText(catalog.albumTitle)
  expect(await saved()).toEqual([visits, { ...signed, previous: [unsigned] }, other])
  expect(await page.evaluate(() => localStorage.getItem('test-purchases'))).toBeNull()
  expect([...catalog.outside, ...peerCatalog.outside]).toEqual([])
  await peer.close()
})

test('a dedicated site never discloses hidden source visits, even after clearing or undoing', async ({ page }) => {
  const catalog = await prepareCatalog(page, { fixed: 'single', locale: 'en' })
  await page.setViewportSize({ width: 1440, height: 900 })
  const hidden = { title: 'Outside title', path: '/source/view/' + catalog.names[3] }
  const visits = [hidden, { title: catalog.albumTitle, path: catalog.album }]
  await page.addInitScript(({ key, visits }) => localStorage.setItem(key, JSON.stringify(visits)), { key, visits })
  await page.goto('/history')
  const tabs = page.locator('.history-tabs button')
  await expect(tabs).toHaveText(['Album History', 'Scene History'])
  await expect(page.locator('.saved-list a')).toHaveText([catalog.albumTitle])
  await page.getByRole('button', { name: 'Clear history', exact: true }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Clear all' }).click()
  await expect(page.getByRole('button', { name: 'Undo' })).toBeVisible()
  await expect(tabs).toHaveCount(2)
  expect(await page.evaluate(key => JSON.parse(localStorage.getItem(key)!), key)).toEqual([hidden])
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(page.locator('.saved-list a')).toHaveText([catalog.albumTitle])
  await expect(tabs).toHaveCount(2)
  await expect(page.locator('body')).not.toContainText(hidden.title)
  expect(await page.evaluate(key => JSON.parse(localStorage.getItem(key)!), key)).toEqual(visits)
  expect(catalog.outside).toEqual([])
})

test('opening a source alone does not add a visit or introduce another history category', async ({ page }) => {
  const catalog = await prepareCatalog(page)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(catalog.source)
  await expect(page.locator('main a[href^="/album/view/"]').first()).toBeVisible()
  await page.goto('/history')
  await expect(page.locator('.history-tabs button')).toHaveText(['相册历史记录', '场景历史记录'])
  await expect(page.getByText('暂无历史记录')).toBeVisible()
  expect(await page.evaluate(key => localStorage.getItem(key), key)).toBeNull()
  expect(catalog.outside).toEqual([])
})
