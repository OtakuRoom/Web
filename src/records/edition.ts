import { albumPath, historyAlbumKey } from '../app/links'
import { loadSource, loadSourceNames, sourceCatalogRevision, type SourceView } from '../app/runtime'
import type { PublicationSource, PublicAlbum, PublicScene } from '../catalog/publications'
import { albumSource, favorites, sameFavoriteAlbum, type FavoriteEntry } from './storage'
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

export function previousEdition(target: FavoriteEntry) {
  if (!target.album) return
  const matches = favorites.value.filter(entry => sameFavoriteAlbum(entry, target))
  const saved = matches[0]
  if (matches.length === 1 && saved.path !== target.path && saved.album && saved.album.version < target.album.version) {
    return saved
  }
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

// A confirmation is bound to the title, version and exact content shown in the sheet.
// Nothing in this flow opens a scene, requests a grant or moves a reading position.
export async function verifyEdition(saved: FavoriteEntry, offered: FavoriteEntry, signal: AbortSignal) {
  signal.throwIfAborted()
  const source = favoriteSource(saved)
  const key = historyAlbumKey(offered.path)
  if (!source || !key || key === historyAlbumKey(saved.path) || !sameFavoriteAlbum(saved, offered) ||
      !offered.album || !saved.album || offered.album.version <= saved.album.version) return false

  const revision = sourceCatalogRevision.value
  const names = await loadSourceNames(signal, true)
  signal.throwIfAborted()
  if (sourceCatalogRevision.value !== revision || !names.includes(source)) return false
  const view = await loadSource(source, signal)
  signal.throwIfAborted()
  const match = inspectEdition(saved, view)
  return sourceCatalogRevision.value === revision && typeof match !== 'string' &&
    match.path === key && match.title === offered.title && match.album?.version === offered.album.version
}
