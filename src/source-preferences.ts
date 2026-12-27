import { shallowRef, unref, type MaybeRef, type Ref } from 'vue'
import { canListSource, catalogSources, type CatalogSources, type SourcePolicy } from './content/source-policy'
import { parseSourceList, type SiteConfig } from './site-config'
import { abortScope } from './network/abort-scope'

const key = 'otakuroom-custom-sources-v1'
const fixed = shallowRef<readonly string[]>()
const custom = shallowRef<readonly string[]>([])
export const fixedSources: Readonly<Ref<readonly string[] | undefined>> = fixed
export const customSources: Readonly<Ref<readonly string[]>> = custom

// Storage is user input. A malformed list must never become part of the catalog.
function readSaved(): readonly string[] {
  const raw = localStorage.getItem(key)
  if (!raw || raw.length > 64 * 1024) return []
  try { return parseSourceList(JSON.parse(raw)) }
  catch { return [] }
}

function publish(names: readonly string[]) {
  if (names.length !== custom.value.length || names.some((name, i) => name !== custom.value[i])) {
    custom.value = names
  }
}

function sync(event?: StorageEvent) {
  if (fixed.value || (event && event.key !== key && event.key !== null)) return
  try {
    if (event?.storageArea && event.storageArea !== localStorage) return
    // A queued storage event may already have been superseded in another tab.
    publish(readSaved())
  } catch { publish([]) }
}

export function configureSite(config: SiteConfig) {
  const sources = config.sources === undefined ? undefined : parseSourceList(config.sources)
  if (typeof window !== 'undefined') window.removeEventListener('storage', sync)
  fixed.value = sources
  if (sources) {
    publish([])
    return
  }
  sync()
  if (typeof window !== 'undefined') window.addEventListener('storage', sync)
}

/** Recheck every preference against the current signed policy, including after revocation. */
export function buildCatalog(policy: SourcePolicy, countryCode: string): CatalogSources {
  return catalogSources(policy, countryCode, { fixed: fixed.value, custom: custom.value })
}

// Storage events update other tabs after a write. Serialize the whole read/modify/write
// so a concurrent edit cannot overwrite a newer list with a stale snapshot.
async function editSources<T>(edit: () => T, signal?: AbortSignal): Promise<T> {
  const scope = abortScope(5_000, signal)
  try {
    return await navigator.locks.request(key, { signal: scope.signal }, () => {
      scope.signal.throwIfAborted()
      return edit()
    })
  } finally { scope.dispose() }
}

// A recommendation can be saved like a manually added source. Only official
// sources are always present, independent of this browser's preferences.
export function canSubscribe(address: string, policy: SourcePolicy | undefined, countryCode = 'Unknown') {
  return !fixed.value && !!policy && !policy.official.includes(address) &&
    policy.great.includes(address) && canListSource(policy, address, countryCode)
}

async function editPreference(source: string, add: boolean,
    check?: (address: string) => 'blocked' | 'duplicate' | undefined, signal?: AbortSignal):
  Promise<'saved' | 'duplicate' | 'invalid' | 'blocked' | 'storage'> {
  if (fixed.value) return 'blocked'
  let address: string
  try { [address] = parseSourceList([source]) }
  catch { return 'invalid' }
  try {
    return await editSources(() => {
      if (fixed.value) return 'blocked'
      const denied = check?.(address)
      if (denied) return denied
      const saved = readSaved()
      if (saved.includes(address) === add) {
        publish(saved)
        return 'duplicate'
      }
      const next = add ? parseSourceList([...saved, address]) : saved.filter(name => name !== address)
      if (next.length) localStorage.setItem(key, JSON.stringify(next))
      else localStorage.removeItem(key)
      publish(next)
      return 'saved'
    }, signal)
  } catch { return signal?.aborted ? 'blocked' : 'storage' }
}

export function setSubscription(source: string, subscribe: boolean, policy: MaybeRef<SourcePolicy | undefined>, countryCode = 'Unknown') {
  return editPreference(source, subscribe, address => canSubscribe(address, unref(policy), countryCode) ? undefined : 'blocked')
}

export async function addSource(source: string, policy: MaybeRef<SourcePolicy | undefined>, countryCode: string, signal?: AbortSignal):
  Promise<'added' | 'duplicate' | 'invalid' | 'blocked' | 'storage'> {
  const result = await editPreference(source, true, address => {
    const current = unref(policy)
    if (!current || !canListSource(current, address, countryCode)) return 'blocked'
    if (current.official.includes(address)) return 'duplicate'
  }, signal)
  return result === 'saved' ? 'added' : result
}

export async function removeSource(source: string): Promise<boolean> {
  // Manual management must also let users forget obsolete local entries.
  return await editPreference(source, false) === 'saved'
}
