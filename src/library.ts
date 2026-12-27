import { ref, shallowReactive } from 'vue'
import { parseShare } from './share'

export interface LibraryEntry { path: string; title: string }
const lastReadPrefix = 'otakuroom-last-read-v1:'
const lastReadKey = (userId: string) => lastReadPrefix + JSON.stringify(userId)
const albumLimit = 24

function validLastRead(value: unknown): value is LibraryEntry {
  const entry = value as Partial<LibraryEntry> | null
  if (typeof entry?.path !== 'string' || typeof entry.title !== 'string') return false
  const path = parseShare(entry.path)
  return !!path && path === entry.path && path.includes('/scene/') && new URL(path, 'https://app.otakuroom.net').searchParams.has('source')
}

// Progress paths come from verified publications with a canonical CID and source.
// Drop only the scene identity, preserving both parts of the album's identity.
function albumKey(path: string) {
  return path.replace(/\/scene\/[^/?]+\?source=/, '?source=')
}

function readPositions(raw: string | null): LibraryEntry[] {
  try {
    const value = JSON.parse(raw ?? 'null')
    const previous: unknown[] = Array.isArray(value?.previous) ? value.previous.slice(0, albumLimit-1) : []
    const albums = new Map<string, LibraryEntry>()
    for (const entry of [value, ...previous]) {
      if (!validLastRead(entry)) continue
      const album = albumKey(entry.path)
      if (!albums.has(album)) albums.set(album, {path:entry.path, title:entry.title})
    }
    return [...albums.values()]
  } catch { return [] }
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
const lastReads = shallowReactive(new Map<string, {raw:string|null; entries:LibraryEntry[]}>())

function positions(key: string, refresh = false): LibraryEntry[] {
  const cached = lastReads.get(key)
  if (!cached || refresh) {
    // Re-read before edits in case a storage event from another tab is late.
    // An unchanged disk value must not undo in-memory progress after a quota error.
    try {
      const raw = localStorage.getItem(key)
      if (raw !== cached?.raw) {
        const entries = readPositions(raw)
        lastReads.set(key, {raw,entries})
        return entries
      }
    } catch { /* Storage unavailable. */ }
  }
  return cached?.entries ?? []
}

function savePositions(key: string, entries: LibraryEntry[]) {
  // Keep the original single-entry format readable by older clients.
  const [first, ...previous] = entries
  let raw = first ? JSON.stringify(previous.length ? {...first,previous} : first) : null
  try {
    if (raw === null) localStorage.removeItem(key)
    else localStorage.setItem(key, raw)
  } catch { raw = lastReads.get(key)?.raw ?? null }
  lastReads.set(key, {raw,entries})
}

export function lastReadFor(userId: string, inScope?: (path:string) => boolean): LibraryEntry | undefined {
  if (!userId) return undefined
  const entry = positions(lastReadKey(userId)).find(item => !inScope || inScope(item.path))
  return entry && {...entry}
}

export function lastReadForAlbum(userId: string, source: string, cid: string): LibraryEntry | undefined {
  return lastReadFor(userId, path => albumKey(path) === '/album/view/' + cid + '?source=' + source)
}

export function rememberLastRead(userId: string, entry: LibraryEntry) {
  if (!userId || !validLastRead(entry)) return
  const key = lastReadKey(userId)
  const album = albumKey(entry.path)
  const previous = positions(key, true).filter(item => albumKey(item.path) !== album)
  savePositions(key, [{ path: entry.path, title: entry.title }, ...previous].slice(0, albumLimit))
}

export function forgetLastRead(userId: string, inScope?: (path: string) => boolean) {
  if (!userId) return
  const key = lastReadKey(userId)
  if (!inScope) return savePositions(key, [])
  const entries = positions(key, true)
  const remaining = entries.filter(item => !inScope(item.path))
  if (remaining.length !== entries.length) savePositions(key, remaining)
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
    else if (event.key.startsWith(lastReadPrefix)) positions(event.key, true)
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
