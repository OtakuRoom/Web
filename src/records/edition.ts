import { computed } from 'vue'
import { albumPath, historyAlbumKey, parseShare } from '../app/links'
import { loadSource, loadSourceNames, sourceCatalogRevision, type SourceView } from '../app/runtime'
import type { PublicationSource, PublicAlbum, PublicScene } from '../catalog/publications'
import { isTransientRead } from '../network/read-retry'
import { albumSource, favoriteAlbumKey, favorites, matchingFavorite, sameFavoriteAlbum, type FavoriteEntry } from './storage'
import { currentPath, readPublication, rememberArtwork, rememberSource } from '../catalog/snapshots'

export function sourceEntry(source: PublicationSource): FavoriteEntry {
  rememberSource(source)
  return { path: '/source/view/' + source.sourceName, title: source.name || source.sourceName }
}

export function albumEntry(album: PublicAlbum, scene?: PublicScene, signedPath?: string): FavoriteEntry {
  rememberArtwork(album, scene, signedPath)
  const path = albumPath(album.ipfsHash, album.sourceName, scene?.identity)
  const title = album.name || album.ipfsHash
  if (scene) return { path, title: title + ' · ' + (scene.bookmark || scene.identity) }
  return favoriteEntry(path, title, album)
}

export function favoriteEntry(path: string, title: string, album?: PublicAlbum): FavoriteEntry {
  if (!album?.signer) return { path, title }
  return {
    path, title: album.name || album.ipfsHash,
    album: { signer: album.signer, version: album.version, identity: album.identity },
  }
}

export type FollowChoice =
  | { action: 'add' }
  | { action: 'remove'; saved: FavoriteEntry }
  | { action: 'update'; saved: FavoriteEntry }
  | { action: 'conflict' }

/** Decide locally. Titles may change or be shared by unrelated publications. */
export function followChoice(entry: FavoriteEntry): FollowChoice {
  const key = favoriteAlbumKey(entry.path)
  if (parseShare(entry.path) !== entry.path || (entry.album !== undefined && (!key || !albumSource(entry)))) {
    return { action: 'conflict' }
  }

  const saved = matchingFavorite(entry)
  if (saved === null) return { action: 'conflict' }
  if (!saved) return { action: 'add' }
  if (saved.album === undefined) return { action: 'remove', saved }

  // Damaged edition metadata must never be mistaken for an old plain bookmark.
  const prior = favoriteAlbumKey(saved.path)
  if (!prior || !saved.album || !entry.album || !sameFavoriteAlbum(saved, entry)) return { action: 'conflict' }
  if (prior === key) {
    return saved.album.version === entry.album.version ? { action: 'remove', saved } : { action: 'conflict' }
  }
  if (saved.album.version >= entry.album.version) return { action: 'conflict' }
  return { action: 'update', saved }
}

export function previousEdition(target: FavoriteEntry) {
  const choice = followChoice(target)
  if (choice.action === 'update') return choice.saved
}

export function favoriteSource(saved: FavoriteEntry) {
  return historyAlbumKey(saved.path) ? albumSource(saved) : undefined
}

// A directory can retain either row when a CID has conflicting signed metadata.
function matchesSavedEdition(album: PublicAlbum, prior: NonNullable<FavoriteEntry['album']>, view: SourceView) {
  return album.sourceName === view.source.sourceName && album.identity === prior.identity &&
    album.signer === prior.signer && album.version === prior.version && !view.conflictingIdentities?.has(prior.identity)
}

// Match the full, signed album identity. A scene link or a truncated manifest
// cannot establish that there is exactly one candidate in the publication.
export function inspectEdition(saved: FavoriteEntry, view: SourceView): 'current' | 'unverified' | FavoriteEntry {
  const source = favoriteSource(saved)
  const prior = saved.album
  if (!source || !prior || view.partial || !view.source.signedPath || source !== view.source.sourceName ||
      view.conflictingIdentities?.has(prior.identity)) return 'unverified'

  const key = historyAlbumKey(saved.path)
  let candidate: PublicAlbum | undefined
  for (const album of view.albums) {
    if (albumPath(album.ipfsHash, source) === key && !matchesSavedEdition(album, prior, view)) return 'unverified'
    if (album.identity !== prior.identity) continue
    if (candidate) return 'unverified'
    candidate = album
  }
  if (!candidate || candidate.sourceName !== source || candidate.signer !== prior.signer ||
      !Number.isSafeInteger(candidate.version)) return 'unverified'

  const path = albumPath(candidate.ipfsHash, source)
  if (path !== historyAlbumKey(path)) return 'unverified'
  if (path === key) return 'current'
  if (candidate.version <= prior.version) return 'unverified'
  return favoriteEntry(path, candidate.name, candidate)
}

type EditionGroup = Map<FavoriteEntry, string>

export function groupEditions(entries: readonly FavoriteEntry[]) {
  const groups = new Map<string, EditionGroup>()
  const links = new Map<FavoriteEntry, string>()
  for (const entry of entries) {
    const key = historyAlbumKey(entry.path)
    if (!key) continue
    if (entry.album !== undefined) {
      const name = albumSource(entry)
      if (!name) continue
      if (!groups.has(name)) groups.set(name, new Map())
      groups.get(name)!.set(entry, key)
    }
    links.set(entry, key)
  }
  return { groups, links }
}

// Inspect the complete publication, never the search results. A second row
// with the same identity disqualifies the offer even if it fails the query.
export function sourceEditions(rows: EditionGroup, view: SourceView) {
  const confirmed = new Map<FavoriteEntry, { album: PublicAlbum; after?: FavoriteEntry }>()
  const conflicts = new Set<FavoriteEntry>()
  const identities = new Set([...rows.keys()].map(row => row.album!.identity))
  const wanted = new Set(rows.values())
  const unique = new Map<string, PublicAlbum | null>()
  const exact = new Map<string, PublicAlbum | null>()
  for (const album of view.albums) {
    const { identity } = album
    if (identities.has(identity)) unique.set(identity, unique.has(identity) ? null : album)
    const path = albumPath(album.ipfsHash, view.source.sourceName)
    if (wanted.has(path)) exact.set(path, exact.has(path) ? null : album)
  }

  for (const [row, key] of rows) {
    const prior = row.album!
    const linked = exact.get(key)
    if (linked === null || (linked && !matchesSavedEdition(linked, prior, view))) {
      conflicts.add(row)
      continue
    }
    const album = unique.get(prior.identity)
    if (!album) continue
    const result = inspectEdition(row, { ...view, albums: [album] })
    if (result === 'current') confirmed.set(row, { album })
    else if (result !== 'unverified' && previousEdition(result) === row) confirmed.set(row, { album, after: result })
  }
  return { confirmed, conflicts }
}

// Verified snapshots and the saved list are immutable. While other sources
// arrive, do not re-parse every bookmark or re-scan settled publications.
const galleryIndex = computed(() => ({
  ...groupEditions(favorites.value),
  scans: new WeakMap<SourceView, ReturnType<typeof sourceEditions>>(),
}))

// Keep one canonical link per bookmark in its original slot. The gallery
// intersects these paths with its results. No edition is written or accepted.
export function galleryWatchlist(views: readonly SourceView[], verified: readonly SourceView[] = views) {
  const current = new Set(verified)
  const index = galleryIndex.value
  const links = new Map(index.links)
  const updates = new Set<string>()
  const bySource = new Map<string, SourceView | null>()
  for (const view of views) {
    const name = view.source.sourceName
    bySource.set(name, bySource.has(name) ? null : view)
  }
  for (const [name, rows] of index.groups) {
    const view = bySource.get(name)
    if (!view) continue
    const scan = index.scans.get(view) ?? sourceEditions(rows, view)
    index.scans.set(view, scan)
    // Losing connectivity cannot turn a previously known mismatch into
    // a valid favorite. Only a current complete view can suggest a successor.
    for (const row of scan.conflicts) links.delete(row)
    if (!current.has(view) || view.partial || !view.source.signedPath) continue
    for (const [row, { after }] of scan.confirmed) {
      if (!after) continue
      links.set(row, after.path)
      updates.add(after.path)
    }
  }
  return { paths: new Set(links.values()), updates }
}

// The signed publication path is transient evidence for an offer. Only the
// accepted edition goes into storage, never the proof or the whole directory.
export interface EditionOffer { after: FavoriteEntry; signedPath: string }

// A confirmation is bound to the title, version and exact content shown in the sheet.
// Nothing in this flow opens a scene, requests a grant or moves a reading position.
export async function verifyEdition(saved: FavoriteEntry, { after: offered, signedPath }: EditionOffer, signal: AbortSignal) {
  signal.throwIfAborted()
  const source = favoriteSource(saved)
  const key = historyAlbumKey(offered.path)
  if (!source || !signedPath || !key || key === historyAlbumKey(saved.path) || !sameFavoriteAlbum(saved, offered) ||
      !offered.album || !saved.album || offered.album.version <= saved.album.version) return false

  const revision = sourceCatalogRevision.value
  const retained = currentPath(source, signedPath)
  let view: SourceView
  try {
    const names = await loadSourceNames(signal, true)
    signal.throwIfAborted()
    if (sourceCatalogRevision.value !== revision || !names.includes(source)) return false
    view = await readPublication(source, () => loadSource(source, signal), signal)
  } catch (error) {
    signal.throwIfAborted()
    // Match directory reads. A timeout permits an explicit retry. A rejected
    // publication invalidates the old evidence in every view of this source.
    if (isTransientRead(error) && (!retained || currentPath(source, signedPath))) throw error
    return false
  }
  signal.throwIfAborted()
  if (view.source.signedPath !== signedPath) return false
  if (view.partial && view.interruption) throw view.interruption
  const match = inspectEdition(saved, view)
  return sourceCatalogRevision.value === revision && typeof match !== 'string' &&
    match.path === key && match.title === offered.title && match.album?.version === offered.album.version
}
