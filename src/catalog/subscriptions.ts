import { readonly, shallowRef, unref, watch, type MaybeRef } from 'vue'
import { personalScope, personalStorageKey } from '../account/personalScope'
import { editStorage } from '../app/storageLock'
import { abortScope } from '../network/abort-scope'
import { parseSourceList, type SiteConfig } from './config'
import { canListSource, catalogSources, type SourcePolicy } from './policy'

const storageKey = 'otakuroom-custom-sources-v1'
const site = shallowRef<readonly string[]>()
const saved = shallowRef<readonly string[]>([])
const unavailable = shallowRef(false)
export const customSources = readonly(saved)
export const fixedSources = readonly(site)
export const subscriptionsUnavailable = readonly(unavailable)

type Policy = MaybeRef<SourcePolicy | undefined>
type Outcome = 'saved' | 'duplicate' | 'invalid' | 'storage' | 'blocked'
type Edit = (names: readonly string[]) => readonly string[] | 'duplicate' | 'blocked'

function snapshot(key: string): readonly string[] {
  const raw = localStorage.getItem(key)
  if (raw === null) return []
  if (raw.length > 65_536) throw Error('Stored source preferences are too large.')
  return parseSourceList(JSON.parse(raw))
}

function show(names: readonly string[], readFailed = false) {
  if (readFailed) unavailable.value = true
  if (names.length !== saved.value.length || names.some((name, index) => saved.value[index] !== name)) {
    saved.value = names
  }
  if (!readFailed) unavailable.value = false
}

function synchronize(event?: StorageEvent) {
  if (site.value) return
  const owner = personalScope.value
  if (!owner) return show([])
  const key = personalStorageKey(storageKey, owner)
  if (event && event.key !== null && event.key !== key) return
  try {
    if (!event?.storageArea || event.storageArea === localStorage) show(snapshot(key))
  } catch { show([], true) }
}
// Only confirmed owner hydration may retain independent verified public observations.
let ownerHydration: typeof personalScope.value
export function hydratingSubscriptions() { return !!ownerHydration && personalScope.value === ownerHydration }
watch(personalScope, owner => {
  const previous = ownerHydration
  ownerHydration = owner
  try { synchronize() }
  finally { ownerHydration = previous }
}, { flush: 'sync' })

// A queued import may run before the browser delivers another tab's storage
// event. Refresh both the commit check and the offers in the open editor.
export function refreshSubscriptions() {
  synchronize()
  return saved.value
}

export function configureSite(config: SiteConfig) {
  const sources = config.sources && parseSourceList(config.sources)
  globalThis.window?.removeEventListener('storage', synchronize)
  site.value = sources
  if (sources) return show([])
  synchronize()
  globalThis.window?.addEventListener('storage', synchronize)
}

export function buildCatalog(policy: SourcePolicy, country: string) {
  // Display order is personal. Reordering must not replace another tab's active reader.
  return catalogSources(policy, country, { fixed: site.value, custom: [...saved.value].sort() })
}

export function orderableSources(names: readonly string[], policy?: SourcePolicy) {
  if (site.value || !personalScope.value || !policy) return []
  return names.filter(name => !policy.official.includes(name) && canListSource(policy, name, 'Unknown'))
}

export function canSubscribe(name: string, policy?: SourcePolicy, country = 'Unknown') {
  return !!policy && !!personalScope.value && !site.value && policy.great.includes(name) && !policy.official.includes(name) &&
    canListSource(policy, name, country)
}

/** Validate both the latest policy and the intended change inside the cross-tab lock. */
async function update(edit: Edit, parent?: AbortSignal): Promise<Outcome> {
  const owner = personalScope.value
  if (site.value || !owner) return 'blocked'
  const key = personalStorageKey(storageKey, owner)
  const { signal, dispose } = abortScope(5_000, parent)
  try {
    const outcome = await editStorage(navigator.locks, key, signal, (): Outcome => {
      if (site.value || personalScope.value !== owner) return 'blocked'
      const existing = snapshot(key)
      const next = edit(existing)
      if (typeof next === 'string') {
        show(existing)
        return next
      }
      if (next.length > 128) return 'storage'
      if (next.length) localStorage.setItem(key, JSON.stringify(next))
      else localStorage.removeItem(key)
      show(next)
      return 'saved'
    })
    return personalScope.value === owner ? outcome : 'blocked'
  } catch {
    return parent?.aborted || personalScope.value !== owner ? 'blocked' : 'storage'
  } finally {
    dispose()
  }
}

function change(input: string, enabled: boolean, check: (name: string) => 'blocked' | 'duplicate' | undefined,
    signal?: AbortSignal): Promise<Outcome> {
  if (site.value) return Promise.resolve('blocked')
  let name: string
  try { [name] = parseSourceList([input]) } catch { return Promise.resolve('invalid') }
  return update(names => {
    const denied = check(name)
    if (denied) return denied
    if (names.includes(name) === enabled) return 'duplicate'
    return enabled ? [...names, name] : names.filter(key => key !== name)
  }, signal)
}

export type SourceAddition = { input: string; outcome: Exclude<Outcome, 'saved'> | 'added' }

export async function addSources(inputs: readonly string[], current: Policy, country: string, signal?: AbortSignal): Promise<SourceAddition[]> {
  const owner = personalScope.value
  if (site.value || !owner) return inputs.map(input => ({ input, outcome: 'blocked' }))
  const entries = inputs.map(input => {
    try { return { input, name: parseSourceList([input])[0] } }
    catch { return { input, name: undefined } }
  })
  if (!entries.some(entry => entry.name)) return entries.map(({ input }) => ({ input, outcome: 'invalid' }))

  const proposed = new Set<string>()
  let results: SourceAddition[] = []
  const outcome = await update(names => {
    const policy = unref(current)
    results = entries.map(({ input, name }): SourceAddition => {
      if (!name) return { input, outcome: 'invalid' }
      if (!policy || !canListSource(policy, name, country)) return { input, outcome: 'blocked' }
      if (policy.official.includes(name) || names.includes(name) || proposed.has(name)) return { input, outcome: 'duplicate' }
      proposed.add(name)
      return { input, outcome: 'added' }
    })
    return proposed.size ? [...names, ...proposed] : 'duplicate'
  }, signal)
  if (personalScope.value !== owner) return entries.map(({ input, name }) => ({ input, outcome: name ? 'blocked' : 'invalid' }))
  if (outcome === 'saved' || outcome === 'duplicate') return results
  // An alias of an unsaved addition also needs retry. Keep independent
  // decisions only when the lock supplied a readable snapshot.
  return entries.map(({ input, name }, index) => {
    if (!name) return { input, outcome: 'invalid' }
    if (results[index] && !proposed.has(name)) return results[index]
    return { input, outcome: outcome === 'storage' ? 'storage' : 'blocked' }
  })
}

export async function addSource(input: string, current: Policy, country: string, signal?: AbortSignal) {
  const [result] = await addSources([input], current, country, signal)
  return result.outcome
}

export function setSubscription(input: string, subscribe: boolean, current: Policy, country = 'Unknown', signal?: AbortSignal) {
  return change(input, subscribe, name => canSubscribe(name, unref(current), country) ? undefined : 'blocked', signal)
}

export async function removeSources(inputs: readonly string[], current: Policy, signal?: AbortSignal) {
  let selected: readonly string[]
  try { selected = parseSourceList(inputs) } catch { return 'changed' as const }
  if (!selected.length) return 'changed' as const
  let policyUnavailable = false
  const outcome = await update(names => {
    if (selected.some(name => !names.includes(name))) return 'blocked'
    const policy = unref(current)
    if (!policy) {
      // A refresh during the lock wait can leave an unchanged selection eligible for retry.
      policyUnavailable = true
      return 'blocked'
    }
    if (selected.some(name => policy.official.includes(name))) return 'blocked'
    // Restricted custom sources may be forgotten, but cannot become newly authorized by this edit.
    return names.filter(name => !selected.includes(name))
  }, signal)
  if (outcome === 'blocked' && policyUnavailable) return 'failure' as const
  return outcome === 'saved' ? 'removed' as const : outcome === 'storage' ? outcome : 'changed' as const
}

export async function moveSource(before: string, after: string, current: Policy, signal?: AbortSignal) {
  const result = await update(names => {
    const visible = orderableSources(names, unref(current))
    const at = visible.indexOf(before)
    if (at < 0 || visible[at + 1] !== after) return 'blocked'
    return names.map(key => key === before ? after : key === after ? before : key)
  }, signal)
  return result === 'saved' || result === 'storage' ? result : 'changed' as const
}
