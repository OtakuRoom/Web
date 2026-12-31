import { computed, shallowRef, watch, type Ref } from 'vue'
import { accountRevision } from '../account/browser'
import { personalScope } from '../account/personalScope'
import { viewRevision } from '../app/navigation'
import { currentPolicy, isProductionReading, previewSourceNames, type SourceView } from '../app/runtime'
import type { PublicationSource } from '../catalog/publications'
import { customSources, fixedSources, refreshSubscriptions } from '../catalog/subscriptions'
import type { GalleryQuery } from './gallery'
import { parseSourceFilter, presetValidator, readPresets, watchPresets, type PresetBook, type PresetRead, type SavedPreset } from './presets'
import type { AlbumQuery, CategoryKey } from './query'

// Per-tab category controls stay out of shared links. Back uses the individual
// history entry before falling back to this category's most recent controls.
const remembered = new Map<CategoryKey, GalleryQuery>()
export const galleryScope = computed(() => fixedSources.value ? [...fixedSources.value].sort().join(',') : '')
// Keep the reader's criteria across subscription changes. Recheck
// those against the current directory before displaying any matches.
watch([accountRevision, personalScope, fixedSources, viewRevision], () => remembered.clear(), { flush: 'sync' })

export function rememberCategory(key: CategoryKey, query: GalleryQuery) {
  if (personalScope.value) remembered.set(key, query)
}

export function categoryState(key: CategoryKey) {
  return remembered.get(key)
}

export function criteriaAvailable(query: AlbumQuery, views: readonly SourceView[]) {
  const { sources, required, any, excluded } = query
  const available = (name: string) => views.find(row => row.source.sourceName === name)
  if (sources.some(name => !available(name))) return false
  // If a saved exclusion loses its namespace, an empty source index cannot
  // establish that the rest of the catalog really matches this condition.
  for (const id of [...required, ...any, ...excluded]) {
    if (!id.startsWith('source:')) continue
    const split = id.indexOf(':', 7)
    const row = available(id.slice(7, split))
    const key = id.slice(split + 1)
    if (!row || (!Object.hasOwn(row.source.tags, key) && !row.albums.some(album => album.customTagKeys.includes(key)))) return false
  }
  return true
}

export interface PresetChoice { item: SavedPreset; source?: PublicationSource }

// A publisher identity must name exactly one definition, both on its own
// detail page and when copying from a subscription into a category.
export function sourceFilters(view: SourceView, views: SourceView[] = [view]) {
  const { source } = view
  const definitions = source.filters ?? []
  const unique = new Set<string>()
  const repeated = new Set<string>()
  for (const { identity } of definitions) {
    if (unique.has(identity)) repeated.add(identity)
    unique.add(identity)
  }
  return definitions.flatMap(filter => {
    if (repeated.has(filter.identity)) return []
    const query = parseSourceFilter(filter.code, source)
    return query && criteriaAvailable(query, views) ? [{ ...filter, query }] : []
  })
}

// Discovering a recommendation does not subscribe the reader. Only defaults
// and subscriptions can supply category filters on a general site.
export function subscribedPublishers(latest = false) {
  if (fixedSources.value) return new Set(fixedSources.value)
  if (!isProductionReading()) return new Set(previewSourceNames())
  if (!currentPolicy.value) return new Set<string>()
  return new Set([...previewSourceNames('official'), ...(latest ? refreshSubscriptions() : customSources.value)])
}

export function publishedFilters(views: SourceView[], key: CategoryKey, book: PresetBook) {
  const subscriptions = subscribedPublishers()
  const fits = presetValidator(key, fixedSources.value)
  const copied = new Set(book.items.flatMap(({ publisher }) => publisher ? [publisher.source + ':' + publisher.identity] : []))
  const choices: (PresetChoice & { key: string })[] = []
  for (const view of views) {
    const { source } = view
    const name = source.sourceName
    if (!subscriptions.has(name)) continue
    for (const { identity, name: title, query } of sourceFilters(view, views)) {
      if (copied.has(name + ':' + identity)) continue
      const item = { id: crypto.randomUUID(), title, query, publisher: { source: name, identity } }
      if (fits(item)) {
        // Keep the same control while other publishers load. A copy gets a
        // separate local UUID, independent of the publisher's signed identity.
        choices.push({ source, item, key: name + ':' + source.signedPath + ':' + identity })
      }
    }
  }
  return choices
}

export function useCategoryFilters(key: CategoryKey | undefined, views: Ref<SourceView[]>, query: Ref<GalleryQuery>) {
  const book = shallowRef<PresetRead>({ items: [], enabled: {} })
  watch(personalScope, (_, previous) => {
    if (previous && query.value.preset) query.value = { ...query.value, preset: undefined }
  }, { flush: 'sync' })
  function read() { book.value = readPresets(fixedSources.value) }
  if (key) watch(fixedSources, (fixed, _, cleanup) => {
    read()
    cleanup(watchPresets(fixed, value => { book.value = value }))
  }, { immediate: true, flush: 'sync' })
  const enabled = computed(() => {
    const all = book.value
    if (!key || typeof all === 'string') return []
    const byId = new Map(all.items.map(item => [item.id, item]))
    return (all.enabled[key] ?? []).flatMap(id => byId.get(id) ?? [])
  })
  // Undefined is "All". Null means the selected definition disappeared or
  // cannot be checked, so no result may be shown until the reader decides.
  const active = computed(() => {
    const id = query.value.preset
    if (!key || !id) return
    const item = enabled.value.find(item => item.id === id)
    return item && criteriaAvailable(item.query, views.value) ? item.query : null
  })
  function update(value: PresetBook) { book.value = value }
  return { book, enabled, active, read, update }
}
