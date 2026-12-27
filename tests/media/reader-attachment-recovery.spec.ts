import { expect, test, type Page } from '@playwright/test'
import { CID } from 'multiformats/cid'
import { album } from '../../src/content/schema/scene-access.static.js'
import { prepareCatalog } from './app-catalog'
import { fixtureCid, purchases } from './reader-actions'

async function openAttachments(page: Page) {
  const catalog = await prepareCatalog(page, { fixed: 'single' })
  const root = CID.createV1(0x70, CID.parse(fixtureCid('attachments')).multihash).toString()
  const files = ['first.txt', 'second.txt'].map(name => ({ name, size: 4096, type: 2 }))
  const tree = album.FileTree.encode({ root: { name: 'attachment', type: 0, children: files } }).finish()
  const descriptor = JSON.stringify({ layout: 'attachment', actions: [],
    attachmentTree: Buffer.from(tree).toString('base64'), attachmentPacket: btoa('clip') })
  await page.route('**/_native-test/codec.js', route => route.fulfill({ contentType: 'text/javascript', body: `
    window.decodeNativeTestScene = () => ${JSON.stringify(descriptor)}
    window.resolveNativeTestAttachment = () => ${JSON.stringify(root)}
  ` }))
  // Reuse the signed catalog and separate attachment purchase channel.
  await page.route('**/tests/media/video-network.ts', async route => {
    const response = await route.fetch()
    const body = (await response.text()).replace('album.SceneType.Enum.VIDEO', 'album.SceneType.Enum.ATTACHMENT')
    await route.fulfill({ response, body })
  })
  await page.route('**/tests/media/app-art/network.ts', route => route.fulfill({ contentType: 'text/javascript', body: `
    import { localClient as base } from '/tests/media/app-art/network.ts?base'
    import { withVideo } from '/tests/media/video-network.ts'
    export const localClient = issues => class extends withVideo(base(issues), {source: ${JSON.stringify(catalog.sourceName)}}) {
      async readFile(path, options) {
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
  await expect(page.locator('.reader-text')).toContainText('second.txt')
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
