import { ref, shallowReactive, shallowRef } from 'vue'
import { albumPath, historyAlbumKey } from '../app/links'
import type { SourceView } from '../app/runtime'
import { waitFor } from '../network/abort-scope'
import { isTransientRead } from '../network/read-retry'
import type { PublicAlbum, PublicScene, PublicationSource } from './publications'

// A tab may keep one gallery for offline Back, and a few already-issued
// objects for saved cards. Neither cache establishes permission to read.
let directory: { path: string; rows: Map<string, SourceView> } | undefined
type Preview = { album: PublicAlbum } | { scene: PublicScene }
const covers = new Map<string, { name: string; signedPath?: string; preview: Preview }>()
const sources = new Map<string, WeakRef<PublicationSource>>()
const generation = ref(0)

// A link without an explicit source stays with the publisher that actually
// matched. Subscription changes must recheck that choice, not make a new one.
const matches = new Map<string, string>()
let matchRevision = 0

export function matchedPublisher(cid: string) { return matches.get(cid) }

// Public metadata may finish loading after an account or deployment change.
// Only a lookup started in the current scope may remember a choice for Back.
export function beginPublisherMatch(cid: string) {
  const revision = matchRevision
  return (name: string) => {
    if (revision !== matchRevision) return
    const current = matches.get(cid)
    if (current && current !== name) throw Error('Another publisher already matched the album.')
    matches.set(cid, name)
    if (matches.size > 64) matches.delete(matches.keys().next().value!)
  }
}

export function clearMatches() {
  matchRevision++
  matches.clear()
}

// A retained page or component must not be able to restore withdrawn art.
// Keep only the current signed path per publisher, never the whole publication.
// Null distinguishes a refusal during a first read from no observation yet.
interface Head { path: string; verified: boolean }
const heads = shallowReactive(new Map<string, Head | null>())

export function currentPath(name: string, signedPath?: string) {
  const head = heads.get(name)
  return !!head?.verified && head.path === signedPath
}

/** A historical link has no authority by itself. Observe the existing signed
 * head without starting a lookup, including an in-progress/refused verdict. */
export function observedPublication(name: string): Readonly<Head> | null | undefined {
  return heads.get(name)
}

export function currentPublication(source: PublicationSource) {
  return currentPath(source.sourceName, source.signedPath)
}

// This does not establish access. The caller supplies independently approved public names.
export function verifiedPublicationPaths(names: readonly string[]): ReadonlyMap<string, string> {
  const paths = new Map<string, string>()
  for (const name of names) {
    const head = heads.get(name)
    if (head?.verified) paths.set(name, head.path)
  }
  return paths
}

export function resetPublications(retained?: ReadonlyMap<string, string>) {
  if (!retained?.size) heads.clear()
  else for (const [name, head] of heads) {
    if (!head?.verified || head.path !== retained.get(name)) heads.delete(name)
  }
  clearSnapshots()
}

// Offline Back may retain provisional cards. Similar albums can only use
// complete rows the gallery independently verified on departure.
const verifiedDirectory = shallowRef<readonly SourceView[]>()
export function peekVerifiedDirectory() { return verifiedDirectory.value }

export function saveDirectory(path: string, views: readonly SourceView[], verified: readonly SourceView[] = []) {
  verifiedDirectory.value = undefined
  const count = views.reduce((total, row) => total + row.albums.length, 0)
  if (!count || count > 4000) return
  const rows = new Map(views.filter(row => currentPublication(row.source)).map(row => [row.source.sourceName, row]))
  directory = { path, rows }
  const eligible = verified.filter(row => !row.partial && row.albums.length && rows.get(row.source.sourceName) === row)
  if (eligible.length) verifiedDirectory.value = eligible
}

export function takeDirectory(path: string) {
  if (directory?.path !== path) return
  const { rows } = directory
  directory = undefined
  verifiedDirectory.value = undefined
  if (!navigator.onLine) return rows
}

export function clearSnapshots() {
  directory = undefined
  verifiedDirectory.value = undefined
  covers.clear()
  sources.clear()
  generation.value++
}

function store<T>(map: Map<string, T>, key: string, value: T) {
  map.delete(key)
  map.set(key, value)
  if (map.size > 96) map.delete(map.keys().next().value!)
}

export function rememberSource(source: PublicationSource) {
  if (!currentPublication(source)) return
  store(sources, source.sourceName, new WeakRef(source))
}

export function rememberArtwork(album: PublicAlbum, scene?: PublicScene, signedPath?: string) {
  const name = album.sourceName
  if (!currentPath(name, signedPath)) return
  store(covers, albumPath(album.ipfsHash, name), { name, signedPath, preview: { album } })
  if (scene) store(covers, albumPath(album.ipfsHash, name, scene.identity), { name, signedPath, preview: { scene } })
}

export function savedPreview(name: string, path: string) {
  void generation.value
  if (path.startsWith('/source/')) {
    const source = sources.get(name)?.deref()
    return source && { source }
  }
  return (covers.get(path) ?? covers.get(historyAlbumKey(path) ?? ''))?.preview
}

// Discard matching evidence on a rejection, or older evidence when a new
// signed head is seen. Keep unrelated sources and the user's own bookmarks.
function discard(name: string, matches: (path?: string) => boolean) {
  const row = directory?.rows.get(name)
  if (row && matches(row.source.signedPath)) {
    directory?.rows.delete(name)
    if (verifiedDirectory.value?.includes(row)) verifiedDirectory.value = undefined
  }
  const source = sources.get(name)?.deref()
  let changed = !!source && matches(source.signedPath)
  if (changed) sources.delete(name)
  for (const [key, item] of covers) {
    if (item.name !== name || !matches(item.signedPath)) continue
    covers.delete(key)
    changed = true
  }
  if (changed) generation.value++
}

export function forgetPublication(name: string, signedPath?: string) {
  if (!signedPath || heads.get(name)?.path === signedPath) heads.set(name, null)
  discard(name, path => !signedPath || !path || path === signedPath)
}

// A signed name can move before its new metadata has arrived. Withdraw
// stale views immediately, but never offer a bare path as a loaded source.
function observe(name: string, path: string, verified: boolean) {
  const previous = heads.get(name)
  if (previous && previous.path === path && (previous.verified || !verified)) return
  heads.set(name, { path, verified })
  discard(name, saved => saved !== path)
}

type Publication = PublicationSource | { source: PublicationSource }
type Report = (update: PublicationSource | string) => void

// A direct publisher read can refuse that source. An album lookup can
// also fail because its CID is missing. Its underlying reads own refusals.
type Lookup = string | { cid: string; source?: string }

// Only this read's own progress or a matching independent observation may precede it.
export async function readPublication<T extends Publication>(
  target: Lookup, read: (report: Report) => Promise<T>, signal: AbortSignal,
): Promise<T> {
  const name = typeof target === 'string' ? target : target.source ?? matchedPublisher(target.cid)
  let previous = name ? heads.get(name) : undefined
  function report(update: PublicationSource | string) {
    signal.throwIfAborted()
    const id = typeof update === 'string' ? name : update.sourceName
    const path = typeof update === 'string' ? update : update.signedPath
    if (!id || name && id !== name) throw Error('Unexpected publisher.')
    const latest = heads.get(id)
    if (latest !== previous && latest?.path !== path) throw Error('The publication changed.')
    observe(id, path, typeof update !== 'string')
    previous = heads.get(id)
  }

  try {
    signal.throwIfAborted()
    const result = await waitFor(read(report), signal)
    report('source' in result ? result.source : result)
    return result
  } catch (error) {
    if (typeof target === 'string' && !signal.aborted && !isTransientRead(error) && previous === heads.get(target)) {
      forgetPublication(target)
    }
    throw error
  }
}
