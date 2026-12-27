import { computed, shallowRef } from 'vue'
import { loadSource, loadSourceSummary, type PublicationSource, type SourceView } from './browse-content'
import { retryRead } from './network/read-retry'

type SourceCard = {
  address: string
  loading: boolean
  failed?: boolean
  source?: PublicationSource
  view?: SourceView
}

export function useCatalog() {
  const cards = shallowRef<SourceCard[]>([])
  const accepted = shallowRef<ReadonlyMap<string, SourceView>>()
  const views = computed(() => cards.value.flatMap(card => card.view ? [card.view] : []))
  const visibleViews = computed<SourceView[]>(previous => {
    const snapshot = accepted.value
    const visible = snapshot ? views.value.flatMap(view => {
      const held = snapshot.get(view.source.sourceName)
      if (!held) return []
      // Filling an earlier gap can reorder every visible card. Keep the
      // selected list only while its signed publication is still current.
      return held.source.signedPath === view.source.signedPath && held.albums.length < view.albums.length ? held : view
    }) : views.value
    // Preserve the same array identity when only an unseen source loads.
    return previous && visible.length === previous.length && visible.every((view,i) => view === previous[i]) ? previous : visible
  })
  const pending = computed(() => {
    if (views.value.length !== visibleViews.value.length) return 'sources'
    if (views.value.some((view,i) => view !== visibleViews.value[i])) return 'albums'
  })
  function acceptResults() { accepted.value = new Map(views.value.map(view => [view.source.sourceName,view])) }
  function protectResults() { if (!accepted.value && views.value.length) acceptResults() }
  const failures = computed(() => cards.value.filter(card => card.failed).length)

  function clear() {
    cards.value = []
    accepted.value = undefined
  }

  function restore(views: readonly SourceView[]) {
    cards.value = views.map(view => ({
      address: view.source.sourceName, source: view.source, view, failed: view.partial, loading: false,
    }))
  }

  // Reconnect keeps the layout while checking every source. A manual retry
  // only fills gaps in a verified publication.
  async function load(names: readonly string[], albums: boolean, signal: AbortSignal, mode: 'initial' | 'retry' | 'refresh') {
    if (mode === 'initial') accepted.value = undefined
    const keep = new Map(mode !== 'initial' ? cards.value.filter(card => card.source).map(card => [card.address,card]) : [])
    const entries: SourceCard[] = [...new Set(names)].map(address => {
      const saved = keep.get(address)
      return saved && mode === 'retry' && !saved.view?.partial ? saved : {...saved,address,loading:true}
    })
    cards.value = entries

    // A slow source should occupy just one slot. Publish each result in its
    // original position so network timings cannot reorder the library.
    let next = 0
    async function worker() {
      while (next < entries.length && !signal.aborted) {
        const index = next++
        const { address, loading } = entries[index]
        if (!loading) continue
        try {
          if (albums) {
            const view = await loadSource(address, signal, mode === 'retry' ? entries[index].view : undefined)
            entries[index] = {address, loading:false, source:view.source, view, failed:view.partial}
          } else {
            const source = await retryRead(() => loadSourceSummary(address, signal), signal)
            entries[index] = {address, loading:false, source}
          }
        } catch {
          entries[index] = {address, loading:false, failed:true}
        }
        if (!signal.aborted) cards.value = entries.slice()
      }
    }
    await Promise.all(Array.from({length: Math.min(4,entries.length)}, worker))
  }

  return { cards, views, visibleViews, pending, protectResults, acceptResults, failures, load, clear, restore }
}
