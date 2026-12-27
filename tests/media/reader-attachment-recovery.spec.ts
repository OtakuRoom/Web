import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { CID } from 'multiformats/cid'
import { album } from '../../src/content/schema/scene-access.static.js'
import { prepareCatalog } from './app-catalog'
import { fixtureCid, purchases } from './reader-actions'

async function openAttachments(page: Page, video?: Buffer) {
  const book = await prepareCatalog(page, { fixed: 'single' })
  // Leave the first illustration intact for the slideshow back into this directory.
  const sceneId = 'edition-0-2'
  const catalog = { ...book, sceneId, scene: book.scene.replace(book.sceneId, sceneId) }
  const root = CID.createV1(0x70, CID.parse(fixtureCid('attachments')).multihash).toString()
  const files = [
    { name: 'first.txt', size: 4096, type: 2 },
    { name: video ? 'second.mp4' : 'second.txt', size: video?.length ?? 4096, type: 2 },
  ]
  const clip = {
    source: catalog.sourceName, attachmentScene: sceneId,
    path: '/ipfs/' + root + '/second.mp4', cid: video && fixtureCid(video), size: video?.length,
  }
  if (video) await page.exposeFunction('readTestRange', (offset: number, length: number) => {
    if (offset < 0 || length < 1 || offset + length > video.length || length > 256 * 1024) throw new RangeError()
    return video.subarray(offset, offset + length).toString('base64')
  })
  const tree = album.FileTree.encode({ root: { name: 'attachment', type: 0, children: files } }).finish()
  const descriptor = JSON.stringify({ layout: 'attachment', actions: [],
    attachmentTree: Buffer.from(tree).toString('base64'), attachmentPacket: btoa('clip') })
  await page.route('**/_native-test/codec.js', route => route.fulfill({ contentType: 'text/javascript', body: `
    window.decodeNativeTestScene = (_, data) => new TextDecoder().decode(data)
    window.resolveNativeTestAttachment = () => ${JSON.stringify(root)}
  ` }))
  await page.route('**/tests/media/app-art/network.ts', route => route.fulfill({ contentType: 'text/javascript', body: `
    import { localClient as base } from '/tests/media/app-art/network.ts?base'
    import { withVideo } from '/tests/media/video-network.ts'
    export const localClient = issues => class extends withVideo(base(issues), ${JSON.stringify(clip)}) {
      async readFile(path, options) {
        if (path === '/ipfs/${fixtureCid(sceneId)}/data_box.hive') return new TextEncoder().encode(${JSON.stringify(descriptor)})
        if (!path.startsWith('/ipfs/${root}/')) return super.readFile(path, options)
        options.signal?.throwIfAborted()
        if (!localStorage.getItem('buy_attachment')) throw Error('Unexpected attachment access')
        const file = path.split('/').at(-1)
        window.reads ??= []
        window.reads.push(file)
        if (file === 'second.txt' && window.offlineFile) throw new DOMException('Offline', 'NetworkError')
        return new TextEncoder().encode((file + '\\n').repeat(512).slice(0,4096))
      }
    }
  ` }))
  await page.goto(catalog.scene)
  await page.getByTestId('confirm-scene').click()
  await page.getByTestId('confirm-attachment').click()
  await expect(page.locator('.reader-text')).toContainText('first.txt')
  await page.locator('[data-intent=next-page]').click()
  if (!video) await expect(page.locator('.reader-text')).toContainText('second.txt')
  return catalog
}

const progress = (page: Page) => page.evaluate(() => navigator.locks.request('otakuroom-history', () =>
  JSON.parse(localStorage.getItem('otakuroom-last-read-v1:"test-user"') ?? 'null')))
const reads = (page: Page) => page.evaluate(() => Reflect.get(window, 'reads') as string[])
const offline = (page: Page, value: boolean) => page.evaluate(flag => Reflect.set(window, 'offlineFile', flag), value)

for (const action of ['retry', 'skip']) {
  test('a transient attachment failure preserves the saved page until ' + action, async ({ page }) => {
    await page.setViewportSize(action === 'retry' ? { width: 390, height: 844 } : { width: 1440, height: 900 })
    const catalog = await openAttachments(page)
    const stage = page.locator('.reader-stage')
    await stage.evaluate(el => { el.scrollTop = 5820 })
    await expect.poll(async () => (await progress(page))?.viewport?.hint.action).toBe('1')
    await expect.poll(async () => (await progress(page))?.viewport?.hint.y).toBeGreaterThan(.3)
    await page.locator('.reader-balance').click()
    await expect(page.locator('.resume-link a')).toHaveAttribute('href', catalog.scene)
    const saved = await progress(page)
    await offline(page, true)
    await page.goBack()

    await expect(page.locator('.reader-progress')).toHaveText('2 / 2')
    const message = stage.locator('.reader-message')
    await expect(message).toContainText('网络读取失败')
    await expect(message.getByRole('button')).toBeInViewport()
    const attempts = ['first.txt', 'second.txt', 'first.txt', 'second.txt', 'second.txt']
    expect(await reads(page)).toEqual(attempts)
    expect(await progress(page)).toEqual(saved)
    expect(await purchases(page)).toBe(2)
    if (action === 'retry') {
      await offline(page, false)
      await message.getByRole('button').click()
      await expect(stage.locator('.reader-text')).toContainText('second.txt')
      await expect.poll(() => stage.evaluate(el => el.scrollTop)).toBeCloseTo(5820, -1)
      expect(await reads(page)).toEqual([...attempts, 'second.txt'])
      await expect.poll(async () => (await progress(page))?.viewport?.token).not.toEqual(saved.viewport.token)
      expect((await progress(page))?.viewport?.hint).toMatchObject({ action: '1', y: expect.closeTo(saved.viewport.hint.y, 3) })

      // A keyboard turn belongs to the current reader, even when the
      // scene container still has focus after Retry.
      const reader = page.locator('.scene-reader')
      await reader.press('PageDown')
      await reader.press('PageDown')
      const after = await stage.evaluate(el => el.scrollTop)
      expect(after).toBeGreaterThan(6800)
      await expect.poll(async () => (await progress(page))?.viewport?.hint.y).toBeGreaterThan(saved.viewport.hint.y + .04)
      await page.setViewportSize({ width: 390, height: 680 })
      await expect.poll(() => stage.evaluate(el => el.clientHeight)).toBeLessThan(600)
      await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))))
      expect(await stage.evaluate(el => el.scrollTop)).toBeGreaterThanOrEqual(after - 1)
    } else {
      await page.locator('[data-intent=previous-page]').click()
      await expect(stage.locator('.reader-text')).toContainText('first.txt')
      await expect.poll(async () => (await progress(page))?.viewport?.hint.action).toBe('0')
    }
    expect(await purchases(page)).toBe(2)
    expect(await page.evaluate(() => ['buy_scene', 'buy_attachment'].map(k => localStorage.getItem(k)))).toEqual(['1', '1'])
    expect(catalog.outside).toEqual([])
  })
}

async function bookmarkVideo(page: Page) {
  const clip = readFileSync('tests/media/fixtures/colors-vp9.mp4')
  const catalog = await openAttachments(page, clip)
  const video = page.locator('.reader-video video')
  const expected = { action: '1', video: { time: expect.closeTo(1.25, 1), rate: 1.5 } }
  await expect(video).toHaveJSProperty('videoWidth', 32)
  await video.evaluate((el: HTMLVideoElement) => { el.currentTime = 1.25; el.playbackRate = 1.5 })
  await expect.poll(async () => (await progress(page))?.viewport?.hint).toMatchObject(expected)
  return { catalog, video, expected }
}

async function expectResume(page: Page, { video, expected }: Awaited<ReturnType<typeof bookmarkVideo>>) {
  await expect(video).toHaveJSProperty('paused', true)
  await expect.poll(() => video.evaluate((el: HTMLVideoElement) =>
    el.seeking || el.readyState < 2 ? -1 : el.currentTime)).toBeCloseTo(1.25, 1)
  await expect(video).toHaveJSProperty('playbackRate', 1.5)
  await expect.poll(async () => (await progress(page))?.viewport?.hint).toMatchObject(expected)
}

test('a mixed directory keeps the saved video position when format support is lost and restored', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const visit = await bookmarkVideo(page)
  const { catalog, video } = visit
  await page.locator('.reader-balance').click()
  await expect(page.locator('.resume-link a')).toHaveAttribute('href', catalog.scene)
  const saved = await progress(page)

  // Only the format probe changes. The same scene, file tree and grants are still valid.
  const probe = await page.evaluateHandle(() => HTMLMediaElement.prototype.canPlayType)
  await page.evaluate(() => { HTMLMediaElement.prototype.canPlayType = () => '' })
  await page.goBack()
  const message = page.locator('.reader-stage .reader-message')
  await expect(page.locator('.reader-progress')).toHaveText('2 / 2')
  await expect(message).toContainText('当前浏览器不支持此格式')
  await expect(message.getByRole('link', { name: '在御宅室中打开' })).toBeInViewport()
  await expect(message.getByRole('button')).toHaveCount(0)
  await expect(video).toHaveCount(0)
  expect(await progress(page)).toEqual(saved)
  expect(await purchases(page)).toBe(2)

  await page.locator('.reader-balance').click()
  await expect(page.locator('.resume-link a')).toHaveAttribute('href', catalog.scene)
  expect(await progress(page)).toEqual(saved)
  await page.evaluate(original => { HTMLMediaElement.prototype.canPlayType = original }, probe)
  await page.goBack()
  await expectResume(page, visit)
  await expect.poll(async () => (await progress(page))?.viewport?.token).not.toBe(saved.viewport.token)
  expect(await purchases(page)).toBe(2)
  expect(await page.evaluate(() => ['buy_scene', 'buy_attachment'].map(k => localStorage.getItem(k)))).toEqual(['1', '1'])
  expect(catalog.outside).toEqual([])
})

for (const blocked of [false, true]) {
  test('an unlocked slideshow ends at the saved file when video support is ' + (blocked ? 'lost' : 'available'), async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    const visit = await bookmarkVideo(page)
    await page.locator('[data-intent=previous-scene]').click()
    await page.getByTestId('confirm-scene').click()
    await expect(page.locator('.reader-action img')).toBeInViewport()
    await expect.poll(async () => (await progress(page))?.viewport?.hint.action).toBe('0')
    const saved = await progress(page)
    expect(await purchases(page)).toBe(3)
    if (blocked) await page.evaluate(() => { HTMLMediaElement.prototype.canPlayType = () => '' })
    await page.getByRole('button', { name: '幻灯片', exact: true }).click()
    const sheet = page.getByRole('dialog', { name: '幻灯片' })
    await sheet.locator('select').selectOption('2')
    await expect(sheet.getByRole('checkbox')).not.toBeChecked()
    await sheet.getByRole('button', { name: '开始播放' }).click()
    await expect(page).toHaveURL(visit.catalog.scene)
    await expect(page.locator('.reader-progress')).toHaveText('2 / 2')
    if (blocked) {
      await expect(page.locator('.reader-stage .reader-message')).toContainText('当前浏览器不支持此格式')
      expect(await progress(page)).toEqual(saved)
    } else await expectResume(page, visit)
    expect(await purchases(page)).toBe(3)
    expect(visit.catalog.outside).toEqual([])
  })
}
