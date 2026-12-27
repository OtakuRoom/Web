import { computed, ref, shallowReactive, shallowRef } from 'vue'
import { albumPath, historyAlbumKey, parseShare, sourceHintOf } from '../app/links'
import { editStorage } from '../app/storageLock'
import type { PublicAlbum } from '../catalog/publications'
import { abortScope } from '../network/abort-scope'

export { historyAlbumKey }
export interface LibraryEntry { path: string; title: string }
export interface FavoriteEntry extends LibraryEntry {
  album?: { signer: string; identity: string; version: number }
}
export interface FavoriteEdit { before?: FavoriteEntry; after?: FavoriteEntry; index?: number }
type Edition = Pick<PublicAlbum, 'signer' | 'identity' | 'version'>
interface Position extends LibraryEntry { edition?: Edition }
type Scope = (path: string) => boolean
type FavoriteResult = 'saved' | 'unchanged' | 'conflict' | 'storage'

const watchlist = 'otakuroom-favorites'
const visits = 'otakuroom-history'
const prefix = 'otakuroom-last-read-v1:'
const progressKey = (user: string) => prefix + JSON.stringify(user)
export const history = shallowRef<LibraryEntry[]>([])
let displayedHistory: string | null | undefined
export const favorites = shallowRef<FavoriteEntry[]>([])
export const favoritesUnavailable = ref(false)
export const historyUnavailable = ref(false)
const progress = shallowReactive(new Map<string, { disk: string | null; rows: Position[] }>())

function pathAndTitle({ path, title }: LibraryEntry): LibraryEntry {
  return { path, title }
}

function isLink(value: unknown): value is LibraryEntry {
  const row = value as Partial<LibraryEntry> | null
  return typeof row?.title === 'string' && typeof row.path === 'string' && !!parseShare(row.path)
}

function isSaved(value: unknown): value is FavoriteEntry {
  return isLink(value) && parseShare(value.path) === value.path
}

function readList(key: string): unknown[] {
  const raw = localStorage.getItem(key)
  const rows: unknown = JSON.parse(raw ?? '[]')
  if (!Array.isArray(rows)) throw Error('Invalid saved list.')
  if (key === visits) displayedHistory = raw
  return rows
}

// The released format stores one latest position at the root and up to 23
// older albums under previous. A link is a bookmark, never an entitlement.
function isPosition(value: unknown): value is Position {
  if (!isSaved(value) || !value.path.includes('/scene/') || !sourceHintOf(value.path)) return false
  const edition = (value as Position).edition
  // Legacy records have no edition. Never treat a damaged binding as legacy.
  return edition === undefined || (!!edition && typeof edition.signer === 'string' && !!edition.signer &&
    typeof edition.identity === 'string' && !!edition.identity && Number.isSafeInteger(edition.version) && edition.version > 0)
}

function copyPosition({ path, title, edition }: Position): Position {
  if (!edition) return { path, title }
  const { signer, identity, version } = edition
  return { path, title, edition: { signer, identity, version } }
}

function albumOf(path: string) {
  return historyAlbumKey(path) ?? path.replace(/\/scene\/[^/?]+\?/, '?')
}

function unpack(raw: string | null, strict = false): Position[] {
  if (raw === null) return []
  const { previous = [], ...latest } = JSON.parse(raw)
  if (!Array.isArray(previous)) throw Error('Invalid reading positions.')
  const entries: unknown[] = [latest, ...previous]
  if (strict) {
    if (!entries.every(isPosition)) throw Error('Invalid reading position.')
    return entries
  }
  const books = new Map<string, Position>()
  for (const entry of entries) {
    if (!isPosition(entry)) continue
    const key = albumOf(entry.path)
    if (!books.has(key)) books.set(key, copyPosition(entry))
    if (books.size === 24) break
  }
  return [...books.values()]
}

function persist(key: string, rows: Position[]) {
  if (!rows.length) {
    localStorage.removeItem(key)
    return null
  }
  const [head, ...previous] = rows
  const raw = JSON.stringify(previous.length ? { ...head, previous } : head)
  localStorage.setItem(key, raw)
  return raw
}

function readProgress(key: string) {
  const prior = progress.get(key)
  const disk = localStorage.getItem(key)
  if (prior?.disk === disk) return prior
  return { disk, rows: unpack(disk) }
}

function positions(key: string, refresh = false): Position[] {
  const prior = progress.get(key)
  if (prior && !refresh) return prior.rows
  try {
    const state = readProgress(key)
    if (state !== prior) progress.set(key, state)
    return state.rows
  } catch { return prior?.rows ?? [] }
}

export function lastReadFor(user: string, allowed?: Scope) {
  if (!user) return
  const found = positions(progressKey(user)).find(row => !allowed || allowed(row.path))
  return found && pathAndTitle(found)
}

export function lastReadForAlbum(user: string, source: string, cid: string, album?: Edition) {
  if (!user) return
  const key = albumOf(albumPath(cid, source))
  const found = positions(progressKey(user)).find(row => albumOf(row.path) === key)
  const saved = found?.edition
  if (saved && (saved.signer !== album?.signer || saved.identity !== album?.identity || saved.version !== album?.version)) return
  return found && pathAndTitle(found)
}

// Serialize browser edits to both history keys. Reread inside the lock, since
// a different tab's storage event can be delivered after this edit.
export async function withHistoryLock<T>(action: () => T) {
  const locks = globalThis.window?.navigator?.locks
  if (!locks) return action()
  const scope = abortScope(5_000)
  try { return await editStorage(locks, visits, scope.signal, action) }
  finally { scope.dispose() }
}

export function rememberLastRead(user: string, entry: LibraryEntry, publication?: Edition) {
  const position = { ...entry, edition: publication?.signer ? publication : undefined }
  if (!user || !isPosition(position)) return
  const key = progressKey(user)
  const latest = copyPosition(position)
  const album = albumOf(latest.path)
  void withHistoryLock(() => {
    let fresh: ReturnType<typeof readProgress> | undefined
    try { fresh = readProgress(key) } catch { /* Never overwrite an unreadable set of positions. */ }
    const prior = fresh ?? progress.get(key)
    const older = prior?.rows.filter(row => albumOf(row.path) !== album) ?? []
    const rows = [latest, ...older.slice(0, 23)]
    let disk = prior?.disk ?? null
    if (fresh) {
      try { disk = persist(key, rows) } catch { /* Keep memory-only progress for this tab. */ }
    }
    progress.set(key, { disk, rows })
  }).catch(() => { historyUnavailable.value = true })
}

export function forgetLastRead(user: string, allowed?: Scope): boolean {
  if (!user) return true
  const key = progressKey(user)
  const prior = progress.get(key)
  try {
    if (!allowed) {
      localStorage.removeItem(key)
      progress.delete(key)
    } else {
      // Filter disk independently so clearing one source never publishes a
      // failed write on a different source, nor loses its unknown fields.
      const disk = localStorage.getItem(key)
      const saved = unpack(disk, true)
      const keep = (entry: LibraryEntry) => !allowed(entry.path)
      const kept = saved.filter(keep)
      const rows = prior?.disk === disk ? prior.rows.filter(keep) : kept.map(copyPosition)
      progress.set(key, { disk: kept.length === saved.length ? disk : persist(key, kept), rows })
    }
    return true
  } catch {
    if (!allowed && prior?.disk === null) progress.delete(key)
    return false
  }
}

// Reserve a place for the most recent visit of each distinct source + album
// before using the remaining space for earlier visits in chronological order.
function recent(rows: LibraryEntry[]) {
  if (rows.length <= 100) return rows
  const first = new Map<string, LibraryEntry>()
  for (const row of rows) {
    const group = historyAlbumKey(row.path) ?? row.path
    if (!first.has(group)) first.set(group, row)
    if (first.size === 100) break
  }
  const selected = new Set(first.values())
  let free = 100 - selected.size
  return rows.filter(row => selected.has(row) || free-- > 0)
}

function writeHistory(rows: unknown[]) {
  const raw = rows.length ? JSON.stringify(rows) : null
  if (raw === null) localStorage.removeItem(visits)
  else localStorage.setItem(visits, raw)
  displayedHistory = raw
}

export function refreshHistory(user?: string) {
  if (user) positions(progressKey(user), true)
  try {
    history.value = recent(readList(visits).filter(isLink))
    historyUnavailable.value = false
  } catch { historyUnavailable.value = true }
}

export function remember(entry: LibraryEntry) {
  if (!isSaved(entry)) return
  const addition = pathAndTitle(entry)
  void withHistoryLock(() => {
    let latest = history.value
    try {
      latest = readList(visits).filter(isLink)
      historyUnavailable.value = false
    } catch { historyUnavailable.value = true }
    history.value = recent([addition, ...latest.filter(item => item.path !== addition.path)])
    if (!historyUnavailable.value) writeHistory(history.value)
  }).catch(() => { historyUnavailable.value = true })
}

export function historyVersion(user?: string): string | undefined {
  try {
    return JSON.stringify([localStorage.getItem(visits), user ? localStorage.getItem(progressKey(user)) : null])
  } catch { return }
}

export function clearHistory(allowed?: Scope): boolean {
  try {
    const all = allowed ? readList(visits) : []
    const kept = allowed ? all.filter(item => !isLink(item) || !allowed(item.path)) : []
    if (!allowed || all.length !== kept.length) writeHistory(kept)
    history.value = recent(kept.filter(isLink))
    historyUnavailable.value = false
    return true
  } catch { return false }
}

const albumLink = /^\/album\/view\/[^/?]+\?source=[^&]+$/

export function albumSource({ path, album }: FavoriteEntry) {
  if (!album || typeof album.signer !== 'string' || !album.signer.trim() ||
      typeof album.identity !== 'string' || !album.identity.trim() ||
      !Number.isSafeInteger(album.version) || album.version <= 0) return
  if (albumLink.test(path)) return sourceHintOf(path)
}

// An album and its scene bookmarks are separate entries. A legacy CIDv0
// spelling still names the same album. Its signer must be checked separately.
export function favoriteAlbumKey(path: string) {
  if (albumLink.test(path)) return historyAlbumKey(path)
}

function seriesKey(entry: FavoriteEntry) {
  const id = entry.album?.identity
  if (typeof id !== 'string' || !id || !albumLink.test(entry.path)) return
  const source = sourceHintOf(entry.path)
  if (source) return JSON.stringify([source, id])
}

// Build once per immutable list. Checking every new edition against every
// saved CID can otherwise block the main thread for seconds. Null marks an
// ambiguous key and must never be treated as an absent favorite.
const favoriteIndex = computed(() => {
  const links = new Map<string, FavoriteEntry | null>()
  const series = new Map<string, FavoriteEntry | null>()
  for (const row of favorites.value) {
    const key = favoriteAlbumKey(row.path) ?? row.path
    links.set(key, links.has(key) ? null : row)
    const id = seriesKey(row)
    if (id) series.set(id, series.has(id) ? null : row)
  }
  return { links, series }
})

export function matchingFavorite(entry: FavoriteEntry) {
  const { links, series } = favoriteIndex.value
  const linked = links.get(favoriteAlbumKey(entry.path) ?? entry.path)
  const id = seriesKey(entry)
  const related = id ? series.get(id) : undefined
  if (linked === null || related === null || (linked && related && linked !== related)) return null
  if (related && !linked && links.get(favoriteAlbumKey(related.path) ?? related.path) !== related) return null
  return linked ?? related
}

export function sameFavoriteAlbum(left: FavoriteEntry, right: FavoriteEntry): boolean {
  const name = albumSource(left)
  return !!name && name === albumSource(right) && left.album?.signer === right.album?.signer &&
    left.album?.identity === right.album?.identity
}

export function sameFavorite(left: FavoriteEntry, right: FavoriteEntry) {
  return left.path === right.path && left.title === right.title &&
    left.album?.signer === right.album?.signer && left.album?.identity === right.album?.identity &&
    left.album?.version === right.album?.version
}

export function refreshFavorites() {
  try {
    const raw = readList(watchlist)
    favorites.value = raw.filter(isSaved)
    favoritesUnavailable.value = false
    return raw
  } catch { favoritesUnavailable.value = true }
}

// Retry the intended edit against committed rows instead of toggling current
// state. Preserve legacy rows, extension fields and the position of an upgrade.
function changeFavorite({ before, after, index = 0 }: FavoriteEdit, allowed?: Scope): FavoriteResult {
  if (!before && !after) return 'conflict'
  if ([before, after].some(entry => entry && (!isSaved(entry) || (allowed && !allowed(entry.path))))) return 'conflict'
  const raw = refreshFavorites()
  if (!raw) return 'storage'
  const rows = favorites.value
  const saved = before && rows.find(entry => entry.path === before.path)
  if (before && saved && !sameFavorite(before, saved)) return 'conflict'
  if (after) {
    // Revalidate the entire intended edit under the lock. A tab may have
    // inserted a different link for the same album while this one waited.
    const match = matchingFavorite(after)
    if (match === null) return 'conflict'
    if (match && match !== saved) return !saved && sameFavorite(match, after) ? 'unchanged' : 'conflict'
    if (before) {
      if (!saved?.album || !after.album || !sameFavoriteAlbum(saved, after) ||
          after.album.version <= saved.album.version) return 'conflict'
      const key = favoriteAlbumKey(saved.path)
      if (key && key === favoriteAlbumKey(after.path)) return 'conflict'
      raw[raw.indexOf(saved)] = { ...saved, ...after, album: { ...saved.album, ...after.album } }
    } else {
      const place = rows[index]
      raw.splice(place ? raw.indexOf(place) : raw.length, 0, after)
    }
  } else if (saved) {
    raw.splice(raw.indexOf(saved), 1)
  } else {
    return before && matchingFavorite(before) !== undefined ? 'conflict' : 'unchanged'
  }
  localStorage.setItem(watchlist, JSON.stringify(raw))
  favorites.value = raw.filter(isSaved)
  return 'saved'
}

export async function editFavorite(change: FavoriteEdit, allowed?: Scope, parent?: AbortSignal): Promise<FavoriteResult> {
  const scope = abortScope(5_000, parent)
  try {
    const apply = () => {
      scope.signal.throwIfAborted()
      return changeFavorite(change, allowed)
    }
    const locks = globalThis.navigator?.locks
    return locks ? await editStorage(locks, watchlist, scope.signal, apply) : apply()
  } catch { return parent?.aborted ? 'conflict' : 'storage' }
  finally { scope.dispose() }
}

// Startup defers all local reads until deployment configuration is known.
export function restoreLibrary(signal: AbortSignal) {
  function sync(key: string | null) {
    if (!key || key === watchlist) refreshFavorites()
    if (!key || key === visits) refreshHistory()
    if (!key) progress.clear()
    else if (key.startsWith(prefix) && progress.has(key)) positions(key, true)
  }
  sync(null)
  window.addEventListener('storage', event => {
    if (!event.storageArea || event.storageArea === localStorage) sync(event.key)
  }, { signal })
  window.addEventListener('pageshow', event => {
    if (event.persisted) sync(null)
  }, { signal })
}

type RemovalStatus = 'done' | 'changed' | 'read' | 'history' | 'progress' | 'both' | 'undoFailed'

// A confirmation and any retries refer to the exact two records the reader saw.
// Each key can fail independently. A retry must never repeat a successful clear
// or replace an edit made by another tab while the confirmation was open.
export function prepareRemoval(user: string, allowed: Scope) {
  const original = historyVersion(user)
  const [seenHistory, seenProgress] = original ? JSON.parse(original) : []
  const current = progress.get(progressKey(user))
  const stale = (displayedHistory !== undefined && seenHistory !== displayedHistory) ||
    (current !== undefined && current.disk !== seenProgress)
  let expected = original
  let historyDone = false
  let progressDone = !user
  let removed = false

  function restore(key: string, raw: string | null) {
    if (raw === null) localStorage.removeItem(key)
    else localStorage.setItem(key, raw)
  }

  return async (active: () => boolean): Promise<RemovalStatus> => {
    try {
      return await withHistoryLock((): RemovalStatus => {
        if (!active()) return 'changed'
        const now = historyVersion(user)
        if (!original || !expected || !now) return 'read'
        if (stale || expected !== now) return 'changed'
        if (!removed) {
          historyDone ||= clearHistory(allowed)
          progressDone ||= forgetLastRead(user, allowed)
          expected = historyVersion(user)
          if (!historyDone || !progressDone) return historyDone ? 'progress' : progressDone ? 'history' : 'both'
          removed = true
          return 'done'
        }

        const [oldHistory, oldProgress] = JSON.parse(original)
        const [newHistory, newProgress] = JSON.parse(now)
        try {
          if (newHistory !== oldHistory) restore(visits, oldHistory)
          if (user && newProgress !== oldProgress) restore(progressKey(user), oldProgress)
          return 'done'
        } catch { return 'undoFailed' }
        finally {
          expected = historyVersion(user)
          refreshHistory(user)
        }
      })
    } catch { return removed ? 'undoFailed' : 'read' }
  }
}
