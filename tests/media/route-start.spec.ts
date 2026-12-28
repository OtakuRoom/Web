import { base36 } from 'multiformats/bases/base36'
import { CID } from 'multiformats/cid'
import { expect, test } from '@playwright/test'
import { prepareCatalog } from './app-catalog'

test('source-scoped actions stay unavailable until the initial route resolves', async ({ page }) => {
  const catalog = await prepareCatalog(page, { locale: 'en' })
  const name = catalog.names[1]
  const source = '/source/view/' + name
  const route = '**/src/workshop/GalleryPage.vue*'
  let resume!: () => void
  const gate = new Promise<void>(resolve => { resume = resolve })
  await page.route(route, async request => {
    await gate
    await request.continue()
  })
  const pending = page.waitForRequest(route)
  await page.goto(source, { waitUntil: 'commit' })
  await pending
  const account = page.locator('.account-enter')
  const gift = page.locator('.gift-enter')
  try {
    // Let a fast config and user session win the race with the deferred view.
    const premature = await account.waitFor({ state: 'visible', timeout: 750 }).then(() => true, () => false)
    await expect(gift).toHaveCount(0)
    expect(premature).toBe(false)
  } finally { resume() }
  await expect(gift).toHaveAttribute('href', '/gifts?source=' + name)
  await account.click()
  await expect(page).toHaveURL('/account?source=' + name)
  await page.locator('.account-links [data-place=gifts]').click()
  await expect(page).toHaveURL('/gifts?source=' + name)
  await page.getByRole('button', { name: 'View ad' }).click()
  await expect(page.getByRole('dialog').getByText('Sample ad', { exact: true })).toBeVisible()
  expect(await page.evaluate(() => Number(localStorage.getItem('test-purchases')))).toBe(0)
  expect(catalog.outside).toEqual([])
})

test('a failed first view retains a same-address reload and cannot initialize an unrelated page', async ({ page }) => {
  const catalog = await prepareCatalog(page, { locale: 'en' })
  await page.route('**/src/workshop/GalleryPage.vue*', request => request.abort('failed'))
  await page.goto(catalog.source)
  await expect(page.locator('.startup-reload')).toBeFocused()
  await expect(page.locator('.account-enter, .gift-enter')).toHaveCount(0)
  await expect(page).toHaveURL(catalog.source)
  await page.unroute('**/src/workshop/GalleryPage.vue*')
  await page.locator('.startup-reload').click()
  await expect(page.locator('.source-heading h2')).toHaveText(catalog.sourceTitle)
  await expect(page).toHaveURL(catalog.source)
  expect(catalog.outside).toEqual([])
})

test('a failed account module preserves the source and offers a fresh tab scoped to the same publisher', async ({ page }) => {
  const catalog = await prepareCatalog(page, { locale: 'en' })
  const errors: Error[] = []
  page.on('pageerror', error => errors.push(error))
  await page.route('**/src/account/AccountPage.vue*', request => request.abort('failed'))
  await page.goto(catalog.source)
  const heading = page.locator('.source-heading h2')
  await expect(heading).toHaveText(catalog.sourceTitle)
  await page.getByRole('button', { name: 'Account', exact: true }).click()
  const alert = page.getByRole('alert')
  const link = alert.getByRole('link', { name: 'Retry in a new tab' })
  const href = new URL('/account?source=' + catalog.sourceName, page.url()).href
  await expect(link).toHaveAttribute('href', href)
  await expect(link).toHaveAttribute('target', '_blank')
  await expect(link).toHaveAttribute('rel', /noopener/)
  await expect(page).toHaveURL(catalog.source)
  await expect(heading).toHaveText(catalog.sourceTitle)
  const tab = await page.context().newPage()
  const fresh = await prepareCatalog(tab, { locale: 'en' })
  await tab.goto(href)
  await expect(tab.locator('.account-links [data-place=gifts]')).toHaveAttribute('href', '/gifts?source=' + catalog.sourceName)
  await tab.close()
  await alert.getByRole('button', { name: 'Close' }).click()
  await expect(alert).toHaveCount(0)
  expect(errors).toEqual([])
  expect([...catalog.outside, ...fresh.outside]).toEqual([])
})

test('canceling a slow navigation ignores a late module failure', async ({ page }) => {
  const catalog = await prepareCatalog(page, { locale: 'en' })
  let resume!: () => void
  const gate = new Promise<void>(resolve => { resume = resolve })
  const pattern = '**/src/account/AccountPage.vue*'
  await page.route(pattern, async request => {
    await gate
    await request.abort('failed')
  })
  await page.goto(catalog.source)
  const heading = page.locator('.source-heading h2')
  await expect(heading).toHaveText(catalog.sourceTitle)
  const failed = page.waitForEvent('requestfailed', request => request.url().includes('AccountPage.vue'))
  await page.getByRole('button', { name: 'Account', exact: true }).click()
  const wait = page.getByRole('status').filter({ hasText: 'Loading' })
  try {
    await wait.getByRole('button', { name: 'Cancel' }).click()
    await expect(wait).toHaveCount(0)
    await expect(heading).toHaveText(catalog.sourceTitle)
  } finally { resume() }
  await failed
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
  await expect(page).toHaveURL(catalog.source)
  await expect(page.getByRole('alert')).toHaveCount(0)
  expect(catalog.outside).toEqual([])
})

test('a phone preview keeps failed navigation recovery inside the active sheet', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const catalog = await prepareCatalog(page, { locale: 'en' })
  await page.route('**/src/workshop/AlbumPage.vue*', request => request.abort('failed'))
  await page.goto('/explore')
  await page.locator('.source-list .details').filter({ hasText: catalog.titles[6] }).click()
  const dialog = page.getByRole('dialog')
  const album = dialog.locator('.album-tile a').first()
  const destination = await album.getAttribute('href')
  await album.press('Enter')
  const alert = dialog.getByRole('alert')
  const retry = alert.getByRole('link', { name: 'Retry in a new tab' })
  await expect(retry).toHaveAttribute('href', new URL(destination!, page.url()).href)
  await retry.click({ trial: true })
  const close = alert.getByRole('button', { name: 'Close' })
  await close.press('Enter')
  await expect(album).toBeFocused()
  await expect(page).toHaveURL('/explore?preview=' + catalog.names[6])
  expect(catalog.outside).toEqual([])
})

test('a fullscreen reader retains its grant and recovery after a menu link fails', async ({ page }) => {
  const catalog = await prepareCatalog(page, { locale: 'en' })
  await page.route('**/src/account/AccountPage.vue*', request => request.abort('failed'))
  await page.goto(catalog.scene)
  await page.getByTestId('confirm-scene').click()
  const image = page.locator('.reader-action img')
  await expect(image).toBeVisible()
  await page.getByRole('button', { name: 'Full Screen' }).click()
  const reader = page.locator('.scene-reader')
  await expect.poll(() => reader.evaluate(el => document.fullscreenElement === el)).toBe(true)
  await reader.locator('.reader-options').click()
  const dialog = page.getByRole('dialog', { name: 'More' })
  await dialog.getByRole('link', { name: /Account/ }).press('Enter')
  const retry = reader.getByRole('alert').getByRole('link')
  await expect(dialog.getByRole('alert')).toBeVisible()
  await retry.click({ trial: true })
  await dialog.locator('header button').click()
  await expect(dialog).toHaveCount(0)
  await retry.click({ trial: true })
  await reader.getByRole('alert').getByRole('button', { name: 'Close' }).click()
  await expect(reader.getByRole('alert')).toHaveCount(0)
  await expect(image).toBeVisible()
  expect(await page.evaluate(() => Number(localStorage.getItem('test-purchases')))).toBe(1)
  expect(catalog.outside).toEqual([])
})

for (const intent of ['explicit', 'resume'] as const) {
  test('a failed ' + intent + ' scene module retries the correct destination', async ({ page }) => {
    const catalog = await prepareCatalog(page, { locale: 'en' })
    await page.route('**/src/workshop/AlbumPage.vue*', request => request.abort('failed'))
    await page.addInitScript(row => localStorage.setItem('otakuroom-last-read-v1:"test-user"', JSON.stringify(row)), {
      path: catalog.scene, title: 'Last read', edition: {
        signer: CID.parse(catalog.sourceName, base36).toString(), identity: 'edition-0', version: 1,
      },
    })
    await page.goto('/history')
    const resume = page.locator('.resume-link a')
    await expect(resume).toHaveAttribute('href', catalog.scene)
    if (intent === 'resume') await resume.press('Enter')
    else {
      await page.getByRole('button', { name: 'OtakuRoom share link' }).click()
      const dialog = page.getByRole('dialog')
      await dialog.getByRole('textbox').fill(catalog.scene)
      await dialog.getByRole('button', { name: 'Open link' }).click()
    }
    const retry = page.getByRole('alert').getByRole('link')
    const expected = intent === 'resume' ? catalog.album : catalog.scene
    await expect(retry).toHaveAttribute('href', new URL(expected, page.url()).href)
    await expect(page).toHaveURL('/history')
    expect(await page.evaluate(() => Number(localStorage.getItem('test-purchases')))).toBe(0)
    expect(catalog.outside).toEqual([])
  })
}
