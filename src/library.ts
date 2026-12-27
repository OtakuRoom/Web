import { ref, shallowReactive } from 'vue'
import { historyAlbumKey, parseShare } from './share'
import { canonicalSource } from './content/source-identity'
import { abortScope } from './network/abort-scope'

export { historyAlbumKey }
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

const historyKey = 'otakuroom-history'
const historyLimit = 100

// Keep each book's latest visit first, then use spare slots for recent scenes.
// Filtering by index preserves chronological order and the exact original links.
function limitHistory(entries: LibraryEntry[]) {
  if (entries.length <= historyLimit) return entries
  const seen = new Set<string>()
  const keep = new Set<number>()
  for (const [i,item] of entries.entries()) {
    const key = historyAlbumKey(item.path) ?? item.path
    if (seen.has(key)) continue
    seen.add(key)
    keep.add(i)
    if (keep.size === historyLimit) break
  }
  for (let i=0; keep.size < historyLimit; i++) keep.add(i)
  return entries.filter((_,i) => keep.has(i))
}

function isHistoryEntry(entry: unknown): entry is LibraryEntry {
  const item = entry as Partial<LibraryEntry> | null
  return typeof item?.path === 'string' && !!parseShare(item.path) && typeof item.title === 'string'
}

function readHistory(fallback: LibraryEntry[] = []): LibraryEntry[] {
  try {
    const entries: unknown = JSON.parse(localStorage.getItem(historyKey) ?? '[]')
    if (!Array.isArray(entries)) return []
    return limitHistory(entries.filter(isHistoryEntry))
  } catch { return fallback }
}

function saveHistory() {
  try { localStorage.setItem(historyKey, JSON.stringify(history.value)) } catch { /* Browsing still works without storage. */ }
}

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

function writePositions(key: string, entries: LibraryEntry[]) {
  // Keep the original single-entry format readable by older clients.
  const [first, ...previous] = entries
  const raw = first ? JSON.stringify(previous.length ? {...first,previous} : first) : null
  if (raw === null) localStorage.removeItem(key)
  else localStorage.setItem(key, raw)
  return raw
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
  const entries = [{ path: entry.path, title: entry.title }, ...previous].slice(0, albumLimit)
  let raw = lastReads.get(key)?.raw ?? null
  try { raw = writePositions(key, entries) } catch { /* Keep unsaved progress in this tab. */ }
  lastReads.set(key, {raw,entries})
}

export function forgetLastRead(userId: string, inScope?: (path: string) => boolean) {
  if (!userId) return true
  const key = lastReadKey(userId)
  const cached = lastReads.get(key)
  try {
    if (!inScope) {
      localStorage.removeItem(key)
      lastReads.delete(key)
      return true
    }
    // Never persist unsaved progress from another source during a scoped clear.
    let raw = localStorage.getItem(key)
    const entries = cached?.raw === raw ? cached.entries : readPositions(raw)
    const keep = (item: LibraryEntry) => !inScope(item.path)
    if (raw !== null) {
      const { previous = [], ...first } = JSON.parse(raw)
      if (!validLastRead(first) || !Array.isArray(previous) || !previous.every(validLastRead)) return false
      const rows = [first,...previous]
      const remaining = rows.filter(keep)
      if (remaining.length !== rows.length) raw = writePositions(key, remaining)
    }
    lastReads.set(key, {raw, entries:entries.filter(keep)})
    return true
  } catch {
    // A memory-only position can be forgotten even if disk access is blocked.
    if (!inScope && cached?.raw === null) lastReads.delete(key)
    return false
  }
}

export type FavoriteEntry = LibraryEntry & { album?: { signer:string; identity:string; version:number } }
type FavoriteResult = 'saved' | 'unchanged' | 'conflict' | 'storage'
export type FavoriteEdit = { before?: FavoriteEntry; after?: FavoriteEntry; index?: number }
const favoriteKey = 'otakuroom-favorites'
export const favorites = ref<FavoriteEntry[]>([])
export const favoritesUnavailable = ref(false)

function isFavorite(entry: unknown): entry is FavoriteEntry {
  const item = entry as Partial<FavoriteEntry> | null
  return typeof item?.path === 'string' && typeof item.title === 'string' && parseShare(item.path) === item.path
}

// Local metadata can identify a candidate for an explicit update, never authorize a read.
export function albumSource(entry: FavoriteEntry) {
  const { album, path } = entry
  if (!album || typeof album.signer !== 'string' || !album.signer || typeof album.identity !== 'string' ||
      !album.identity || !Number.isSafeInteger(album.version) || album.version < 1) return
  const match = /^\/album\/view\/[^/?]+\?source=([^&]+)$/.exec(path)
  if (match) {
    try { return canonicalSource(match[1]) } catch { return }
  }
}

export function sameFavoriteAlbum(a: FavoriteEntry, b: FavoriteEntry): boolean {
  if (!a.album || a.album.signer !== b.album?.signer || a.album.identity !== b.album?.identity) return false
  const source = albumSource(a)
  return !!source && source === albumSource(b)
}

function sameEntry(a: FavoriteEntry, b: FavoriteEntry) {
  return a.path === b.path && a.title === b.title && a.album?.identity === b.album?.identity &&
    a.album?.signer === b.album?.signer && a.album?.version === b.album?.version
}

function readFavorites() {
  try {
    const entries: unknown = JSON.parse(localStorage.getItem(favoriteKey) ?? '[]')
    if (!Array.isArray(entries)) throw Error('Invalid favorites')
    favoritesUnavailable.value = false
    return entries as unknown[]
  } catch {
    favoritesUnavailable.value = true
  }
}

export function refreshFavorites() {
  const entries = readFavorites()
  if (entries) favorites.value = entries.filter(isFavorite)
}

// Mutations describe the intended result. Retrying after another tab has made
// the same change never toggles it back or restores a stale snapshot.
export async function editFavorite({before, after, index = 0}: FavoriteEdit, allowed?: (path:string) => boolean):
  Promise<FavoriteResult> {
  function apply(): FavoriteResult {
    if (!before && !after) return 'conflict'
    for (const item of [before, after]) {
      if (item && (!isFavorite(item) || (allowed && !allowed(item.path)))) return 'conflict'
    }
    const rows = readFavorites()
    if (!rows) return 'storage'
    const items = rows.filter(isFavorite)
    // Reflect the latest committed state even when a delayed request is now a no-op.
    favorites.value = items
    const current = before && items.find(item => item.path === before.path)
    if (current && before && !sameEntry(current, before)) return 'conflict'
    if (after) {
      const target = items.find(item => item.path === after.path)
      if (target) return !current && sameEntry(target, after) ? 'unchanged' : 'conflict'
      if (before && (!current || !sameFavoriteAlbum(before, after) || after.album!.version <= before.album!.version)) return 'conflict'
      if (items.some(item => item !== current && sameFavoriteAlbum(item, after))) return 'conflict'
    } else if (!current) {
      return before && items.some(item => sameFavoriteAlbum(item, before)) ? 'conflict' : 'unchanged'
    }
    // Keep unrelated records, including rows from other deployments or newer clients.
    if (!current) rows.splice(items[index] ? rows.indexOf(items[index]) : rows.length, 0, after)
    else if (!after) rows.splice(rows.indexOf(current), 1)
    else rows[rows.indexOf(current)] = {...current, ...after, album:{...current.album,...after.album}}
    localStorage.setItem(favoriteKey, JSON.stringify(rows))
    favorites.value = rows.filter(isFavorite)
    return 'saved'
  }
  const scope = abortScope(5_000)
  try {
    if (!globalThis.navigator?.locks) return apply()
    return await navigator.locks.request(favoriteKey, {signal:scope.signal}, apply)
  } catch { return 'storage' }
  finally { scope.dispose() }
}

// Defer saved content and cross-tab updates until the site's scope is known.
export function restoreLibrary(signal: AbortSignal) {
  refreshFavorites()
  history.value = readHistory()
  window.addEventListener('storage', event => {
    if (event.storageArea && event.storageArea !== localStorage) return
    if (event.key === null || event.key === historyKey) history.value = readHistory()
    if (event.key === null || event.key === favoriteKey) refreshFavorites()
    if (event.key === null) lastReads.clear()
    else if (event.key.startsWith(lastReadPrefix)) positions(event.key, true)
  }, {signal})
}

export function remember(entry: LibraryEntry) {
  const latest = readHistory(history.value)
  history.value = limitHistory([entry, ...latest.filter(item => item.path !== entry.path)])
  saveHistory()
}

// Compare before a confirmation or retry. A different tab can write
// before this tab receives the corresponding storage event.
export function historyVersion(userId?: string): string | undefined {
  try {
    return JSON.stringify([localStorage.getItem(historyKey), userId && localStorage.getItem(lastReadKey(userId))])
  } catch { return undefined }
}

export function clearHistory(inScope?: (path: string) => boolean) {
  try {
    if (!inScope) {
      localStorage.removeItem(historyKey)
      history.value = []
      return true
    }
    const rows: unknown = JSON.parse(localStorage.getItem(historyKey) ?? '[]')
    if (!Array.isArray(rows)) return false
    const remaining = rows.filter(item => !isHistoryEntry(item) || !inScope(item.path))
    if (remaining.length !== rows.length) {
      if (remaining.length) localStorage.setItem(historyKey, JSON.stringify(remaining))
      else localStorage.removeItem(historyKey)
    }
    history.value = limitHistory(remaining.filter(isHistoryEntry))
    return true
  } catch { return false }
}
