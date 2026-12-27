import { loadSource, loadSourceNames, sourceCatalogRevision, type SourceView } from './browse-content'
import type { PublicAlbum } from './content/publications'
import { albumSource, favorites, historyAlbumKey, sameFavoriteAlbum, type FavoriteEntry } from './library'

// Edition metadata is a local matching hint only. It never authorizes a read.
export function favoriteEntry(path: string, title: string, album?: PublicAlbum): FavoriteEntry {
  if (!album?.signer) return {path, title}
  const {identity, signer, version} = album
  return {path, title:album.name || album.ipfsHash, album:{identity, signer, version}}
}

export function previousEdition(entry: FavoriteEntry) {
  if (!entry.album) return
  const matches = favorites.value.filter(item => sameFavoriteAlbum(item, entry))
  const [previous] = matches
  if (matches.length === 1 && previous.path !== entry.path && previous.album && previous.album.version < entry.album.version) return previous
}

// Old bookmarks can still be opened, even when they lack a verifiable edition.
function savedAlbum(entry: FavoriteEntry) {
  const source = albumSource(entry)
  const key = source && historyAlbumKey(entry.path)
  if (source && key) return {source, key}
}

export function favoriteSource(entry: FavoriteEntry) {
  return savedAlbum(entry)?.source
}

export function inspectEdition(entry: FavoriteEntry, view: SourceView): FavoriteEntry | 'current' | 'unverified' {
  const previous = entry.album
  const saved = savedAlbum(entry)
  if (!previous || !saved || view.partial || view.source.sourceName !== saved.source ||
      view.conflictingIdentities?.has(previous.identity)) return 'unverified'

  const [album, duplicate] = view.albums.filter(item => item.identity === previous.identity)
  if (!album || duplicate || album.sourceName !== saved.source || album.signer !== previous.signer ||
      !Number.isSafeInteger(album.version) || album.version < previous.version) return 'unverified'

  const path = '/album/view/' + album.ipfsHash + '?source=' + saved.source
  if (path === saved.key && album.version === previous.version) return 'current'
  if (path === saved.key || album.version === previous.version || historyAlbumKey(path) !== path) return 'unverified'
  return favoriteEntry(path, album.name, album)
}

// A check is only a preview. On confirmation, re-read the signed catalog
// and require the exact edition the user saw, even if a newer one appeared.
export async function verifyEdition(previous: FavoriteEntry, next: FavoriteEntry, signal: AbortSignal) {
  const before = savedAlbum(previous)
  const after = savedAlbum(next)
  if (!before || !after || before.key === after.key || !next.album || !previous.album ||
      next.album.version <= previous.album.version || !sameFavoriteAlbum(previous, next)) return false
  const revision = sourceCatalogRevision.value
  const names = await loadSourceNames(signal, true)
  if (!names.includes(before.source) || revision !== sourceCatalogRevision.value) return false
  const view = await loadSource(before.source, signal)
  signal.throwIfAborted()
  if (revision !== sourceCatalogRevision.value) return false
  const candidate = inspectEdition(previous, view)
  return typeof candidate !== 'string' && candidate.path === after.key &&
    candidate.title === next.title && candidate.album?.version === next.album.version
}
