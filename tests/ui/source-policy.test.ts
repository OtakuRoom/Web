import { describe, expect, it } from 'vitest'
import { peerIdFromString } from '@libp2p/peer-id'
import { p2p } from '../../src/content/schema/user.static.js'
import { canAddSource, canViewSource, catalogAllowsStoredPath, catalogSourceNames, catalogSources, decodeSourcePolicy } from '../../src/content/source-policy'

const a = 'k51qzi5uqu5diwt9jtoj58nc0scd99g9jo8qruewwx8xyiybpqmdgv4horfgm6'
const b = 'k51qzi5uqu5diawzktwy3wpi6urg11uya4ykceva88yde9j44fzcalo4nspjga'
const c = 'k51qzi5uqu5dm1u7hn1h4n1d9zwc1yhr6wsajagmwssaz7elv3tkeh9gif1q3l'
const alias = (name: string) => '/ipns/' + peerIdFromString(name).toString()
function parse(source: p2p.ISourceConfig) {
  return decodeSourcePolicy(p2p.Operation.encode({source}).finish())
}

describe('source policy follows the App Operation', () => {
  it('canonicalizes official / featured identities and distinguishes add-only restrictions', () => {
    const policy = parse({official:[a,alias(a),b],great:[b,c],blockedAdd:[alias(a),alias(c)]})
    expect(canViewSource(policy,a,'Unknown')).toBe(true)
    expect(canAddSource(policy,a,'Unknown')).toBe(false)
    expect(canViewSource(policy,c,'Unknown')).toBe(true)
    expect(catalogSourceNames(policy,'Unknown')).toEqual([a,b])
  })

  it('groups only eligible signed sources and assigns duplicate identities to official', () => {
    const policy = parse({official:[a,alias(a)],great:[alias(a),b,c],blockedAdd:[c]})
    expect(catalogSources(policy,'Unknown')).toEqual({all:[a,b],official:[a],great:[b]})
    const revoked = parse({official:[a],great:[alias(a),b],blockedViewAndAdd:[a]})
    expect(catalogSources(revoked,'Unknown')).toEqual({all:[b],official:[],great:[b]})
  })

  it('global view blocks cannot be lifted by any country allow list', () => {
    const policy = parse({official:[a,b],great:[c],blockedViewAndAdd:[alias(a)],
      regionAccessPolicies:[{countryCode:' cn ',allowedAdd:[a,c],allowedViewAndAdd:[a,b,c]}]})
    expect(canViewSource(policy,a,'CN')).toBe(false)
    expect(canAddSource(policy,a,'CN')).toBe(false)
    expect(catalogSourceNames(policy,'CN')).toEqual([b,c])
  })

  it('uses the matching region and preserves App Unknown behavior when no region matches', () => {
    const policy = parse({official:[a,b],great:[c],
      regionAccessPolicies:[{countryCode:'CN',allowedViewAndAdd:[a,b],allowedAdd:[c],blockedAdd:[b]}]})
    expect(canAddSource(policy,c,'CN')).toBe(true)
    expect(canViewSource(policy,c,'CN')).toBe(false)
    expect(canAddSource(policy,b,'CN')).toBe(false)
    expect(canViewSource(policy,b,'CN')).toBe(true)
    expect(catalogSourceNames(policy,'CN')).toEqual([a,b])
    expect(catalogSourceNames(policy,'Unknown')).toEqual([a,b,c])
    expect(catalogSourceNames(policy,'JP')).toEqual([a,b,c])
  })

  it('matches an explicit UNKNOWN policy and keeps the first matching country as the App does', () => {
    const policy = parse({official:[a,b],great:[c],regionAccessPolicies:[
      {countryCode:' unknown ',blockedViewAndAdd:[a],allowedAdd:[c]},
      {countryCode:'UNKNOWN',blockedViewAndAdd:[b,c]},
    ]})
    expect(catalogSourceNames(policy,'Unknown')).toEqual([b,c])
    expect(catalogSourceNames(policy,' unknown ')).toEqual([b,c])
    expect(catalogSourceNames(policy,'CN')).toEqual([a,b,c])
  })

  it('enforces the regional add and view blocks separately, including allow-list omissions', () => {
    const policy = parse({official:[a,b,c],great:[b,c],regionAccessPolicies:[
      {countryCode:'JP',allowedAdd:[b],blockedAdd:[a],blockedViewAndAdd:[c]},
    ]})
    expect(canAddSource(policy,a,'JP')).toBe(false)
    expect(canViewSource(policy,a,'JP')).toBe(true)
    expect(canViewSource(policy,c,'JP')).toBe(false)
    expect(canAddSource(policy,c,'JP')).toBe(false)
    expect(catalogSourceNames(policy,'JP')).toEqual([a,b])
  })

  it('does not surface stale or unproven saved paths after source revocation', () => {
    expect(catalogAllowsStoredPath('/source/view/' + a,[a])).toBe(true)
    expect(catalogAllowsStoredPath('/album/view/cid?source=' + a,[a])).toBe(true)
    expect(catalogAllowsStoredPath('/album/view/cid/scene/scene?source=' + a,[a])).toBe(true)
    expect(catalogAllowsStoredPath('/album/view/cid',[a])).toBe(false)
    expect(catalogAllowsStoredPath('https://untrusted.invalid/album/view/cid?source=' + a,[a])).toBe(false)
    expect(catalogAllowsStoredPath('/album/view/cid?source=' + a + '&source=' + b,[a])).toBe(false)
    expect(catalogAllowsStoredPath('/album/view/cid?source=' + a,[b])).toBe(false)
    expect(catalogAllowsStoredPath('/source/view/' + a,[])).toBe(false)
  })

  it('fails closed for a missing policy or malformed signed address rather than trusting an invalid block', () => {
    expect(() => decodeSourcePolicy(p2p.Operation.encode({}).finish())).toThrow('no source policy')
    expect(() => parse({official:[a],blockedViewAndAdd:['invalid']})).toThrow()
  })
})
