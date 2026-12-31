import type { Page } from '@playwright/test'
import { personalStorageKey } from '../../src/account/personalScope'

export const fixtureAccountKey = (base: string, userId = 'test-user') =>
  personalStorageKey(base, { kind: 'account', key: userId })
export const fixtureAnonymousKey = (base: string) =>
  personalStorageKey(base, { kind: 'anonymous', key: '' })

// Wait for the existing synthetic session to settle; never set an owner in the browser.
export async function waitForFixtureOwner(page: Page, userId = 'test-user') {
  await page.waitForFunction(async key => {
    const { personalScope } = await import('/src/account/personalScope.ts' as string) as typeof import('../../src/account/personalScope')
    const owner = personalScope.value
    return owner?.kind === 'account' && owner.key === key
  }, userId)
}
