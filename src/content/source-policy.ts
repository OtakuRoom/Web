import { p2p } from './schema/user.static.js'
import { canonicalSource } from './source-identity'
import { parseShare } from '../share'

interface AccessRules {
  blockedAdd: readonly string[]
  blockedViewAndAdd: readonly string[]
}
interface RegionRules extends AccessRules {
  countryCode: string
  allowedAdd: readonly string[]
  allowedViewAndAdd: readonly string[]
}
export interface SourcePolicy extends AccessRules {
  official: readonly string[]
  great: readonly string[]
  regionAccessPolicies: readonly RegionRules[]
}

/** Source and policy addresses share the same normalized IPNS identity. */
function addresses(values: readonly string[] | null | undefined): readonly string[] {
  return [...new Set((values ?? []).map(value => canonicalSource(value.trim())))]
}
function blocked(rules: p2p.ISourceConfig | p2p.IRegionSourceAccessPolicy): AccessRules {
  return { blockedAdd: addresses(rules.blockedAdd), blockedViewAndAdd: addresses(rules.blockedViewAndAdd) }
}

/** The caller supplies the bytes of the current fixed, verified Operation. */
export function decodeSourcePolicy(bytes: Uint8Array): SourcePolicy {
  const { source } = p2p.Operation.decode(bytes)
  if (!source) throw Error('The signed Operation has no source policy.')
  return {
    official: addresses(source.official),
    great: addresses(source.great),
    ...blocked(source),
    regionAccessPolicies: (source.regionAccessPolicies ?? []).map(region => ({
      countryCode: (region.countryCode ?? '').trim().toUpperCase(),
      allowedAdd: addresses(region.allowedAdd),
      allowedViewAndAdd: addresses(region.allowedViewAndAdd),
      ...blocked(region),
    })),
  }
}

function regionFor(policy: SourcePolicy, countryCode: string) {
  return policy.regionAccessPolicies.find(region => region.countryCode === countryCode.trim().toUpperCase())
}

export function canViewSource(policy: SourcePolicy, address: string, countryCode: string): boolean {
  if (policy.blockedViewAndAdd.includes(address)) return false
  const region = regionFor(policy, countryCode)
  return !region || ((!region.allowedViewAndAdd.length || region.allowedViewAndAdd.includes(address)) &&
    !region.blockedViewAndAdd.includes(address))
}

export function canAddSource(policy: SourcePolicy, address: string, countryCode: string): boolean {
  if (policy.blockedViewAndAdd.includes(address) || policy.blockedAdd.includes(address)) return false
  const region = regionFor(policy, countryCode)
  if (!region) return true
  const allow = [...region.allowedAdd, ...region.allowedViewAndAdd]
  return (!allow.length || allow.includes(address)) && !region.blockedAdd.includes(address) &&
    !region.blockedViewAndAdd.includes(address)
}

export interface CatalogSources {
  all: readonly string[]
  official: readonly string[]
  great: readonly string[]
}

/** Only the signed official list exempts an address from the add permission. */
export function canListSource(policy: SourcePolicy, address: string, countryCode: string): boolean {
  return canViewSource(policy, address, countryCode) &&
    (policy.official.includes(address) || canAddSource(policy, address, countryCode))
}

export function catalogSources(policy: SourcePolicy, countryCode: string,
  options: { fixed?: readonly string[]; custom?: readonly string[] } = {}): CatalogSources {
  const candidates = options.fixed ?? [...policy.official, ...policy.great, ...(options.custom ?? [])]
  const all = [...new Set(candidates)].filter(address => canListSource(policy, address, countryCode))
  const official = all.filter(address => policy.official.includes(address))
  const great = all.filter(address => !policy.official.includes(address) && policy.great.includes(address))
  return { all, official, great }
}

export function catalogSourceNames(policy: SourcePolicy, countryCode: string): readonly string[] {
  return catalogSources(policy, countryCode).all
}

/** Old history/album favorites without a verified source hint must not surface a cached title. */
export function catalogAllowsStoredPath(path: string, names: readonly string[]): boolean {
  try {
    const normalized = parseShare(path)
    if (!normalized) return false
    const url = new URL(normalized, 'https://app.otakuroom.net')
    const parts = url.pathname.split('/')
    const source = parts[1] === 'source' ? parts[3] : url.searchParams.get('source')
    return !!source && names.includes(canonicalSource(source))
  } catch { return false }
}
