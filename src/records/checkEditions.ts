import { computed, onScopeDispose, ref, shallowRef, watch, watchSyncEffect, type Ref } from 'vue'
import { accountRevision } from '../account/browser'
import { personalScope } from '../account/personalScope'
import { loadSource, loadSourceNames, pendingPolicy, previewSourceNames, sourceCatalogRevision, type SourceView } from '../app/runtime'
import { currentPath, forgetPublication, readPublication, rememberArtwork } from '../catalog/snapshots'
import { abortScope, waitFor } from '../network/abort-scope'
import { isTransientRead } from '../network/read-retry'
import { groupEditions, previousEdition, sourceEditions, type EditionOffer } from './edition'
import { inScope, waiting } from './scope'
import { favoriteSource, favorites, favoritesUnavailable, sameFavorite, type FavoriteEntry } from './storage'

export function useEditionCheck(online: Ref<boolean>) {
  const entries = computed(() => favorites.value.filter(row => inScope(row.path)))
  const groups = computed(() => groupEditions(entries.value).groups)
  const checked = ref(false)
  const checking = ref(false)
  const done = ref(0)
  const total = ref(0)
  const updates = shallowRef(new Map<string, EditionOffer>())
  const incomplete = shallowRef(new Set<string>())
  const partial = new Map<string, SourceView>()
  let controller: AbortController | undefined

  function cancelCheck() {
    controller?.abort()
    controller = undefined
    checking.value = false
  }

  function stop() {
    cancelCheck()
    checked.value = false
    updates.value = new Map()
    incomplete.value = new Set()
    partial.clear()
  }

  // A write first reloads the list under the storage lock. Equivalent rows
  // keep their offers, but a changed list is no longer fully checked.
  watch(favorites, (rows, previous) => {
    if (checking.value) {
      cancelCheck()
      partial.clear()
    }
    if (!checked.value && !updates.value.size && !incomplete.value.size) return
    if (rows.length === previous.length && rows.every((row, i) => sameFavorite(row, previous[i]))) return

    const prior = new Map(previous.map(row => [row.path, row]))
    const retained = new Map<string, EditionOffer>()
    for (const [path, offer] of updates.value) {
      const before = prior.get(path)
      const saved = previousEdition(offer.after)
      if (before && saved && sameFavorite(saved, before) && inScope(path)) retained.set(path, offer)
    }
    checked.value = false
    updates.value = retained
    incomplete.value = new Set([...incomplete.value].filter(name => groups.value.has(name)))
    partial.clear()
  }, { flush: 'sync' })

  // A rejected confirmation can reveal a different signed publication even
  // when the Operation still permits exactly the same source names.
  function invalidate(before: FavoriteEntry, signedPath: string) {
    const name = favoriteSource(before)
    const rows = name && groups.value.get(name)
    if (!name || !rows) return
    const next = new Map(updates.value)
    for (const row of rows.keys()) {
      if (next.get(row.path)?.signedPath === signedPath) next.delete(row.path)
    }
    if (next.size === updates.value.size) return
    // A retry holds its own copy of the previous offers.
    cancelCheck()
    updates.value = next
    incomplete.value = new Set(incomplete.value).add(name)
    partial.delete(name)
  }

  // Resolution can retire an offer before the replacement manifests finish.
  // A cancelled or timed-out verification may never return that new view.
  watchSyncEffect(() => {
    for (const [name, rows] of groups.value) {
      for (const row of rows.keys()) {
        const offer = updates.value.get(row.path)
        if (offer && !currentPath(name, offer.signedPath)) {
          invalidate(row, offer.signedPath)
          break
        }
      }
    }
  })

  // Observe values only. Mixing shallow refs into this tuple would cancel
  // our own policy refresh when the signed list is republished unchanged.
  watch([favoritesUnavailable, () => personalScope.value, () => accountRevision.value, () => sourceCatalogRevision.value, waiting,
    () => pendingPolicy.value, online, () => previewSourceNames().join(',')], stop, { flush: 'sync' })
  globalThis.window?.addEventListener('pagehide', stop)
  onScopeDispose(() => {
    globalThis.window?.removeEventListener('pagehide', stop)
    stop()
  })

  async function check(retry = false) {
    if (!personalScope.value || checking.value || waiting.value || pendingPolicy.value || !online.value || favoritesUnavailable.value) return
    if (retry && !incomplete.value.size) return
    const wholeList = !retry || checked.value
    if (!retry) stop()
    const batch = groups.value
    const names = retry ? [...incomplete.value] : [...batch.keys()]
    const missing = new Set(names)
    // Withdraw every requested offer before starting the batch. A concurrent
    // favorites change can cancel the batch before its results are published.
    const retained = new Map(updates.value)
    for (const name of names) for (const row of batch.get(name)?.keys() ?? []) retained.delete(row.path)
    updates.value = retained
    const next = new Map(retained)
    const request = new AbortController()
    controller = request
    checking.value = true
    done.value = 0
    total.value = names.length
    const { signal, dispose } = abortScope(120_000, request.signal)
    try {
      const permitted = new Set(await waitFor(loadSourceNames(signal, true), signal))
      let cursor = 0
      // Read each source at most once, with two parallel catalog reads.
      async function worker() {
        while (!signal.aborted && cursor < names.length) {
          const name = names[cursor++]
          try {
            if (!permitted.has(name)) {
              forgetPublication(name)
              continue
            }
            const view = await readPublication(name, () => loadSource(name, signal, partial.get(name)), signal)
            signal.throwIfAborted()
            partial.delete(name)
            if (view.partial) {
              if (partial.size < 2) partial.set(name, view)
              continue
            }
            const rows = batch.get(name)
            if (!rows) continue
            const { confirmed } = sourceEditions(rows, view)
            for (const [row, { album, after }] of confirmed) {
              rememberArtwork(album, undefined, view.source.signedPath)
              if (after) next.set(row.path, { after, signedPath: view.source.signedPath })
            }
            if (confirmed.size === rows.size) missing.delete(name)
          } catch (error) {
            if (!signal.aborted && !isTransientRead(error)) partial.delete(name)
          } finally { if (!request.signal.aborted) done.value++ }
        }
      }
      await Promise.all([worker(), worker()])
    } catch { /* A failed policy refresh leaves every requested source incomplete. */ }
    finally {
      dispose()
      if (request === controller) {
        controller = undefined
        incomplete.value = missing
        updates.value = next
        checked.value = wholeList
        checking.value = false
      }
    }
  }

  return { entries, groups, checking, checked, done, total, updates, incomplete, check, stop, invalidate }
}
