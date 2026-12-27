import { expect, test, type Locator, type Page } from '@playwright/test'
import { fixtureModule } from './reader-fixture'

type Scenario = 'temporary' | 'manual' | 'invalid' | 'offline' | 'queue' | 'lazy'

async function openAlbum(page: Page, scenario: Scenario) {
  const body = fixtureModule.replace('loadSceneThumbnail=image', 'loadSceneThumbnail=thumbnail') + `
    import { createArtworkCache } from '/src/artwork-cache.ts'
    const cache = createArtworkCache()
    const scenario = '${scenario}'
    if (scenario === 'queue' || scenario === 'lazy') {
      for (let i = 0; i < 60; i++) scenes.push({...scenes[0], identity:'item-'+i, ipfsHash:'test-'+i, bookmark:'Item '+i})
    }
    function count(key) {
      const n = Number(sessionStorage.getItem(key)) + 1
      sessionStorage.setItem(key, String(n))
      return n
    }
    function thumbnail(scene, signal) {
      return cache.read(scene.ipfsHash, signal, active => readThumbnail(scene, active))
    }
    async function readThumbnail(scene, signal) {
      count('starts')
      const attempt = count(scene.identity)
      if (scenario === 'queue' || (scenario === 'offline' && scene.identity === 'one' && attempt === 1)) {
        return new Promise((_, reject) => signal.addEventListener('abort', () => {
          count('aborts')
          reject(signal.reason)
        }, {once:true}))
      }
      if (scenario === 'invalid') {
        if (scene.identity === 'two') return undefined
        if (attempt === 1) return new Blob(['broken'], {type:'image/png'})
      }
      if (scene.identity === 'one' && attempt <= (scenario === 'manual' ? 3 : scenario === 'temporary' ? 1 : 0)) {
        throw Error('Temporary thumbnail failure')
      }
      return image()
    }
  `
  await page.context().route('**/*', route => {
    const request = route.request()
    return new URL(request.url()).hostname === '127.0.0.1' && request.method() === 'GET'
      ? route.continue() : route.abort()
  })
  await page.route('**/src/browse-content.ts*', route => route.fulfill({ contentType: 'text/javascript', body }))
  await page.addInitScript(() => localStorage.setItem('otakuroom-language', 'en'))
  await page.goto('/album/view/fixture')
  const cards = page.locator('.scene-grid .card-artwork')
  await expect(cards).toHaveCount(scenario === 'queue' || scenario === 'lazy' ? 62 : 2)
  const count = (key: string) => page.evaluate(k => Number(sessionStorage.getItem(k)), key)
  return { first: cards.first(), second: cards.nth(1), last: cards.last(), count }
}

async function decoded(card: Locator) {
  await expect(card.locator('img')).toBeVisible()
  await expect(card).toHaveAttribute('aria-busy', 'false')
  expect(await card.locator('img').evaluate(image => (image as HTMLImageElement).naturalWidth)).toBeGreaterThan(0)
}

test('one transient thumbnail failure recovers without reloading adjacent artwork', async ({ page }) => {
  const { first, second, count } = await openAlbum(page, 'temporary')
  await decoded(second)
  await decoded(first)
  expect(await count('one')).toBe(2)
  expect(await count('two')).toBe(1)
  const src = await first.locator('img').evaluate(image => (image as HTMLImageElement).src)
  const canRead = () => page.evaluate(url => fetch(url).then(r => r.ok, () => false), src)
  expect(await canRead()).toBe(true)
  await page.locator('a[href="/history"]').click()
  await expect(first).toHaveCount(0)
  expect(await canRead()).toBe(false)
})

test('each keyboard retry reads only the failed image once and stays on the album', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 })
  const { first, second, count } = await openAlbum(page, 'manual')
  const retry = first.getByRole('button', { name: 'Retry · Scene one' })
  for (const [language, text] of [['cn', '图片加载失败'], ['tw', '圖片載入失敗'], ['ja', '画像の読込に失敗'], ['en', 'Image unavailable']]) {
    await page.locator('.language select').selectOption(language)
    await expect(first.getByText(text)).toBeVisible()
  }
  expect(await count('one')).toBe(2)
  await expect(retry).toHaveAccessibleDescription('Image unavailable')
  await retry.press('Enter')
  await expect.poll(() => count('one')).toBe(3)
  await expect(retry).toBeFocused()
  await retry.click()
  await decoded(first)
  await decoded(second)
  expect(await count('one')).toBe(4)
  expect(await count('two')).toBe(1)
  await expect(page).toHaveURL(/\/album\/view\/fixture$/)
  expect(await page.evaluate(() => localStorage.getItem('test-purchases'))).toBeNull()
})

test('album retry keeps keyboard focus and ignores repeated activation until the cover decodes', async ({ page }) => {
  const body = fixtureModule.replace('loadAlbumCover=image', 'loadAlbumCover=cover') + `
    async function cover() {
      const count = Number(sessionStorage.getItem('covers')) + 1
      sessionStorage.setItem('covers', String(count))
      if (count === 1) return new Blob(['bad cover'], {type:'image/png'})
      await new Promise(resolve => addEventListener('finish-cover', resolve, {once:true}))
      return image()
    }
  `
  await page.route('**/src/browse-content.ts*', route => route.fulfill({ contentType: 'text/javascript', body }))
  await page.addInitScript(() => localStorage.setItem('otakuroom-language', 'en'))
  await page.setViewportSize({ width: 320, height: 568 })
  await page.goto('/search')
  const card = page.locator('.card-artwork.album')
  const retry = card.getByRole('button')
  await expect(retry).toHaveAccessibleDescription('Invalid image')
  await retry.press('Enter')
  await expect(retry).toBeFocused()
  await expect(retry).toHaveAttribute('aria-disabled', 'true')
  await page.keyboard.press('Enter')
  await page.evaluate(() => dispatchEvent(new Event('finish-cover')))
  await decoded(card)
  await expect(card).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/\/search$/)
  expect(await page.evaluate(() => sessionStorage.getItem('covers'))).toBe('2')
  expect(await page.evaluate(() => localStorage.getItem('test-purchases'))).toBeNull()
})

test('missing artwork has no retry and an undecodable image offers a manual read', async ({ page }) => {
  const { first, second, count } = await openAlbum(page, 'invalid')
  await expect(second.getByText('No public preview')).toBeVisible()
  await expect(second.getByRole('button')).toHaveCount(0)
  await expect(first.getByText('Invalid image')).toBeVisible()
  expect(await count('one')).toBe(1)
  await first.getByRole('button').click()
  await decoded(first)
  expect(await count('one')).toBe(2)
  expect(await count('two')).toBe(1)
})

test('offline interrupts an in-flight read and only that card resumes on reconnect', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const { first, second, count } = await openAlbum(page, 'offline')
  await decoded(second)
  await expect(first.locator('svg')).toHaveCSS('animation-name', 'none')
  await page.context().setOffline(true)
  await expect(first.getByText('Waiting for network')).toBeVisible()
  await expect(first.getByRole('button')).toHaveCount(0)
  expect(await count('aborts')).toBe(1)
  await page.context().setOffline(false)
  await decoded(first)
  expect(await count('one')).toBe(2)
  expect(await count('two')).toBe(1)
})

test('distant thumbnails are read only as they approach the viewport', async ({ page }) => {
  const { first, second, last, count } = await openAlbum(page, 'lazy')
  await decoded(first)
  await decoded(second)
  expect(await count('item-59')).toBe(0)
  await expect(last.locator('.artwork-placeholder')).toHaveCount(0, { timeout: 1000 })
  const src = await first.locator('img').getAttribute('src')
  const size = await first.evaluate(el => el.getBoundingClientRect().height)
  await first.focus()
  await last.scrollIntoViewIfNeeded()
  await decoded(last)
  expect(await count('item-59')).toBe(1)
  expect(await count('one')).toBe(1)
  await expect(second.locator('img')).toHaveCount(0, { timeout: 2000 })
  await expect(first).toBeFocused()
  await expect(first.locator('img')).toHaveCount(1)
  await first.blur()
  await expect(first.locator('img, .artwork-placeholder')).toHaveCount(0, { timeout: 2000 })
  expect(await page.evaluate(url => fetch(url!).then(r => r.ok, () => false), src)).toBe(false)
  expect(await first.evaluate(el => el.getBoundingClientRect().height)).toBe(size)
  await page.context().setOffline(true)
  await first.scrollIntoViewIfNeeded()
  await decoded(first)
  expect(await count('one')).toBe(1)
})

test('recent previews return offline after leaving the grid without another read or purchase', async ({ page }) => {
  const { first, second, count } = await openAlbum(page, 'temporary')
  await decoded(first)
  await decoded(second)
  await page.locator('a[href="/history"]').click()
  await expect(first).toHaveCount(0)
  await page.context().setOffline(true)
  await page.goBack()
  await decoded(first)
  await decoded(second)
  expect(await count('one')).toBe(2)
  expect(await count('two')).toBe(1)
  expect(await page.evaluate(() => localStorage.getItem('test-purchases'))).toBeNull()
})

test('leaving the grid cancels all four active reads and drops queued cards', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 960 })
  const { first, count } = await openAlbum(page, 'queue')
  await expect.poll(() => count('starts')).toBe(4)
  await page.locator('a[href="/history"]').click()
  await expect(first).toHaveCount(0)
  await expect.poll(() => count('aborts')).toBe(4)
  expect(await count('starts')).toBe(4)
  expect(await count('item-59')).toBe(0)
})
