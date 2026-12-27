import { test, type Page } from '@playwright/test'

type Point = { x: number, y: number }

// Playwright's touchscreen API can tap, but only Chromium exposes the whole
// touch sequence. Keep the release separate for a read that finishes mid-swipe.
export async function swipeReader(page: Page, browserName: string, [start, ...moves]: [Point, Point, ...Point[]],
                                  beforeRelease?: () => Promise<void>, finish: 'touchEnd' | 'touchCancel' = 'touchEnd') {
  if (browserName === 'chromium') {
    const cdp = await page.context().newCDPSession(page)
    try {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [start] })
      for (const point of moves) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [point] })
      await beforeRelease?.()
      await cdp.send('Input.dispatchTouchEvent', { type: finish, touchPoints: [] })
    } finally {
      await cdp.detach()
    }
    return
  }

  await test.step('Simulate a touch pointer sequence in the reader', async () => {
    const stage = page.locator('.reader-stage')
    const pointer = (type: string, point: Point) => stage.evaluate((element, { type, x, y }) => {
      const target = document.elementFromPoint(x, y)
      if (!target || !element.contains(target)) throw Error('Touch missed the reader stage')
      target.dispatchEvent(new PointerEvent(type, {
        bubbles: true, cancelable: true, pointerId: 2, pointerType: 'touch', isPrimary: true,
        clientX: x, clientY: y, button: type === 'pointermove' ? -1 : 0, buttons: type === 'pointerup' || type === 'pointercancel' ? 0 : 1,
      }))
    }, { type, ...point })
    await pointer('pointerdown', start)
    let previous = start
    for (const point of moves) {
      await pointer('pointermove', point)
      // Synthetic pointer events have no default pan. Exercise native scrolling
      // over the same content without setting scrollTop from the test.
      if (point.y !== previous.y) {
        await page.mouse.move(previous.x, previous.y)
        await page.mouse.wheel(0, previous.y - point.y)
      }
      previous = point
    }
    await beforeRelease?.()
    await pointer(finish === 'touchEnd' ? 'pointerup' : 'pointercancel', previous)
  })
}
