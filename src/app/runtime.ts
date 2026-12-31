import type { ArtworkAdmission } from '../catalog/artwork'
import type { PublicationSource, PublicAlbum, PublicScene } from '../catalog/publications'
import { canonicalSource, contentKey } from '../catalog/identity'
import { beginPublisherMatch, currentPublication, forgetPublication, matchedPublisher, readPublication } from '../catalog/snapshots'
import { fixedSources } from '../catalog/subscriptions'
import { isTransientRead, retryRead } from '../network/read-retry'
import {
  loadSourceNames, previewSourceNames, publicationReader, requireSource, sourceCatalogRevision,
} from './connection'

export {
  currentPolicy, pendingPolicy, sourceCatalogRevision, initializeConfiguredAccount, canReadScenes,
  isProductionReading, isPublicMetadataOnly, previewSourceNames, loadSourceNames,
} from './connection'
export { loadSceneContent, type SceneContent } from '../reader/access'
export type { PublicationSource, PublicAlbum, PublicScene } from '../catalog/publications'

export interface SourceView {
  source: PublicationSource
  albums: PublicAlbum[]
  partial: boolean
  /** One recoverable manifest error, kept so a partial scan cannot become a refusal. */
  interruption?: Error
  conflictingIdentities?: ReadonlySet<string>
}
export type AlbumRating = Pick<PublicAlbum, 'rating' | 'ratingNum'>
export interface AlbumView {
  source: PublicationSource
  album: PublicAlbum
  scenes: PublicScene[]
  loadRating?(signal: AbortSignal): Promise<AlbumRating | undefined>
}

export async function loadSourceSummary(input: string, signal: AbortSignal, previous?: PublicationSource,
    iconAdmission?: ArtworkAdmission) {
  signal.throwIfAborted()
  const name = canonicalSource(input)
  await loadSourceNames(signal)
  requireSource(name)
  const client = await publicationReader()
  signal.throwIfAborted()
  requireSource(name)
  const cached = previous && currentPublication(previous) ? previous : undefined
  return readPublication(name, report => client.readSource(name, signal, cached, report, iconAdmission), signal)
}

export async function loadSourceIcon(source: PublicationSource, signal: AbortSignal) {
  return (await publicationReader()).readSourceIcon(source, signal)
}

export async function loadAlbumCover(album: PublicAlbum, signal: AbortSignal) {
  return (await publicationReader()).readAlbumCover(album, signal)
}

export async function loadSceneThumbnail(scene: PublicScene, signal: AbortSignal) {
  return (await publicationReader()).readSceneThumbnail(scene, signal)
}

interface Pages {
  revision: number
  byHash: Map<string, PublicAlbum[]>
}

type Request =
  | { kind: 'gallery'; name: string; previous?: SourceView; progress?: (snapshot: SourceView) => void }
  | { kind: 'preview'; source: PublicationSource; limit: number }
  | { kind: 'album'; name: string; cid: string; key: string; known?: AlbumPosition }

// Only an incomplete view from this reader at this signed path can reuse a verified page.
const incomplete = new WeakMap<SourceView, Pages>()

// Remember a matching publisher before the next name lookup. Only a fully
// verified prefix of the same immutable source can supply a page shortcut.
interface AlbumPosition { path: string; page: number; hash: string; complete: boolean }
const positions = new Map<string, AlbumPosition>()

function validate(name: string, signal: AbortSignal, revision: number) {
  signal.throwIfAborted()
  if (revision !== sourceCatalogRevision.value) throw Error('The source catalog changed.')
  requireSource(name)
}

async function collect(request: Request, signal: AbortSignal): Promise<SourceView> {
  const previous = request.kind === 'gallery' ? request.previous : undefined
  const revision = sourceCatalogRevision.value
  const prior = previous && incomplete.get(previous)
  const saved = prior?.revision === revision ? previous?.source : undefined
  const source = request.kind === 'preview' ? request.source
    : await retryRead(() => loadSourceSummary(request.name, signal, saved), signal)
  const check = () => {
    validate(source.sourceName, signal, revision)
    if (!currentPublication(source)) throw Error('The publication changed.')
    if (request.kind === 'preview' && (fixedSources.value || !previewSourceNames('great').includes(source.sourceName))) {
      throw Error('Invalid source preview.')
    }
  }
  check()
  const reader = await publicationReader()
  const byHash = new Map<string, PublicAlbum[]>()
  const matches = new Map<string, PublicAlbum>()
  const conflicts = new Set<string>()
  let failure: Error | undefined
  let lastSnapshot = -Infinity

  function snapshot(partial: boolean) {
    const view = Object.freeze({
      source, albums: [...matches.values()], partial, interruption: failure, conflictingIdentities: new Set(conflicts),
    })
    // Only fully verified manifests reach this map. Further successful pages
    // are reusable even when the user goes offline during the next read.
    if (partial) incomplete.set(view, { revision, byHash })
    return view
  }

  if (request.kind === 'gallery' && request.progress && !previous && source.manifests.length) {
    request.progress(snapshot(true))
  }
  const hint = request.kind === 'album' && request.known?.path === source.signedPath
    ? request.known : undefined
  // Recheck any unknown prefix, but never walk past a verified match.
  // A later page can publish the same CID under a different identity.
  if (hint && source.manifests[hint.page]?.metaIpfsHash !== hint.hash) throw Error('The known album page changed.')
  const last = hint?.page ?? source.manifests.length - 1
  for (let i = hint?.complete ? hint.page : 0; i <= last; i++) {
    const hash = source.manifests[i].metaIpfsHash
    if (byHash.has(hash)) continue
    let page = saved === source ? prior?.byHash.get(hash) : undefined
    try {
      page ??= await retryRead(() => {
        check()
        return reader.readAlbums(source, hash, signal, request.kind === 'album' ? 'directory' : 'gallery')
      }, signal)
    } catch (error) {
      check()
      // A source-less album link can continue with the next publisher. Its
      // first failed lookup must still invalidate that publisher's snapshot.
      if (!isTransientRead(error)) {
        forgetPublication(source.sourceName, source.signedPath)
        throw error
      }
      if (i === hint?.page || request.kind === 'preview') throw error
      failure = error
      continue
    }
    check()
    byHash.set(hash, page)
    for (const album of page) {
      if (request.kind === 'album' && request.cid !== album.ipfsHash) continue
      const existing = matches.get(album.ipfsHash)
      if (!existing) matches.set(album.ipfsHash, album)
      else if (existing.identity !== album.identity || existing.signer !== album.signer || existing.version !== album.version) {
        conflicts.add(existing.identity)
        conflicts.add(album.identity)
      }
      if (request.kind === 'preview' && matches.size === request.limit) break
    }
    if (request.kind === 'album' && matches.size) {
      if (!hint?.complete && source.signedPath) {
        const latest = positions.get(request.key)
        if (latest?.path === source.signedPath && latest.page < i) throw Error('An earlier album page was verified.')
        positions.set(request.key, { path: source.signedPath, page: i, hash, complete: !failure })
        if (positions.size > 64) positions.delete(positions.keys().next().value!)
      }
      break
    }
    if (request.kind === 'preview' && matches.size === request.limit) break
    // During a refresh replace the previous edition as a unit. Showing only
    // its successor's first page would remove visible cards and lose focus.
    if (request.kind === 'gallery' && request.progress && !previous?.albums.length &&
        byHash.size < source.manifests.length && matches.size) {
      const now = performance.now()
      if (now - lastSnapshot >= 200) {
        request.progress(snapshot(true))
        lastSnapshot = now
      }
    }
  }
  check()
  if (hint && !matches.size) throw Error('The known album page no longer lists the edition.')
  if (failure && (request.kind === 'album' ? !matches.size : !byHash.size)) throw failure
  // Offline Back can retain a visible subset without its reusable page map.
  // A missing manifest cannot clear a known conflict in that same publication.
  if (failure && source.signedPath && previous?.source.sourceName === source.sourceName &&
      previous.source.signedPath === source.signedPath) {
    for (const identity of previous.conflictingIdentities ?? []) conflicts.add(identity)
  }
  return snapshot(!!failure)
}

export async function loadSourcePreview(source: PublicationSource, limit: number, signal: AbortSignal) {
  if (!Number.isInteger(limit) || limit < 1 || limit > 24) throw Error('Invalid source preview.')
  return (await collect({ kind: 'preview', source, limit }, signal)).albums
}

export function loadSource(name: string, signal: AbortSignal, previous?: SourceView, progress?: (snapshot: SourceView) => void) {
  return collect({ kind: 'gallery', name, previous, progress }, signal)
}

export async function loadAlbum(input: string, sourceHint: string | undefined, signal: AbortSignal): Promise<AlbumView> {
  signal.throwIfAborted()
  const cid = contentKey(input)
  const remember = sourceHint === undefined ? beginPublisherMatch(cid) : undefined
  const permitted = await loadSourceNames(signal)
  const revision = sourceCatalogRevision.value
  const selected = sourceHint === undefined ? matchedPublisher(cid) : canonicalSource(sourceHint)
  const candidates = selected ? [selected] : permitted
  let missing = false
  for (const name of candidates) {
    validate(name, signal, revision)
    const key = JSON.stringify([revision, name, cid])
    const known = positions.get(key)
    let view: SourceView
    try { view = await collect({ kind: 'album', name, cid, key, known }, signal) }
    catch (error) {
      validate(name, signal, revision)
      // Only the first search may skip an unavailable publisher. Losing
      // its name record or manifest cannot move an established link elsewhere.
      if (selected || matchedPublisher(cid) || (!known && positions.has(key))) throw error
      missing = true
      continue
    }
    const [album] = view.albums
    if (!album) continue
    validate(name, signal, revision)
    if (view.source.signedPath) remember?.(name)
    // A matching publication owns the result. Its failed directory cannot fall
    // through to another source or be mistaken for an empty album.
    const reader = await publicationReader()
    let scenes: PublicScene[]
    try {
      scenes = await retryRead(() => {
        validate(name, signal, revision)
        return reader.readScenes(album, signal)
      }, signal)
    } catch (error) {
      validate(name, signal, revision)
      if (!isTransientRead(error)) forgetPublication(name, view.source.signedPath)
      throw error
    }
    validate(name, signal, revision)
    if (!currentPublication(view.source)) throw Error('The publication changed.')
    return {
      source: view.source, album, scenes,
      async loadRating(active) {
        // A retained public directory may request its rating in a new catalog revision.
        const ratingRevision = sourceCatalogRevision.value
        validate(name, active, ratingRevision)
        if (ratingRevision !== revision && (sourceHint === undefined ||
            !previewSourceNames('official').includes(name) && !previewSourceNames('great').includes(name))) {
          throw Error('The source catalog changed.')
        }
        if (!currentPublication(view.source)) throw Error('The publication changed.')
        const stats = await reader.readAlbumRating(album, active)
        validate(name, active, ratingRevision)
        if (!currentPublication(view.source)) throw Error('The publication changed.')
        return stats
      },
    }
  }
  throw Error(missing ? 'Could not check all authorized sources.' : 'Album is not listed in the current catalog.')
}
