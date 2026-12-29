import { createHash } from 'node:crypto'
import { expect, type Page } from '@playwright/test'
import { CID } from 'multiformats/cid'
import { create } from 'multiformats/hashes/digest'
import { fixtureModule as runtime } from './reader-fixture'

// Issued identities must survive the same deep-link, history and grant checks as a publication.
export function fixtureCid(bytes: string | Uint8Array) {
  return CID.createV1(0x55, create(0x12, createHash('sha256').update(bytes).digest())).toString()
}
export const sourceName = 'k51qzi5uqu5diwt9jtoj58nc0scd99g9jo8qruewwx8xyiybpqmdgv4horfgm6'
export const albumCid = fixtureCid('reader-album')
export const albumPath = '/album/view/' + albumCid + '?source=' + sourceName
export const scenePath = (id = 'one') => '/album/view/' + albumCid + '/scene/' + id + '?source=' + sourceName
export const fixtureModule = runtime
  .replace("signedPath:'/ipfs/fixture'", "signedPath:'/ipfs/" + fixtureCid('reader-source') + "'")
  .replace("ipfsHash:'fixture'", "ipfsHash:'" + albumCid + "'")
  .replace("ipfsHash:'scene-one'", "ipfsHash:'" + fixtureCid('reader-one') + "'")
  .replace("ipfsHash:'scene-two'", "ipfsHash:'" + fixtureCid('reader-two') + "'")
  + '\nexport const loadSourcePreview=async(source,limit,signal)=>(await loadSource(source.sourceName, signal)).albums.slice(0,limit)'

export const purchases = (page: Page) => page.evaluate(() => Number(localStorage.getItem('test-purchases') ?? 0))

/** Account is not a second resume surface. Verify the existing signed-in page
 * and, when requested, the same saved reading record independently of its UI. */
export async function expectAccountWithoutResume(page: Page, scene?: string) {
  await expect(page).toHaveURL(/\/account(?:[?#]|$)/)
  await expect(page.locator('.account-links .profile')).toContainText('test-user')
  await expect(page.locator('.resume-link')).toHaveCount(0)
  if (scene) await expect.poll(() => page.evaluate(() =>
    JSON.parse(localStorage.getItem('otakuroom-last-read-v1:"test-user"') ?? '{}').path)).toBe(scene)
}

export async function openReaderHistory(page: Page) {
  await page.locator('.reader-options').click()
  await page.getByRole('dialog').locator('a[href="/history"]').click()
  await expect(page).toHaveURL('/history')
}

export async function confirmScene(page: Page, before: number) {
  const read = page.getByRole('button', { name: 'Read using coins' })
  await expect(read).toBeEnabled()
  await expect(page.locator('.access-body')).toContainText('This unlocks only the scene.')
  expect(await purchases(page)).toBe(before)
  await read.press('Enter')
}

export async function ordinaryScene(page: Page, before: number) {
  await expect.poll(() => purchases(page)).toBe(before + 1)
  await expect(page.locator('.reader-stage')).toBeVisible()
  await expect(page.getByTestId('confirm-scene')).toHaveCount(0)
  expect(await purchases(page)).toBe(before + 1)
}

export async function holdAccount(page: Page) {
  await page.evaluate(() => new Promise<void>(ready => {
    void navigator.locks.request('otakuroom-account-v1', () => new Promise<void>(release => {
      Reflect.set(window, 'releaseTestAccountLock', release)
      ready()
    }))
  }))
  return async () => page.evaluate(() => Reflect.get(window, 'releaseTestAccountLock')())
}

export async function readerLanguage(page: Page, language: string) {
  await page.locator('.reader-options').click()
  const sheet = page.getByRole('dialog')
  await sheet.locator('.language select').selectOption(language)
  await page.keyboard.press('Escape')
  await expect(sheet).toHaveCount(0)
}

export async function startSlides(page: Page, paidScenes: number) {
  await page.getByRole('button', { name: 'Slideshow', exact: true }).click()
  const sheet = page.getByRole('dialog', { name: 'Slideshow' })
  const approval = sheet.getByRole('checkbox')
  await expect(approval).not.toBeChecked()
  await expect(sheet).toContainText('Only unlocked content will play.')
  if (paidScenes > 0) {
    await expect(approval).toHaveAccessibleName('Allow coin purchases for up to ' + paidScenes + ' more scenes in this slideshow')
    await approval.check()
    await expect(sheet).toContainText('Each scene is charged separately. The total is unknown.')
    await expect(sheet).toContainText('Some formats can only be checked after unlocking.')
    await expect(sheet).toContainText('A video scene may cost coins even if it won’t play.')
    await expect(sheet).toContainText('Files and playback need separate approval and may cost extra.')
    await expect(sheet).toContainText(/Test album · Balance \d+ Coins/)
  }
  await sheet.getByRole('button', { name: 'Start slideshow' }).click()
  await expect(sheet).toHaveCount(0)
}
