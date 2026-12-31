import { computed, shallowRef, type Ref } from 'vue'

/** One local browser preference; receiving another tab's selection never writes it back. */
export function devicePreference<T extends string>(key: string, allowed: readonly T[], initial: T, unsaved: Ref<boolean>) {
  let saved = initial
  try {
    const stored = localStorage.getItem(key)
    saved = allowed.find(item => item === stored) ?? initial
  } catch { /* Continue with defaults for this tab. */ }
  const current = shallowRef<T>(saved)
  function persist(value: T, initializing = false) {
    try {
      localStorage.setItem(key, value)
      if (!initializing) unsaved.value = false
    } catch {
      if (!initializing) unsaved.value = true
    }
  }
  persist(saved, true)

  function readShared(event?: StorageEvent) {
    if (unsaved.value || (event?.key != null && event.key !== key)) return
    try {
      if (event?.storageArea && event.storageArea !== localStorage) return
      const stored = localStorage.getItem(key)
      const valid = allowed.find(item => item === stored)
      if (valid !== undefined) current.value = valid
    } catch { /* Keep this tab's current choice if storage cannot be read. */ }
  }
  globalThis.window?.addEventListener?.('storage', readShared)
  globalThis.window?.addEventListener?.('pageshow', event => { if (event.persisted) readShared() })
  globalThis.document?.addEventListener?.('visibilitychange', () => { if (!document.hidden) readShared() })

  return computed<T>({
    get: () => current.value,
    set: value => {
      if (value === current.value) return
      current.value = value
      persist(value)
    },
  })
}
