import { readonly, shallowRef, unref, type MaybeRef } from 'vue'
import { editStorage } from '../app/storageLock'
import { abortScope } from '../network/abort-scope'
import { parseSourceList, type SiteConfig } from './config'
import { canListSource, catalogSources, type SourcePolicy } from './policy'

const storageKey = 'otakuroom-custom-sources-v1'
const site = shallowRef<readonly string[]>()
const saved = shallowRef<readonly string[]>([])
export const customSources = readonly(saved)
export const fixedSources = readonly(site)

type Policy = MaybeRef<SourcePolicy | undefined>
type Outcome = 'saved' | 'duplicate' | 'invalid' | 'storage' | 'blocked'
type Edit = (names: readonly string[]) => readonly string[] | 'duplicate' | 'blocked'

function snapshot(): readonly string[] {
  const raw = localStorage.getItem(storageKey)
  if (!raw || raw.length > 65_536) return []
  try { return parseSourceList(JSON.parse(raw)) } catch { return [] }
}

function show(names: readonly string[]) {
  if (names.length !== saved.value.length || names.some((name, index) => saved.value[index] !== name)) {
    saved.value = names
  }
}

function synchronize(event?: StorageEvent) {
  if (site.value || (event && event.key !== null && event.key !== storageKey)) return
  try {
    if (!event?.storageArea || event.storageArea === localStorage) show(snapshot())
  } catch { show([]) }
}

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
  if (site.value || !policy) return []
  return names.filter(name => !policy.official.includes(name) && canListSource(policy, name, 'Unknown'))
}

export function canSubscribe(name: string, policy?: SourcePolicy, country = 'Unknown') {
  return !!policy && !site.value && policy.great.includes(name) && !policy.official.includes(name) &&
    canListSource(policy, name, country)
}

/** Validate both the latest policy and the intended change inside the cross-tab lock. */
async function update(edit: Edit, parent?: AbortSignal): Promise<Outcome> {
  if (site.value) return 'blocked'
  const { signal, dispose } = abortScope(5_000, parent)
  try {
    return await editStorage(navigator.locks, storageKey, signal, (): Outcome => {
      if (site.value) return 'blocked'
      const existing = snapshot()
      const next = edit(existing)
      if (typeof next === 'string') {
        show(existing)
        return next
      }
      if (next.length > 128) return 'storage'
      if (next.length) localStorage.setItem(storageKey, JSON.stringify(next))
      else localStorage.removeItem(storageKey)
      show(next)
      return 'saved'
    })
  } catch {
    return parent?.aborted ? 'blocked' : 'storage'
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

export async function addSource(input: string, current: Policy, country: string, signal?: AbortSignal) {
  const result = await change(input, true, name => {
    const policy = unref(current)
    if (!policy || !canListSource(policy, name, country)) return 'blocked'
    if (policy.official.includes(name)) return 'duplicate'
  }, signal)
  return result === 'saved' ? 'added' as const : result
}

export function setSubscription(input: string, subscribe: boolean, current: Policy, country = 'Unknown', signal?: AbortSignal) {
  return change(input, subscribe, name => canSubscribe(name, unref(current), country) ? undefined : 'blocked', signal)
}

export async function removeSource(input: string, signal?: AbortSignal) {
  // Removal remains available to forget entries that no longer pass the policy.
  return await change(input, false, () => undefined, signal) === 'saved'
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
