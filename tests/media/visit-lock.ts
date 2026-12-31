import { expect, type Page } from '@playwright/test'
import { fixtureAccountKey } from './personal-fixture'

// Hold the real visit write until Back has restored the user's previous card.
export async function holdVisit(page: Page) {
  const key = fixtureAccountKey('otakuroom-history')
  await page.evaluate(key => new Promise<void>(held => {
    void navigator.locks.request(key, () => new Promise<void>(release => {
      window.addEventListener('finish-visit', () => release(), { once: true })
      held()
    }))
  }), key)
  return {
    queued: () => expect.poll(() => page.evaluate(async key =>
      (await navigator.locks.query()).pending?.some(lock => lock.name === key), key,
    )).toBe(true),
    finish: () => page.evaluate(() => window.dispatchEvent(new Event('finish-visit'))),
  }
}
