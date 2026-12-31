import { personalScope, personalViewMatches } from '../account/personalScope'
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch, type Ref } from 'vue'
import type { LocationQuery } from 'vue-router'
import { viewState } from '../app/navigation'
import { albumPath, historyAlbumKey } from '../app/links'
import { loadSource, pendingPolicy, previewSourceNames, type SourceView } from '../app/runtime'
import { saveDirectory, takeDirectory } from '../catalog/snapshots'
import type { PublicationSource, PublicAlbum } from '../catalog/publications'
import { galleryWatchlist } from '../records/edition'
import { favoriteSource, favoritesUnavailable, history as visits, type FavoriteEntry } from '../records/storage'
import { categoryState, criteriaAvailable, galleryScope, useCategoryFilters } from './categoryFilters'
import { useDirectory } from './directory'
import { validTag } from './tags'
import { rankedShelf, categories, emptyAlbumQuery, filterAlbums, filterAlbumsAsync, type AlbumEntry, type AlbumQuery, type Category, type CategoryKey } from './query'

// Page the results to limit how many cards a phone renders at once.
export const pageSize = 60
export const shelfKeys = ['relevance', 'watchlist', 'history', 'popular', 'rating', 'published'] as const
export type Shelf = typeof shelfKeys[number]
export type GalleryQuery = AlbumQuery & { scope?: 'watchlist' | 'history'; preset?: string; invalidCriteria?: boolean }
// Even a random pick opens only the album. Discovery cannot authorize
// spending coins on a scene the reader did not choose.
export const pathFor = ({ album, source }: AlbumEntry) => albumPath(album.ipfsHash, source.sourceName)

export function activeFilters(query: GalleryQuery, categoryPage = false) {
  return query.sources.length + query.required.length + query.excluded.length + query.any.length +
    Number(!!query.scope) + Number(!categoryPage && query.category !== null) +
    Number(query.minRating > 1) + Number(!!query.minScenes || !!query.maxScenes)
}

// A newly entered public name can belong to the browser visit before any account is known.
// Do not read the old unmarked gallery's name, or any private criteria, from this hint.
export function publicGalleryName(route: LocationQuery, path?: string): string | undefined {
  const state = viewState()
  const saved = state.gallery
  const tag = Object.hasOwn(route, 'tag') ? route.tag : undefined
  if (!path || (route.section !== undefined && route.section !== 'relevance') || state.galleryScope !== galleryScope.value || saved?.viewOwner || saved?.publicPath !== path ||
      (tag !== undefined && typeof tag !== 'string') || saved.linkedTag !== tag) return
  return typeof saved.publicName === 'string' ? saved.publicName.slice(0, 160) : undefined
}

export function initialQuery(route: LocationQuery, category?: Category | null, search = false, key?: CategoryKey, scoped?: string, restorePrivate = true, path?: string): GalleryQuery {
  const model: GalleryQuery = emptyAlbumQuery()
  const privateHints = restorePrivate && !!personalScope.value
  const state = privateHints ? viewState() : undefined
  // A reload may keep the same history entry while a deployment changes sources.
  const parked = typeof state?.galleryScope === 'string' && state.galleryScope === galleryScope.value
  const entry = (state?.galleryScope ?? '') === galleryScope.value && personalViewMatches(state?.gallery?.viewOwner)
    ? state?.gallery : undefined
  // A shared tag takes precedence over an unrelated history entry. Only
  // filters saved on this particular link may further narrow it on Back.
  const linked = Object.hasOwn(route, 'tag')
  const tag = route.tag
  const saved = !privateHints ? undefined : linked
    ? (typeof tag === 'string' && entry?.linkedTag === tag ? entry : undefined)
    : entry ?? (!parked && key && !route.q ? categoryState(key) : undefined)
  if (saved && typeof saved === 'object') {
    const valid = (n: number) => Number.isSafeInteger(n) && n >= 0
    if (typeof saved.name === 'string') model.name = saved.name.slice(0, 8192)
    if (saved.invalidCriteria) model.invalidCriteria = true
    if (key && typeof saved.preset === 'string' && saved.preset) model.preset = saved.preset
    if (search && (saved.scope === 'watchlist' || saved.scope === 'history')) model.scope = saved.scope
    if (categories.includes(saved.category)) model.category = saved.category
    if (['relevance', 'published', 'rating', 'popular'].includes(saved.sort)) model.sort = saved.sort
    if (valid(saved.minScenes)) model.minScenes = saved.minScenes
    if (valid(saved.maxScenes)) model.maxScenes = saved.maxScenes
    if (Number.isFinite(saved.minRating) && saved.minRating >= 1 && saved.minRating <= 5) model.minRating = saved.minRating
    for (const key of ['sources', 'required', 'any', 'excluded'] as const) {
      // A published filter may legitimately exclude more than 128 tags.
      // Either restore every term or keep the search closed until reset.
      const values = saved[key]
      if (values === undefined) continue
      if (Array.isArray(values) && values.length <= 8192 &&
          values.every(value => typeof value === 'string' && value.length > 0 && value.length <= 512 &&
            (key === 'sources' || value === 'system:100' || validTag(value)))) {
        model[key] = [...values]
      } else model.invalidCriteria = true
    }
  }
  const publicName = restorePrivate ? publicGalleryName(route, path) : undefined
  if (publicName !== undefined) model.name = publicName
  if (typeof route.q === 'string') model.name = route.q.slice(0, 160)
  if (linked) {
    if (typeof tag !== 'string' || !validTag(tag, scoped) || (tag.startsWith('source:') && !scoped)) {
      model.invalidCriteria = true
    } else if (!model.required.includes(tag)) model.required.push(tag)
  }
  if (category !== undefined) model.category = category
  return model
}

const historyPaths = computed(() => new Set(visits.value.map(row => historyAlbumKey(row.path)).filter(path => path !== undefined)))

// A shelf is a constraint, even before its first matching manifest arrives.
// Keep the order of the records unless the reader chooses a different sort.
function shelfAlbums(key: Shelf, matches: AlbumEntry[], query: AlbumQuery, preview: boolean, saved?: Set<string>) {
  if (key === 'relevance') return query.name.trim() ? matches : []
  if (key === 'watchlist' || key === 'history') {
    const paths = key === 'watchlist' ? saved : historyPaths.value
    if (!paths?.size) return []
    if (query.sort !== 'relevance' || query.name.trim()) return matches.filter(item => paths.has(pathFor(item)))
    const byPath = new Map(matches.map(item => [pathFor(item), item]))
    return [...paths].map(path => byPath.get(path)).filter(item => item !== undefined)
  }

  return rankedShelf(matches, key, query.sort === 'relevance', preview)
}

// Extra pages can wait for an explicit refresh, but a conflicting entry at
// the same immutable path must stop counting as a saved match straight away.
// Keep the visible albums and carry that evidence into offline Back.
function retainVisible(before: SourceView, latest: SourceView): SourceView {
  const conflicts = latest.conflictingIdentities
  if (before !== latest && conflicts?.size) {
    for (const id of conflicts) {
      if (!before.conflictingIdentities?.has(id)) {
        return { ...before, conflictingIdentities: new Set([...(before.conflictingIdentities ?? []), ...conflicts]) }
      }
    }
  }
  return before
}

export function useGallery(path: string, scoped: string | undefined, initial: GalleryQuery, selected: Ref<Shelf | undefined>,
    category?: CategoryKey) {
  const query = ref(initial)
  const directory = useDirectory<SourceView>({
    // Include permitted recommendations in global search and categories so readers can discover albums before subscribing.
    select: names => scoped === undefined ? names : names.includes(scoped) ? [scoped] : [],
    load: loadSource,
    partial: view => view.partial,
    offlineRows: takeDirectory(path),
  })
  const shown = shallowRef<SourceView[]>([])
  const available = computed(() => directory.list.value.flatMap(row => row.data ? [row.data] : []))
  // A late manifest may invalidate an identity while an earlier search is
  // still on screen. Keep those cards readable, but retire their actions.
  const conflicts = computed(() => new Map(shown.value.map(row => [row.source, row.conflictingIdentities])))
  function canAct({ source, album }: AlbumEntry) {
    return !conflicts.value.get(source)?.has(album.identity)
  }
  // Check the verified directory directly. Results can be filtered and the
  // visible grid may defer newly arrived pages while the reader is scrolling.
  function currentPublication(source: PublicationSource, album?: PublicAlbum) {
    const row = available.value.find(view => view.source.sourceName === source.sourceName)
    if (!row || row.source.signedPath !== source.signedPath) return false
    if (!album) return true
    if (row.conflictingIdentities?.has(album.identity) || !canAct({ source, album })) return false
    const item = row.albums.find(candidate => candidate.ipfsHash === album.ipfsHash)
    return !!item && item.sourceName === source.sourceName && item.identity === album.identity &&
      item.signer === album.signer && item.version === album.version
  }

  function invalidate(before: FavoriteEntry, signedPath: string) {
    const name = favoriteSource(before)
    if (!name) return
    const row = available.value.find(view => view.source.sourceName === name)
    if (row?.source.signedPath !== signedPath) return
    directory.withdraw(name, row)
  }

  const entries = computed(() => {
    const result: AlbumEntry[] = []
    for (const { source, albums } of shown.value) {
      // Keep distinct source links so readers can check where a matching album came from.
      const seen = new Set<string>()
      for (const album of albums) {
        if (seen.has(album.ipfsHash) || source.sourceName !== album.sourceName) continue
        seen.add(album.ipfsHash)
        result.push({ source, album })
      }
    }
    return result
  })
  const presets = useCategoryFilters(category, shown, query)
  const missingCriteria = computed(() => !!query.value.invalidCriteria || !criteriaAvailable(query.value, shown.value))
  const filter = computed(() => missingCriteria.value ? null : presets.active.value)
  // Publish the query and its rows together. A pending keystroke should never
  // sort the previous results into a new shelf or change the meaning of a scope.
  const settled = shallowRef({ matches: [] as AlbumEntry[], criteria: initial, views: shown.value })
  const applied = computed(() => settled.value.criteria)
  const filtering = ref(false)
  const searchFailed = ref(false)
  const attempt = ref(0)
  function retrySearch() { attempt.value++ }

  watch([entries, query, filter, attempt], ([rows, criteria, preset], _, cleanup) => {
    const views = shown.value
    const publish = (matches: AlbumEntry[]) => { settled.value = { matches, criteria, views } }
    if (preset === null || rows.length <= 512) {
      publish(preset === null ? [] : filterAlbums(rows, criteria, preset))
      filtering.value = false
      searchFailed.value = false
      return
    }

    const task = new AbortController()
    cleanup(() => task.abort())
    filtering.value = true
    searchFailed.value = false
    // Retire revoked matches immediately without unmounting a focused card
    // from an unchanged directory while its next search is running.
    const visible = new Map(views.map(view => [view.source, view.albums]))
    const previous = settled.value
    const retired = new Set(previous.views.filter(view => visible.get(view.source) !== view.albums).map(view => view.source))
    const before = previous.criteria
    const changed = (['category', 'minRating', 'minScenes', 'maxScenes', 'scope', 'preset'] as const)
      .some(key => before[key] !== criteria[key]) ||
      (['sources', 'required', 'any', 'excluded'] as const).some(key =>
        before[key].length !== criteria[key].length || before[key].some((value, i) => value !== criteria[key][i]))
    if (changed) publish([])
    else if (retired.size) {
      settled.value = { views, criteria: previous.criteria, matches: previous.matches.filter(row => !retired.has(row.source)) }
    }
    void filterAlbumsAsync(rows, criteria, task.signal, preset).then(result => {
      if (!task.signal.aborted) publish(result)
    }).catch(() => {
      if (!task.signal.aborted) {
        publish([])
        searchFailed.value = true
      }
    }).finally(() => { if (!task.signal.aborted) filtering.value = false })
  }, { immediate: true, flush: 'sync' })
  // Retained and provisional rows can still be read, but cannot prove a
  // current publisher definition or a unique replacement edition.
  const verified = computed(() => {
    if (pendingPolicy.value || directory.failed.value || directory.offline.value) return []
    const visible = new Set(shown.value)
    const allowed = new Set(previewSourceNames())
    return directory.list.value.flatMap(({ data, failed, loading, name }) =>
      data?.source.signedPath && data.source.sourceName === name && !data.partial && visible.has(data) &&
        !failed && !loading && allowed.has(name) ? [data] : [])
  })
  // Resolve before applying the search. A duplicate could be hidden by a filter.
  const watchlist = computed(() => favoritesUnavailable.value
    ? { paths: new Set<string>(), updates: new Set<string>() } : galleryWatchlist(shown.value, verified.value))
  const updates = computed(() => watchlist.value.updates)
  function shelf(key: Shelf, preview = false) {
    const { criteria, matches } = settled.value
    return shelfAlbums(key, matches, criteria, preview, key === 'watchlist' ? watchlist.value.paths : undefined)
  }
  const results = computed(() => {
    const key = selected.value ?? applied.value.scope
    return key ? shelf(key) : settled.value.matches
  })
  const sources = computed(() => shown.value.map(row => row.source))
  const differs = (rows: SourceView[]) => rows.length !== shown.value.length || rows.some((row, n) => row !== shown.value[n])
  const deferred = computed(() => differs(available.value))
  const life = new AbortController()
  let interacted = false
  const replacing = new Set<string>()
  function interact() { interacted = true }
  function accept() {
    for (const row of available.value) replacing.delete(row.source.sourceName)
    shown.value = available.value
  }

  const empty = computed(() => !filtering.value && !searchFailed.value && results.value.length === 0)
  watch([directory.list, empty], ([rows, noMatches]) => {
    if (!interacted || noMatches) return accept()
    // A signed path can retire a visible publisher before its new view
    // arrives. Replace only that publisher, never unrelated late arrivals.
    const displayed = new Map(shown.value.map(view => [view.source.sourceName, view]))
    const next: SourceView[] = []
    for (const { name, data, loading } of rows) {
      const before = displayed.get(name)
      if (!data) {
        if (!loading) replacing.delete(name)
        else if (before) replacing.add(name)
      } else if (replacing.delete(name) || before && before.source.signedPath !== data.source.signedPath) {
        next.push(data)
      } else if (before) next.push(retainVisible(before, data))
    }
    if (differs(next)) shown.value = next
  }, { flush: 'sync' })
  watch(directory.loading, loading => { if (!loading) replacing.clear() })

  onMounted(() => {
    window.addEventListener('scroll', interact, { passive: true, signal: life.signal })
  })
  onBeforeUnmount(() => {
    life.abort()
    const permitted = previewSourceNames()
    const allowed = shown.value.every(row => permitted.includes(row.source.sourceName))
    saveDirectory(path, allowed ? shown.value : [], verified.value)
  })
  return { ...directory, shown, sources, verified, canAct, currentPublication, invalidate, query, entries, results, deferred, accept, interact,
    ...presets, missingCriteria, applied, shelf, updates, filtering, searchFailed, retrySearch }
}
