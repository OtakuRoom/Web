import { p2p } from '../content/schema/user.static.js'
import { sourceHintOf } from '../app/links'
import { canonicalSource } from './identity'

interface Restrictions {
  blockedViewAndAdd: readonly string[]
  blockedAdd: readonly string[]
}

interface Region extends Restrictions {
  countryCode: string
  allowedViewAndAdd: readonly string[]
  allowedAdd: readonly string[]
}

export interface SourcePolicy extends Restrictions {
  official: readonly string[]
  great: readonly string[]
  regionAccessPolicies: readonly Region[]
}

export interface CatalogSources {
  all: readonly string[]
  official: readonly string[]
  great: readonly string[]
}

const regionCode = (input: string) => input.trim().toUpperCase()
const keys = (list?: readonly string[] | null) => Object.freeze([...new Set(list?.map(canonicalSource))])

/** Accept only a verified Operation from the fixed network authority. */
export function decodeSourcePolicy(bytes: Uint8Array): SourcePolicy {
  const wire = p2p.Operation.decode(bytes).source
  if (!wire) throw Error('Signed Operation has no source policy.')
  const regions = (wire.regionAccessPolicies ?? []).map(entry => Object.freeze({
    countryCode: regionCode(entry.countryCode ?? ''),
    allowedAdd: keys(entry.allowedAdd),
    allowedViewAndAdd: keys(entry.allowedViewAndAdd),
    blockedAdd: keys(entry.blockedAdd),
    blockedViewAndAdd: keys(entry.blockedViewAndAdd),
  }))
  return Object.freeze({
    official: keys(wire.official),
    great: keys(wire.great),
    blockedAdd: keys(wire.blockedAdd),
    blockedViewAndAdd: keys(wire.blockedViewAndAdd),
    regionAccessPolicies: Object.freeze(regions),
  })
}

function permitted(policy: SourcePolicy, name: string, country: string, add: boolean) {
  if (policy.blockedViewAndAdd.includes(name) || (add && policy.blockedAdd.includes(name))) return false
  const code = regionCode(country)
  const region = policy.regionAccessPolicies.find(rule => rule.countryCode === code)
  if (!region) return true
  if (region.blockedViewAndAdd.includes(name) || (add && region.blockedAdd.includes(name))) return false
  const { allowedViewAndAdd: view, allowedAdd: subscribe } = region
  if (view.includes(name) || (add && subscribe.includes(name))) return true
  return !view.length && (!add || !subscribe.length)
}

export function canViewSource(policy: SourcePolicy, name: string, country: string) {
  return permitted(policy, name, country, false)
}

export function canAddSource(policy: SourcePolicy, name: string, country: string) {
  return permitted(policy, name, country, true)
}

// Official sources are defaults, so listing one requires only permission
// to view it. Other sources must also allow adding.
export function canListSource(policy: SourcePolicy, name: string, country: string) {
  return canViewSource(policy, name, country) && (policy.official.includes(name) || canAddSource(policy, name, country))
}

export function catalogSources(policy: SourcePolicy, country: string, options: {
  fixed?: readonly string[]
  custom?: readonly string[]
} = {}): CatalogSources {
  // A fixed site limits discovery. Saved choices and recommendations cannot widen it.
  const candidates = options.fixed ?? [...policy.official, ...policy.great, ...options.custom ?? []]
  const all: string[] = [], official: string[] = [], great: string[] = []
  for (const name of new Set(candidates)) {
    if (!canListSource(policy, name, country)) continue
    all.push(name)
    if (policy.official.includes(name)) official.push(name)
    else if (policy.great.includes(name)) great.push(name)
  }
  return { all, official, great }
}

export function catalogSourceNames(policy: SourcePolicy, country: string) {
  return catalogSources(policy, country).all
}

export function catalogAllowsStoredPath(path: string, names: readonly string[]) {
  const name = sourceHintOf(path)
  return name !== undefined && names.includes(name)
}
