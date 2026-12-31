import { expect, test, type Page } from '@playwright/test'
import { base36 } from 'multiformats/bases/base36'
import { CID } from 'multiformats/cid'
import { prepareCatalog } from './app-catalog'
import { catalogModule, serveCatalog } from './catalog-fixture'
import { fixtureCid, purchases, sourceName } from './reader-actions'
import { fixtureAccountKey } from './personal-fixture'

test.use({ hasTouch: true, viewport: { width: 390, height: 844 } })

const saved = (page: Page) => page.evaluate(key => JSON.parse(localStorage.getItem(key) ?? '[]'), fixtureAccountKey('otakuroom-favorites'))

async function changeAlbum(page: Page, title: string, action: string) {
  await page.locator('.album-grid').getByRole('button', { name: '更多 · ' + title, exact: true }).tap()
  await page.getByRole('dialog').getByRole('button', { name: action, exact: true }).tap()
}

for (const change of ['verification failure', 'new signed path', 'search filter']) {
  test('a queued gallery follow checks the original publication after a ' + change, async ({ page }) => {
    const signer = CID.parse(sourceName, base36).toString()
    const body = await catalogModule([
      { name: '待核对', albums: [{ name: '雨夜', signer }, '次日'] },
      { name: '另一来源', albums: ['晴岛'] },
    ], `
      if (label !== '待核对') return view
      progress({ ...view, albums: [view.albums[0]], partial: true })
      await new Promise(resolve => addEventListener('finish-manifest', resolve, { once: true }))
      if ('${change}' === 'verification failure') throw Error('Synthetic publisher verification failure')
      if ('${change}' === 'new signed path') {
        return { ...view, source: { ...view.source, signedPath: '/ipfs/${fixtureCid('replacement')}' } }
      }
      return view
    `)
    await serveCatalog(page, body, 'cn')
    await page.goto('/search')
    const gallery = page.locator('.search-view')
    const links = page.locator('.album-grid a')
    await expect(links).toHaveText(['雨夜', '晴岛'])
    await expect(gallery).toHaveAttribute('aria-busy', 'true')
    const path = await links.first().getAttribute('href')
    const other = (await links.last().getAttribute('href'))!
    const otherSource = new URL(other, page.url()).searchParams.get('source')!
    const otherAlbum = { signer: CID.parse(otherSource, base36).toString(), identity: 'album-0', version: 1 }
    // Exercise the retried edit as well as initial writes. Only the source
    // publication changes here. The visible album keeps its exact CID.
    if (change === 'new signed path') {
      await page.evaluate(favoriteKey => {
        const write = Storage.prototype.setItem
        Storage.prototype.setItem = function (key, value) {
          if (key === favoriteKey) {
            Storage.prototype.setItem = write
            throw new DOMException('Full', 'QuotaExceededError')
          }
          write.call(this, key, value)
        }
      }, fixtureAccountKey('otakuroom-favorites'))
      await changeAlbum(page, '雨夜', '添加到关注列表')
      await expect(page.locator('.favorite-notice')).toContainText('未能保存关注更改')
    }
    await page.evaluate(key => new Promise<void>(held => {
      void navigator.locks.request(key, () => new Promise<void>(release => {
        addEventListener('release-edit', () => release(), { once: true })
        held()
      }))
    }), fixtureAccountKey('otakuroom-favorites'))
    if (change === 'new signed path') await page.locator('.favorite-notice').getByRole('button', { name: '重试' }).tap()
    else await changeAlbum(page, '雨夜', '添加到关注列表')
    await expect.poll(() => page.evaluate(async key =>
      (await navigator.locks.query()).pending?.some(lock => lock.name === key), fixtureAccountKey('otakuroom-favorites'))).toBe(true)
    if (change === 'search filter') await page.getByRole('searchbox').fill('晴岛')
    await page.evaluate(() => dispatchEvent(new Event('finish-manifest')))
    await expect(gallery).toHaveAttribute('aria-busy', 'false')
    await expect(links).toHaveText(change === 'new signed path' ? ['雨夜', '次日', '晴岛'] : ['晴岛'])
    // Queue behind the original edit so an empty list cannot pass before it writes.
    await page.evaluate(async key => {
      dispatchEvent(new Event('release-edit'))
      await navigator.locks.request(key, () => {})
    }, fixtureAccountKey('otakuroom-favorites'))
    const expected = change === 'search filter'
      ? [{ path, title: '雨夜', album: { signer, identity: 'album-0', version: 1 } }] : []
    expect(await saved(page)).toEqual(expected)
    await changeAlbum(page, '晴岛', '添加到关注列表')
    await expect.poll(() => saved(page)).toEqual([{ path: other, title: '晴岛', album: otherAlbum }, ...expected])
    expect(await purchases(page)).toBe(0)
  })
}

test('source and album removals offer one undo for the latest edit', async ({ page }) => {
  const catalog = await prepareCatalog(page)
  const source = { path: catalog.source, title: catalog.sourceTitle }
  const album = { path: catalog.album, title: catalog.albumTitle,
    album: { signer: CID.parse(catalog.sourceName, base36).toString(), identity: 'edition-0', version: 1 } }
  await page.addInitScript(({ key, rows }) => localStorage.setItem(key, JSON.stringify(rows)),
    { key: fixtureAccountKey('otakuroom-favorites'), rows: [source, album] })
  await page.goto(catalog.source)
  await page.locator('.source-heading').getByRole('button', { name: '取消关注' }).tap()
  const notice = page.locator('.favorite-notice')
  await expect(notice).toContainText('已取消关注')
  expect(await saved(page)).toEqual([album])
  await changeAlbum(page, catalog.albumTitle, '从关注列表移除')
  await expect.poll(() => saved(page)).toEqual([])
  await page.evaluate(key => navigator.locks.request(key, () => {}), fixtureAccountKey('otakuroom-favorites'))
  await expect(notice).toHaveCount(1)
  await notice.getByRole('button', { name: '撤销' }).tap()
  await expect.poll(() => saved(page)).toEqual([album])
  expect(await purchases(page)).toBe(0)
  expect(catalog.outside).toEqual([])
})

for (const stage of ['changed path on confirmation', 'changed path on retry', 'unchanged path on retry']) {
  test('gallery upgrade verifies the original signed path: ' + stage, async ({ page }) => {
    const retry = stage.endsWith('retry')
    const changed = stage.startsWith('changed')
    const signer = CID.parse(sourceName, base36).toString()
    const old = { title: '雨夜初版', path: '/album/view/' + fixtureCid('first') + '?source=' + sourceName,
      album: { signer, identity: 'rain', version: 1 } }
    // The visible directory stays put. Only the independent verification read
    // sees the replacement publication, with identical album metadata.
    const body = await catalogModule([
      { name: '小岛', albums: [{ name: '雨夜', signer, identity: 'rain', version: 2 }] },
    ], `
      window.reads = (window.reads ?? 0) + 1
      if (window.reads === 1) return view
      if (${retry} && window.reads === 2) throw new DOMException('Slow source', 'TimeoutError')
      const signedPath = ${changed} ? '/ipfs/${fixtureCid('replacement')}' : view.source.signedPath
      return { ...view, source: { ...view.source, signedPath } }
    `)
    await serveCatalog(page, body, 'cn')
    await page.addInitScript(({ key, row }) => localStorage.setItem(key, JSON.stringify([row])),
      { key: fixtureAccountKey('otakuroom-favorites'), row: old })
    await page.goto('/search')
    await changeAlbum(page, '雨夜', '更新关注')
    const path = await page.locator('.album-grid a').getAttribute('href')
    const notice = page.locator('.favorite-notice')
    const again = notice.getByRole('button', { name: '重试' })
    const reads = () => page.evaluate(() => Reflect.get(window, 'reads'))
    expect(await reads()).toBe(1)
    await page.getByRole('dialog').getByRole('button', { name: '更新关注' }).tap()
    if (retry) {
      await expect(again).toBeEnabled()
      expect(await saved(page)).toEqual([old])
      await again.tap()
    }
    await expect(again).toHaveCount(0)
    await expect(notice).toContainText(/无法确认新版|已更新关注/)
    expect(await reads()).toBe(retry ? 3 : 2)
    expect(await saved(page)).toEqual(changed ? [old] : [{ path, title: '雨夜', album: { ...old.album, version: 2 } }])
    await expect(notice).toContainText(changed ? '无法确认新版' : '已更新关注')
    expect(await purchases(page)).toBe(0)
  })
}
