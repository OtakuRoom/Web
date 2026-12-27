import { expect, type Page } from '@playwright/test'

// Hold the real visit write until Back has restored the user's previous card.
export async function holdVisit(page: Page) {
  await page.evaluate(() => new Promise<void>(held => {
    void navigator.locks.request('otakuroom-history', () => new Promise<void>(release => {
      window.addEventListener('finish-visit', () => release(), { once: true })
      held()
    }))
  }))
  return {
    queued: () => expect.poll(() => page.evaluate(async () =>
      (await navigator.locks.query()).pending?.some(lock => lock.name === 'otakuroom-history'),
    )).toBe(true),
    finish: () => page.evaluate(() => window.dispatchEvent(new Event('finish-visit'))),
  }
}
