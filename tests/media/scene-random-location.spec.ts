import { expect, test } from '@playwright/test'
import { serveCatalog } from './catalog-fixture'
import { albumPath, fixtureCid, fixtureModule, purchases, scenePath } from './reader-actions'
import { waitForFixtureOwner } from './personal-fixture'

test('random location chooses from the filtered scenes without opening a reader', async ({ page }) => {
  const frames = Array.from({ length: 100 }, (_, i) => {
    const n = i + 1, identity = 'random-' + n
    return { identity, ipfsHash: fixtureCid(identity), version: 1, actionNum: 1,
      kind: n === 100 ? 3 : 0, bookmark: n === 100 ? 'Only text' : 'Candidate ' + n }
  })
  const body = fixtureModule.replace('loadAlbum=async()=>({source,album,scenes})',
    'loadAlbum=async()=>{window.randomDirectoryReads=(window.randomDirectoryReads??0)+1;return {source,album,scenes}}') + `
    album.sceneNum = ${frames.length}
    scenes.splice(0, scenes.length, ...${JSON.stringify(frames)})
    const read = loadSceneContent
    loadSceneContent = (...args) => {
      window.randomSceneReads = (window.randomSceneReads ?? 0) + 1
      return read(...args)
    }
  `
  await serveCatalog(page, body, 'cn')
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(albumPath)
  await waitForFixtureOwner(page)
  const search = page.getByRole('searchbox', { name: '搜索书签或场景编号' })
  const random = page.getByRole('button', { name: '随机定位场景', exact: true })
  const bookmarks = page.getByRole('button', { name: '书签 100', exact: true })
  const sheet = page.getByRole('dialog', { name: '书签' })
  const image = page.getByRole('button', { name: '图片', exact: true })
  await search.fill('Candidate')
  await image.click()
  const pages = page.getByRole('combobox', { name: '场景分页' })
  await expect(pages).toHaveValue('0')
  await expect(page.locator('.scene-grid li')).toHaveCount(96)
  const directoryReads = () => page.evaluate(() => Number(Reflect.get(window, 'randomDirectoryReads') ?? 0))
  const before = await directoryReads()
  expect(before).toBeGreaterThan(0)

  await bookmarks.click()
  await expect(random).toBeVisible()
  await expect(random).toBeEnabled()
  // Keep deterministic selection local to the actual button's click task.
  await random.evaluate((button: HTMLButtonElement) => {
    const pick = Math.random
    Math.random = () => .999
    try { button.click() }
    finally { Math.random = pick }
  })
  const target = page.locator('[data-place="scene-random-99"]')
  await expect(sheet).toHaveCount(0)
  await expect(pages).toHaveValue('1')
  await expect(target).toBeFocused()
  await expect(target).toBeInViewport({ ratio: 1 })
  await expect(target).toHaveAttribute('tabindex', '-1')
  await expect(target.getByRole('link')).toHaveAttribute('href', scenePath('random-99'))
  await expect(search).toHaveValue('Candidate')
  await expect(image).toHaveAttribute('aria-pressed', 'true')
  await page.keyboard.press('Enter')
  await expect(target).toBeFocused()
  await expect(page).toHaveURL(albumPath)

  await search.fill('Only text')
  await expect(page.locator('.scene-grid li')).toHaveCount(0)
  await bookmarks.click()
  await expect(sheet).toBeVisible()
  await expect(random).toHaveCount(0)
  await sheet.getByRole('button', { name: '关闭', exact: true }).click()
  await page.getByRole('button', { name: '文本', exact: true }).click()
  await expect(page.locator('.scene-grid li')).toHaveCount(1)
  await bookmarks.click()
  await expect(sheet).toBeVisible()
  await expect(random).toHaveCount(0)
  await sheet.getByRole('button', { name: '关闭', exact: true }).click()
  await expect(page).toHaveURL(albumPath)
  expect(await directoryReads()).toBe(before)
  expect(await page.evaluate(() => Number(Reflect.get(window, 'randomSceneReads') ?? 0))).toBe(0)
  expect(await purchases(page)).toBe(0)
})

test('an unmarked album offers direct random location in the existing controls', async ({ page }) => {
  const body = fixtureModule + `
    scenes.forEach(scene => { scene.bookmark = '' })
    const read = loadSceneContent
    loadSceneContent = (...args) => {
      window.randomSceneReads = (window.randomSceneReads ?? 0) + 1
      return read(...args)
    }
  `
  await serveCatalog(page, body, 'cn')
  await page.setViewportSize({ width: 320, height: 568 })
  await page.goto(albumPath)
  await waitForFixtureOwner(page)
  await expect(page.locator('.bookmark-trigger')).toHaveCount(0)
  const random = page.getByRole('button', { name: '随机定位场景', exact: true })
  await expect(random).toBeVisible()
  await expect(random).toBeEnabled()
  const box = (await random.boundingBox())!
  expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44)
  await random.evaluate((button: HTMLButtonElement) => {
    const pick = Math.random
    Math.random = () => .999
    try { button.click() }
    finally { Math.random = pick }
  })
  const target = page.locator('[data-place="scene-two"]')
  await expect(target).toBeFocused()
  await expect(target.getByRole('link')).toHaveAttribute('href', scenePath('two'))
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page).toHaveURL(albumPath)
  expect(await page.evaluate(() => Number(Reflect.get(window, 'randomSceneReads') ?? 0))).toBe(0)
  expect(await purchases(page)).toBe(0)
})
