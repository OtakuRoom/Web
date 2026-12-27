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
  const views = computed(() => cards.value.flatMap(card => card.view ? [card.view] : []))
  const failures = computed(() => cards.value.filter(card => card.failed).length)

  async function load(names: readonly string[], albums: boolean, signal: AbortSignal, retry = false) {
    const keep = new Map(retry ? cards.value.filter(card => card.source).map(card => [card.address,card]) : [])
    const entries: SourceCard[] = names.map(address => keep.get(address) ?? {address,loading:true})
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
          const view = albums ? await retryRead(() => loadSource(address, signal), signal) : undefined
          const source = view?.source ?? await retryRead(() => loadSourceSummary(address, signal), signal)
          entries[index] = {address, loading:false, source, view}
        } catch {
          entries[index] = {address, loading:false, failed:true}
        }
        if (!signal.aborted) cards.value = entries.slice()
      }
    }
    await Promise.all(Array.from({length: Math.min(4,entries.length)}, worker))
  }

  return { cards, views, failures, load }
}
