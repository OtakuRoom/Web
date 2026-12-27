import { computed, onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import { accountRevision } from '../account/browser'
import { loadSource, loadSourceNames, sourceCatalogRevision, type SourceView } from '../app/runtime'
import { abortScope, waitFor } from '../network/abort-scope'
import { favoriteSource, inspectEdition, previousEdition, rememberArtwork, type EditionOffer } from './edition'
import { inScope, waiting } from './scope'
import { favorites, favoritesUnavailable, type FavoriteEntry } from './storage'

export function useEditionCheck() {
  const entries = computed(() => favorites.value.filter(row => inScope(row.path)))
  const groups = computed(() => {
    const result = new Map<string, FavoriteEntry[]>()
    for (const entry of entries.value) {
      const name = favoriteSource(entry)
      if (!name) continue
      if (!result.has(name)) result.set(name, [])
      result.get(name)!.push(entry)
    }
    return result
  })
  const checked = ref(false)
  const checking = ref(false)
  const done = ref(0)
  const updates = shallowRef(new Map<string, EditionOffer>())
  const incomplete = shallowRef(new Set<string>())
  const partial = new Map<string, SourceView>()
  let controller: AbortController | undefined

  function stop() {
    controller?.abort()
    controller = undefined
    checking.value = checked.value = false
    updates.value = new Map()
    incomplete.value = new Set()
    partial.clear()
  }
  watch([favorites, favoritesUnavailable, accountRevision, () => sourceCatalogRevision.value], stop, { flush: 'sync' })
  onBeforeUnmount(stop)

  async function check(retry = false) {
    if (checking.value || waiting.value || favoritesUnavailable.value) return
    if (!retry) stop()
    const batch = groups.value
    const names = retry ? [...incomplete.value] : [...batch.keys()]
    const missing = new Set(names)
    const next = new Map(updates.value)
    for (const name of names) for (const row of batch.get(name) ?? []) next.delete(row.path)
    const request = new AbortController()
    controller = request
    checking.value = true
    done.value = batch.size - names.length
    const { signal, dispose } = abortScope(120_000, request.signal)
    try {
      const permitted = new Set(await waitFor(loadSourceNames(signal, true), signal))
      let cursor = 0
      // Read each source at most once, with two parallel catalog reads.
      async function worker() {
        while (!signal.aborted && cursor < names.length) {
          const name = names[cursor++]
          try {
            if (!permitted.has(name)) continue
            const view = await waitFor(loadSource(name, signal, partial.get(name)), signal)
            signal.throwIfAborted()
            partial.delete(name)
            if (view.partial) {
              if (partial.size < 2) partial.set(name, view)
              continue
            }
            const rows = batch.get(name) ?? []
            const ids = new Set(rows.map(row => row.album!.identity))
            const index = new Map<string, SourceView['albums']>()
            for (const album of view.albums) {
              if (!ids.has(album.identity)) continue
              if (!index.has(album.identity)) index.set(album.identity, [])
              index.get(album.identity)!.push(album)
            }
            let complete = true
            for (const row of rows) {
              const albums = index.get(row.album!.identity) ?? []
              const result = inspectEdition(row, { ...view, albums })
              if (result === 'current') rememberArtwork(albums[0])
              else if (result !== 'unverified' && previousEdition(result) === row) {
                rememberArtwork(albums[0])
                next.set(row.path, { after: result, signedPath: view.source.signedPath })
              } else complete = false
            }
            if (complete) missing.delete(name)
          } catch { /* A failed source stays in the retry set. */ }
          finally { if (!request.signal.aborted) done.value++ }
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
        checked.value = true
        checking.value = false
      }
    }
  }

  return { entries, groups, checking, checked, done, updates, incomplete, check, stop }
}
