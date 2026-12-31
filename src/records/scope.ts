import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { personalScope, personalViewMarker, personalViewMatches } from '../account/personalScope'
import { saveView, viewRevision, viewState } from '../app/navigation'
import { sourceHintOf } from '../app/links'
import { canReadScenes, currentPolicy, isProductionReading, previewSourceNames } from '../app/runtime'
import { fixedSources } from '../catalog/subscriptions'
import { lastReadFor, lastReadForAlbum } from './storage'
import type { PublicAlbum } from '../catalog/publications'

export const owner = computed(() => personalScope.value?.kind === 'account' ? personalScope.value.key : '')
// A saved location is no proof of current access. Keep the list unavailable
// during verification so a failed check never looks like an empty library.
export const waiting = computed(() => isProductionReading() && !currentPolicy.value && !previewSourceNames().length)

export function inScope(path: string) {
  if (!isProductionReading() && !fixedSources.value) return true
  const name = sourceHintOf(path)
  return !!name && (!fixedSources.value || fixedSources.value.includes(name)) && previewSourceNames().includes(name)
}

export function resumeFor(names: readonly string[], album?: PublicAlbum) {
  if (!canReadScenes() || !owner.value || waiting.value) return
  const allowed = (path: string) => {
    const name = sourceHintOf(path)
    return !!name && names.includes(name) && inScope(path)
  }
  if (!album) return lastReadFor(owner.value, allowed)
  const entry = lastReadForAlbum(owner.value, album)
  if (entry && allowed(entry.path)) return entry
}

// Compare the existing browser visit and revision, without storing identity or hints.
export function privateVisitKey() {
  return JSON.stringify([viewRevision.value, history.state?.current, history.state?.position])
}

// These filters belong to a single browser history entry. Preserve them on
// Back without putting private queries or saved paths in shareable URLs.
export function useRecordView() {
  const saved = viewState().records
  const admitted = personalViewMatches(saved?.viewOwner)
  const query = ref<string>(admitted && typeof saved?.query === 'string' ? saved.query : '')
  const scenes = ref(admitted && saved?.scenes === true)
  const list = ref(saved?.list === true)
  const expanded = ref<string[]>(admitted && Array.isArray(saved?.expanded) ? saved.expanded.filter((x: unknown) => typeof x === 'string') : [])
  let pendingVisit = personalScope.value ? undefined : privateVisitKey()
  let pendingMode: { visit: string; previous: typeof personalScope.value; changed: boolean } | undefined =
    pendingVisit === undefined ? undefined : { visit: pendingVisit, previous: undefined, changed: false }
  let hydrating = false
  function restore() {
    const saved = viewState().records
    const admitted = personalViewMatches(saved?.viewOwner)
    hydrating = true
    query.value = admitted && typeof saved?.query === 'string' ? saved.query : ''
    scenes.value = admitted && saved?.scenes === true
    expanded.value = admitted && Array.isArray(saved?.expanded) ? saved.expanded.filter((x: unknown) => typeof x === 'string') : []
    hydrating = false
  }
  const online = ref(navigator.onLine)
  const connect = () => { online.value = navigator.onLine }
  onMounted(() => {
    window.addEventListener('online', connect)
    window.addEventListener('offline', connect)
  })
  onBeforeUnmount(() => {
    window.removeEventListener('online', connect)
    window.removeEventListener('offline', connect)
  })
  watch([query, scenes, list, expanded], ([query, scenes, list, expanded], [, wasScenes]) => {
    if (hydrating) return
    const viewOwner = personalViewMarker()
    if (!viewOwner) {
      pendingVisit = undefined
      if (pendingMode && scenes !== wasScenes) pendingMode = { ...pendingMode, visit: privateVisitKey(), changed: true }
    }
    const records = viewOwner ? { viewOwner, query, scenes, list, expanded: [...expanded] } : { list }
    saveView({ records })
  }, { flush: 'sync' })
  watch(personalScope, (next, previous) => {
    if (!next) {
      pendingVisit = privateVisitKey()
      pendingMode = { visit: pendingVisit, previous, changed: false }
      restore()
      return
    }
    if (previous || pendingVisit === privateVisitKey()) restore()
    else if (pendingMode?.changed) {
      if (pendingMode.visit === privateVisitKey() &&
          (!pendingMode.previous || (pendingMode.previous.kind === next.kind && pendingMode.previous.key === next.key))) {
        // Keep only the mode selected while waiting, not any previous private filters.
        saveView({ records: { viewOwner: personalViewMarker(), scenes: scenes.value, list: list.value } })
      } else restore()
    }
    pendingMode = undefined
    pendingVisit = undefined
  }, { flush: 'sync' })
  const needle = computed(() => query.value.trim().toLocaleLowerCase())
  return { query, needle, scenes, expanded, list, online }
}
