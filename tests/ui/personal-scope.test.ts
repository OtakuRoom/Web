import { describe, expect, it } from 'vitest'
import { personalScope, personalStorageKey, personalViewMarker, personalViewMatches, retirePersonalScope, setPersonalScope } from '../../src/account/personalScope'

describe('personal data scope', () => {
  it('separates confirmed accounts and anonymous data without adopting existing records', () => {
    retirePersonalScope()
    expect(personalScope.value).toBeUndefined()
    setPersonalScope('anonymous')
    const guest = personalScope.value!
    setPersonalScope('account', 'A')
    const a = personalScope.value!
    setPersonalScope('account', 'B')
    const b = personalScope.value!
    const keys = [guest, a, b].map(scope => personalStorageKey('example', scope))
    expect(new Set(keys).size).toBe(3)
    expect(keys).not.toContain('example')
    setPersonalScope('account', 'A')
    expect(personalStorageKey('example', personalScope.value!)).toBe(keys[1])
    retirePersonalScope()
  })

  it('only restores explicitly owned local view hints for a confirmed matching owner', () => {
    retirePersonalScope()
    expect(personalViewMatches(undefined)).toBe(false)
    setPersonalScope('account', 'A')
    const marker = personalViewMarker()
    expect(marker).toBeDefined()
    expect(personalViewMatches(marker)).toBe(true)
    expect(personalViewMatches(undefined)).toBe(false)
    retirePersonalScope()
    expect(personalViewMatches(marker)).toBe(false)
    setPersonalScope('account', 'B')
    expect(personalViewMatches(marker)).toBe(false)
    setPersonalScope('anonymous')
    expect(personalViewMatches(marker)).toBe(false)
    setPersonalScope('account', 'A')
    expect(personalViewMatches(marker)).toBe(true)
    retirePersonalScope()
  })

  it('keeps one generation through normal refreshes but retires queued work even when returning to A', () => {
    retirePersonalScope()
    setPersonalScope('account', 'A')
    const before = personalScope.value
    setPersonalScope('account', 'A')
    expect(personalScope.value).toBe(before)
    retirePersonalScope()
    expect(personalScope.value).toBeUndefined()
    setPersonalScope('account', 'A')
    expect(personalScope.value).not.toBe(before)
    setPersonalScope('account', '')
    expect(personalScope.value).toBeUndefined()
  })
})
