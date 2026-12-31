import { readFileSync } from 'node:fs'
import { expect, test, type Locator, type Page } from '@playwright/test'
import { CID } from 'multiformats/cid'
import { base36 } from 'multiformats/bases/base36'
import { expectAccountWithoutResume, albumCid, albumPath, confirmScene, fixtureCid, fixtureModule, holdAccount, ordinaryScene, readerLanguage, scenePath, sourceName, startSlides } from './reader-actions'
import { fixtureAccountKey, waitForFixtureOwner } from './personal-fixture'

// The checked-in two-second VP9 clip was generated with ffmpeg and has no audio.
const sample = "await (await fetch('/tests/media/fixtures/colors-vp9.mp4')).blob()"
const corrupt = "new Blob(['invalid video'], { type: 'video/mp4' })"
const purchases = (page: Page) => page.evaluate(() => localStorage.getItem('test-purchases'))
const paidVideo = fixtureModule
  .replace("identity:'one',bookmark:'Scene one'", "identity:'one',bookmark:'Video'").replace("kind:0","kind:2")
  .replace("const n=Number(localStorage.getItem('test-purchases')??0);", "count(method);const n=Number(localStorage.getItem('test-purchases')??0);")
  .replace("return {layout:'stack',actions:[{id:'one',media:await image()}]}", `await accountSession.authorizer(beforeSend,intent)({kind:'attachment',sourceAddress:name,packet:btoa('video'),sceneIdentity:scene.identity,sceneIpfsHash:scene.ipfsHash,edition:readingEdition(album,scene)},signal);
    localStorage.setItem('test-video-reads',String(Number(localStorage.getItem('test-video-reads')??0)+1));
    if(localStorage.getItem('test-fail-video')==='yes'){
      localStorage.removeItem('test-fail-video');await window.holdFailedRead?.();throw new Error('Synthetic attachment read failed')
    }
    return {layout:'video',actions:[{id:'clip',media:${sample}}]}`)
const videoLedger = (page: Page) => page.evaluate(()=>['buy_scene','buy_attachment','test-video-reads'].map(key=>Number(localStorage.getItem(key)??0)))

for (const touch of [false,true]) test('a fast reading tap cannot also purchase video playback: '+(touch?'touch':'mouse'), async ({browser}) => {
  const context=await browser.newContext({hasTouch:touch,viewport:{width:1024,height:800}})
  try {
    const page=await context.newPage()
    await page.route('**/src/app/runtime.ts*',route=>route.fulfill({contentType:'text/javascript',body:paidVideo}))
    await page.addInitScript(()=>localStorage.setItem('otakuroom-language','en'))
    await page.goto(scenePath())
    const read=page.getByRole('button',{name:'Read using coins'})
    await expect(read).toBeVisible()
    await page.clock.install()
    await page.clock.pauseAt(new Date(await page.evaluate(()=>Date.now()+1000)))
    const before=(await read.boundingBox())!
    const x=before.x+before.width/2,y=before.y+before.height-2
    const click=(x:number,y:number)=>touch?page.touchscreen.tap(x,y):page.mouse.click(x,y)
    await click(x,y)
    const play=page.getByRole('button',{name:'Play using coins'})
    await expect(play).toBeVisible()
    const after=(await play.boundingBox())!
    const nextY=Math.max(y,after.y+2)
    expect(nextY).toBeLessThan(after.y+after.height)
    expect(Math.abs(nextY-y)).toBeLessThan(16)
    await page.clock.fastForward(150)
    await click(x,nextY)
    await play.or(page.locator('.reader-stage video')).first().waitFor()
    expect(await videoLedger(page)).toEqual([1,0,0])
    await expect(play).toBeVisible()
    await page.clock.fastForward(450)
    await play.click()
    await expect(page.locator('.reader-video video')).toHaveJSProperty('videoWidth',32)
    expect(await videoLedger(page)).toEqual([1,1,1])
  } finally { await context.close() }
})

test.describe('purchase feedback on a phone', () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } })

  test.beforeEach(async ({ page }) => {
    // Count every request on the synthetic channel, including refusals without a grant.
    const body = paidVideo.replace("if(localStorage.getItem('test-denied')", `
      count('attempt-'+method)
      if (localStorage.getItem('test-denied')==='limit') {
        localStorage.removeItem('test-denied')
        return response({buyResourceResponse:{errorDailyLimitReached:true,costCoin:0,costVoucher:0}})
      }
      if(localStorage.getItem('test-denied')`)
    await page.route('**/src/app/runtime.ts*', route => route.fulfill({ contentType: 'text/javascript', body }))
  })

  const attempts = (page: Page) => page.evaluate(() =>
    ['attempt-buy_scene', 'attempt-buy_attachment'].map(key => Number(localStorage.getItem(key))))

  async function expectFeedback(alert: Locator) {
    await expect(alert).toBeInViewport({ ratio: 1 })
    await expect(alert).toBeFocused()
    expect(await alert.evaluate(el => {
      const box = el.getBoundingClientRect()
      return el.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2))
    })).toBe(true)
  }

  test('a repeat tap on a refused video purchase cannot submit a new request', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('otakuroom-language', 'cn'))
    await page.goto(scenePath())
    expect(await videoLedger(page)).toEqual([0, 0, 0])
    await page.getByTestId('confirm-scene').press('Enter')
    const play = page.getByTestId('confirm-attachment')
    const video = page.locator('.reader-video video')
    await expect(play).toBeEnabled()
    expect(await attempts(page)).toEqual([1, 0])
    expect(await videoLedger(page)).toEqual([1, 0, 0])
    await page.clock.install()
    await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now() + 1000)))
    for (const attempt of [1, 2]) {
      await page.evaluate(() => localStorage.setItem('test-denied', 'yes'))
      const box = (await play.boundingBox())!
      expect(box.height).toBeGreaterThanOrEqual(44)
      const x = box.x + box.width * attempt / 3, y = box.y + box.height / 2
      await page.touchscreen.tap(x, y)
      const alert = page.locator('.access-body').getByRole('alert')
      await expect(alert).toHaveText('未能购买，请检查账号状态。')
      await expectFeedback(alert)
      expect(await attempts(page)).toEqual([1, attempt])
      expect(await videoLedger(page)).toEqual([1, 0, 0])
      expect(await play.evaluate((el, [x, y]) => el.contains(document.elementFromPoint(x, y)), [x, y])).toBe(true)
      await page.clock.fastForward(150)
      await page.touchscreen.tap(x, y)
      await page.clock.fastForward(450)
      await play.or(video).first().waitFor()
      expect(await attempts(page)).toEqual([1, attempt])
      expect(await videoLedger(page)).toEqual([1, 0, 0])
      await expect(alert).toBeVisible()
    }
    await page.clock.resume()
    await play.tap()
    await expect(video).toHaveJSProperty('videoWidth', 32)
    expect(await attempts(page)).toEqual([1, 3])
    expect(await videoLedger(page)).toEqual([1, 1, 1])
  })

  test('narrow scene and playback refusals are readable before keyboard retry', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 })
    await page.addInitScript(() => localStorage.setItem('otakuroom-language', 'ja'))
    await page.goto(scenePath())
    const panel = page.locator('.reader-access')
    const notice = /金額は購入時にサーバーが決定します。.*再度料金がかかる場合があります。/
    for (const kind of ['scene', 'attachment']) {
      const button = page.getByTestId('confirm-' + kind)
      await expect(button).toBeEnabled()
      const scene = kind === 'scene'
      const hints = scene ? [
        /残高 9 コイン/,
        /今回はシーンのみを解放します。添付ファイルや動画は別料金の場合があります。.*再生できない場合があります。/,
        notice,
      ] : [
        /残高 8 コイン/, /前回の購入 1 コイン/,
        /シーンは解放済みです。動画の再生は別料金です。/,
        /実際の形式と破損の有無は購入後に確認できます。.*表示できない場合があります。/,
        notice,
      ]
      const label = scene ? 'コインで読む' : 'コインで再生'
      await expect(button).toHaveText(label)
      await expect(button).toHaveAccessibleName(label)
      await expect(button).toHaveAccessibleDescription(new RegExp(hints.map(hint => hint.source).join('.*')))

      // Scroll as a reader would. Locator taps can silently bring a clipped control into view.
      const area = (await panel.boundingBox())!
      await page.mouse.move(area.x + area.width / 2, area.y + area.height / 2)
      for (const item of [...hints.map(hint => panel.getByText(hint)), button]) {
        const box = (await item.boundingBox())!
        if (box.y < area.y || box.y + box.height > area.y + area.height) {
          await page.mouse.wheel(0, box.y - area.y - (area.height - box.height) / 2)
        }
        await expect(item).toBeInViewport({ ratio: 1 })
        expect(await item.evaluate(el => {
          const rect = el.getBoundingClientRect()
          return el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight &&
            el.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2))
        })).toBe(true)
      }
      expect(await attempts(page)).toEqual(scene ? [0, 0] : [2, 0])
      expect(await videoLedger(page)).toEqual(scene ? [0, 0, 0] : [1, 0, 0])
      await page.evaluate(k => localStorage.setItem('test-denied', k === 'scene' ? 'yes' : 'limit'), kind)
      // The two deliberate taps must be distinct even when both buttons scroll to the same row.
      const box = (await button.boundingBox())!
      expect(box.height).toBeGreaterThanOrEqual(44)
      const x = box.x + (scene ? 44 : 144), y = box.y + box.height / 2
      expect(await button.evaluate((el, [x, y]) => el.contains(document.elementFromPoint(x, y)), [x, y])).toBe(true)
      await page.touchscreen.tap(x, y)
      const alert = page.locator('.access-body').getByRole('alert')
      await expect(alert).toHaveText(kind === 'scene' ? '購入できませんでした。アカウントを確認してください。' : '本日の上限に達しました。')
      await expectFeedback(alert)
      await page.keyboard.press('Enter')
      await page.keyboard.press('Tab')
      await expect(button).toBeFocused()
      expect(await attempts(page)).toEqual(kind === 'scene' ? [1, 0] : [2, 1])
      expect(await videoLedger(page)).toEqual(kind === 'scene' ? [0, 0, 0] : [1, 0, 0])
      await page.keyboard.press('Enter')
    }
    await expect(page.locator('.reader-video video')).toHaveJSProperty('videoWidth', 32)
    expect(await attempts(page)).toEqual([2, 2])
    expect(await videoLedger(page)).toEqual([1, 1, 1])
  })

  test('a delayed refusal leaves focus on the reader tools', async ({ page }) => {
    await page.goto(scenePath())
    const read = page.getByTestId('confirm-scene')
    const options = page.locator('.reader-options')
    await expect(read).toBeEnabled()
    await page.evaluate(() => localStorage.setItem('test-denied', 'yes'))
    const release = await holdAccount(page)
    try {
      await read.press('Enter')
      await expect(page.locator('.loading-reader')).toBeVisible()
      await options.focus()
    } finally { await release() }
    await expect(page.locator('.access-body').getByRole('alert')).toBeVisible()
    await expect(options).toBeFocused()
    expect(await attempts(page)).toEqual([1, 0])
    expect(await videoLedger(page)).toEqual([0, 0, 0])
  })
})

const keepTab = 'Don’t refresh or close this tab or switch accounts.'
const retryHere = 'While access is valid, use “Reload content” to retry without another charge.'

for (const video of [true, false]) test('the unlocked scene needs protection before paying for ' + (video ? 'playback' : 'a file'), async ({ page }) => {
  await videoPage(page, video ? paidVideo : paidVideo.replace('kind:2', 'kind:1'))
  const action = video ? 'Play using coins' : 'Buy attachment using coins'
  await expect(page.getByRole('button', { name: action })).toBeVisible()
  const panel = page.locator('.access-body')
  await expect(panel).toContainText(video ? 'Video playback is charged separately.' : 'Attachments are charged separately.')
  await expect(panel).not.toContainText('without another charge')
  expect(await videoLedger(page)).toEqual([1, 0, 0])
  await expect(panel).toContainText(keepTab)
})

for (const video of [true, false]) test('a failed balance check before buying ' + (video ? 'playback' : 'a file') + ' requires fresh consent', async ({ page }) => {
  const file = paidVideo.replace('kind:2', 'kind:1').replace("layout:'video'", "layout:'attachment'").replace(sample, 'await image()')
  const body = (video ? paidVideo : file).replace("if(method==='user_detail')", `
    if(method==='user_detail' && localStorage.getItem('fail-wallet')) throw Error('Balance read offline')
    if(method==='user_detail')`)
  await videoPage(page, body)
  const panel = page.locator('.access-body')
  const buy = panel.getByRole('button', { name: video ? 'Play using coins' : 'Buy attachment using coins' })
  await expect(buy).toBeEnabled()
  await page.evaluate(() => localStorage.setItem('fail-wallet', 'yes'))
  await buy.press('Enter')
  await expect(panel).toContainText('Balance —')
  const failure = await panel.innerText()
  expect(await videoLedger(page)).toEqual([1, 0, 0])

  await page.evaluate(() => localStorage.removeItem('fail-wallet'))
  const retry = panel.getByRole('button', { name: /^(Retry|Reload content)$/ })
  if (await retry.isVisible()) await retry.click()
  await expect(buy).toBeDisabled()
  await panel.getByRole('button', { name: 'Check balance' }).click()
  await expect(buy).toBeEnabled()
  await expect(panel).toContainText(video ? 'Video playback is charged separately.' : 'Attachments are charged separately.')
  await expect(panel).not.toContainText('without another charge')
  expect(await videoLedger(page)).toEqual([1, 0, 0])
  await buy.press('Enter')
  if (video) await expect(page.locator('.reader-video video')).toHaveJSProperty('videoWidth', 32)
  else await expect(page.locator('.reader-stage img')).toHaveJSProperty('naturalWidth', 16)
  expect(await videoLedger(page)).toEqual([1, 1, 1])
  expect(failure).not.toContain('without another charge')
})

test('reopening a displayed video after Back can reload data without a first-frame warning', async ({ page }) => {
  await videoPage(page, paidVideo)
  await page.getByRole('button', { name: 'Play using coins' }).press('Enter')
  const player = page.locator('.reader-video video')
  await expect(player).toHaveJSProperty('videoWidth', 32)
  await expect.poll(() => page.evaluate(async () => {
    const { accountStorage } = await import('/src/account/storage.ts' as string) as typeof import('../../src/account/storage')
    return accountStorage.getItem('otakuroom-undisplayed-grants-v1:test-user')
  })).toBe('[]')
  expect(await videoLedger(page)).toEqual([1, 1, 1])
  await page.getByRole('button', { name: 'Back to album' }).click()
  await page.clock.install()
  let release!: () => void
  const pending = new Promise<void>(resolve => { release = resolve })
  await page.exposeFunction('holdFailedRead', () => pending)
  await page.evaluate(() => localStorage.setItem('test-fail-video', 'yes'))
  await page.locator('a[href*="/scene/one"]').click()
  await expect.poll(() => videoLedger(page)).toEqual([1, 1, 2])
  await page.clock.fastForward(6200)
  const waiting = page.locator('.loading-reader')
  await expect(waiting).toContainText('This is taking longer than usual.')
  await expect(waiting).not.toContainText(keepTab)
  release()
  const panel = page.locator('.access-body')
  const reload = panel.getByRole('button', { name: 'Reload content' })
  await expect(reload).toBeVisible()
  await expect(panel).toContainText('Network read failed.')
  await expect(panel).toContainText(retryHere)
  await expect(player).toHaveCount(0)
  expect(await videoLedger(page)).toEqual([1, 1, 2])
  const message = await panel.innerText()
  await reload.press('Enter')
  await expect(player).toHaveJSProperty('videoWidth', 32)
  expect(await videoLedger(page)).toEqual([1, 1, 3])
  expect(message).not.toContain(keepTab)
})

test('a failed authorized video read can reload its attachment without another purchase', async ({page}) => {
  await page.route('**/src/app/runtime.ts*',route=>route.fulfill({contentType:'text/javascript',body:paidVideo}))
  await page.addInitScript(()=>{localStorage.setItem('otakuroom-language','en');localStorage.setItem('test-fail-video','yes')})
  await page.goto(scenePath())
  await page.getByRole('button',{name:'Read using coins'}).click()
  const play=page.getByRole('button',{name:'Play using coins'})
  await expect(play).toBeVisible()
  await play.focus();await play.press('Enter')
  const reload=page.getByRole('button',{name:'Reload content'})
  await expect(reload).toBeVisible()
  await expect(page.locator('.access-body')).toContainText(keepTab)
  await expect(page.locator('.access-body')).toContainText(retryHere)
  expect(await videoLedger(page)).toEqual([1,1,1])
  await reload.focus();await reload.press('Enter')
  await expect(page.locator('.reader-video video')).toHaveJSProperty('videoWidth',32)
  expect(await videoLedger(page)).toEqual([1,1,2])
})

test('the separate video charge shows a public preview and a keep-tab-open notice in all languages', async ({page})=>{
  await page.setViewportSize({width:320,height:740})
  const fixture=paidVideo.replace('loadSceneThumbnail=image',"loadSceneThumbnail=async()=>{localStorage.setItem('public-preview','yes');return await image()}")
  await page.route('**/src/app/runtime.ts*',route=>route.fulfill({contentType:'text/javascript',body:fixture}))
  await page.addInitScript(()=>localStorage.setItem('otakuroom-language','en'))
  await page.goto(scenePath())
  await page.getByRole('button',{name:'Read using coins'}).click()
  await expect(page.locator('.video-access-preview img')).toBeVisible()
  for(const [language,message,button] of [
    ['en','The scene is unlocked. Video playback is charged separately. Don’t refresh or close this tab or switch accounts.','Play using coins'],
    ['cn','场景已解锁，视频另计费。请勿刷新、关闭此标签页或切换账号。','使用金币播放'],
    ['tw','場景已解鎖，影片另計費。請勿重新整理、關閉此分頁或切換帳號。','使用金幣播放'],
    ['ja','シーンは解放済みです。動画の再生は別料金です。このタブを更新したり閉じたり、アカウントを切り替えたりしないでください。','コインで再生'],
  ]){
    await readerLanguage(page,language)
    const notice=page.getByText(message,{exact:true})
    await expect(notice).toBeVisible()
    await expect(page.getByRole('button',{name:button})).toBeVisible()
    expect(await notice.evaluate(el=>el.getBoundingClientRect().right<=innerWidth && el.scrollWidth<=el.clientWidth)).toBe(true)
    expect(await videoLedger(page)).toEqual([1,0,0])
  }
  expect(await page.evaluate(()=>localStorage.getItem('public-preview'))).toBe('yes')
  await expect(page.locator('.reader-video video')).toHaveCount(0)
  expect(await page.evaluate(()=>Object.keys(localStorage).some(key=>key.startsWith('otakuroom-last-read-v1')))).toBe(false)
})

test('video preview keeps a 16:9 footprint through loading, invalid artwork and retry', async ({page})=>{
  await page.setViewportSize({width:320,height:740})
  const fixture=paidVideo.replace('loadSceneThumbnail=image',`loadSceneThumbnail=async()=>{
    if(localStorage.getItem('test-purchases')&&!window.previewAttempt){window.previewAttempt=1;await new Promise(resolve=>window.releasePreview=resolve);return new Blob(['bad'],{type:'image/png'})}
    return image()
  }`)
  await page.route('**/src/app/runtime.ts*',route=>route.fulfill({contentType:'text/javascript',body:fixture}))
  await page.addInitScript(()=>localStorage.setItem('otakuroom-language','en'))
  await page.goto(scenePath())
  await page.getByRole('button',{name:'Read using coins'}).click()
  await page.waitForFunction(()=>!!Reflect.get(window,'releasePreview'))
  const cover=page.locator('.video-access-preview')
  const initial=(await cover.boundingBox())!
  expect(initial.width/initial.height).toBeCloseTo(16/9,2)
  await page.evaluate(()=>Reflect.get(window,'releasePreview')())
  await expect(cover.getByText('Invalid image')).toBeVisible()
  expect(await cover.boundingBox()).toEqual(initial)
  await cover.getByRole('button').click()
  await expect(cover.locator('img')).toHaveJSProperty('naturalWidth',16)
  expect(await cover.boundingBox()).toEqual(initial)
  expect(await videoLedger(page)).toEqual([1,0,0])
})

test('slideshow enters a video scene without buying its attachment until Play is clicked', async ({page}) => {
  const fixture=fixtureModule
    .replace("identity:'two',bookmark:'Scene two',ipfsHash:'"+fixtureCid('reader-two')+"',version:1,kind:0", "identity:'two',bookmark:'Video',ipfsHash:'"+fixtureCid('reader-two')+"',version:1,kind:2")
    .replace("if(new TextDecoder().decode(body.sceneEncryptionData??body.attachmentEncryptionData)==='two')throw Error('fake response lost');", '')
    .replace("return {layout:'stack',actions:[{id:'one',media:await image()}]}", `if(scene.kind===2){
      await accountSession.authorizer(beforeSend,intent)({kind:'attachment',sourceAddress:name,packet:btoa('video'),sceneIdentity:scene.identity,sceneIpfsHash:scene.ipfsHash,edition:readingEdition(album,scene)},signal);
      return {layout:'video',actions:[{id:'clip',media:${sample}}]}
    }return {layout:'stack',actions:[{id:'one',media:await image()}]}`)
  await page.route('**/src/app/runtime.ts*',route=>route.fulfill({contentType:'text/javascript',body:fixture}))
  await page.addInitScript(()=>localStorage.setItem('otakuroom-language','en'))
  await page.goto(scenePath())
  await page.getByRole('button',{name:'Read using coins'}).click()
  await expect(page.locator('.reader-stage img')).toBeInViewport()
  await page.clock.install()
  await startSlides(page,1)
  await page.clock.runFor(4500)
  await expect(page).toHaveURL(scenePath('two'))
  const play=page.getByRole('button',{name:'Play using coins'})
  await expect(play).toBeVisible()
  expect(await purchases(page)).toBe('2')
  await page.clock.runFor(12000)
  expect(await purchases(page)).toBe('2')
  await play.click()
  await expect(page.locator('.reader-video video')).toHaveJSProperty('videoWidth',32)
  expect(await purchases(page)).toBe('3')
})

async function openVideo(page: Page, media = sample, slideshow = false) {
  const action = "{id:'clip',label:'Silent sample',media:" + media + "}"
  const body = fixtureModule.replace("layout:'stack',actions:[{id:'one',media:await image()}]", slideshow
    ? "layout:'stack',actions:[{id:'one',media:await image()}," + action + "]"
    : "layout:'video',actions:[" + action + "]")
  await page.route('**/src/app/runtime.ts*', route => route.fulfill({ contentType: 'text/javascript', body }))
  await page.addInitScript(() => localStorage.setItem('otakuroom-language', 'en'))
  await page.goto(scenePath())
  await page.getByRole('button', { name: 'Read using coins' }).click()
  return page.locator('.reader-video video')
}

async function playUntilProgress(video: Locator) {
  // WebKit can keep play() pending after resuming at half speed even as it
  // presents new frames. Verify a later frame and advancing playback time.
  const start = await video.evaluate((el: HTMLVideoElement) => new Promise<number>((resolve, reject) => {
    const time = el.currentTime
    const frame: VideoFrameRequestCallback = (_, info) => {
      if (info.mediaTime > time) resolve(time)
      else el.requestVideoFrameCallback(frame)
    }
    el.requestVideoFrameCallback(frame)
    el.play().catch(reject)
  }))
  await expect.poll(() => video.evaluate((el: HTMLVideoElement) => el.currentTime)).toBeGreaterThan(start + .05)
  await expect(video).toHaveJSProperty('paused', false)
}

test('inline video keeps its native controls, seek bounds, rate and pause on leaving', async ({ page }) => {
  const video = await openVideo(page)
  await expect(video).toHaveAccessibleName('Silent sample')
  await expect(video).toHaveJSProperty('controls', true)
  // Firefox renders inline but does not expose the reflected IDL property.
  await expect(video).toHaveAttribute('playsinline', '')
  if (await video.evaluate(el => 'playsInline' in el)) await expect(video).toHaveJSProperty('playsInline', true)
  await expect(video).toHaveJSProperty('videoWidth', 32)
  await expect(page.locator('.video-feedback')).toHaveCount(0)
  const speed = page.getByRole('combobox', { name: 'Playback speed' })
  for (const rate of [.25, .5, .75, .8, 1, 1.2, 1.25, 1.5, 1.75, 2]) {
    await speed.selectOption(String(rate))
    await expect(video).toHaveJSProperty('playbackRate', rate)
  }
  await page.getByRole('button', { name: 'Forward 5 seconds' }).click()
  await expect(video).toHaveJSProperty('currentTime', 2)
  await page.getByRole('button', { name: 'Rewind 5 seconds' }).click()
  await expect(video).toHaveJSProperty('currentTime', 0)
  await page.keyboard.press('ArrowRight')
  await expect(page).toHaveURL(scenePath('one'))
  const player = (await video.elementHandle())!
  await video.evaluate((el: HTMLVideoElement) => { el.playbackRate = .5 })
  await playUntilProgress(video)
  await policyVisibility(page, true)
  await expect(video).toHaveJSProperty('paused', true)
  await policyVisibility(page, false)
  await expect(video).toHaveJSProperty('paused', true)
  await expect(speed).toHaveValue('0.5')
  await playUntilProgress(video)
  await page.getByRole('button', { name: 'Back to album' }).click()
  await expect(video).toHaveCount(0)
  expect(await player.evaluate(el => (el as HTMLVideoElement).paused)).toBe(true)
  await page.getByRole('link', { name: 'History', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Continue reading' })).toBeVisible()
  expect(await purchases(page)).toBe('1')
})

test('gift and share dialogs pause local video without a hidden resume or second debit', async ({page}) => {
  const cid = 'bafkreigvlgljc3eemrjyrozyuzw67rpg2jenvjsfrq3qlh7wrxdhwabvuy'
  const body = fixtureModule.replace("ipfsHash:'"+albumCid+"'", "ipfsHash:'" + cid + "'")
    .replace("isProductionReading=()=>false", "isProductionReading=()=>true")
    .replace("layout:'stack',actions:[{id:'one',media:await image()}]", "layout:'video',actions:[{id:'clip',media:" + sample + "}]")
  await page.route('**/src/app/runtime.ts*', route => route.fulfill({contentType:'text/javascript',body}))
  await page.addInitScript(()=>localStorage.setItem('otakuroom-language','en'))
  await page.goto('/album/view/'+cid+'/scene/one?source=k51qzi5uqu5diwt9jtoj58nc0scd99g9jo8qruewwx8xyiybpqmdgv4horfgm6')
  await page.getByRole('button',{name:'Read using coins'}).click()
  const video=page.locator('.reader-video video')
  await expect(video).toHaveJSProperty('videoWidth',32)
  await page.getByRole('combobox',{name:'Playback speed'}).selectOption('0.5')
  await video.evaluate((el:HTMLVideoElement)=>{el.loop=true})
  const checkOverlay = async (name:string) => {
    await playUntilProgress(video)
    await page.getByRole('button',{name,exact:true}).click()
    await expect(page.getByRole('dialog',{name,exact:true})).toBeVisible()
    await expect(video).toHaveJSProperty('paused',true)
    // A media play event behind the visible modal must not restart playback.
    await video.evaluate((el:HTMLVideoElement)=>{void el.play().catch(()=>{})})
    await expect(video).toHaveJSProperty('paused',true)
    const time=await video.evaluate((el:HTMLVideoElement)=>el.currentTime)
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog',{name,exact:true})).toHaveCount(0)
    await video.evaluate(()=>new Promise<void>(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))))
    await expect(video).toHaveJSProperty('paused',true)
    await expect(video).toHaveJSProperty('playbackRate',.5)
    expect(await video.evaluate((el:HTMLVideoElement)=>el.currentTime)).toBeCloseTo(time,2)
  }
  await checkOverlay('Gift')
  await checkOverlay('Share')
  // No remote purchase is involved; the fixture ledger counts local RPCs.
  expect(await purchases(page)).toBe('1')
})

// Mock only the publication/validated Operation boundary. The catalog revision,
// actual reader and object URL are the real application; no live requests or money.
async function openPolicyVideo(page: Page) {
  const origin=new URL(test.info().project.use.baseURL!).origin
  await page.context().route('**/*',route=>{
    const request=route.request()
    // WebKit routes local blob: URLs too. They have an origin but no hostname.
    return new URL(request.url()).origin===origin && request.method()==='GET' ? route.continue() : route.abort()
  })
  const body=fixtureModule
    .replace("isProductionReading=()=>false", "isProductionReading=()=>true")
    .replace("export const previewSourceNames=()=>[name],loadSourceNames=async()=>[name],sourceCatalogRevision={value:0,__v_isRef:true},", `
      const {shallowRef}=await import('/node_modules/.vite/deps/vue.js')
      let sources=[name]
      export const sourceCatalogRevision=shallowRef(0), previewSourceNames=()=>sources
      export async function loadSourceNames(_signal,refresh){
        if(!refresh)return sources
        localStorage.setItem('policy-refreshes',String(Number(localStorage.getItem('policy-refreshes')??0)+1))
        const outcome=localStorage.getItem('policy-outcome')
        if(navigator.onLine===false || outcome==='signature' || outcome==='unconfirmed' || outcome==='revoked'){
          if(sources.length){sources=[];sourceCatalogRevision.value++}
          if(outcome!=='revoked')throw Error('Synthetic unavailable or invalid signed policy')
        }
        return sources
      }
      export const `)
    .replace("loadAlbum=async()=>({source,album,scenes})","loadAlbum=async()=>{if(!sources.length)throw Error('Source is no longer allowed');return {source,album,scenes}}")
    .replace("layout:'stack',actions:[{id:'one',media:await image()}]", "layout:'video',actions:[{id:'clip',media:"+sample+"}]")
  await page.route('**/src/app/runtime.ts*',route=>route.fulfill({contentType:'text/javascript',body}))
  await page.addInitScript(()=>localStorage.setItem('otakuroom-language','en'))
  await page.goto(scenePath())
  await page.getByRole('button',{name:'Read using coins'}).click()
  const video=page.locator('.reader-video video')
  await expect(video).toHaveJSProperty('videoWidth',32)
  return video
}
const policyRefreshes=(page:Page)=>page.evaluate(()=>Number(localStorage.getItem('policy-refreshes')??0))
function policyVisibility(page:Page, hidden:boolean) {
  return page.evaluate(value=>{
    Object.defineProperty(document,'hidden',{configurable:true,value})
    document.dispatchEvent(new Event('visibilitychange'))
  },hidden)
}

for(const outcome of ['unchanged','revoked','signature','unconfirmed']) test('offline local video and restored signed policy: '+outcome,async({page})=>{
  const video=await openPolicyVideo(page)
  await page.getByRole('combobox',{name:'Playback speed'}).selectOption('0.5')
  // Ensure media, not just metadata, is buffered before the connection drops.
  await playUntilProgress(video)
  await video.evaluate((el:HTMLVideoElement)=>{el.pause();el.currentTime=.75;el.loop=true})
  await expect(video).toHaveJSProperty('seeking',false)
  const src=await video.getAttribute('src')
  const before=await policyRefreshes(page)
  await page.clock.install()
  await page.context().setOffline(true)
  await page.waitForFunction(()=>!navigator.onLine)
  await page.clock.fastForward(125_000)
  await policyVisibility(page,true)
  await policyVisibility(page,false)
  await expect(video).toHaveAttribute('src',src!)
  await expect(video).toHaveJSProperty('currentTime',.75)
  await expect(video).toHaveJSProperty('playbackRate',.5)
  expect(await policyRefreshes(page)).toBe(before)
  await playUntilProgress(video)
  await video.evaluate((el:HTMLVideoElement)=>el.pause())
  expect(await purchases(page)).toBe('1')
  // A background reconnection must revalidate immediately, not at the next
  // minute tick or only once this tab becomes visible.
  await policyVisibility(page,true)
  await page.evaluate(mode=>localStorage.setItem('policy-outcome',mode),outcome)
  await page.context().setOffline(false)
  await expect.poll(()=>policyRefreshes(page)).toBeGreaterThan(before)
  if(outcome==='unchanged'){
    await expect(video).toHaveAttribute('src',src!)
    await expect(video).toHaveJSProperty('playbackRate',.5)
    await expect(video).toHaveJSProperty('paused',true)
    await policyVisibility(page,false)
    // An explicit attempt to enter another paid scene offline must not debit.
    await page.context().setOffline(true)
    await page.waitForFunction(()=>!navigator.onLine)
    await page.getByRole('button',{name:'Next scene'}).click()
    await expect(page).toHaveURL(/\/scene\/two/)
  }else await expect(video).toHaveCount(0)
  expect(await purchases(page)).toBe('1')
})

test('first play offline either advances or recovers the same local video after reconnect', async ({page,context}) => {
  const video = await openPolicyVideo(page)
  const src = await video.getAttribute('src')
  await page.getByRole('combobox', { name: 'Playback speed' }).selectOption('0.5')
  await video.evaluate((el: HTMLVideoElement) => { el.currentTime = .75 })
  await expect(video).toHaveJSProperty('seeking', false)
  await context.setOffline(true)
  await page.waitForFunction(() => !navigator.onLine)
  await video.evaluate((el: HTMLVideoElement) => el.play())
  // WebKit can resolve play() but then fail to open a local blob: URL offline.
  await expect.poll(() => video.evaluate((el: HTMLVideoElement) => !!el.error || el.currentTime > .8)).toBe(true)
  const error = await video.evaluate((el: HTMLVideoElement) => el.error?.code)
  const status = page.locator('.reader-video [role=status]')
  if (error) {
    expect(error).toBe(2)
    await expect(status).toHaveText('Loading will resume when you’re online.')
    await expect(video).toHaveJSProperty('paused', true)
  } else await video.evaluate((el: HTMLVideoElement) => el.pause())
  await context.setOffline(false)
  await expect(video).toHaveJSProperty('error', null)
  await expect(video).toHaveJSProperty('videoWidth', 32)
  await expect(video).toHaveJSProperty('seeking', false)
  await expect(video).toHaveJSProperty('paused', true)
  await expect(video).toHaveJSProperty('playbackRate', .5)
  if (error) await expect(video).toHaveJSProperty('currentTime', .75)
  await expect(video).toHaveAttribute('src', src!)
  await expect(status).toHaveCount(0)
  await playUntilProgress(video)
  expect(await purchases(page)).toBe('1')
})

test('a missing first frame never marks a broken scene as displayed', async ({ page }) => {
  const video = await openVideo(page, corrupt)
  await expect(page.locator('.video-feedback').getByRole('link',{name:'Open in OtakuRoom'})).toBeVisible()
  await expect(page.getByRole('button',{name:'Reload video'})).toHaveCount(0)
  const note = page.locator('.receipt-warning[role=status]')
  await expect(note).toContainText('Don’t refresh or close this tab or switch accounts.')
  await expect(note).not.toContainText(/retry|another charge|Reload/)
  // Late player events cannot substitute for a decoded frame.
  await video.dispatchEvent('loadedmetadata')
  await video.dispatchEvent('loadeddata')
  await video.dispatchEvent('canplay')
  await expect(video).toHaveJSProperty('videoWidth', 0)
  await page.locator('.reader-options').click()
  await page.getByRole('dialog').getByRole('link', { name: 'History', exact: true }).click()
  await expect(page).toHaveURL('/history')
  await expect(page.getByRole('heading', { name: 'Continue reading' })).toHaveCount(0)
  expect(await purchases(page)).toBe('1')
})

test('buffering can recover or reload the same object URL at the saved time and rate', async ({ page }) => {
  const video = await openVideo(page)
  await expect(video).toHaveJSProperty('videoWidth', 32)
  await page.waitForFunction(() => Object.keys(localStorage).some(k => k.startsWith('otakuroom-last-read-v1:')))
  const url = await video.getAttribute('src')
  expect(url).toMatch(/^blob:/)
  await page.getByRole('combobox', { name: 'Playback speed' }).selectOption('1.25')
  await video.evaluate((el: HTMLVideoElement) => { el.currentTime = .75 })
  await expect(video).toHaveJSProperty('seeking', false)
  await page.clock.install()
  const status = page.locator('.reader-video [role=status]')
  await video.dispatchEvent('waiting')
  await expect(status).toHaveText('Buffering video…')
  await video.dispatchEvent('canplay')
  await expect(status).toHaveCount(0)
  const footprint = await video.boundingBox()
  await video.dispatchEvent('waiting')
  await page.clock.fastForward(15_100)
  await expect(status).toHaveText('The video is taking too long to load.')
  await expect(page.locator('.receipt-warning[role=status]')).toHaveCount(0)
  expect(await video.boundingBox()).toEqual(footprint)
  await page.getByRole('button', { name: 'Reload video' }).click()
  await expect(status).toHaveCount(0)
  await expect(video).toBeFocused()
  await expect(video).toHaveAttribute('src', url!)
  await expect(video).toHaveJSProperty('currentTime', .75)
  await expect(video).toHaveJSProperty('playbackRate', 1.25)
  await expect(video).toHaveJSProperty('paused', true)
  expect(await purchases(page)).toBe('1')
})

test('actual playback progress clears waiting without a second playing event', async ({page}) => {
  const video=await openVideo(page)
  await expect(video).toHaveJSProperty('readyState',4)
  const waiting=await video.evaluate(async (el:HTMLVideoElement)=>{
    await el.play()
    el.addEventListener('playing',()=>{el.dataset.replayed='yes'},{once:true})
    const time=el.currentTime
    el.dispatchEvent(new Event('waiting'))
    // The first native timeupdate can arrive before a Playwright round trip.
    // Read the rendered message after Vue flushes, in the same browser task.
    await Promise.resolve()
    return {time,message:el.closest('.reader-video')?.querySelector('[role=status]')?.textContent}
  })
  expect(waiting.message).toBe('Buffering video…')
  await expect.poll(()=>video.evaluate((el:HTMLVideoElement)=>el.currentTime)).toBeGreaterThan(waiting.time)
  await expect(page.locator('.reader-video [role=status]')).toHaveCount(0)
  await expect(video).not.toHaveAttribute('data-replayed','yes')
  await expect(video).toHaveJSProperty('paused',false)
})

test('an unresolved video retry holds keyboard focus and rejects a repeat until timeout', async ({page})=>{
  const video=await openVideo(page)
  await expect(video).toHaveJSProperty('videoWidth',32)
  // Dimensions can arrive with metadata. Let the first frame finish loading
  // before injecting a stall, otherwise a real canplay clears the synthetic wait.
  await expect(video).toHaveJSProperty('readyState',4)
  await page.clock.install()
  await video.dispatchEvent('waiting')
  await page.clock.fastForward(15_100)
  // Deterministic synthetic decoder stall. Never touch the actual network.
  await video.evaluate((el:HTMLVideoElement)=>{el.load=()=>{el.dataset.loads=String(Number(el.dataset.loads??0)+1)}})
  const retry=page.getByRole('button',{name:'Reload video'})
  await retry.press('Enter')
  await expect(retry).toBeFocused()
  await expect(retry).toHaveAttribute('aria-disabled','true')
  await page.keyboard.press('Enter')
  await expect(video).toHaveAttribute('data-loads','1')
  await page.clock.fastForward(15_100)
  await expect(retry).toBeFocused()
  await expect(retry).not.toHaveAttribute('aria-disabled','true')
  expect(await purchases(page)).toBe('1')
})

test('unsupported video stops a slideshow, offers the App and never authorizes another scene', async ({ page }) => {
  const video = await openVideo(page, corrupt, true)
  await expect(page.locator('.reader-stage img')).toBeVisible()
  await page.clock.install()
  await startSlides(page,1)
  await page.clock.runFor(4_000)
  const status = page.locator('.reader-video [role=status]')
  await expect(status).toHaveText('This browser cannot display this format.')
  await expect(page.locator('.reader-end [aria-pressed=true]')).toHaveCount(0)
  const url = await video.getAttribute('src')
  const client = page.locator('.video-feedback').getByRole('link',{name:'Open in OtakuRoom'})
  await expect(page.getByRole('button',{name:'Reload video'})).toHaveCount(0)
  await expect(client).toHaveAttribute('href', /otakuroom/)
  for (const [width, height] of [[320, 568], [568, 320]]) {
    await page.setViewportSize({ width, height })
    await expect.poll(() => client.evaluate(el => {
      const box = el.getBoundingClientRect()
      return box.height >= 44 && el.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2))
    })).toBe(true)
  }
  await expect(status).toHaveText('This browser cannot display this format.')
  await expect(video).toHaveAttribute('src', url!)
  await page.clock.fastForward(20_000)
  await expect(page).toHaveURL(scenePath('one'))
  expect(await purchases(page)).toBe('1')
})

test('Escape exits fullscreen after the tools hide without a second pointer gesture',async ({page})=>{
  const video=await openVideo(page)
  await expect(video).toHaveJSProperty('videoWidth',32)
  await page.clock.install()
  await page.getByRole('button',{name:'Full Screen'}).click()
  const reader=page.locator('.scene-reader')
  await expect(reader).toHaveClass(/\bfull\b/)
  await page.clock.runFor(2800)
  await expect(reader).toHaveClass(/tools-hidden/)
  await expect(page.locator('.video-extra')).toBeHidden()
  await page.keyboard.press('Escape')
  await expect(reader).not.toHaveClass(/\bfull\b/)
  await expect(page.locator('.video-extra')).toBeVisible()
  expect(await purchases(page)).toBe('1')
})

test('inline playback and 44px video controls fit the reader after rotation', async ({ page }) => {
  const video = await openVideo(page)
  await expect(video).toHaveJSProperty('videoWidth', 32)
  for (const [width, height] of [[320, 568], [568, 320], [667, 375], [844, 390], [1280, 720]]) {
    await page.setViewportSize({ width, height })
    await expect(page.locator('.reader-progress')).toHaveCount(0)
    await expect(page.locator('.reader-navigation [data-intent]')).toHaveCount(2)
    await expect(page.getByRole('button',{name:'Next scene'})).toBeInViewport()
    const fits = await page.locator('.reader-stage').evaluate(stage => {
      const frame = stage.getBoundingClientRect()
      return [...stage.querySelectorAll('video, .video-extra > *')].every(control => {
        const box = control.getBoundingClientRect()
        return box.width >= 44 && box.height >= 44 && box.top >= frame.top - 1 && box.bottom <= frame.bottom + 1 &&
          box.left >= frame.left - 1 && box.right <= frame.right + 1 &&
          control.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2))
      })
    })
    expect(fits, width + '×' + height).toBe(true)
  }
})

test('a visible still image cannot settle a video purchase after decoding failed',async({page})=>{
  const body=fixtureModule.replace("layout:'stack',actions:[{id:'one',media:await image()}]",
    "layout:'video',actions:[{id:'clip',media:"+corrupt+",thumbnail:await image()},{id:'still',media:await image()}]")
  await page.route('**/src/app/runtime.ts*',route=>route.fulfill({contentType:'text/javascript',body}))
  await page.addInitScript(()=>localStorage.setItem('otakuroom-language','en'))
  await page.goto(scenePath())
  await page.getByRole('button',{name:'Read using coins'}).click()
  await expect(page.locator('.video-feedback').getByRole('link',{name:'Open in OtakuRoom'})).toBeVisible()
  await page.locator('.reader-thumb').nth(1).click()
  await page.locator('.reader-stage img').evaluate((image:HTMLImageElement)=>image.decode())
  await expect(page.locator('.reader-stage img')).toBeInViewport()
  await page.evaluate(()=>new Promise<void>(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))))
  expect(await page.evaluate(()=>Object.keys(localStorage).some(key=>key.startsWith('otakuroom-last-read-v1:')))).toBe(false)
  await page.reload()
  await expect(page.getByText(/Access was granted in a different session/)).toBeVisible()
  expect(await purchases(page)).toBe('1')
})

const videoBytes = readFileSync(new URL('./fixtures/colors-vp9.mp4', import.meta.url))
const videoCid = fixtureCid(videoBytes)
const streamed = `import {videoFile} from '/src/media/video-range.ts';import {prepareVideo} from '/src/media/video-bridge.ts';\n` + paidVideo
  .replace("await accountSession.authorizer(beforeSend,intent)({kind:'scene'", "await prepareVideo(signal); await accountSession.authorizer(beforeSend,intent)({kind:'scene'")
  .replace("await accountSession.authorizer(beforeSend,intent)({kind:'attachment'", "await prepareVideo(signal,'video/mp4'); await accountSession.authorizer(beforeSend,intent)({kind:'attachment'")
  .replace("media:"+sample, `video:videoFile({
    async statFile(path) {
      if(path!=='/ipfs/${videoCid}') throw Error('Unexpected video target')
      return {size:${videoBytes.length}n,cid:'${videoCid}'}
    },
    async readFileRange(cid,{offset,length,signal}){
      if(cid!=='${videoCid}' || offset < 0 || length < 1 || offset+length > ${videoBytes.length})
        throw Error('Unexpected video range')
      if(localStorage.getItem('interrupt')==='yes'){
        localStorage.setItem('range-failures',String(Number(localStorage.getItem('range-failures'))+1))
        throw new DOMException('Temporary read outage','NetworkError')
      }
      const bytes=await (await fetch('/tests/media/fixtures/colors-vp9.mp4',{signal})).arrayBuffer()
      return new Uint8Array(bytes.slice(offset,offset+length))
    }
  },signal=>signal.throwIfAborted(),'/ipfs/${videoCid}',${videoBytes.length},'video/mp4')`)
  .replace("coin:9", "coin:100").replace("coin:8},costCoin:1","coin:90-10*n},costCoin:10")

async function videoPage(page:Page, body:string) {
  await page.route('**/src/app/runtime.ts*',route=>route.fulfill({contentType:'text/javascript',body}))
  await page.addInitScript(()=>localStorage.setItem('otakuroom-language','en'))
  await page.goto(scenePath())
  await confirmScene(page,0)
}

for (const layout of ['video','stack']) test('video playback cannot use reader keys to buy an adjacent scene in '+layout+' layout', async ({page})=>{
  const body=streamed.replace("layout:'video'", "layout:'"+layout+"'")
    .replace('const scenes=[', "const scenes=[{identity:'zero',ipfsHash:'"+fixtureCid('reader-zero')+"',version:1,kind:0,actionNum:1},")
    .replace("==='two')throw Error", "==='never')throw Error")
    .replace("await prepareVideo(signal,'video/mp4')", "if(scene.identity!=='one')return {layout:'stack',actions:[{id:'still',media:await image()}]};await prepareVideo(signal,'video/mp4')")
  await videoPage(page,body)
  await page.getByRole('button',{name:'Play using coins'}).press('Enter')
  const reader=page.locator('.scene-reader')
  await expect(reader.locator('video')).toHaveJSProperty('readyState',4)
  await page.waitForFunction(()=>Object.keys(localStorage).some(key=>key.startsWith('otakuroom-last-read-v1:')))
  await expect(reader).toBeFocused()
  if(layout==='stack'){
    // A swipe can start in the gap next to a playback control.
    const bar=page.locator('.video-extra')
    const box=(await bar.boundingBox())!
    await page.mouse.move(box.x+box.width-18,box.y+box.height/2)
    await page.mouse.down()
    await page.mouse.move(box.x+18,box.y+box.height/2,{steps:8})
    await page.mouse.up()
    await expect(page).toHaveURL(scenePath('one'))
    await reader.focus()
  }
  for(const key of ['ArrowRight','ArrowLeft','PageDown','PageUp']){
    await page.keyboard.press(key)
    await expect(page).toHaveURL(scenePath('one'))
  }
  expect(await videoLedger(page)).toEqual([1,1,1])
  await page.getByRole('button',{name:'Next scene'}).press('Enter')
  await expect(page).toHaveURL(scenePath('two'))
  await ordinaryScene(page,2)
  await expect.poll(()=>videoLedger(page)).toEqual([2,1,1])
})

test('native range failure after payment can restart without a second authorization', async ({page}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await videoPage(page,streamed)
  await expect(page.getByRole('button',{name:'Play using coins'})).toBeVisible()
  await page.evaluate(()=>localStorage.setItem('interrupt','yes'))
  await page.getByRole('button',{name:'Play using coins'}).press('Enter')
  const reload=page.getByRole('button',{name:'Reload video'})
  await expect(reload).toBeVisible()
  await expect(page.locator('.reader-access')).toHaveCount(0)
  await expect(page.locator('.video-feedback')).toContainText('Network read failed.')
  const note = page.locator('.receipt-warning[role=status]')
  for (const [language, keep, action] of [
    ['cn', '请勿刷新、关闭此标签页或切换账号', '重新加载视频'],
    ['tw', '請勿重新整理、關閉此分頁或切換帳號', '重新載入影片'],
    ['ja', 'アカウントを切り替えたりしないでください', '動画を再読込'],
    ['en', 'Don’t refresh or close this tab or switch accounts', 'Reload video'],
  ]) {
    await readerLanguage(page, language)
    await expect(note).toContainText(keep)
    await expect(note).toContainText(action)
    await expect(page.getByRole('button', { name: action })).toBeInViewport({ ratio: 1 })
  }
  await expect(page.locator('.scene-reader')).toHaveAccessibleDescription(/Reload video.*without another charge/)
  await page.setViewportSize({ width: 568, height: 320 })
  await expect(reload).toBeInViewport({ ratio: 1 })
  await expect(note).toBeInViewport({ ratio: 1 })
  expect(await videoLedger(page)).toEqual([1,1,1])
  expect(await page.evaluate(()=>Object.keys(localStorage).some(key=>key.startsWith('otakuroom-last-read-v1')))).toBe(false)
  await page.evaluate(()=>localStorage.removeItem('interrupt'))
  await reload.click()
  const player=page.locator('.reader-video video')
  await expect(player).toHaveJSProperty('videoWidth',32)
  await player.evaluate((element:HTMLVideoElement)=>element.play())
  await expect.poll(()=>player.evaluate((v:HTMLVideoElement)=>v.currentTime)).toBeGreaterThan(.1)
  await expect(player).toHaveAttribute('src',/^\/_media\/[0-9a-f-]{36}$/)
  await expect(note).toHaveCount(0)
  await page.waitForFunction(() => Object.keys(localStorage).some(k => k.startsWith('otakuroom-last-read-v1:')))
  await expect(page.getByRole('link',{name:'Account 80 Coins'})).toBeVisible()
  expect(await videoLedger(page)).toEqual([1,1,1])
})

test('native range reopens do not renew an exhausted read budget before reconnect', async ({page,context}) => {
  await videoPage(page,streamed)
  await page.getByRole('button',{name:'Play using coins'}).press('Enter')
  const player=page.locator('.reader-video video')
  await expect(player).toHaveJSProperty('readyState',4)
  const src=await player.getAttribute('src')
  await page.getByRole('combobox',{name:'Playback speed'}).selectOption('0.75')
  await player.evaluate((video:HTMLVideoElement)=>{video.currentTime=.25})
  await expect(player).toHaveJSProperty('seeking',false)
  const failures=()=>page.evaluate(()=>Number(localStorage.getItem('range-failures')))
  await page.evaluate(()=>localStorage.setItem('interrupt','yes'))
  // Hold backoff open while Chromium cancels and reopens the failed GET.
  await page.clock.install()
  await page.clock.pauseAt(new Date(await page.evaluate(()=>Date.now()+1000)))
  const reopen=()=>player.evaluate((video:HTMLVideoElement)=>new Promise<void>(resolve=>{
    navigator.serviceWorker.addEventListener('message',()=>resolve(),{once:true})
    video.load()
  }))
  await reopen()
  await expect.poll(failures).toBe(1)
  await reopen()
  await page.clock.fastForward(1_000)
  await expect.poll(failures).toBe(2)
  await reopen()
  await page.clock.resume()
  await context.setOffline(true)
  await page.waitForFunction(()=>!navigator.onLine)
  await player.dispatchEvent('waiting')
  await expect(page.locator('.reader-video [role=status]')).toHaveText('Loading will resume when you’re online.')
  await page.evaluate(()=>localStorage.removeItem('interrupt'))
  await context.setOffline(false)
  await expect(player).toHaveJSProperty('readyState',4)
  await expect(player).toHaveAttribute('src',src!)
  await expect(player).toHaveJSProperty('paused',true)
  await expect(player).toHaveJSProperty('currentTime',.25)
  await expect(player).toHaveJSProperty('playbackRate',.75)
  await playUntilProgress(player)
  await expect(page.locator('.reader-video [role=status]')).toHaveCount(0)
  expect(await failures()).toBe(2)
  expect(await videoLedger(page)).toEqual([1,1,1])
})

test('a paused native seek shares one deadline and retries the latest frame in the same grant', async ({page}) => {
  await videoPage(page,streamed)
  await page.getByRole('button',{name:'Play using coins'}).press('Enter')
  const player=page.locator('.reader-video video')
  await expect(player).toHaveJSProperty('readyState',4)
  const url=await player.getAttribute('src')
  await page.getByRole('combobox',{name:'Playback speed'}).selectOption('1.5')
  await player.evaluate((v: HTMLVideoElement) => { v.volume = .375; v.muted = true })
  await page.clock.install()
  await page.clock.pauseAt(new Date(await page.evaluate(()=>Date.now()+1000)))
  const status=page.locator('.reader-video [role=status]')
  // Hold the native seek open without waiting or playing. A previous frame
  // and late metadata must not settle the new target.
  await player.evaluate((video:HTMLVideoElement)=>{
    Object.defineProperty(video,'seeking',{value:true})
    Object.defineProperty(video,'currentTime',{writable:true,value:.25})
    video.dispatchEvent(new Event('seeking'))
  })
  await page.clock.fastForward(250)
  await expect(status).toHaveCount(0)
  await page.clock.fastForward(100)
  await expect(status).toHaveText('Seeking to 0:00…')
  await page.clock.fastForward(10_000)
  await player.evaluate((video:HTMLVideoElement)=>{video.currentTime=1.5})
  for(const event of ['seeking','waiting','loadedmetadata','canplay','seeked']) await player.dispatchEvent(event)
  await expect(status).toHaveText('Seeking to 0:01…')
  await page.clock.fastForward(4_700)
  await player.dispatchEvent('loadedmetadata')
  await expect(status).toHaveText('Couldn’t load the frame at 0:01.')
  await page.clock.resume()
  await page.getByRole('button',{name:'Reload video'}).click()
  await expect(player).not.toHaveAttribute('src',url!)
  await expect(player).toHaveJSProperty('seeking',false)
  await expect(player).toHaveJSProperty('currentTime',1.5)
  await expect(player).toHaveJSProperty('playbackRate',1.5)
  await expect(player).toHaveJSProperty('muted', true)
  await expect(player).toHaveJSProperty('volume', .375)
  await expect(player).toHaveJSProperty('paused',true)
  await expect(player).toBeFocused()
  await expect(status).toHaveCount(0)
  expect(await videoLedger(page)).toEqual([1,1,1])
})

test.describe('video readiness on a phone', () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } })

  test('a repeat tap after identical video preflight failures cannot purchase the scene', async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator.serviceWorker, 'controller', { configurable: true, value: { state: 'redundant' } })
    })
    await videoPage(page, streamed)
    const alert = page.locator('.access-body').getByRole('alert')
    const read = page.getByTestId('confirm-scene')
    const play = page.getByTestId('confirm-attachment')
    await expect(alert).toHaveText('Network read failed.')
    await expect(read).toBeEnabled()
    const first = await alert.elementHandle()
    if (!first) throw Error('Missing first video preflight failure')
    await page.clock.install()
    await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now() + 1000)))
    const box = (await read.boundingBox())!
    const x = box.x + box.width / 2, y = box.y + box.height / 2
    await page.touchscreen.tap(x, y)
    await first.waitForElementState('hidden')
    await expect(alert).toHaveText('Network read failed.')
    await expect(read).toBeEnabled()
    expect(await videoLedger(page)).toEqual([0, 0, 0])
    expect(await read.evaluate((el, [x, y]) => el.contains(document.elementFromPoint(x, y)), [x, y])).toBe(true)

    await page.evaluate(() => Reflect.deleteProperty(navigator.serviceWorker, 'controller'))
    await page.clock.fastForward(150)
    await page.touchscreen.tap(x, y)
    await page.clock.fastForward(450)
    await page.clock.resume()
    await read.or(play).first().waitFor()
    expect(await videoLedger(page)).toEqual([0, 0, 0])
    await expect(alert).toBeVisible()
    await read.tap()
    await expect(play).toBeEnabled()
    expect(await videoLedger(page)).toEqual([1, 0, 0])
  })
})

test('a missing worker blocks the scene and an unsupported container blocks only the attachment', async ({page}) => {
  await page.addInitScript(()=>Object.defineProperty(navigator,'serviceWorker',{value:undefined}))
  await videoPage(page,streamed)
  await expect(page.locator('.reader-access a')).toBeVisible()
  expect(await videoLedger(page)).toEqual([0,0,0])
})

test('a browser supporting WebM alone does not buy an MP4 attachment', async ({page}) => {
  await page.addInitScript(()=>{
    HTMLMediaElement.prototype.canPlayType=(type:string)=>type==='video/webm'?'maybe':''
  })
  await videoPage(page,streamed)
  await expect(page.locator('.reader-access a')).toBeVisible()
  expect(await videoLedger(page)).toEqual([1,0,0])
})

test('insufficient balance for video keeps scene access and gives a separate wallet retry', async ({page}) => {
  const body=paidVideo.replace("count(method);",`if (method==='buy_attachment'&&!localStorage.getItem('refusal')){
    localStorage.setItem('refusal','1')
    return response({buyResourceResponse:{errorNotEnoughCoin:true,costCoin:0,costVoucher:0}})
  }
  count(method);`).replace("if(method==='user_detail')", "if(method==='user_detail'&&localStorage.getItem('fail-wallet'))throw Error('offline');if(method==='user_detail')")
  await videoPage(page,body)
  const play=page.getByRole('button',{name:'Play using coins'})
  await play.click()
  await expect(page.getByText('Not enough coins.',{exact:true})).toBeVisible()
  await expect(page.getByText('Not enough coins.',{exact:true})).toBeFocused()
  await expect(page.getByRole('button',{name:'Read using coins'})).toHaveCount(0)
  await expect(play).toBeVisible()
  await page.evaluate(()=>localStorage.setItem('fail-wallet','yes'))
  await page.getByRole('button',{name:'Check balance'}).click()
  await expect(page.getByText(/Couldn’t refresh the balance/)).toBeVisible()
  await page.evaluate(()=>localStorage.removeItem('fail-wallet'))
  await page.getByRole('button',{name:'Check balance'}).click()
  await expect(page.getByRole('button',{name:/Check balance.*7/})).toBeVisible()
  expect(await videoLedger(page)).toEqual([1,0,0])
  await play.click()
  await expect(page.locator('.reader-video video')).toHaveJSProperty('videoWidth',32)
  expect(await videoLedger(page)).toEqual([1,1,1])
})

for (const [width,height,route] of [[844,390,'account'],[320,568,'gifts']] as const) {
  test('short-screen video returns paused from '+route+' without a purchase', async ({page}) => {
    await page.setViewportSize({width,height})
    const fixture=streamed.replace('loadAlbum=async()=>({source,album,scenes})',`loadAlbum=async()=>{
      if(window.breakOnce){window.breakOnce=false;throw Error('Directory unavailable')}
      return {source,album,scenes}
    }`)
    await videoPage(page,fixture)
    await page.getByRole('button',{name:'Play using coins'}).press('Enter')
    const player=page.locator('.reader-video video')
    await expect(player).toHaveJSProperty('videoWidth',32)
    await player.evaluate(async (v:HTMLVideoElement)=>{
      v.playbackRate=1.25
      v.currentTime=.6
      await v.play()
    })
    const options=page.locator('.reader-options')
    await options.click()
    await expect(player).toHaveJSProperty('paused',true)
    const position=await player.evaluate((v:HTMLVideoElement)=>v.currentTime)
    await page.getByRole('dialog').locator('a[href^="/'+route+'"]').click({timeout:2500})
    await expect(page.locator('.site-header h1')).toHaveText(route==='account'?'Account':'Gift')
    await expect(page.locator('video')).toHaveCount(0)
    if (route==='account') await page.evaluate(()=>Reflect.set(window,'breakOnce',true))
    await page.getByRole('button',{name:'Back',exact:true}).click()
    if (route==='account') await page.getByRole('button',{name:'Retry'}).click()
    await expect(player).toHaveJSProperty('videoWidth',32)
    await expect(player).toHaveJSProperty('paused',true)
    await expect(player).toHaveJSProperty('playbackRate',1.25)
    await expect.poll(()=>player.evaluate((v:HTMLVideoElement)=>v.currentTime)).toBeCloseTo(position,1)
    expect(await videoLedger(page)).toEqual([1,1,2])
  })
}

const videoSnapshot = (video: Locator) => video.evaluate((v: HTMLVideoElement) => {
  const ctx = document.createElement('canvas').getContext('2d')!
  if (!v.seeking && v.readyState >= 2) ctx.drawImage(v, 0, 0)
  const [red, , blue] = ctx.getImageData(10, 10, 1, 1).data
  return { time: v.currentTime, rate: v.playbackRate, paused: v.paused, seeking: v.seeking,
    muted: v.muted, volume: v.volume,
    frame: red - blue > 160 ? 'red' : blue - red > 160 ? 'blue' : 'missing' }
})

test('reviewing a scene preserves normal paused video time, speed and authorization', async ({ page }) => {
  await videoPage(page, streamed)
  const originalDocument = await page.evaluateHandle(() => document)
  await page.getByRole('button', { name: 'Play using coins' }).press('Enter')
  const video = page.locator('.reader-video video')
  const snapshot = () => videoSnapshot(video)
  async function pauseAt(time: number, rate: number) {
    await expect(video).toHaveJSProperty('videoWidth', 32)
    await page.locator('.video-extra select').selectOption(String(rate))
    await video.evaluate((v: HTMLVideoElement, time) => { v.pause(); v.currentTime = time }, time)
    await expect.poll(snapshot).toMatchObject({ rate, paused: true, seeking: false, frame: time < 1 ? 'red' : 'blue' })
  }

  await expect(video).toHaveJSProperty('videoWidth', 32)
  await video.evaluate((v: HTMLVideoElement) => { v.volume = .375; v.muted = true })
  await playUntilProgress(video)
  // Seek between frame boundaries on the 2 fps fixture.
  await pauseAt(.25, 1.25)
  const normal = await snapshot()
  expect(normal).toMatchObject({ muted: true, volume: .375 })
  expect(normal.time).toBeGreaterThan(0)
  await page.waitForFunction(() => Object.keys(localStorage).some(key => key.startsWith('otakuroom-last-read-v1:')))
  expect(await videoLedger(page)).toEqual([1, 1, 1])

  await page.locator('.reader-options').click()
  await page.getByRole('dialog').getByRole('link', { name: 'History', exact: true }).click()
  await page.getByRole('button', { name: 'Scene History' }).click()
  await page.locator('.saved-list a').first().click()
  await expect(page).toHaveURL(scenePath('one'))
  await expect(page.locator('.scene-position')).toContainText('History')
  await expect.poll(snapshot).toMatchObject({ frame: 'red', time: 0, paused: true, muted: false, volume: 1 })
  expect((await videoBookmark(page)).viewport.hint.video).toEqual({ time: expect.closeTo(normal.time, 2), rate: normal.rate })
  await video.evaluate((v: HTMLVideoElement) => { v.volume = .625; v.muted = false })
  await pauseAt(1.25, .75)
  expect((await snapshot()).time).toBeGreaterThan(normal.time)
  expect(await videoLedger(page)).toEqual([1, 1, 2])

  await page.getByRole('button', { name: 'History', exact: true }).click()
  await page.getByRole('button', { name: 'Album History' }).click()
  await page.locator('.resume-link a').first().click()
  await expect(page).toHaveURL(scenePath('one'))
  await expect(page.locator('.scene-position')).not.toContainText('History')
  await expect.poll(snapshot).toEqual({ ...normal, time: expect.closeTo(normal.time, 2) })
  expect(await originalDocument.evaluate(doc => doc === document)).toBe(true)
  expect(await videoLedger(page)).toEqual([1, 1, 3])
})

// The fixture represents an already verified publication. Only an explicit
// scene request followed by a separate attachment request may open this clip.
const videoSigner = CID.parse(sourceName, base36).toString()
const videoBookmark = (page: Page) => page.evaluate(() =>
  JSON.parse(localStorage.getItem('otakuroom-last-read-v1:"test-user"') ?? '{}'))

async function bookmarkBlueFrame(page: Page, body = streamed) {
  await videoPage(page, body)
  await page.getByRole('button', { name: 'Play using coins' }).press('Enter')
  const video = page.locator('.reader-video video')
  await expect(video).toHaveJSProperty('videoWidth', 32)
  await video.evaluate((v: HTMLVideoElement) => { v.muted = true; v.volume = .375; v.currentTime = 1.25 })
  await page.locator('.video-extra select').selectOption('1.5')
  await expect.poll(() => videoSnapshot(video)).toMatchObject({ frame: 'blue', paused: true, rate: 1.5 })
  await expect.poll(() => page.evaluate(async () => {
    const { accountStorage } = await import('/src/account/storage.ts' as string) as typeof import('../../src/account/storage')
    return accountStorage.getItem('otakuroom-undisplayed-grants-v1:test-user')
  })).toBe('[]')
  await expect.poll(() => videoBookmark(page)).toMatchObject({
    path: scenePath(), edition: { identity: 'fixture', version: 1, signer: videoSigner },
    viewport: {
      signedPath: '/ipfs/' + fixtureCid('reader-source'), sceneCID: fixtureCid('reader-one'), sceneVersion: 1, kind: 2,
      hint: { action: 'clip', video: { time: expect.closeTo(1.25, 2), rate: 1.5 } },
    },
  })
  return video
}

test('Undo restores a signed video bookmark without reusing the cleared visit’s sound', async ({ page }) => {
  const video = await bookmarkBlueFrame(page)
  const saved = await videoBookmark(page)
  await page.locator('.reader-options').click()
  await page.getByRole('dialog').getByRole('link', { name: 'History', exact: true }).click()
  await page.locator('[data-intent=clear-history]').click()
  await page.locator('[data-intent=confirm-history]').click()
  await expect.poll(() => videoBookmark(page)).toEqual({})
  await page.locator('[data-intent=undo-history]').click()
  await expect(page.locator('.resume-link a')).toHaveAttribute('href', scenePath())
  const restored = await videoBookmark(page)
  expect(restored.viewport.token).not.toBe(saved.viewport.token)
  expect(restored.viewport.hint.video).toEqual({ time: expect.closeTo(1.25, 2), rate: 1.5 })
  await page.locator('.resume-link a').click()
  await expect.poll(() => videoSnapshot(video)).toEqual({
    frame: 'blue', time: expect.closeTo(1.25, 2), rate: 1.5, paused: true, seeking: false, muted: false, volume: 1,
  })
  expect(await videoLedger(page)).toEqual([1, 1, 2])
})

const refreshVideoEntry = (page: Page) => Promise.all([page.waitForEvent('load'), page.evaluate(() => location.reload())])

// With an active service worker, WebKit can load the real runtime without visiting page.route.
// Map just the fixture JS before module loading so the video still uses the site worker.
async function preloadRuntime(page: Page, body: string) {
  await page.addInitScript((source: string) => {
    const script = document.createElement('script')
    script.type = 'importmap'
    const js = source.replaceAll("from '/src/", "from '" + location.origin + "/src/")
    const runtime = URL.createObjectURL(new Blob([js], {type: 'text/javascript'}))
    script.textContent = JSON.stringify({ imports: { '/src/app/runtime.ts': runtime } })
    const observer = new MutationObserver(() => {
      if (!document.head) return
      observer.disconnect()
      document.head.prepend(script)
    })
    observer.observe(document, { childList: true, subtree: true })
  }, body)
}

async function reloadClip(page: Page, body = streamed) {
  const saved = await videoBookmark(page)
  if (page.context().browser()?.browserType().name() === 'webkit') await preloadRuntime(page, body)
  else await page.route('**/src/app/runtime.ts*', route => route.fulfill({ contentType: 'text/javascript', body }))
  await refreshVideoEntry(page)
  await expect(page.getByTestId('confirm-scene')).toBeEnabled()
  await expect(page.locator('video')).toHaveCount(0)
  expect(await videoLedger(page)).toEqual([1, 1, 1])
  await confirmScene(page, 2)
  const play = page.getByRole('button', { name: 'Play using coins' })
  await expect(play).toBeEnabled()
  await expect(page.locator('video')).toHaveCount(0)
  expect(await videoLedger(page)).toEqual([2, 1, 1])
  expect(await videoBookmark(page)).toEqual(saved)
  await play.press('Enter')
}

test('a video bookmark survives a failed seek and restores paused only after both new grants', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const video = await bookmarkBlueFrame(page)
  const saved = await videoBookmark(page)
  await page.clock.install()
  await video.evaluate((v: HTMLVideoElement) => {
    Object.defineProperty(v, 'seeking', { value: true })
    Object.defineProperty(v, 'currentTime', { value: .25 })
    v.dispatchEvent(new Event('seeking'))
    v.dispatchEvent(new Event('timeupdate'))
  })
  await page.clock.fastForward(15_100)
  await expect(page.locator('.reader-video [role=status]')).toHaveText('Couldn’t load the frame at 0:00.')
  expect(await videoBookmark(page)).toEqual(saved)
  await page.addInitScript(() => document.addEventListener('play', () => sessionStorage.setItem('auto-play', 'yes'), true))
  await reloadClip(page)
  await expect.poll(() => videoSnapshot(video)).toEqual({
    frame: 'blue', time: expect.closeTo(1.25, 2), rate: 1.5, paused: true, seeking: false, muted: false, volume: 1,
  })
  await expect(page.locator('.video-extra select')).toHaveValue('1.5')
  expect(await page.evaluate(() => sessionStorage.getItem('auto-play'))).toBeNull()
  expect(await videoLedger(page)).toEqual([2, 2, 2])
})

test('a video bookmark cannot cross a scene version change at the same URL', async ({ page }) => {
  const video = await bookmarkBlueFrame(page)
  await reloadClip(page, streamed.replace('version:1,kind:2', 'version:2,kind:2'))
  await expect.poll(async () => (await videoBookmark(page)).viewport?.sceneVersion).toBe(2)
  await expect.poll(() => videoSnapshot(video)).toMatchObject({ frame: 'red', time: 0, rate: 1, paused: true })
  expect(await videoLedger(page)).toEqual([2, 2, 2])
})

test('a video bookmark cannot retry a missing attachment receipt after refresh', async ({ page }) => {
  await bookmarkBlueFrame(page)
  const saved = await videoBookmark(page)
  await reloadClip(page, streamed.replace('count(method);', `count(method);
    if(method==='buy_attachment') throw Error('Synthetic receipt lost');`))
  await expect(page.locator('.access-body')).toContainText('The attachment purchase could not be confirmed')
  await refreshVideoEntry(page)
  const panel = page.locator('.access-body')
  await expect(panel).toContainText('The previous purchase could not be confirmed')
  const balance = panel.getByRole('button', { name: /Check balance/ })
  await balance.click()
  await expect(balance).toBeEnabled()
  await expect(panel.getByRole('button')).toHaveCount(1)
  await expect(page.locator('video')).toHaveCount(0)
  expect(await videoBookmark(page)).toEqual(saved)
  expect(await videoLedger(page)).toEqual([2, 2, 1])
})

for (const advanceWhileConfirming of [true, false]) test(
  'two-tab history keeps an active video when the frame changes ' +
    (advanceWhileConfirming ? 'during removal and before Undo' : 'only before Undo'),
  async ({ page: history, context, baseURL }) => {
    const book = fixtureCid('other-book')
    const stillPath = scenePath().replace(albumCid, book)
    const still = fixtureModule
      .replace("identity:'fixture'", "identity:'other'")
      .replace(albumCid, book).replace('Test album', 'Other album')
      .replace(fixtureCid('reader-one'), fixtureCid('other-still'))
      .replace('const n=Number(', 'count(method);const n=Number(')
    await context.route('**/*', route => {
      const url = new URL(route.request().url())
      return url.origin === new URL(baseURL!).origin ? route.continue() : route.abort()
    })
    await context.addInitScript(() => localStorage.setItem('otakuroom-language', 'en'))
    await history.route('**/src/app/runtime.ts*', route => route.fulfill({ contentType: 'text/javascript', body: still }))
    await history.goto(stillPath)
    await confirmScene(history, 0)
    await expect(history.locator('.reader-stage img')).toHaveJSProperty('naturalWidth', 16)
    await expect.poll(() => videoBookmark(history)).toMatchObject({ path: stillPath, viewport: { token: expect.any(String) } })
    const other = await videoBookmark(history)
    await history.locator('.reader-options').click()
    await history.getByRole('dialog').getByRole('link', { name: 'History', exact: true }).click()
    await expect(history).toHaveURL('/history')

    const page = await context.newPage()
    await page.route('**/src/app/runtime.ts*', route => route.fulfill({ contentType: 'text/javascript', body: streamed }))
    await page.goto(scenePath())
    await confirmScene(page, 1)
    await page.getByRole('button', { name: 'Play using coins' }).press('Enter')
    const video = page.locator('.reader-video video')
    await expect(video).toHaveJSProperty('videoWidth', 32)
    await page.locator('.video-extra select').selectOption('1.5')
    async function seek(time: number) {
      await video.evaluate((v: HTMLVideoElement, t) => { v.pause(); v.currentTime = t }, time)
      await expect.poll(() => videoSnapshot(video)).toMatchObject({
        frame: time < 1 ? 'red' : 'blue', time: expect.closeTo(time, 2), rate: 1.5, paused: true, seeking: false,
      })
      await expect.poll(() => videoBookmark(history)).toMatchObject({
        path: scenePath(), viewport: { hint: { video: { time: expect.closeTo(time, 2), rate: 1.5 } } },
      })
    }
    await seek(.25)
    const before = await videoBookmark(history)
    expect(before.previous).toEqual([other])
    const visits = () => history.evaluate(key => JSON.parse(localStorage.getItem(key) ?? '[]'), fixtureAccountKey('otakuroom-history'))
    const original = await visits()
    const remove = (cid: string) => history.locator('[data-intent="forget:/album/view/' + cid + '?source=' + sourceName + '"]')
    const confirm = history.locator('[data-intent=confirm-history]')
    const undo = history.getByRole('button', { name: 'Undo', exact: true })
    await expect(history.locator('.resume-link a')).toHaveAttribute('href', scenePath())
    await remove(book).click()
    await expect(confirm).toBeVisible()
    if (advanceWhileConfirming) {
      await playUntilProgress(video)
      await seek(.75)
    }
    const { previous, ...current } = await videoBookmark(history)
    expect(previous).toEqual([other])
    await confirm.click()
    await expect(undo).toBeVisible()
    await expect(remove(book)).toHaveCount(0)
    expect(await videoBookmark(history)).toEqual(current)
    expect(await visits()).toEqual(original.filter((row: { path: string }) => row.path !== stillPath))

    await playUntilProgress(video)
    await seek(1.25)
    const advanced = await videoBookmark(history)
    expect(advanced.viewport.token).toBe(before.viewport.token)
    await undo.click()
    await expect(remove(book)).toBeVisible()
    const restored = await videoBookmark(history)
    const fresh = restored.previous[0].viewport.token
    expect(fresh).toEqual(expect.any(String))
    expect(fresh).not.toBe(other.viewport.token)
    expect(restored).toEqual({ ...advanced, previous: [{ ...other, viewport: { ...other.viewport, token: fresh } }] })
    expect(await visits()).toEqual(original)

    // A change to the selected visit itself must still invalidate confirmation.
    await remove(albumCid).click()
    await expect(confirm).toBeVisible()
    await seek(1.75)
    const changed = await videoBookmark(history)
    expect(changed.viewport.token).toBe(before.viewport.token)
    await confirm.click()
    await expect(history.getByText('These records changed. Review them before clearing.')).toBeVisible()
    await expect(undo).toHaveCount(0)
    expect(await videoBookmark(history)).toEqual(changed)
    expect(await visits()).toEqual(original)
    expect(await videoLedger(page)).toEqual([2, 1, 1])
  },
)
test('an unlocked slideshow stops on the same paused frame without a second playback purchase', async ({ page }) => {
  const body = streamed
    .replace('const image=', 'scenes.reverse();const image=')
    .replace("==='two')throw Error", "==='never')throw Error")
    .replace("await prepareVideo(signal,'video/mp4')", "if(scene.kind===0)return {layout:'stack',actions:[{id:'still',media:await image()}]};await prepareVideo(signal,'video/mp4')")
  const video = await bookmarkBlueFrame(page, body)
  const saved = await videoSnapshot(video)
  await page.getByRole('button', { name: 'Previous scene' }).click()
  await ordinaryScene(page, 2)
  await expect.poll(async () => (await videoBookmark(page)).path).toBe(scenePath('two'))
  expect(await videoLedger(page)).toEqual([2, 1, 1])
  await startSlides(page, 0)
  await expect(page).toHaveURL(scenePath(), { timeout: 9000 })
  await expect.poll(() => videoSnapshot(video)).toEqual({ ...saved, time: expect.closeTo(1.25, 2) })
  await expect.poll(() => videoBookmark(page)).toMatchObject({
    path: scenePath(), viewport: { hint: { video: { time: expect.closeTo(1.25, 2), rate: 1.5 } } },
  })
  expect(await videoLedger(page)).toEqual([2, 1, 2])
})

for (const exit of ['reload', 'account', 'persisted'] as const) {
  test('leaving during playback restores the last frame paused via ' + exit, async ({ page, browserName }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await videoPage(page, streamed)
    await page.getByRole('button', { name: 'Play using coins' }).press('Enter')
    const video = page.locator('.reader-video video')
    await expect.poll(() => videoSnapshot(video)).toMatchObject({ frame: 'red', paused: true, seeking: false })
    await expect.poll(() => videoBookmark(page)).toMatchObject({ viewport: { hint: { video: { time: 0 } } } })
    if (exit === 'reload' && browserName === 'webkit') await preloadRuntime(page, streamed)
    const load = exit === 'reload' ? page.waitForEvent('load') : undefined
    await video.evaluate(async (v: HTMLVideoElement, exit) => {
      await v.play()
      // The second half of this two-second clip is blue. Exit while playing,
      // before the ordinary two-second checkpoint or a pause event.
      await new Promise<void>(resolve => {
        const check = () => v.currentTime > 1.05 && !v.seeking && v.readyState >= 2 ? resolve() : requestAnimationFrame(check)
        requestAnimationFrame(check)
      })
      if (exit === 'reload') location.reload()
      else if (exit === 'account') document.querySelector<HTMLElement>('.reader-balance')!.click()
      else {
        window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true }))
        window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }))
      }
    }, exit)
    await load
    if (exit === 'reload') {
      await expect(page.getByTestId('confirm-scene')).toBeEnabled()
      await expect(video).toHaveCount(0)
      expect(await videoLedger(page)).toEqual([1, 1, 1])
      await confirmScene(page, 2)
      await page.getByRole('button', { name: 'Play using coins' }).press('Enter')
    } else if (exit === 'account') {
      await expectAccountWithoutResume(page, scenePath())
      await page.goBack()
    }
    await expect.poll(() => videoSnapshot(video)).toMatchObject({ frame: 'blue', paused: true, seeking: false })
    expect(await videoLedger(page)).toEqual(exit === 'reload' ? [2, 2, 2] : [1, 1, 2])
  })
}

for (const paid of [false, true]) test.describe('reader tab return with ' + (paid ? 'paused playback' : 'playback awaiting consent'), () => {
  test.use(paid ? { viewport: { width: 1440, height: 900 } } : { viewport: { width: 390, height: 844 }, hasTouch: true })

  test('More → Settings → Workshop restores the scene and its filtered album without replaying a purchase', async ({ page, baseURL }) => {
    const outside: string[] = []
    await page.route('**/*', route => {
      const url = new URL(route.request().url())
      if (url.origin !== new URL(baseURL!).origin) {
        outside.push(url.origin)
        return route.abort()
      }
      return url.pathname === '/src/app/runtime.ts'
        ? route.fulfill({ contentType: 'text/javascript', body: streamed }) : route.continue()
    })
    await page.addInitScript(() => localStorage.setItem('otakuroom-language', 'cn'))
    const activate = (control: Locator) => paid ? control.press('Enter') : control.tap()
    await page.goto(albumPath)
    await waitForFixtureOwner(page)
    const filter = page.locator('.directory .list-filter')
    await filter.fill('Video')
    const card = page.locator('.scene-grid a')
    await expect(card).toHaveAttribute('href', scenePath())
    const original = await page.evaluate(async album => {
      const { viewState, viewRevision } = await import('/src/app/navigation.ts' as string)
      const { personalViewMatches } = await import('/src/account/personalScope.ts' as string)
      const raw = history.state
      const hint = viewState().sceneList
      return { revision: viewRevision.value, facts: {
        rawHint: !!raw?.sceneList, admittedHint: !!hint,
        revisionMatches: raw?.viewRevision === viewRevision.value,
        routeMatches: raw?.current === album,
        rawOwnerMatches: personalViewMatches(raw?.sceneList?.viewOwner),
        admittedOwnerMatches: personalViewMatches(hint?.viewOwner),
        rawQueryMatches: raw?.sceneList?.query === 'Video',
        admittedQueryMatches: hint?.query === 'Video',
        rawAlbumMatches: raw?.sceneList?.album === album,
        admittedAlbumMatches: hint?.album === album,
        rawHintRouteMatches: raw?.sceneList?.route === album,
        admittedHintRouteMatches: hint?.route === album,
      } }
    }, albumPath).catch(() => undefined)
    const observeBranch = () => page.evaluate(async ({ revision, album, scene }) => {
      const { viewRevision } = await import('/src/app/navigation.ts' as string)
      const { personalScope } = await import('/src/account/personalScope.ts' as string)
      const raw = history.state
      const here = location.pathname + location.search + location.hash
      return {
        fixtureOwner: personalScope.value?.kind === 'account' && personalScope.value.key === 'test-user',
        sameRevision: revision !== undefined && viewRevision.value === revision,
        revisionMatches: raw?.viewRevision === viewRevision.value,
        actualScene: here === scene && raw?.current === scene,
        expectedParent: raw?.back === album,
      }
    }, { revision: original?.revision, album: albumPath, scene: scenePath() }).catch(() => undefined)
    await activate(card)
    await expect(page).toHaveURL(scenePath())
    await activate(page.getByRole('button', { name: '使用金币阅读' }))
    const play = page.getByRole('button', { name: '使用金币播放' })
    const video = page.locator('.reader-video video')
    const frame = { frame: 'blue', time: expect.closeTo(1.25, 2), rate: 1.5, paused: true, seeking: false }
    const checkOffer = async () => {
      await expect(play).toBeEnabled()
      await expect(play).toHaveAccessibleDescription(/视频另计费.*费用由服务器结算，购买前无法预估/)
      await expect(video).toHaveCount(0)
      const unseen = await page.evaluate(async () => {
        const { accountStorage } = await import('/src/account/storage.ts' as string) as typeof import('../../src/account/storage')
        return JSON.parse(await accountStorage.getItem('otakuroom-undisplayed-grants-v1:test-user') ?? '[]')
      })
      expect(unseen).toHaveLength(1)
      expect(await videoBookmark(page)).toEqual({})
      expect(await videoLedger(page)).toEqual([1, 0, 0])
    }
    await checkOffer()
    if (paid) {
      await activate(play)
      await expect(video).toHaveJSProperty('videoWidth', 32)
      await page.locator('.video-extra select').selectOption('1.5')
      await video.evaluate((v: HTMLVideoElement) => { v.currentTime = 1.25 })
      await expect.poll(() => videoSnapshot(video)).toMatchObject(frame)
      expect(await videoLedger(page)).toEqual([1, 1, 1])
    }

    // A final paused frame alone would miss a brief autoplay during restoration.
    const starts = await page.evaluateHandle(() => {
      const events: string[] = []
      document.addEventListener('play', event => events.push(event.type), true)
      return events
    })
    await activate(page.getByRole('button', { name: '更多', exact: true }))
    const sheet = page.getByRole('dialog', { name: '更多' })
    const settings = sheet.getByRole('link', { name: '设置', exact: true })
    await expect(sheet).toBeVisible()
    expect(outside).toEqual([])
    await expect(settings).toBeInViewport()
    const beforeSettings = await observeBranch()
    await activate(settings)
    await expect(page).toHaveURL('/settings')
    await expect(page.locator('.scene-reader, dialog[open]')).toHaveCount(0)
    await expect(page.locator('.site-nav [aria-current]')).toHaveText('设置')
    await activate(page.locator('.site-nav').getByRole('link', { name: '创意工坊' }))
    await expect(page).toHaveURL(scenePath())
    await expect(page.locator('.scene-reader')).toBeFocused()
    await expect(sheet).toHaveCount(0)
    const afterWorkshop = await observeBranch()
    if (paid) {
      await expect.poll(() => videoSnapshot(video)).toMatchObject(frame)
      await expect(page.locator('.video-extra select')).toHaveValue('1.5')
    } else {
      await checkOffer()
      await expect(play).not.toBeFocused()
    }
    await activate(page.getByRole('button', { name: '返回相册' }))
    await expect(page).toHaveURL(albumPath)
    try {
      await expect(filter).toHaveValue('Video')
    } catch (error) {
      const state = await page.evaluate(async revision => {
        const { viewState, viewRevision } = await import('/src/app/navigation.ts' as string)
        const { personalScope, personalViewMatches } = await import('/src/account/personalScope.ts' as string)
        const raw = history.state
        const hint = viewState().sceneList
        const here = location.pathname + location.search + location.hash
        return {
          ownerReady: !!personalScope.value,
          fixtureOwner: personalScope.value?.kind === 'account' && personalScope.value.key === 'test-user',
          originalRevisionMatches: revision !== undefined && revision === viewRevision.value,
          revisionMatches: raw?.viewRevision === viewRevision.value,
          actualRouteMatches: raw?.current === here,
          rawHint: !!raw?.sceneList,
          admittedHint: !!hint,
          rawOwnerMatches: personalViewMatches(raw?.sceneList?.viewOwner),
          admittedOwnerMatches: personalViewMatches(hint?.viewOwner),
          rawQueryMatches: raw?.sceneList?.query === 'Video',
          admittedQueryMatches: hint?.query === 'Video',
          rawAlbumMatches: raw?.sceneList?.album === here,
          admittedAlbumMatches: hint?.album === here,
          rawRouteMatches: raw?.sceneList?.route === here,
          admittedRouteMatches: hint?.route === here,
        }
      }, original?.revision).catch(() => undefined)
      console.info('Scene list return diagnostics:', JSON.stringify({ original: original?.facts ?? { unavailable: true },
        beforeSettings: beforeSettings ?? { unavailable: true }, afterWorkshop: afterWorkshop ?? { unavailable: true },
        returned: state ?? { unavailable: true } }))
      throw error
    }
    await expect(card).toHaveAttribute('href', scenePath())
    await expect(card).toBeInViewport()
    await expect(page.locator('.scene-grid li:focus-within')).toHaveCount(1)
    expect(outside).toEqual([])
    expect(await starts.jsonValue()).toEqual([])
    expect((await videoLedger(page)).slice(0, 2)).toEqual([1, paid ? 1 : 0])
  })
})
