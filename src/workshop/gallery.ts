import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch, type Ref } from 'vue'
import type { LocationQuery } from 'vue-router'
import { accountRevision } from '../account/browser'
import { albumPath, historyAlbumKey } from '../app/links'
import { currentPolicy, loadSource, previewSourceNames, sourceCatalogRevision, type SourceView } from '../app/runtime'
import type { PublicationSource, PublicAlbum } from '../catalog/publications'
import { favorites, history as visits, type LibraryEntry } from '../records/storage'
import { useDirectory } from './directory'
import { albumRank, categories, emptyAlbumQuery, filterAlbums, type AlbumEntry, type AlbumQuery, type Category } from './query'

export const pageSize = 60
export const shelfKeys = ['relevance', 'watchlist', 'history', 'popular', 'rating', 'published'] as const
export type Shelf = typeof shelfKeys[number]
export type GalleryQuery = AlbumQuery & { scope?: 'watchlist' | 'history' }
export const pathFor = ({ album, source }: AlbumEntry) => albumPath(album.ipfsHash, source.sourceName)

export function activeFilters(query: GalleryQuery, categoryPage = false) {
  return query.sources.length + query.required.length + query.excluded.length + query.any.length +
    Number(!!query.scope) + Number(!categoryPage && query.category !== null) +
    Number(query.minRating > 1) + Number(!!query.minScenes || !!query.maxScenes)
}

export function initialQuery(route: LocationQuery, category?: Category | null, search = false): GalleryQuery {
  const model: GalleryQuery = emptyAlbumQuery()
  const saved = window.history.state?.gallery
  if (saved && typeof saved === 'object') {
    const valid = (n: number) => Number.isSafeInteger(n) && n >= 0
    if (typeof saved.name === 'string') model.name = saved.name.slice(0, 160)
    if (search && (saved.scope === 'watchlist' || saved.scope === 'history')) model.scope = saved.scope
    if (categories.includes(saved.category)) model.category = saved.category
    if (['relevance', 'published', 'rating', 'popular'].includes(saved.sort)) model.sort = saved.sort
    if (valid(saved.minScenes)) model.minScenes = saved.minScenes
    if (valid(saved.maxScenes)) model.maxScenes = saved.maxScenes
    if (Number.isFinite(saved.minRating) && saved.minRating >= 1 && saved.minRating <= 5) model.minRating = saved.minRating
    for (const key of ['sources', 'required', 'any', 'excluded'] as const) {
      if (Array.isArray(saved[key])) {
        model[key] = saved[key].slice(0, 128).filter((value: unknown) => typeof value === 'string' && value.length <= 512)
      }
    }
  } else {
    if (typeof route.q === 'string') model.name = route.q.slice(0, 160)
    const tag = route.tag
    if (typeof tag === 'string' && /^(?:system:\d{1,10}|source:[a-z0-9]{1,256}:[^:]{1,160})$/i.test(tag)) {
      model.required = [tag]
    }
  }
  if (category !== undefined) model.category = category
  return model
}

function albumPaths(records: LibraryEntry[]) {
  return new Set(records.map(record => historyAlbumKey(record.path)).filter(path => path !== undefined))
}
const watchlistPaths = computed(() => albumPaths(favorites.value))
const historyPaths = computed(() => albumPaths(visits.value))

// A shelf is a constraint, even before its first matching manifest arrives.
// Keep the order of the records unless the reader chooses a different sort.
export function shelfAlbums(key: Shelf, matches: AlbumEntry[], query: AlbumQuery) {
  if (key === 'relevance') return query.name.trim() ? matches : []
  if (key === 'watchlist' || key === 'history') {
    const paths = key === 'watchlist' ? watchlistPaths.value : historyPaths.value
    if (!paths.size) return []
    if (query.sort !== 'relevance' || query.name.trim()) return matches.filter(item => paths.has(pathFor(item)))
    const byPath = new Map(matches.map(item => [pathFor(item), item]))
    return [...paths].map(path => byPath.get(path)).filter(item => item !== undefined)
  }

  const now = Date.now() / 1000
  const index = new Map<string, number>()
  for (const { source } of matches) if (!index.has(source.sourceName)) index.set(source.sourceName, index.size)
  const ranked = matches.flatMap(entry => {
    const score = key === 'published' ? entry.album.publishedTimestamp :
      albumRank(entry.album, key, index.get(entry.source.sourceName)!, now)
    return score === undefined ? [] : [{ entry, score }]
  })
  if (query.sort === 'relevance') ranked.sort((a, b) => b.score - a.score)
  return ranked.map(row => row.entry)
}

// Keep one list, in this tab and in memory, to support an offline Back. A fresh
// online visit always resolves the signed source and verifies its manifests.
let recent: { path: string; rows: Map<string, SourceView> } | undefined
watch([sourceCatalogRevision, accountRevision], () => { recent = undefined }, { flush: 'sync' })
watch(currentPolicy, (next, previous) => { if (previous && !next) recent = undefined }, { flush: 'sync' })

export function useGallery(path: string, scoped: string | undefined, initial: GalleryQuery, selected: Ref<Shelf | undefined>) {
  const query = ref(initial)
  const directory = useDirectory<SourceView>({
    select: names => scoped === undefined ? names : names.includes(scoped) ? [scoped] : [],
    load: loadSource,
    partial: view => view.partial,
    offlineRows: recent?.path === path ? recent.rows : undefined,
  })
  const shown = shallowRef<SourceView[]>([])
  const available = computed(() => directory.list.value.flatMap(row => row.data ? [row.data] : []))
  // Check the verified directory directly. Results can be filtered and the
  // visible grid may defer newly arrived pages while the reader is scrolling.
  function currentPublication(source: PublicationSource, album?: PublicAlbum) {
    const row = available.value.find(view => view.source.sourceName === source.sourceName)
    if (!row || row.source.signedPath !== source.signedPath) return false
    if (!album) return true
    const item = row.albums.find(candidate => candidate.ipfsHash === album.ipfsHash)
    return !!item && item.sourceName === source.sourceName && item.identity === album.identity &&
      item.signer === album.signer && item.version === album.version
  }

  const entries = computed(() => {
    const result: AlbumEntry[] = []
    for (const { source, albums } of shown.value) {
      const seen = new Set<string>()
      for (const album of albums) {
        if (seen.has(album.ipfsHash) || source.sourceName !== album.sourceName) continue
        seen.add(album.ipfsHash)
        result.push({ source, album })
      }
    }
    return result
  })
  const matches = computed(() => filterAlbums(entries.value, query.value))
  const results = computed(() => {
    const key = selected.value ?? query.value.scope
    return key ? shelfAlbums(key, matches.value, query.value) : matches.value
  })
  const sources = computed(() => shown.value.map(row => row.source))
  const deferred = computed(() => available.value.length !== shown.value.length ||
    available.value.some((row, n) => row !== shown.value[n]))
  const life = new AbortController()
  let interacted = false
  function interact() { interacted = true }
  function accept() { shown.value = available.value }

  watch([available, () => results.value.length === 0], ([next, empty]) => {
    // Before a user starts browsing, let sources settle into their signed order.
    // Never freeze a revocation or require acceptance of the first matching row.
    if (!interacted || empty ||
        shown.value.some(row => !next.some(item => item.source.sourceName === row.source.sourceName &&
          item.source.signedPath === row.source.signedPath))) accept()
  }, { flush: 'sync' })

  onMounted(() => {
    window.addEventListener('scroll', interact, { passive: true, signal: life.signal })
  })
  onBeforeUnmount(() => {
    life.abort()
    const permitted = previewSourceNames()
    if (entries.value.length && entries.value.length <= 4000 &&
        shown.value.every(row => permitted.includes(row.source.sourceName))) {
      recent = { path, rows: new Map(shown.value.map(row => [row.source.sourceName, row])) }
    }
  })
  return { ...directory, shown, sources, currentPublication, query, entries, results, deferred, accept, interact }
}
