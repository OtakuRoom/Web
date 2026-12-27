import { ref, shallowReactive } from 'vue'
import { parseShare } from './share'

export interface LibraryEntry { path: string; title: string }
const lastReadPrefix = 'otakuroom-last-read-v1:'
const lastReadKey = (userId: string) => lastReadPrefix + JSON.stringify(userId)

function validLastRead(value: unknown): value is LibraryEntry {
  const entry = value as Partial<LibraryEntry> | null
  if (typeof entry?.path !== 'string' || typeof entry.title !== 'string') return false
  const path = parseShare(entry.path)
  return !!path && path === entry.path && path.includes('/scene/') && new URL(path, 'https://app.otakuroom.net').searchParams.has('source')
}

function readLastRead(key: string): LibraryEntry | undefined {
  const raw = localStorage.getItem(key)
  try {
    const value: unknown = JSON.parse(raw ?? 'null')
    return validLastRead(value) ? { path: value.path, title: value.title } : undefined
  } catch { return undefined }
}

function read(key: string, fallback: LibraryEntry[] = []): LibraryEntry[] {
  try {
    const entries: unknown = JSON.parse(localStorage.getItem(key) ?? '[]')
    if (!Array.isArray(entries)) return []
    return entries.filter((entry): entry is LibraryEntry =>
      typeof entry?.path === 'string' && !!parseShare(entry.path) &&
      typeof entry?.title === 'string').slice(0, 100)
  } catch { return fallback }
}

function save(key: string, entries: LibraryEntry[]) {
  try { localStorage.setItem(key, JSON.stringify(entries)) } catch { /* Browsing still works without storage. */ }
}

export const favorites = ref<LibraryEntry[]>([])
export const history = ref<LibraryEntry[]>([])
const lastReads = shallowReactive(new Map<string, LibraryEntry | undefined>())

function refreshLastRead(key: string) {
  try { lastReads.set(key, readLastRead(key)) } catch { /* Keep the in-memory position without storage. */ }
}

export function lastReadFor(userId: string): LibraryEntry | undefined {
  if (!userId) return undefined
  const key = lastReadKey(userId)
  if (!lastReads.has(key)) refreshLastRead(key)
  const entry = lastReads.get(key)
  return entry && { path: entry.path, title: entry.title }
}

export function rememberLastRead(userId: string, entry: LibraryEntry) {
  if (!userId || !validLastRead(entry)) return
  const key = lastReadKey(userId)
  const value = { path: entry.path, title: entry.title }
  lastReads.set(key, value)
  // A separate key for each account keeps other tabs' positions out of this write.
  try { localStorage.setItem(key, JSON.stringify(value)) } catch { /* Browsing still works without storage. */ }
}

export function forgetLastRead(userId: string, inScope?: (path: string) => boolean) {
  if (!userId) return
  const key = lastReadKey(userId)
  if (inScope) {
    // Another tab may have changed the saved source since the page rendered.
    refreshLastRead(key)
    const entry = lastReads.get(key)
    if (!entry || !inScope(entry.path)) return
  }
  lastReads.set(key, undefined)
  try { localStorage.removeItem(key) } catch { /* Clear the in-memory position even without storage. */ }
}

// Defer saved content and cross-tab updates until the site's scope is known.
export function restoreLibrary(signal: AbortSignal) {
  favorites.value = read('otakuroom-favorites')
  history.value = read('otakuroom-history')
  window.addEventListener('storage', event => {
    if (event.storageArea && event.storageArea !== localStorage) return
    if (event.key === null || event.key === 'otakuroom-history') history.value = read('otakuroom-history')
    if (event.key === null || event.key === 'otakuroom-favorites') favorites.value = read('otakuroom-favorites')
    if (event.key === null) lastReads.clear()
    else if (event.key.startsWith(lastReadPrefix)) refreshLastRead(event.key)
  }, {signal})
}

export function toggleFavorite(entry: LibraryEntry) {
  const latest = read('otakuroom-favorites', favorites.value)
  favorites.value = latest.some(item => item.path === entry.path)
    ? latest.filter(item => item.path !== entry.path)
    : [entry, ...latest].slice(0, 100)
  save('otakuroom-favorites', favorites.value)
}

export function remember(entry: LibraryEntry) {
  const latest = read('otakuroom-history', history.value)
  history.value = [entry, ...latest.filter(item => item.path !== entry.path)].slice(0, 100)
  save('otakuroom-history', history.value)
}

export function clearHistory(inScope?: (path: string) => boolean) {
  history.value = inScope ? read('otakuroom-history', history.value).filter(item => !inScope(item.path)) : []
  save('otakuroom-history', history.value)
}
