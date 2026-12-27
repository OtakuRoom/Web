import { CID } from 'multiformats/cid'
import { loadSource, loadSourceNames, sourceCatalogRevision } from './browse-content'
import type { PublicAlbum } from './content/publications'
import { favorites, sameFavoriteAlbum, type FavoriteEntry } from './library'

// Edition metadata is a local matching hint only. It never authorizes a read.
export function favoriteEntry(path: string, title: string, album?: PublicAlbum): FavoriteEntry {
  if (!album?.signer) return {path, title}
  const {identity, signer, version} = album
  return {path, title, album:{identity, signer, version}}
}

export function previousEdition(entry: FavoriteEntry) {
  if (!entry.album) return
  const matches = favorites.value.filter(item => sameFavoriteAlbum(item, entry))
  const [previous] = matches
  if (matches.length === 1 && previous.path !== entry.path && previous.album && previous.album.version < entry.album.version) return previous
}

function albumCid(path: string) {
  return CID.parse(path.split('?')[0].split('/').at(-1)!).toV1().toString()
}

// Only an explicit update scans the whole source. A normal album link still
// stops at the first verified match, even when another manifest is slow.
export async function verifyEdition(previous: FavoriteEntry, next: FavoriteEntry, signal: AbortSignal) {
  const edition = next.album
  if (!edition || !previous.album || edition.version <= previous.album.version || !sameFavoriteAlbum(previous, next)) return false
  const source = new URL(next.path, 'https://app.otakuroom.net').searchParams.get('source')
  if (!source || albumCid(previous.path) === albumCid(next.path)) return false
  const revision = sourceCatalogRevision.value
  const names = await loadSourceNames(signal, true)
  if (!names.includes(source) || revision !== sourceCatalogRevision.value) return false
  const view = await loadSource(source, signal)
  signal.throwIfAborted()
  if (view.partial || view.source.sourceName !== source || revision !== sourceCatalogRevision.value) return false
  const cid = albumCid(next.path)
  const matches = view.albums.filter(album => album.identity === edition.identity)
  const [album] = matches
  return matches.length === 1 && album.ipfsHash === cid && !view.conflictingIdentities?.has(edition.identity) &&
    album.signer === edition.signer && album.version === edition.version
}
