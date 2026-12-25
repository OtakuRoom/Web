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

function read(key: string): LibraryEntry[] {
  try {
    const entries: unknown = JSON.parse(localStorage.getItem(key) ?? '[]')
    if (!Array.isArray(entries)) return []
    return entries.filter((entry): entry is LibraryEntry =>
      typeof entry?.path === 'string' && !!parseShare(entry.path) &&
      typeof entry?.title === 'string').slice(0, 100)
  } catch { return [] }
}

function save(key: string, entries: LibraryEntry[]) {
  try { localStorage.setItem(key, JSON.stringify(entries)) } catch { /* Browsing still works without storage. */ }
}

export const favorites = ref(read('otakuroom-favorites'))
export const history = ref(read('otakuroom-history'))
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

export function forgetLastRead(userId: string) {
  if (!userId) return
  const key = lastReadKey(userId)
  lastReads.set(key, undefined)
  try { localStorage.removeItem(key) } catch { /* Clear the in-memory position even without storage. */ }
}

if (typeof window !== 'undefined') {
  window.addEventListener('storage', event => {
    if (event.key === null) lastReads.clear()
    else if (event.key.startsWith(lastReadPrefix)) refreshLastRead(event.key)
  })
}

export function toggleFavorite(entry: LibraryEntry) {
  favorites.value = favorites.value.some(item => item.path === entry.path)
    ? favorites.value.filter(item => item.path !== entry.path)
    : [entry, ...favorites.value].slice(0, 100)
  save('otakuroom-favorites', favorites.value)
}

export function remember(entry: LibraryEntry) {
  history.value = [entry, ...history.value.filter(item => item.path !== entry.path)].slice(0, 100)
  save('otakuroom-history', history.value)
}

export function clearHistory() {
  history.value = []
  save('otakuroom-history', [])
}
