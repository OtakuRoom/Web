import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { CID } from 'multiformats/cid'
import { album } from '../../src/content/schema/scene-access.static.js'
import { prepareCatalog } from './app-catalog'
import { fixtureCid, purchases } from './reader-actions'

async function prepareAttachments(page: Page, video?: Buffer, names = ['first.txt', video ? 'second.mp4' : 'second.txt']) {
  const book = await prepareCatalog(page, { fixed: 'single' })
  // Leave the first illustration intact for the slideshow back into this directory.
  const sceneId = 'edition-0-2'
  const catalog = { ...book, sceneId, scene: book.scene.replace(book.sceneId, sceneId) }
  const root = CID.createV1(0x70, CID.parse(fixtureCid('attachments')).multihash).toString()
  const files = names.map(name => ({ name, size: name === 'second.mp4' && video ? video.length : 4096, type: 2 }))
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
    window.reads ??= []
    window.resolveNativeTestAttachment = () => {
      localStorage.setItem('resolves', String(Number(localStorage.getItem('resolves')) + 1))
      return ${JSON.stringify(root)}
    }
  ` }))
  await page.route('**/tests/media/app-art/network.ts', route => route.fulfill({ contentType: 'text/javascript', body: `
    import { localClient as base } from '/tests/media/app-art/network.ts?base'
    import { withVideo } from '/tests/media/video-network.ts'
    export const localClient = issues => class extends withVideo(base(issues), ${JSON.stringify(clip)}) {
      async statFile(path) {
        window.reads.push('stat:' + path.split('/').at(-1))
        return super.statFile(path)
      }
      async readFile(path, options) {
        if (path === '/ipfs/${fixtureCid(sceneId)}/data_box.hive') return new TextEncoder().encode(${JSON.stringify(descriptor)})
        if (!path.startsWith('/ipfs/${root}/')) return super.readFile(path, options)
        options.signal?.throwIfAborted()
        const file = path.split('/').at(-1)
        window.reads.push(file)
        if (!localStorage.getItem('buy_attachment')) throw Error('Unexpected attachment access')
        if (file === 'second.txt' && window.offlineFile) throw new DOMException('Offline', 'NetworkError')
        return new TextEncoder().encode((file + '\\n').repeat(512).slice(0,4096))
      }
    }
  ` }))
  await page.goto(catalog.scene)
  return catalog
}

async function openAttachments(page: Page, video?: Buffer) {
  const catalog = await prepareAttachments(page, video)
  await page.getByTestId('confirm-scene').click()
  const buy = page.getByTestId('confirm-attachment')
  await expect(buy).toBeEnabled()
  if (!video) await expect(page.locator('.attachment-check')).toHaveCount(0)
  await buy.click()
  await expect(page.locator('.reader-text')).toContainText('first.txt')
  await page.locator('[data-intent=next-page]').click()
  if (!video) await expect(page.locator('.reader-text')).toContainText('second.txt')
  return catalog
}

const progress = (page: Page) => page.evaluate(() => navigator.locks.request('otakuroom-history', () =>
  JSON.parse(localStorage.getItem('otakuroom-last-read-v1:"test-user"') ?? 'null')))
const reads = (page: Page) => page.evaluate(() => Reflect.get(window, 'reads') as string[])
const offline = (page: Page, value: boolean) => page.evaluate(flag => Reflect.set(window, 'offlineFile', flag), value)

const ledger = (page: Page) => page.evaluate(() =>
  ['buy_scene', 'buy_attachment', 'test-purchases', 'resolves'].map(key => Number(localStorage.getItem(key))))

// Keep the same signed album and file order. Only the browser's verdict changes.
const probe = (page: Page, unknown?: 'video/mp4' | 'video/webm') => page.evaluate(mime => {
  HTMLMediaElement.prototype.canPlayType = type => {
    if (type === mime) throw new DOMException('Probe interrupted', 'NetworkError')
    return ''
  }
}, unknown)

for (const mixed of [false, true]) {
  test('keyboard reviews ' + (mixed ? 'mixed' : 'ordinary') + ' attachments before a second charge', async ({ page }) => {
    await page.setViewportSize(mixed ? { width: 390, height: 844 } : { width: 1440, height: 900 })
    const files = mixed ? ['first.txt', 'a.bin', 'b.bin', 'c.bin', 'd.bin'] : ['first.txt']
    const catalog = await prepareAttachments(page, undefined, files)
    const scene = page.getByTestId('confirm-scene')
    const buy = page.getByTestId('confirm-attachment')
    const charge = page.getByText('场景已解锁，附件另计费。')
    await scene.press('Enter')
    await expect(buy).toBeEnabled()
    await expect(charge).toBeFocused()
    await expect(charge).toBeInViewport()
    await page.keyboard.press('Enter')
    await page.keyboard.press('Tab')
    if (mixed) {
      await expect(page.locator('.attachment-check summary')).toBeFocused()
      await page.keyboard.press('Tab')
      await expect(page.getByRole('button', { name: '重新检查（不扣费）' })).toBeFocused()
      await page.keyboard.press('Tab')
      await expect(buy).toHaveAccessibleDescription(/共 5 个文件，整组计费.*第 2 个.*当前无法打开.*另有 1 个无法打开/)
    }
    await expect(buy).toBeFocused()
    await expect(buy).toHaveAccessibleDescription(/余额 127 金币.*上次消费 1 金币.*附件另计费.*文件完整性.*购买前无法预估/)
    expect(await ledger(page)).toEqual([1, 0, 1, 0])
    expect(await reads(page)).toEqual([])
    await page.keyboard.press('Enter')
    await expect(page.locator('.reader-text')).toContainText('first.txt')
    expect(await ledger(page)).toEqual([1, 1, 2, 1])
    expect(catalog.outside).toEqual([])
  })
}

test('a delayed attachment review respects keyboard focus on reader tools', async ({ page }) => {
  const catalog = await prepareAttachments(page)
  const options = page.locator('.reader-options')
  await page.route('**/_native-test/codec.js', async route => {
    await options.focus()
    await route.fallback()
  })
  const scene = page.getByTestId('confirm-scene')
  await expect(scene).toHaveAccessibleDescription(/余额 128 金币.*仅解锁场景.*另行收费.*购买前无法预估/)
  await scene.press('Enter')
  await expect(page.getByTestId('confirm-attachment')).toBeEnabled()
  await expect(options).toBeFocused()
  expect(await ledger(page)).toEqual([1, 0, 1, 0])
  expect(catalog.outside).toEqual([])
})

for (const touch of [true, false]) test.describe('mixed attachment consent by ' + (touch ? 'touch' : 'mouse'), () => {
  test.use({ hasTouch: touch, viewport: touch ? { width: 390, height: 844 } : { width: 1440, height: 900 } })

  test('free rechecks and fast repeat taps cannot approve changed results', async ({ page }) => {
    const catalog = await prepareAttachments(page, undefined, ['first.txt', 'second.mp4', 'third.webm'])
    const buy = page.getByTestId('confirm-attachment')
    const warning = page.locator('.attachment-check')
    const changed = page.locator('.access-card [role=alert]')
    const unavailable = '当前无法打开'
    const unknown = '能否打开尚未确认'
    async function review(mp4Unknown: boolean) {
      await expect(warning.locator('p')).toHaveText([
        '第 2 个 · MP4/M4V 视频 · ' + (mp4Unknown ? unknown : unavailable),
        '第 3 个 · WebM 视频 · ' + (mp4Unknown ? unavailable : unknown),
      ])
      await expect(buy).toBeEnabled()
      await expect(buy).not.toBeFocused()
      expect(await ledger(page)).toEqual([1, 0, 1, 0])
      expect(await reads(page)).toEqual([])
    }

    await probe(page, 'video/webm')
    await expect(page.getByTestId('confirm-scene')).toBeEnabled()
    await expect(warning).toHaveCount(0)
    expect(await ledger(page)).toEqual([0, 0, 0, 0])
    await page.getByTestId('confirm-scene').click()
    await review(false)
    await expect(buy).toHaveAccessibleDescription(/共 3 个文件，整组计费/)
    await expect(warning).not.toContainText(/second\.mp4|third\.webm|Probe interrupted/)
    await probe(page, 'video/mp4')
    await warning.getByRole('button', { name: '重新检查（不扣费）' }).click()
    await review(true)
    await expect(changed).toHaveCount(0)

    await page.clock.install()
    await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now() + 1000)))
    for (const mp4Unknown of [false, true, false]) {
      await probe(page, mp4Unknown ? 'video/mp4' : 'video/webm')
      const box = (await buy.boundingBox())!
      const x = box.x + box.width / 2, y = box.y + box.height - 7
      const click = () => touch ? page.touchscreen.tap(x, y) : page.mouse.click(x, y)
      await click()
      await review(mp4Unknown)
      await expect(changed).toContainText('未购买附件。请重新确认')
      // Ensure this is a genuine hit on the updated decision, even if the alert shifted the button.
      expect(await buy.evaluate((el, [x, y]) => el.contains(document.elementFromPoint(x, y)), [x, y])).toBe(true)
      await page.clock.fastForward(150)
      await click()
      await page.clock.fastForward(450)
      await buy.or(page.locator('.reader-text')).first().waitFor()
      expect(await ledger(page)).toEqual([1, 0, 1, 0])
      expect(await reads(page)).toEqual([])
      await expect(changed).toBeVisible()
    }
    await page.clock.resume()
    if (touch) await buy.tap()
    else await buy.click()
    await expect(page.locator('.reader-text')).toContainText('first.txt')
    await expect.poll(async () => (await progress(page))?.viewport?.hint.action).toBe('0')
    expect(await reads(page)).toEqual(['first.txt'])
    expect(await ledger(page)).toEqual([1, 1, 2, 1])
    expect(catalog.outside).toEqual([])
  })
})

test('an offline scene grant waits for a connection before a new attachment review', async ({ page, context }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const catalog = await prepareAttachments(page, undefined, ['first.txt', 'blocked.bin'])
  const panel = page.locator('.access-card')
  const reload = panel.getByRole('button', { name: '重新加载内容' })
  const buy = page.getByTestId('confirm-attachment')
  await page.getByTestId('confirm-scene').click()
  await expect(buy).toBeEnabled()

  await context.setOffline(true)
  await expect(reload).toBeDisabled()
  await expect(panel.getByRole('status')).toContainText('已离线')
  await expect(panel).toContainText('请勿刷新')
  await expect(buy).toHaveCount(0)
  await expect(panel.locator('.attachment-check')).toHaveCount(0)
  expect(await ledger(page)).toEqual([1, 0, 1, 0])
  expect(await reads(page)).toEqual([])

  await context.setOffline(false)
  await expect(reload).toBeEnabled()
  await expect(panel).not.toContainText('已离线')
  await expect(buy).toHaveCount(0)
  await reload.click()
  await expect(buy).toBeEnabled()
  await expect(buy).not.toBeFocused()
  await expect(panel.getByText('场景已解锁，附件另计费。')).toBeFocused()
  await expect(panel.locator('.attachment-check')).toContainText('当前无法打开')
  expect(await ledger(page)).toEqual([1, 0, 1, 0])
  expect(await reads(page)).toEqual([])
  expect(catalog.outside).toEqual([])
})

test('a fully authorized attachment keeps its retry offline without another purchase', async ({ page, context }) => {
  const catalog = await prepareAttachments(page, undefined, ['second.txt'])
  await page.getByTestId('confirm-scene').click()
  await page.getByTestId('confirm-attachment').click()
  await expect(page.locator('.reader-text')).toContainText('second.txt')
  await page.locator('.reader-balance').click()
  await expect(page.locator('.resume-link a')).toHaveAttribute('href', catalog.scene)
  await offline(page, true)
  await page.goBack()
  const reload = page.getByRole('button', { name: '重新加载内容' })
  await expect(reload).toBeEnabled()

  await context.setOffline(true)
  await page.waitForFunction(() => !navigator.onLine)
  await offline(page, false)
  await expect(reload).toBeEnabled()
  await reload.click()
  await expect(page.locator('.reader-stage')).toBeVisible()
  expect(await ledger(page)).toEqual([1, 1, 2, 3])
  // Playwright’s WebKit can block even an in-memory Blob when the context is offline.
  const readable = await page.evaluate(() => new Blob(['ok']).arrayBuffer().then(() => true, () => false))
  if (!readable) {
    await expect(page.locator('.reader-message')).toContainText('此页解码失败')
    await context.setOffline(false)
    await reload.click()
  }
  await expect(page.locator('.reader-text')).toContainText('second.txt')
  expect((await ledger(page)).slice(0, 3)).toEqual([1, 1, 2])
  expect(catalog.outside).toEqual([])
})

test('a wholly unsupported directory never offers an attachment purchase', async ({ page }) => {
  const catalog = await prepareAttachments(page, undefined, ['first.bin', 'second.mp4'])
  await probe(page)
  await page.getByTestId('confirm-scene').click()
  await expect(page.locator('.access-card')).toContainText('当前浏览器不支持此格式')
  await expect(page.getByTestId('confirm-attachment')).toHaveCount(0)
  await expect(page.locator('.attachment-check')).toHaveCount(0)
  expect(await ledger(page)).toEqual([1, 0, 1, 0])
  expect(await reads(page)).toEqual([])
  expect(catalog.outside).toEqual([])
})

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
