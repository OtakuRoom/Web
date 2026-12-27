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
async function editSources<T>(edit: () => T): Promise<T> {
  const scope = abortScope(5_000)
  try { return await navigator.locks.request(key, { signal: scope.signal }, edit) }
  finally { scope.dispose() }
}

export async function addSource(source: string, policy: MaybeRef<SourcePolicy | undefined>, countryCode: string):
  Promise<'added' | 'duplicate' | 'invalid' | 'blocked' | 'storage'> {
  if (fixed.value) return 'blocked'
  let address: string
  try { [address] = parseSourceList([source]) }
  catch { return 'invalid' }
  try {
    return await editSources(() => {
      const current = unref(policy)
      if (fixed.value || !current || !canListSource(current, address, countryCode)) return 'blocked'
      if (current.official.includes(address) || current.great.includes(address)) return 'duplicate'
      const saved = readSaved()
      if (saved.includes(address)) {
        publish(saved)
        return 'duplicate'
      }
      const next = parseSourceList([...saved, address])
      localStorage.setItem(key, JSON.stringify(next))
      publish(next)
      return 'added'
    })
  } catch { return 'storage' }
}

export async function removeSource(source: string): Promise<boolean> {
  if (fixed.value) return false
  try {
    const [address] = parseSourceList([source])
    return await editSources(() => {
      if (fixed.value) return false
      const saved = readSaved()
      const next = saved.filter(name => name !== address)
      if (next.length === saved.length) {
        publish(saved)
        return false
      }
      if (next.length) localStorage.setItem(key, JSON.stringify(next))
      else localStorage.removeItem(key)
      publish(next)
      return true
    })
  } catch { return false }
}
