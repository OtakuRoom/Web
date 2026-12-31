import { computed, ref, shallowReactive, shallowRef, watch } from 'vue'
import { personalScope, personalStorageKey, type PersonalScope } from '../account/personalScope'
import { albumPath, historyAlbumKey, parseShare, sourceHintOf } from '../app/links'
import { editStorage } from '../app/storageLock'
import type { PublicAlbum } from '../catalog/publications'
import { abortScope } from '../network/abort-scope'
import {
  decodePositions, encodePositions, isEdition, isPosition, restoredProgress,
  sameEdition, sameRemovalProgress, sameVisit, type Edition, type Position,
} from './readingPositions'
import { sameBinding, savedViewport, viewportHint, type ViewportBinding, type ViewportHint } from './viewport'

export type { ViewportBinding, ViewportHint } from './viewport'
export interface LibraryEntry { path: string; title: string }
export interface FavoriteEntry extends LibraryEntry {
  album?: Edition
}
export interface FavoriteEdit { before?: FavoriteEntry; after?: FavoriteEntry; index?: number }
interface Progress { disk: string | null; rows: unknown[]; committed: unknown[] }
type VisitGuard = (state: Progress | undefined) => boolean
interface ViewportVisit {
  readonly binding: ViewportBinding
  readonly hint?: ViewportHint
  readonly current: () => boolean
  readonly unchanged?: VisitGuard
}
type Scope = (path: string) => boolean
type FavoriteResult = 'saved' | 'unchanged' | 'conflict' | 'storage'

// Personal records use a new scope. Unowned browser data is never attributed to an account.
const watchlistKey = (scope: PersonalScope) => personalStorageKey('otakuroom-favorites', scope)
const visitsKey = (scope: PersonalScope) => personalStorageKey('otakuroom-history', scope)
const ownsProgress = (user: string, scope = personalScope.value) =>
  !!scope && scope.kind === 'account' && !!user && scope.key === user
const sameScope = (scope: PersonalScope | undefined) => !!scope && personalScope.value === scope
const prefix = 'otakuroom-last-read-v1:'
const exitPoint = 'otakuroom-reader-exit-v1'
const progressKey = (user: string) => prefix + JSON.stringify(user)
export const history = shallowRef<LibraryEntry[]>([])
let displayedHistory: string | null | undefined
let recording: { path: string; saved: boolean } | undefined
export const favorites = shallowRef<FavoriteEntry[]>([])
const malformedFavorites = shallowRef<Pick<FavoriteEntry, 'path' | 'album'>[]>([])
export const favoritesUnavailable = ref(false)
export const historyUnavailable = ref(false)
const progress = shallowReactive(new Map<string, Progress>())
const waiting = new Set<{ key: string; album: string; row: Position }>()
const opening = new Set<{ key: string; path: string; removed: boolean }>()

function pathAndTitle({ path, title }: LibraryEntry): LibraryEntry {
  return { path, title }
}

function isVisit(value: unknown): value is LibraryEntry {
  const row = value as Partial<LibraryEntry> | null
  return typeof row?.title === 'string' && typeof row.path === 'string' && !!historyAlbumKey(row.path)
}

function decodeList(raw: string | null) {
  const rows: unknown = JSON.parse(raw ?? '[]')
  if (!Array.isArray(rows)) throw Error('Invalid saved list.')
  return rows as unknown[]
}

function readList(key: string, historySnapshot = false) {
  const raw = localStorage.getItem(key)
  const rows = decodeList(raw)
  if (historySnapshot) displayedHistory = raw
  return rows
}

function persist(key: string, rows: unknown[]) {
  if (!rows.length) {
    localStorage.removeItem(key)
    return null
  }
  const raw = encodePositions(rows)
  localStorage.setItem(key, raw)
  return raw
}

function readProgress(key: string): Progress | undefined {
  const prior = progress.get(key)
  let disk: string | null
  let rows: unknown[]
  try {
    disk = localStorage.getItem(key)
    if (prior?.disk === disk) return prior
    rows = decodePositions(disk)
  } catch {
    // A blocked read and damaged JSON both forbid replacing the saved set.
    return
  }
  // A stale patch can be the first indication of a cross-tab deletion.
  // Refresh the public bookmark even when the patch itself will be dropped.
  const state = { disk, rows, committed: rows }
  progress.set(key, state)
  return state
}

function positions(key: string, refresh = false) {
  const prior = progress.get(key)
  if (prior && !refresh) return prior.rows
  return readProgress(key)?.rows ?? prior?.rows ?? []
}

export function lastReadFor(user: string, allowed?: Scope) {
  if (!ownsProgress(user)) return
  const found = positions(progressKey(user)).find((row): row is Position => isPosition(row) && (!allowed || allowed(row.path)))
  return found && pathAndTitle(found)
}

function positionFor(rows: unknown[] | undefined, album: string | undefined) {
  if (!album) return
  return rows?.find((row): row is Position => isPosition(row) && historyAlbumKey(row.path) === album)
}

export function lastReadForAlbum(user: string, album: Pick<PublicAlbum, keyof Edition | 'sourceName' | 'ipfsHash'>) {
  if (!ownsProgress(user) || !isEdition(album)) return
  const found = positionFor(positions(progressKey(user)), historyAlbumKey(albumPath(album.ipfsHash, album.sourceName)))
  if (found && sameEdition(found.edition, album)) return pathAndTitle(found)
}

// Disk has one position per album. Keep the displaced scene in this tab
// only while the album still points at a visit admitted by the same reader.
// A different tab's visit, removal or Undo breaks the token chain.
const earlier = new Map<string, { key: string; latest: string; row: Position; current: () => boolean }>()

function retainPrevious(key: string, previous: Position | undefined, next: Position, current: () => boolean) {
  if (!previous || !sameEdition(previous.edition, next.edition)) return
  const before = savedViewport(previous.viewport)
  const after = savedViewport(next.viewport)
  if (!before || !after || before.signedPath !== after.signedPath) return
  const album = historyAlbumKey(next.path)
  for (const prior of earlier.values()) {
    if (prior.key === key && prior.latest === before.token && historyAlbumKey(prior.row.path) === album) {
      prior.latest = after.token
    }
  }
  earlier.delete(next.path)
  if (previous.path === next.path) return
  earlier.delete(previous.path)
  earlier.set(previous.path, { key, latest: after.token, row: previous, current })
  if (earlier.size > 24) earlier.delete(earlier.keys().next().value!)
}

/** Only consult after independently authorizing and decoding the current scene. */
export function readViewportVisit(user: string, path: string, edition: Edition, binding: ViewportBinding, unchanged?: VisitGuard) {
  const personal = personalScope.value
  if (!personal || !ownsProgress(user, personal) || !isEdition(edition)) return
  const key = progressKey(user)
  const state = readProgress(key)
  if (unchanged && !unchanged(state)) return
  let row = positionFor(state?.rows, historyAlbumKey(path))
  if (row && row.path !== path) {
    const prior = earlier.get(path)
    const current = savedViewport(row.viewport)
    if (prior?.key !== key || !current || current.token !== prior.latest || !prior.current() || !hasVisit(path, personal) ||
        !sameEdition(row.edition, edition) || current.signedPath !== binding.signedPath) return
    row = prior.row
  }
  if (!row || !sameEdition(row.edition, edition)) return
  const saved = savedViewport(row.viewport)
  if (!saved || !sameBinding(saved, binding)) return
  try {
    const exit = JSON.parse(sessionStorage.getItem(personalStorageKey(exitPoint, personal)) ?? 'null')
    const hint = exit?.token === saved.token && viewportHint(exit.hint)
    if (hint) return { ...saved, hint }
  } catch {
    // Malformed or unavailable tab storage leaves the locked bookmark intact.
  }
  return saved
}

// Serialize browser edits to both history keys. Reread inside the lock, since
// a different tab's storage event can be delivered after this edit.
export async function withHistoryLock<T>(action: () => T, personal = personalScope.value) {
  if (!personal || !sameScope(personal)) throw Error('Personal scope changed.')
  const apply = () => {
    if (!sameScope(personal)) throw Error('Personal scope changed.')
    return action()
  }
  const locks = globalThis.window?.navigator?.locks
  if (!locks) return apply()
  const scope = abortScope(5_000)
  try { return await editStorage(locks, visitsKey(personal), scope.signal, apply) }
  finally { scope.dispose() }
}

// A quota failure can leave this tab ahead of disk. Apply edits separately
// so a later patch can never publish a failed admission or another book's hint.
function updateProgress(
  key: string, fresh: Progress | undefined, change: (rows: unknown[]) => unknown[] | undefined,
) {
  const prior = fresh ?? progress.get(key)
  const rows = change(prior?.rows ?? [])
  if (!rows) return
  let disk = prior?.disk ?? null
  let committed = prior?.committed ?? []
  if (fresh) {
    const next = fresh.rows === committed ? rows : change(committed)
    if (next) {
      try {
        disk = persist(key, next)
        committed = next
      } catch {
        // Persistence is optional. Keep the last disk snapshot for reconciliation.
      }
    }
  }
  progress.set(key, { disk, rows, committed })
}

// The first visible frame can be queued behind another tab's removal before
// this album has a progress row. Probe the exact visit without changing the
// history snapshot shown to the user for removal and undo.
function hasVisit(path: string, personal: PersonalScope) {
  if (!sameScope(personal)) return false
  try {
    const rows: unknown = JSON.parse(localStorage.getItem(visitsKey(personal)) ?? '[]')
    return Array.isArray(rows) && rows.some(row => row?.path === path && isVisit(row))
  } catch {
    // A blocked read or malformed list cannot confirm a previously seen visit.
    return false
  }
}

// Capture before waiting for a grant or decoding. Compare just this album's
// visit, not its coordinates or the order of other books. A queued navigation
// may become the first removable record while the reader is still opening.
export function beginLastRead(user: string, path: string, signal?: AbortSignal): VisitGuard {
  const personal = personalScope.value
  if (!personal || !ownsProgress(user, personal)) return () => false
  const key = progressKey(user)
  // A peer can remove and undo a displaced scene between decoding and
  // presentation. Neither its presence nor the current album row reveals
  // the intervening removal. Remember it for this reader's lifetime.
  const visit = { key, path, removed: false }
  if (signal && !signal.aborted) {
    opening.add(visit)
    signal.addEventListener('abort', () => opening.delete(visit), { once: true })
  }
  const album = historyAlbumKey(path)
  const before = readProgress(key)
  const readable = !!before
  let prior = positionFor(before?.rows, album)
  // A frame from this tab may still be waiting for the history lock when
  // the reader starts opening its successor. Only accept that exact token.
  const queued = [...waiting].find(item => item.key === key && item.album === album)?.row
  const navigation = recording?.path === path ? recording : undefined
  let listed = hasVisit(path, personal)
  let valid = true
  return state => {
    if (!sameScope(personal) || !valid || visit.removed || readable !== !!state) return valid = false
    const row = positionFor(state?.rows, album)
    if (!sameVisit(prior, row)) {
      if (!queued?.viewport || !sameVisit(queued, row)) return valid = false
      prior = row
    }
    const present = hasVisit(path, personal)
    if ((listed || navigation?.saved) && !present) return valid = false
    listed = present
    return true
  }
}

/**
 * Admit a presented scene once. Update its checkpoint only for settled,
 * visible frames. Queued writes recheck the original account and policy.
 */
export function rememberLastRead(
  user: string, entry: LibraryEntry, publication: Edition, view?: ViewportVisit,
) {
  const personal = personalScope.value
  if (!personal || !ownsProgress(user, personal) || !isEdition(publication)) return
  const current = view && (() => sameScope(personal) && view.current())
  if (current && !current()) return
  const { signer, identity, version } = publication
  const latest: Position = { ...pathAndTitle(entry), edition: { signer, identity, version } }
  if (!isPosition(latest)) return
  const key = progressKey(user)
  const album = historyAlbumKey(latest.path)!
  const viewport = view && savedViewport({
    ...view.binding, version: 1, token: globalThis.crypto?.randomUUID?.(), hint: view.hint,
  })
  if (viewport) latest.viewport = viewport

  // An obsolete frame must not cancel a newer admission waiting here.
  if (view?.unchanged && !view.unchanged(readProgress(key))) return
  const unchanged = view?.unchanged ?? (globalThis.window?.navigator?.locks ? beginLastRead(user, latest.path) : undefined)
  const intent = { key, album, row: latest }
  for (const other of waiting) if (other.key === key && other.album === album) waiting.delete(other)
  waiting.add(intent)
  void withHistoryLock(() => {
    if (!waiting.delete(intent) || (current && !current())) return
    const fresh = readProgress(key)
    if (unchanged && !unchanged(fresh)) return
    const previous = positionFor(fresh?.rows, album)
    updateProgress(key, fresh, rows => {
      const books = new Set([album])
      return [latest, ...rows.filter(row => {
        if (!isPosition(row)) return true
        const key = historyAlbumKey(row.path)!
        if (books.has(key) || books.size === 24) return false
        books.add(key)
        return true
      })]
    })
    if (current) retainPrevious(key, previous, latest, current)
  }, personal).catch(() => {
    waiting.delete(intent)
    if (sameScope(personal)) historyUnavailable.value = true
  })

  if (!viewport || !current) return
  let pending: ViewportHint | undefined
  const update = (next: ViewportHint, leaving?: 'exit' | 'freeze') => {
    const hint = viewportHint(next)
    if (!hint || !current()) return
    // Back can beat an asynchronous edit and unload can cancel it. Keep one
    // sample for this tab. A new visit, clear or Undo invalidates its token.
    if (leaving) {
      const saved = positionFor(readProgress(key)?.committed, album)
      if (sameVisit(saved, latest)) {
        try {
          sessionStorage.setItem(personalStorageKey(exitPoint, personal), JSON.stringify({ token: viewport.token, hint }))
          // A fresh lock callback can evict a frozen page from the back/forward
          // cache. Its next visible frame will take the usual history lock.
          if (leaving === 'freeze' && !pending) return
        } catch {
          // Browser policy or quota may block the hint. Still try the locked edit.
        }
      }
    }
    const scheduled = !!pending
    pending = hint
    if (scheduled) return
    void withHistoryLock(() => {
      const settled = pending
      pending = undefined
      if (!settled || !current()) return
      updateProgress(key, readProgress(key), rows => {
        const row = positionFor(rows, album)
        if (!row || !sameVisit(row, latest)) return
        const updated = rows.slice()
        updated[rows.indexOf(row)] = { ...row, viewport: { ...row.viewport, hint: settled } }
        return updated
      })
    }, personal).catch(() => {
      // Never retry a rejected edit against a later history snapshot.
      pending = undefined
    })
  }
  return { token: viewport.token, update }
}

export function forgetLastRead(user: string, allowed: Scope): boolean {
  if (!user) return true
  if (!ownsProgress(user)) return false
  const key = progressKey(user)
  const prior = progress.get(key)
  try {
    // Filter disk independently so clearing one source cannot publish a
    // failed write on another source.
    const disk = localStorage.getItem(key)
    const saved = decodePositions(disk)
    const keep = (row: unknown) => !isPosition(row) || !allowed(row.path)
    const committed = saved.filter(keep)
    const rows = prior?.disk === disk && prior.rows !== prior.committed ? prior.rows.filter(keep) : committed
    const remaining = committed.length === saved.length ? disk : persist(key, committed)
    progress.set(key, { disk: remaining, rows, committed })
    discardVisits((owner, path) => owner === key && allowed(path))
    return true
  } catch { return false }
}

// Reserve a place for the most recent visit of each distinct source + album
// before using the remaining space for earlier visits in chronological order.
function recent(rows: LibraryEntry[]) {
  if (rows.length <= 100) return rows
  const first = new Map<string, LibraryEntry>()
  for (const row of rows) {
    const group = historyAlbumKey(row.path)!
    if (!first.has(group)) first.set(group, row)
    if (first.size === 100) break
  }
  const selected = new Set(first.values())
  let free = 100 - selected.size
  return rows.filter(row => selected.has(row) || free-- > 0)
}

function writeHistory(personal: PersonalScope, rows: unknown[]) {
  const raw = rows.length ? JSON.stringify(rows) : null
  const key = visitsKey(personal)
  if (raw === null) localStorage.removeItem(key)
  else localStorage.setItem(key, raw)
  displayedHistory = raw
}

export function refreshHistory(user?: string) {
  const personal = personalScope.value
  if (!personal) return
  if (user && ownsProgress(user, personal)) positions(progressKey(user), true)
  try {
    history.value = recent(readList(visitsKey(personal), true).filter(isVisit))
    historyUnavailable.value = false
  } catch { historyUnavailable.value = true }
}

export function remember(entry: LibraryEntry) {
  const personal = personalScope.value
  if (!personal || !isVisit(entry) || parseShare(entry.path) !== entry.path) return
  const addition = pathAndTitle(entry)
  const visit = { path: addition.path, saved: false }
  recording = visit
  void withHistoryLock(() => {
    let latest = history.value
    let raw: unknown[] = []
    try {
      raw = readList(visitsKey(personal), true)
      latest = raw.filter(isVisit)
      // A delayed storage event must not let re-adding a deleted scene
      // restore its displaced viewport.
      if (!latest.some(item => item.path === addition.path)) earlier.delete(addition.path)
      historyUnavailable.value = false
    } catch { historyUnavailable.value = true }
    history.value = recent([addition, ...latest.filter(item => item.path !== addition.path)])
    if (!historyUnavailable.value) {
      const saved = new Set(history.value)
      writeHistory(personal, [addition, ...raw.filter(row => !isVisit(row) || saved.has(row))])
      visit.saved = true
    }
  }, personal).catch(() => { if (sameScope(personal)) historyUnavailable.value = true }).finally(() => {
    if (recording === visit) recording = undefined
  })
}

export function historyVersion(user?: string): string | undefined {
  const personal = personalScope.value
  if (!personal || (user && !ownsProgress(user, personal))) return
  try {
    return JSON.stringify([localStorage.getItem(visitsKey(personal)), user ? localStorage.getItem(progressKey(user)) : null])
  } catch { return }
}

export function clearHistory(allowed: Scope): boolean {
  const personal = personalScope.value
  if (!personal) return false
  try {
    const all = readList(visitsKey(personal), true)
    const kept = all.filter(item => !isVisit(item) || !allowed(item.path))
    if (all.length !== kept.length) writeHistory(personal, kept)
    history.value = recent(kept.filter(isVisit))
    historyUnavailable.value = false
    return true
  } catch { return false }
}

const albumLink = /^\/album\/view\/[^/?]+\?source=[^&]+$/

// Album bindings use canonical CIDs so CIDv0 still identifies the same
// edition. Source and scene bookmarks have no album binding.
export function favoriteAlbumKey(path: string) {
  if (albumLink.test(path)) return historyAlbumKey(path)
}

export function favoriteSource({ path, album }: FavoriteEntry) {
  if (isEdition(album) && favoriteAlbumKey(path)) return sourceHintOf(path)
}

export function isFavorite(value: unknown): value is FavoriteEntry {
  const row = value as Partial<FavoriteEntry> | null
  if (typeof row?.title !== 'string' || typeof row.path !== 'string' || parseShare(row.path) !== row.path) return false
  if (albumLink.test(row.path)) return !!favoriteAlbumKey(row.path) && isEdition(row.album)
  return row.album === undefined && (row.path.startsWith('/source/view/') ?
    !!sourceHintOf(row.path) : !!historyAlbumKey(row.path))
}

function malformedAlbum(value: unknown): value is Pick<FavoriteEntry, 'path' | 'album'> {
  const row = value as Partial<FavoriteEntry> | null
  return typeof row?.path === 'string' && row.album !== undefined && albumLink.test(row.path) && !isFavorite(row)
}

function seriesKey(entry: Pick<FavoriteEntry, 'path' | 'album'>) {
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
  for (const row of malformedFavorites.value) {
    const key = favoriteAlbumKey(row.path)
    if (key) links.set(key, null)
    const id = seriesKey(row)
    if (id) series.set(id, null)
  }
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
  const name = favoriteSource(left)
  return !!name && name === favoriteSource(right) && left.album?.signer === right.album?.signer &&
    left.album?.identity === right.album?.identity
}

export function sameFavorite(left: FavoriteEntry, right: FavoriteEntry) {
  return left.path === right.path && left.title === right.title &&
    left.album?.signer === right.album?.signer && left.album?.identity === right.album?.identity &&
    left.album?.version === right.album?.version
}

export function refreshFavorites() {
  const personal = personalScope.value
  if (!personal) return
  try {
    const raw = readList(watchlistKey(personal))
    malformedFavorites.value = raw.filter(malformedAlbum)
    favorites.value = raw.filter(isFavorite)
    favoritesUnavailable.value = false
    return raw
  } catch { favoritesUnavailable.value = true }
}

// Retry against committed rows. Keep unrelated entries and the position
// of an edition update.
function changeFavorite(personal: PersonalScope, { before, after, index = 0 }: FavoriteEdit, allowed?: Scope): FavoriteResult {
  if (!before && !after) return 'conflict'
  if ([before, after].some(entry => entry && (!isFavorite(entry) || (allowed && !allowed(entry.path))))) return 'conflict'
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
  localStorage.setItem(watchlistKey(personal), JSON.stringify(raw))
  favorites.value = raw.filter(isFavorite)
  return 'saved'
}

export async function editFavorite(change: FavoriteEdit, allowed?: Scope, parent?: AbortSignal): Promise<FavoriteResult> {
  const personal = personalScope.value
  if (!personal) return 'conflict'
  const scope = abortScope(5_000, parent)
  try {
    const apply = () => {
      scope.signal.throwIfAborted()
      if (!sameScope(personal)) return 'conflict' as const
      return changeFavorite(personal, change, allowed)
    }
    const locks = globalThis.navigator?.locks
    const result = locks ? await editStorage(locks, watchlistKey(personal), scope.signal, apply) : apply()
    return sameScope(personal) ? result : 'conflict'
  } catch { return parent?.aborted || !sameScope(personal) ? 'conflict' : 'storage' }
  finally { scope.dispose() }
}

function discardVisits(matches: (key: string, path: string) => boolean) {
  for (const visit of opening) if (matches(visit.key, visit.path)) visit.removed = true
  for (const intent of waiting) if (matches(intent.key, intent.row.path)) waiting.delete(intent)
  for (const [path, visit] of earlier) if (matches(visit.key, path)) earlier.delete(path)
}

// A peer can remove a scene even when this tab's last progress write
// exceeded quota. Use the event snapshots since Undo may already have run.
// Durable positions have their own key and can outlive the 100-visit list.
function discardRemovedVisits(event: StorageEvent, personal: PersonalScope) {
  if (!event.oldValue) return
  const removed = new Set(decodeList(event.oldValue).filter(isVisit).map(row => row.path))
  for (const row of decodeList(event.newValue)) if (isVisit(row)) removed.delete(row.path)
  if (!removed.size) return
  if (personal.kind !== 'account') return
  const owner = progressKey(personal.key)
  discardVisits((key, path) => key === owner && removed.has(path))
  for (const [key, state] of progress) {
    if (key !== owner || state.rows === state.committed) continue
    const rows = state.rows.filter(row => !isPosition(row) || !removed.has(row.path) ||
      state.committed.some(saved => isPosition(saved) && sameVisit(saved, row)))
    if (rows.length !== state.rows.length) progress.set(key, { ...state, rows })
  }
}

// Startup defers all local reads until deployment configuration is known.
export function restoreLibrary(signal: AbortSignal) {
  function sync(key: string | null) {
    const personal = personalScope.value
    if (!personal) return
    if (!key || key === watchlistKey(personal)) refreshFavorites()
    if (!key || key === visitsKey(personal)) refreshHistory()
    if (!key) { progress.clear(); discardVisits(() => true) }
    else if (personal.kind === 'account' && key === progressKey(personal.key) && progress.has(key)) positions(key, true)
  }
  const stop = watch(personalScope, () => {
    history.value = []
    favorites.value = []
    malformedFavorites.value = []
    displayedHistory = undefined
    recording = undefined
    historyUnavailable.value = favoritesUnavailable.value = false
    progress.clear()
    discardVisits(() => true)
    sync(null)
  }, { immediate: true, flush: 'sync' })
  signal.addEventListener('abort', stop, { once: true })
  window.addEventListener('storage', event => {
    const personal = personalScope.value
    if (!personal || (event.storageArea && event.storageArea !== localStorage)) return
    if (event.key === visitsKey(personal)) {
      try { discardRemovedVisits(event, personal) }
      catch { earlier.clear() }
    }
    sync(event.key)
  }, { signal })
  window.addEventListener('pageshow', event => {
    if (event.persisted) sync(null)
  }, { signal })
}

type RemovalStatus = 'done' | 'changed' | 'read' | 'history' | 'progress' | 'both' | 'undoFailed'

// A confirmation and retries refer to the exact records selected by the reader.
// Each key can fail independently. A retry must never repeat a successful clear
// or replace an edit made by another tab while the confirmation was open.
export function prepareRemoval(user: string, allowed: Scope) {
  const personal = personalScope.value
  if (!personal || (personal.kind === 'account' ? user !== personal.key : !!user))
    return async (_active: () => boolean): Promise<RemovalStatus> => 'changed'
  const original = historyVersion(user)
  const [seenHistory, seenProgress] = original ? JSON.parse(original) : []
  const current = progress.get(progressKey(user))
  const stale = (displayedHistory !== undefined && seenHistory !== displayedHistory) ||
    (current !== undefined && !sameRemovalProgress(current.disk, seenProgress, allowed))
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
        if (!active() || !sameScope(personal)) return 'changed'
        const now = historyVersion(user)
        if (!original || !expected || !now) return 'read'
        const [expectedHistory, expectedProgress] = JSON.parse(expected)
        const [newHistory, newProgress] = JSON.parse(now)
        if (stale || expectedHistory !== newHistory ||
            !sameRemovalProgress(expectedProgress, newProgress, allowed)) return 'changed'
        if (!removed) {
          historyDone ||= clearHistory(allowed)
          progressDone ||= forgetLastRead(user, allowed)
          expected = historyVersion(user)
          if (!historyDone || !progressDone) return historyDone ? 'progress' : progressDone ? 'history' : 'both'
          removed = true
          return 'done'
        }

        try {
          if (newHistory !== seenHistory) restore(visitsKey(personal), seenHistory)
          if (user && newProgress !== seenProgress) {
            const restored = restoredProgress(seenProgress, newProgress, allowed, () => crypto.randomUUID())
            if (restored !== newProgress) restore(progressKey(user), restored)
          }
          return 'done'
        } catch { return 'undoFailed' }
        finally {
          expected = historyVersion(user)
          refreshHistory(user)
        }
      }, personal)
    } catch { return !sameScope(personal) ? 'changed' : removed ? 'undoFailed' : 'read' }
  }
}
