import { albumPath, historyAlbumKey, parseShare } from '../app/links'
import { loadSource, loadSourceNames, sourceCatalogRevision, type SourceView } from '../app/runtime'
import type { PublicationSource, PublicAlbum, PublicScene } from '../catalog/publications'
import { albumSource, favoriteAlbumKey, matchingFavorite, sameFavoriteAlbum, type FavoriteEntry } from './storage'
import { rememberArtwork, rememberSource } from './artwork'

export { rememberArtwork }

export function sourceEntry(source: PublicationSource): FavoriteEntry {
  rememberSource(source)
  return { path: '/source/view/' + source.sourceName, title: source.name || source.sourceName }
}

export function albumEntry(album: PublicAlbum, scene?: PublicScene): FavoriteEntry {
  rememberArtwork(album, scene)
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

// Match the full, signed album identity. A scene link or a truncated manifest
// cannot establish that there is exactly one candidate in the publication.
export function inspectEdition(saved: FavoriteEntry, view: SourceView): 'current' | 'unverified' | FavoriteEntry {
  const source = favoriteSource(saved)
  const prior = saved.album
  if (!source || !prior || view.partial || source !== view.source.sourceName ||
      view.conflictingIdentities?.has(prior.identity)) return 'unverified'

  const matches = view.albums.filter(album => album.identity === prior.identity)
  const candidate = matches[0]
  if (matches.length !== 1 || candidate.sourceName !== source || candidate.signer !== prior.signer ||
      !Number.isSafeInteger(candidate.version)) return 'unverified'

  const path = albumPath(candidate.ipfsHash, source)
  if (path !== historyAlbumKey(path)) return 'unverified'
  if (path === historyAlbumKey(saved.path)) return prior.version === candidate.version ? 'current' : 'unverified'
  if (candidate.version <= prior.version) return 'unverified'
  return favoriteEntry(path, candidate.name, candidate)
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
  const names = await loadSourceNames(signal, true)
  signal.throwIfAborted()
  if (sourceCatalogRevision.value !== revision || !names.includes(source)) return false
  const view = await loadSource(source, signal)
  signal.throwIfAborted()
  if (view.source.signedPath !== signedPath) return false
  const match = inspectEdition(saved, view)
  return sourceCatalogRevision.value === revision && typeof match !== 'string' &&
    match.path === key && match.title === offered.title && match.album?.version === offered.album.version
}
