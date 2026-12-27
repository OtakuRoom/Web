import { computed, nextTick, onBeforeUnmount, reactive, ref, shallowRef, watch } from 'vue'
import { useRoute } from 'vue-router'
import { accountRevision } from './account/browser'
import { sourceCatalogRevision } from './browse-content'
import { previousEdition, verifyEdition } from './favorite-edition'
import { t } from './i18n'
import { editFavorite, favorites, favoritesUnavailable, refreshFavorites, type FavoriteEdit, type FavoriteEntry } from './library'

type Notice = {
  message: 'favoriteChecking' | 'favoriteVersion' | 'favoriteStorage' | 'favoriteRead' | 'favoriteConflict' | 'favoriteRemoved' | 'favoriteUpdated'
  action?: () => void
}

export function useFavorites(current: () => FavoriteEntry | undefined, allowed: (path:string) => boolean) {
  const route = useRoute()
  const entry = computed(current)
  const saved = computed(() => favorites.value.find(item => item.path === entry.value?.path))
  const previous = computed(() => entry.value && !saved.value ? previousEdition(entry.value) : undefined)
  const label = computed(() => saved.value ? t.value.unsave : previous.value ? t.value.updateFavorite : t.value.save)
  const busy = ref(false)
  const feedback = shallowRef<Notice>()
  const notice = computed<Notice | undefined>(() => {
    if (feedback.value) return feedback.value
    if (favoritesUnavailable.value && route.name === 'favorites') return { message:'favoriteRead', action:refreshFavorites }
  })

  let controller: AbortController | undefined
  function clear() {
    controller?.abort()
    feedback.value = undefined
    busy.value = false
  }
  watch([() => route.fullPath,sourceCatalogRevision,accountRevision], clear, {flush:'sync'})
  onBeforeUnmount(clear)

  function focusAfterChange(row?: number, path?: string) {
    if (document.activeElement !== document.body) return
    if (row === undefined) document.querySelector<HTMLElement>('.bookmark')?.focus({preventScroll:true})
    else {
      const links = document.querySelectorAll<HTMLElement>('.library-view .saved-list a')
      const changed = path && Array.from(links).find(link => link.getAttribute('href') === path)
      const target = changed || links[Math.min(row, links.length-1)] || document.querySelector<HTMLElement>('.library-view .list-filter')
      if (!target) return
      target.focus({preventScroll:true})
      target.scrollIntoView({block:'nearest'})
      const bar = document.querySelector('.library-view .favorite-notice')
      if (bar) {
        const overlap = target.getBoundingClientRect().bottom - bar.getBoundingClientRect().top
        if (overlap >= 0) window.scrollBy(0, overlap + 8)
      }
    }
  }

  // Keep the exact edit for retries. A change in another tab must never
  // reverse an add or a removal, or make an undo restore an entire old list.
  async function apply(edit: FavoriteEdit, row?: number) {
    if (busy.value) return
    busy.value = true
    controller = new AbortController()
    const {signal} = controller
    const retry = () => apply(edit, row)
    const {before, after} = edit
    try {
      if (before && after) {
        feedback.value = { message:'favoriteChecking' }
        if (!await verifyEdition(before, after, signal)) {
          if (!signal.aborted) feedback.value = { message:'favoriteVersion', action:retry }
          return
        }
      }
      if (signal.aborted) return
      const result = await editFavorite(edit, path => !signal.aborted && allowed(path))
      if (signal.aborted) return
      if (result === 'storage') feedback.value = { message:'favoriteStorage', action:retry }
      else if (result === 'conflict') feedback.value = { message:'favoriteConflict' }
      else {
        feedback.value = before && !after && row !== undefined && result === 'saved'
          ? { message:'favoriteRemoved', action:() => apply({after:before, index:edit.index}, row) }
          : before && after && row !== undefined && result === 'saved' ? { message:'favoriteUpdated' } : undefined
        await nextTick()
        if (!signal.aborted) focusAfterChange(row, after?.path)
      }
    } catch {
      if (!signal.aborted) feedback.value = { message:before && after ? 'favoriteVersion' : 'favoriteStorage', action:retry }
    } finally {
      if (!signal.aborted) busy.value = false
    }
  }
  function toggle() {
    if (entry.value) void apply(saved.value ? {before:saved.value} : {before:previous.value, after:entry.value})
  }
  function remove(item: FavoriteEntry, row: number) {
    void apply({before:item, index:favorites.value.findIndex(entry => entry.path === item.path)}, row)
  }
  function update(before: FavoriteEntry, after: FavoriteEntry, row: number) {
    return apply({before,after}, row)
  }
  return reactive({saved, label, updating:previous, busy, notice, clear, toggle, remove, update})
}
