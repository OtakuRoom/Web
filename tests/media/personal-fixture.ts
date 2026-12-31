import { personalStorageKey } from '../../src/account/personalScope'

export const fixtureAccountKey = (base: string, userId = 'test-user') =>
  personalStorageKey(base, { kind: 'account', key: userId })
export const fixtureAnonymousKey = (base: string) =>
  personalStorageKey(base, { kind: 'anonymous', key: '' })
