import { expect, test, type Page } from '@playwright/test'
import { base36 } from 'multiformats/bases/base36'
import { CID } from 'multiformats/cid'
import { prepareCatalog } from './app-catalog'
import { expectAccountWithoutResume, openReaderHistory, albumPath, fixtureModule, holdAccount, ordinaryScene, purchases, scenePath } from './reader-actions'
import { fixtureSigner } from './reader-fixture'
import { fixtureAccountKey } from './personal-fixture'

const key = 'otakuroom-last-read-v1:"test-user"'

// On intercepted Firefox pages, page.reload() can create a new entry and
// lose history.state. Reload the existing entry just as the browser does.
async function reloadEntry(page: Page) {
  await Promise.all([page.waitForEvent('load'), page.evaluate(() => window.location.reload())])
}

for (const origin of ['/', '/account', '/history']) {
  test('Continue reading after opening ' + origin + ' checks the signed edition before entering the reader', async ({ page }) => {
    await page.setViewportSize(origin === '/account' ? { width: 1440, height: 900 } : { width: 390, height: 844 })
    const catalog = await prepareCatalog(page)
    const edition = { identity: 'edition-0', signer: CID.parse(catalog.sourceName, base36).toString(), version: 1 }
    if (origin === '/') edition.version++
    else if (origin === '/account') edition.signer = CID.parse(catalog.names[1], base36).toString()
    else edition.identity = 'another-album'
    const saved = { path: catalog.scene, title: '原版', edition }
    await page.addInitScript(({ key, saved }) => {
      if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(saved))
    }, { key, saved })
    await page.goto(origin)
    const entry = '/history'
    if (origin === '/account') {
      await expectAccountWithoutResume(page, catalog.scene)
      await page.locator('.site-nav a[href="/"]').click()
    }
    if (origin !== '/history') {
      await expect(page.locator('.source-grid a')).toHaveText(catalog.titles.slice(0, 6))
      await expect(page.locator('.resume-link')).toHaveCount(0)
      await expect(page).toHaveURL('/')
      await expect(page.locator('.scene-reader, .reader-access')).toHaveCount(0)
      expect(await purchases(page)).toBe(0)
      await page.getByRole('link', { name: '历史记录' }).click()
      await expect(page).toHaveURL(entry)
    }
    const resume = page.locator('.resume-link a')
    await expect(resume).toHaveAttribute('href', catalog.scene)
    await resume.press('Enter')
    await expect(page).toHaveURL(catalog.album)
    await expect(page.locator('[data-place=album-open]')).toHaveText('打开')
    await expect(page.locator('.scene-list [role=status]')).toHaveText('未能匹配原阅读进度，请重新选择场景。')
    await expect(page.locator('.scene-reader, .scene-grid [aria-current]')).toHaveCount(0)
    await expect.poll(() => page.evaluate(key => JSON.parse(localStorage.getItem(key) ?? '[]')
      .map((row: { path: string }) => row.path), fixtureAccountKey('otakuroom-history'))).toEqual([catalog.album])
    await page.goBack()
    await expect(page).toHaveURL(entry)
    await expect(resume).toHaveAttribute('href', catalog.scene)

    // The very same public URL is an explicit scene request when pasted or opened in a new tab.
    await page.goto(catalog.scene)
    await expect(page.getByTestId('confirm-scene')).toBeEnabled()
    await reloadEntry(page)
    await expect(page.getByTestId('confirm-scene')).toBeEnabled()
    expect(await page.evaluate(key => JSON.parse(localStorage.getItem(key)!), key)).toEqual(saved)
    expect(await purchases(page)).toBe(0)
    expect(catalog.outside).toEqual([])
  })
}

test('admitted resume survives a later progress event and manual scene changes', async ({ page, context }) => {
  const catalog = await prepareCatalog(page)
  await page.goto(catalog.scene)
  await page.getByTestId('confirm-scene').click()
  const image = page.locator('.reader-action img')
  await expect(image).toBeVisible()
  await openReaderHistory(page)
  const resume = page.locator('.resume-link a')
  await expect(resume).toHaveAttribute('href', catalog.scene)
  await resume.click()
  await expect(image).toBeVisible()
  await expect(page).toHaveURL(catalog.scene)
  const peer = await context.newPage()
  await peer.route('**/*', route => route.fulfill({ contentType: 'text/html', body: '<p>Other tab</p>' }))
  await peer.goto('/other-tab')
  await page.evaluate(key => window.addEventListener('storage', event => {
    if (event.key === key) Reflect.set(window, 'progressChanged', true)
  }), key)
  await peer.evaluate(key => {
    const saved = JSON.parse(localStorage.getItem(key)!)
    saved.path = saved.path.replace('edition-0-1', 'edition-0-4')
    localStorage.setItem(key, JSON.stringify(saved))
  }, key)
  await page.waitForFunction(() => Reflect.get(window, 'progressChanged'))
  await peer.close()
  await expect(image).toBeVisible()
  await page.locator('[data-intent=next-scene]').click()
  await expect(page).toHaveURL(catalog.scene.replace(catalog.sceneId, 'edition-0-2'))
  await ordinaryScene(page, 1)
  await page.locator('[data-intent=previous-scene]').click()
  await expect(page).toHaveURL(catalog.scene)
  await expect(image).toBeVisible()
  expect(await purchases(page)).toBe(2)
  expect(catalog.outside).toEqual([])
})

test('signed resume rechecks the active account after a delayed directory read', async ({ page }) => {
  const body = fixtureModule
    .replace('await accountSession.start()', `
      if (sessionStorage.getItem('delayLogin')) await new Promise(resolve => window.releaseLogin = resolve)
      await accountSession.start()
    `)
    .replace('loadAlbum=async()=>({source,album,scenes})', `loadAlbum=async()=>{
      if (sessionStorage.getItem('delay')) await new Promise(resolve => window.releaseDirectory = resolve)
      return {source,album,scenes}
    }`)
  await page.route('**/src/app/runtime.ts*', route => route.fulfill({ contentType: 'text/javascript', body }))
  const signed = { path: scenePath(), title: 'Saved progress', edition: { identity: 'fixture', signer: fixtureSigner, version: 1 } }
  await page.addInitScript(({ key, signed }) => localStorage.setItem(key, JSON.stringify(signed)), { key, signed })
  await page.goto('/history')
  const resume = page.locator('.resume-link a')
  await expect(page.locator('.account-enter')).toHaveAttribute('title', 'test-user')
  const release = await holdAccount(page)
  await resume.click()
  await expect(page).toHaveURL(scenePath())
  await page.locator('.reader-options').click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await release()
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('confirm-scene')).toBeEnabled()
  await page.evaluate(key => {
    sessionStorage.setItem('delayLogin', '1')
    localStorage.removeItem(key)
  }, fixtureAccountKey('otakuroom-history'))
  await reloadEntry(page)
  await page.waitForFunction(() => Reflect.has(window, 'releaseLogin'))
  await expect(page.locator('.album-view.loading-panel [role=status]')).toHaveText('Checking your account and reading progress')
  await expect(page.locator('.scene-reader, [role=alert]')).toHaveCount(0)
  expect(await page.evaluate(key => localStorage.getItem(key), fixtureAccountKey('otakuroom-history'))).toBeNull()
  await page.evaluate(() => {
    sessionStorage.removeItem('delayLogin')
    Reflect.get(window, 'releaseLogin')()
  })
  await expect(page.getByTestId('confirm-scene')).toBeEnabled()
  await page.goBack()
  await expect(page).toHaveURL('/history')
  await expect(resume).toBeVisible()
  await page.evaluate(() => sessionStorage.setItem('delay', '1'))
  await resume.click()
  await page.waitForFunction(() => Reflect.has(window, 'releaseDirectory'))
  expect(await page.evaluate(async () => {
    const { accountSession } = await import('/src/account/browser.ts' as string) as typeof import('../../src/account/browser')
    return accountSession.signIn('z'.repeat(32))
  })).toBe(true)
  await page.evaluate(() => Reflect.get(window, 'releaseDirectory')())
  await expect(page).toHaveURL(albumPath)
  await expect(page.locator('.scene-grid a')).toHaveCount(2)
  await expect(page.locator('.scene-reader, .scene-grid [aria-current]')).toHaveCount(0)
  expect(await purchases(page)).toBe(0)
})
