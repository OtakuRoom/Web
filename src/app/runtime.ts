import type { PublicationSource, PublicAlbum, PublicScene } from '../catalog/publications'
import { canonicalSource, contentKey } from '../catalog/identity'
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
  conflictingIdentities?: ReadonlySet<string>
}
export interface AlbumView {
  source: PublicationSource
  album: PublicAlbum
  scenes: PublicScene[]
}

export async function loadSourceSummary(input: string, signal: AbortSignal, previous?: PublicationSource) {
  signal.throwIfAborted()
  const name = canonicalSource(input)
  await loadSourceNames(signal)
  requireSource(name)
  const client = await publicationReader()
  signal.throwIfAborted()
  requireSource(name)
  return client.readSource(name, signal, previous)
}

export async function loadSourceIcon(source: PublicationSource) {
  return (await publicationReader()).readSourceIcon(source)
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
  | { kind: 'album'; name: string; cid: string }

// Only an incomplete view from this reader at this signed path can reuse a verified page.
const incomplete = new WeakMap<SourceView, Pages>()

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
      source, albums: [...matches.values()], partial, conflictingIdentities: new Set(conflicts),
    })
    // Only fully verified manifests reach this map. Further successful pages
    // are reusable even when the user goes offline during the next read.
    if (partial) incomplete.set(view, { revision, byHash })
    return view
  }

  if (request.kind === 'gallery' && request.progress && !previous && source.manifests.length) {
    request.progress(snapshot(true))
  }
  for (const { metaIpfsHash: hash } of source.manifests) {
    if (byHash.has(hash)) continue
    let page = saved === source ? prior?.byHash.get(hash) : undefined
    try {
      page ??= await retryRead(() => {
        check()
        return reader.readAlbums(source, hash, signal)
      }, signal)
    } catch (error) {
      check()
      if (request.kind === 'preview' || !isTransientRead(error)) throw error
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
    if ((request.kind === 'album' && matches.size) || (request.kind === 'preview' && matches.size === request.limit)) break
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
  if (failure && request.kind === 'gallery' && !byHash.size) throw failure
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
  const permitted = await loadSourceNames(signal)
  const candidates = sourceHint === undefined ? permitted : [canonicalSource(sourceHint)]
  const revision = sourceCatalogRevision.value
  let missing = false
  for (const name of candidates) {
    validate(name, signal, revision)
    let view: SourceView
    try { view = await collect({ kind: 'album', name, cid }, signal) }
    catch (error) {
      validate(name, signal, revision)
      if (sourceHint !== undefined) throw error
      missing = true
      continue
    }
    const [album] = view.albums
    if (!album) {
      missing ||= view.partial
      continue
    }
    // A matching publication owns the result. Its failed directory cannot fall
    // through to another source or be mistaken for an empty album.
    const reader = await publicationReader()
    const scenes = await retryRead(() => {
      validate(name, signal, revision)
      return reader.readScenes(album, signal)
    }, signal)
    validate(name, signal, revision)
    return { source: view.source, album, scenes }
  }
  throw Error(missing ? 'Could not check all authorized sources.' : 'Album is not listed in the current catalog.')
}
