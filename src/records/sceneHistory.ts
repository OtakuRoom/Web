import { computed, shallowRef, watch } from 'vue'
import type { Router } from 'vue-router'
import { accountRevision } from '../account/browser'
import { parseShare } from '../app/links'
import { failedPage, viewRevision } from '../app/navigation'
import { previewSourceNames, sourceCatalogRevision } from '../app/runtime'
import { fixedSources } from '../catalog/subscriptions'
import { beginBrowseRecord } from '../reader/browseIntent'
import type { Viewports } from '../reader/position'
import { inScope, resumeFor } from './scope'
import { history, historyUnavailable, type LibraryEntry } from './storage'

interface VisitList {
  entries: readonly LibraryEntry[]
  positions: Viewports
}
export interface SceneHistory extends VisitList { index: number }

// Only one filtered visit list lives in this document. The browser history
// entry contains an opaque key. A copied URL always opens in album order.
const active = shallowRef<VisitList & { key: string }>()

function expire() {
  active.value = undefined
}
watch([accountRevision, sourceCatalogRevision, fixedSources], expire, { flush: 'sync' })

// A second tab may remove visits or clear the saved position. New visits
// must not reorder this list or be included without a fresh selection.
watch([history, historyUnavailable, () => active.value && resumeFor(previewSourceNames())?.path], () => {
  const list = active.value
  if (!list?.entries.length) return
  if (historyUnavailable.value) return expire()
  const retained = new Set(history.value.map(entry => parseShare(entry.path)))
  const last = resumeFor(previewSourceNames())
  if (last) retained.add(last.path)
  const entries = list.entries.filter(entry => retained.has(entry.path) && inScope(entry.path))
  if (entries.length !== list.entries.length) active.value = { ...list, entries }
})

export function openVisit(event: MouseEvent, router: Router, target: string, entries: readonly LibraryEntry[]) {
  if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return
  const cancel = beginBrowseRecord(router, target, event)
  event.preventDefault()
  const key = crypto.getRandomValues(new Uint32Array(4)).join('-')
  // A review must neither overwrite nor evict the normal resume viewport.
  active.value = { key, entries, positions: new Map() }
  const { path, query } = router.resolve(target)
  void router.push({ path, query, state: { sceneHistory: key, sceneHistoryScope: viewRevision.value, viewRevision: viewRevision.value } }).then(failure => { if (failure) cancel?.() }).catch(() => {
    cancel?.()
    // router.onError handles every rejected push. Its new tab cannot carry
    // an uncommitted review key, so retry this visit from history.
    if (active.value && active.value.key !== key) return
    active.value = undefined
    if (failedPage.value === location.origin + target) failedPage.value = location.origin + '/history'
  })
}

export function useSceneHistory(path: () => string) {
  return computed<SceneHistory | undefined>(() => {
    const target = path()
    const key = window.history.state?.sceneHistory
    if (!key) return
    // A reload or a newer selection may have dropped the in-memory list.
    // Never turn an expired review into an ordinary progress-writing read.
    const list = active.value
    if (!list || key !== list.key) return { entries: [], index: -1, positions: new Map() }
    const index = list.entries.findIndex(entry => entry.path === target)
    return { entries: list.entries, index, positions: list.positions }
  })
}
