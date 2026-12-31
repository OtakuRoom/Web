import { expect, test, type Locator, type Page } from '@playwright/test'
import { generateKeyPairFromSeed } from '@libp2p/crypto/keys'
import { base36 } from 'multiformats/bases/base36'
import { prepareCatalog } from './app-catalog'
import { catalogModule, serveCatalog } from './catalog-fixture'
import { fixtureCid, purchases, sourceName } from './reader-actions'
import { fixtureAccountKey } from './personal-fixture'

const button = (owner: Page | Locator, name: string) => owner.getByRole('button', { name, exact: true })
const normal = fixtureAccountKey('otakuroom-presets-v1:normal')
const publisher = {
  name: '灯塔',
  tags: { '/g/Night': { l10nName: { 1: '夜色' } } },
  filters: [{ identity: 'day', name: '白昼', code: '#t/manga, -#art/Night' }],
  albums: [
    { name: '雨港暮色', systemTagIds: [2], customTagKeys: ['/g/Night'] },
    { name: '雨港清晨', systemTagIds: [2] },
  ],
}

async function openPanel(page: Page) {
  await button(page, '编辑过滤项').click()
  return page.getByRole('dialog')
}

// Wait for the real pending write, then read behind it so an early empty
// storage snapshot cannot hide an import after the publisher was withdrawn.
async function rejectQueuedImport(page: Page, invalidate: () => Promise<void>) {
  const panel = page.getByRole('dialog')
  await page.evaluate(key => new Promise<void>(ready => {
    void navigator.locks.request(key, () => new Promise<void>(release => {
      addEventListener('release-import', () => release(), { once: true })
      ready()
    }))
  }), normal)
  try {
    await button(panel, '完成').click()
    await expect.poll(() => page.evaluate(async key =>
      (await navigator.locks.query()).pending?.some(lock => lock.name === key), normal)).toBe(true)
    await invalidate()
  } finally {
    await page.evaluate(() => dispatchEvent(new Event('release-import')))
  }
  expect(await page.evaluate(key => navigator.locks.request(key, () => localStorage.getItem(key)), normal)).toBeNull()
  await expect(panel.getByRole('alert')).toContainText('无法确认过滤条件')
  await expect(button(panel, '完成')).toBeEnabled()
}

test.use({ viewport: { width: 1440, height: 900 } })

test.afterEach(async ({ page }) => {
  expect(await page.pageErrors()).toEqual([])
  expect(await purchases(page)).toBe(0)
})

for (const change of ['verification failure', 'new signed path']) {
  test('a provisional publisher cannot offer copies before ' + change, async ({ page }) => {
    const other = {
      name: '山间', albums: [{ name: '林海', systemTagIds: [2] }],
      filters: [{ identity: 'day', name: '远山', code: '#t/manga, @scene(2-0)' }],
    }
    const body = await catalogModule([publisher, other], `
      if (label !== '灯塔') return view
      progress({ ...view, partial: true })
      await new Promise(resolve => addEventListener('finish-manifest', resolve, { once: true }))
      if ('${change}' === 'verification failure') throw Error('Synthetic verification failure')
      return { ...view, source: { ...view.source, signedPath: '/ipfs/${fixtureCid('replacement')}',
        filters: [{ ...view.source.filters[0], name: '新日' }] } }
    `)
    await serveCatalog(page, body, 'cn')
    await page.goto('/categories/manga')
    await expect(page.locator('.album-grid a')).toHaveText(['雨港暮色', '雨港清晨', '林海'])
    const panel = await openPanel(page)
    const offers = panel.getByRole('checkbox')
    await panel.getByRole('checkbox', { name: /远山/ }).check()
    await expect(offers).toHaveCount(1)
    await page.evaluate(() => dispatchEvent(new Event('finish-manifest')))
    await expect(page.locator('.search-view')).toHaveAttribute('aria-busy', 'false')
    await expect(panel.getByRole('checkbox', { name: /白昼/ })).toHaveCount(0)
    const expected = ['远山']
    if (change === 'new signed path') {
      await panel.getByRole('checkbox', { name: /新日/ }).check()
      expected.push('新日')
    } else await expect(offers).toHaveCount(1)
    await button(panel, '完成').click()
    await expect(page.getByRole('group', { name: '过滤项' }).getByRole('button')).toHaveText(['全部', ...expected])
  })
}

test('a complete replacement with the same filter identity cannot approve an older queued copy', async ({ page }) => {
  const module = await catalogModule([publisher], `
    if (!sourceCatalogRevision.value) return view
    return {
      source: { ...view.source, signedPath: '/ipfs/${fixtureCid('new source')}' },
      albums: [view.albums[1]],
    }
  `)
  const body = module.replace('sourceCatalogRevision={value:0,__v_isRef:true}', 'sourceCatalogRevision=shallowRef(0)') + `
    import { shallowRef } from '/node_modules/.vite/deps/vue.js'
    addEventListener('renew-catalog', () => sourceCatalogRevision.value++, { once: true })
  `
  await serveCatalog(page, body, 'cn')
  await page.goto('/categories/manga')
  const links = page.locator('.album-grid a')
  await expect(links).toHaveCount(2)
  const panel = await openPanel(page)
  const choice = panel.getByRole('checkbox', { name: /白昼/ })
  await choice.check()
  await rejectQueuedImport(page, async () => {
    await page.evaluate(() => dispatchEvent(new Event('renew-catalog')))
    await expect(links).toHaveText(['雨港清晨'])
    await expect(choice).toBeVisible()
  })
  await button(panel, '移除 · 白昼').click()
  await choice.check()
  await button(panel, '完成').click()
  await expect(button(page, '白昼')).toBeVisible()
})

test('offline before the queued copy commits keeps the selection without importing it', async ({ page, context }) => {
  await serveCatalog(page, await catalogModule([publisher]), 'cn')
  await page.goto('/categories/manga')
  const panel = await openPanel(page)
  const choice = panel.getByRole('checkbox', { name: /白昼/ })
  await choice.check()
  try {
    await rejectQueuedImport(page, async () => {
      await context.setOffline(true)
      await expect(page.locator('.offline-list')).toBeVisible()
      await expect(choice).toHaveCount(0)
    })
    await expect(panel.getByRole('listitem')).toHaveText(['白昼'])
  } finally {
    await context.setOffline(false)
  }
  await expect(choice).toBeChecked()
  await button(panel, '完成').click()
  await button(page, '白昼').click()
  await expect(page.locator('.album-grid a')).toHaveText(['雨港清晨'])
})

for (const delivery of ['normal notification', 'delayed notification']) {
  test('Done rejects a featured source unsubscribed in another tab with ' + delivery, async ({ page, context }) => {
    const { names, titles, outside } = await prepareCatalog(page)
    const other = await context.newPage()
    const second = await prepareCatalog(other)
    if (delivery === 'delayed notification') {
      // The other tab's write can be visible before this tab processes its storage event.
      await page.addInitScript(key => {
        window.addEventListener('storage', event => {
          if (event.key === key) event.stopImmediatePropagation()
        }, true)
      }, fixtureAccountKey('otakuroom-custom-sources-v1'))
    }
    await page.goto('/categories/all')
    await other.goto('/source/view/' + names[1])
    const unsubscribe = button(other, '取消订阅')
    await expect(unsubscribe).toBeVisible()
    await page.bringToFront()
    await expect(page.locator('.search-view')).toHaveAttribute('aria-busy', 'false')
    const panel = await openPanel(page)
    const offer = panel.getByRole('checkbox', { name: '旅行手记 ' + titles[1] })
    await offer.check()
    await rejectQueuedImport(page, async () => {
      await unsubscribe.click()
      await button(other.getByRole('dialog'), '取消订阅').click()
      await expect(button(other.locator('.source-heading'), '订阅')).toBeVisible()
      if (delivery === 'normal notification') await expect(offer).toHaveCount(0)
      else await expect(offer).toBeChecked()
      const saved = await page.evaluate(key => JSON.parse(localStorage.getItem(key)!), fixtureAccountKey('otakuroom-custom-sources-v1'))
      expect(saved).not.toContain(names[1])
    })
    await expect(offer).toHaveCount(0)
    await expect(panel.getByRole('listitem')).toHaveText(['旅行手记'])
    await button(panel, '移除 · 旅行手记').click()
    await button(panel, '完成').click()
    await expect(panel).toHaveCount(0)
    expect([...outside, ...second.outside]).toEqual([])
  })
}

test('a dedicated site hides ambiguous publisher identities and mixed out-of-scope terms', async ({ page }) => {
  const external = (await generateKeyPairFromSeed('Ed25519', new Uint8Array(32).fill(7))).publicKey.toCID().toString(base36)
  const filters = [
    ...publisher.filters,
    { identity: 'conflict', name: '冲突甲', code: '#t/manga, @scene(1-3)' },
    { identity: 'conflict', name: '冲突乙', code: '#t/manga, @scene(4-0)' },
    { identity: 'missing', name: '已移除的标签', code: '#t/manga, -#art/Retired' },
    { identity: 'mixed', name: '跨站', code: `#t/manga, @source(${sourceName}), @source(${external})` },
  ]
  await serveCatalog(page, await catalogModule([{ ...publisher, filters }]), 'cn')
  await page.route('**/config.json', route => route.fulfill({ json: { sources: [sourceName] } }))
  await page.goto('/categories/manga')
  await expect(page.locator('.album-grid a')).toHaveCount(2)
  const panel = await openPanel(page)
  await expect(panel.getByRole('checkbox')).toHaveCount(1)
  await panel.getByRole('checkbox', { name: /白昼/ }).check()
  await button(panel, '完成').click()
  await button(page, '白昼').click()
  await expect(page.locator('.album-grid a')).toHaveText(['雨港清晨'])
  expect(await page.evaluate(key => localStorage.getItem(key), normal)).toBeNull()

  await page.goto('/source/view/' + sourceName)
  await expect(page.locator('.album-grid a')).toHaveCount(2)
  await button(page, '进阶搜索').click()
  await expect(panel.getByRole('group', { name: '预设筛选' }).getByRole('button')).toHaveText(['白昼'])
})

test('a copied exclusion never shows unfiltered results when a large directory loses the tag', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const albums = Array.from({ length: 4100 }, (_, i) => ({
    name: '雨港 ' + i, systemTagIds: [2], customTagKeys: i === 1 ? [] : ['/g/Night'],
  }))
  const body = await catalogModule([{ ...publisher, albums }], `
    if (!sessionStorage.getItem('retire-tag')) return view
    return {
      source: { ...view.source, signedPath: '/ipfs/${fixtureCid('tag retired')}', tags: {}, filters: [] },
      albums: view.albums.map(item => ({ ...item, customTagKeys: [] })),
    }
  `)
  await serveCatalog(page, body, 'cn')
  await page.goto('/categories/manga')
  const links = page.locator('.album-grid a')
  await expect(page.locator('.grid-heading .muted')).toHaveText('4100')
  const panel = await openPanel(page)
  await panel.getByRole('checkbox', { name: /白昼/ }).check()
  await button(panel, '完成').click()
  await button(page, '白昼').click()
  await expect(links).toHaveText(['雨港 1'])

  // Catch even a temporary grid or shelf before the replacement query settles.
  await page.addInitScript(() => {
    const observer = new MutationObserver(() => {
      if (document.querySelector('.album-grid a, [data-shelf], .suggestions button')) {
        Reflect.set(window, 'showedResults', true)
      }
    })
    observer.observe(document, { childList: true, subtree: true })
    addEventListener('stop-observing', () => observer.disconnect(), { once: true })
  })
  await Promise.all([page.waitForEvent('domcontentloaded'), page.evaluate(() => {
    sessionStorage.setItem('retire-tag', 'yes')
    location.reload()
  })])
  await expect(page.locator('.search-view')).toHaveAttribute('aria-busy', 'false')
  await expect(button(page, '白昼')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('.empty-state')).toContainText('当前过滤项或所需的源不可用')
  await expect(links).toHaveCount(0)
  expect(await page.evaluate(() => {
    dispatchEvent(new Event('stop-observing'))
    return Reflect.has(window, 'showedResults')
  })).toBe(false)
  await button(page, '全部').click()
  await expect(page.locator('.grid-heading .muted')).toHaveText('4100')
  await expect(links.first()).toHaveText('雨港 0')
})
