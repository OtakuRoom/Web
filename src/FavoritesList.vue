<script setup lang="ts">
import { computed, onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import { accountRevision } from './account/browser'
import { loadSourceNames, sourceCatalogRevision } from './browse-content'
import ConfirmAction from './ConfirmAction.vue'
import { guardListPress } from './press-guard'
import { favoriteSource, inspectEdition, previousEdition } from './favorite-edition'
import FavoriteNotice from './FavoriteNotice.vue'
import { t } from './i18n'
import { favorites, favoritesUnavailable, type FavoriteEntry } from './library'
import { useCatalog } from './use-catalog'
import type { useFavorites } from './use-favorites'

const guard = guardListPress()
const props = defineProps<{
  favorite: ReturnType<typeof useFavorites>
  allowed: (path:string) => boolean
  waiting:boolean
  offline:boolean
  failed:boolean
}>()
const filter = defineModel<string>({required:true})
defineEmits<{retry:[]}>()

const entries = computed(() => favorites.value.filter(item => props.allowed(item.path)))
const targets = computed(() => {
  const groups = new Map<string,FavoriteEntry[]>()
  for (const entry of entries.value) {
    const name = favoriteSource(entry)
    if (!name) continue
    if (!groups.has(name)) groups.set(name,[])
    groups.get(name)!.push(entry)
  }
  return groups
})

const {cards, load, clear, failures} = useCatalog()
const checked = ref(false)
const onlyUpdates = ref(false)
const checking = shallowRef<AbortController>()
const progress = computed(() => cards.value.filter(card => !card.loading).length)
type Update = {before:FavoriteEntry; after:FavoriteEntry; index:number}
const confirmation = shallowRef<Update>()

function stop() {
  checking.value?.abort()
  checking.value = undefined
  checked.value = onlyUpdates.value = false
  confirmation.value = undefined
  clear()
}
watch([sourceCatalogRevision, accountRevision], stop, {flush:'sync'})
watch([favorites, favoritesUnavailable, () => props.waiting], () => { confirmation.value = undefined }, {flush:'sync'})
onBeforeUnmount(stop)

async function check(retry = false) {
  if (checking.value || props.offline || props.waiting || favoritesUnavailable.value) return
  if (!retry) stop()
  const request = new AbortController()
  checking.value = request
  const names = [...targets.value.keys()]
  try {
    const allowed = await loadSourceNames(request.signal,true)
    if (request.signal.aborted) return
    // One bounded catalog load per source, regardless of the number of saved books.
    await load(names.filter(name => allowed.includes(name)), true, request.signal, retry ? 'retry' : 'initial')
  } catch {
    if (!request.signal.aborted) clear()
  } finally {
    if (!request.signal.aborted) {
      checked.value = true
      checking.value = undefined
    }
  }
}

const report = computed(() => {
  const offers = new Map<string,FavoriteEntry>()
  let unknown = 0
  if (checked.value && !checking.value) {
    const views = new Map(cards.value.map(card => [card.address,card.view]))
    for (const [name, items] of targets.value) {
      const view = views.get(name)
      for (const item of items) {
        const result = view ? inspectEdition(item,view) : 'unverified'
        if (result === 'current') continue
        if (result === 'unverified' || previousEdition(result) !== item) unknown++
        else offers.set(item.path,result)
      }
    }
  }
  return {offers,unknown}
})
const rows = computed(() => {
  const query = filter.value.trim().toLocaleLowerCase()
  const {offers} = report.value
  return entries.value.flatMap(item => {
    const update = offers.get(item.path)
    if ((onlyUpdates.value && offers.size && !update) || !item.title.toLocaleLowerCase().includes(query)) return []
    return [{item,update}]
  })
})

function update() {
  const selected = confirmation.value
  confirmation.value = undefined
  if (!selected || props.waiting || props.offline) return
  const {before,after,index} = selected
  // The write path rechecks the exact version and the original saved entry.
  void props.favorite.update(before,after,index)
}
</script>

<template>
  <section class="directory-view library-view">
    <div class="section-heading heading-page">
      <h1>{{ t.favorites }}</h1>
      <button v-if="checking" class="secondary compact" @click="stop">{{ t.stopChecking }}</button>
      <button v-else-if="targets.size && !favoritesUnavailable" class="secondary compact"
        :disabled="offline || waiting || favorite.busy" @click="check()">{{ t.checkEditions }}</button>
    </div>
    <div v-if="checking" role="status" class="catalog-warning">{{ waiting || !targets.size ? t.sourceChecking : t.editionProgress(progress,targets.size) }}</div>
    <div v-else-if="waiting" class="catalog-warning">
      <span role="status">{{ offline ? t.offline : failed ? t.sourceUnavailable : t.sourceChecking }}</span>
      <button v-if="failed && !offline" class="secondary compact" @click="$emit('retry')">{{ t.retry }}</button>
    </div>
    <div v-else-if="checked && targets.size" class="catalog-warning check-summary">
      <span role="status">{{ t.editionResult(report.offers.size,report.unknown) || t.noNewEdition }}</span>
      <button v-if="failures || !cards.length" class="secondary compact" :disabled="offline || favorite.busy"
        @click="check(true)">{{ t.retryEditions }}</button>
    </div>
    <div class="actions">
      <input v-model="filter" :placeholder="t.search" :aria-label="t.search" class="list-filter" />
      <button v-if="report.offers.size" class="chip" :aria-pressed="onlyUpdates" @click="onlyUpdates=!onlyUpdates">{{ t.editionsOnly }}</button>
    </div>
    <FavoriteNotice :favorite="favorite" />
    <div v-if="!rows.length && !waiting && !favoritesUnavailable" class="empty-state" role="status"><p>{{ filter ? t.noResults : t.noItems }}</p></div>
    <ul v-if="rows.length" class="saved-list" @click.capture="guard">
      <li v-for="({item,update:next},index) in rows" :key="item.path" class="favorite-row">
        <RouterLink :to="item.path"><span>{{ item.title }}</span></RouterLink>
        <button v-if="next" class="compact update" :aria-label="t.newEdition + ' · ' + item.title" aria-haspopup="dialog"
          :disabled="offline || favorite.busy || favoritesUnavailable"
          @click="confirmation = {before:item,after:next,index}">{{ t.newEdition }}</button>
        <button type="button" class="secondary remove-favorite" data-intent="remove-favorite"
          :aria-label="t.unsave + ' ' + item.title" :title="t.unsave" :aria-disabled="favorite.busy"
          @click="favorite.remove(item,index)">
          <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
            <path fill="currentColor" d="M6 4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v17l-6-4-6 4Z" />
          </svg>
        </button>
      </li>
    </ul>
    <ConfirmAction v-if="confirmation" @click.capture="guard" :title="t.updateFavorite" :confirm="t.updateFavorite"
      @cancel="confirmation = undefined" @confirm="update">
      <strong>{{ confirmation.before.title }} (v{{ confirmation.before.album?.version }})</strong>
      <p>→ {{ confirmation.after.title }} (v{{ confirmation.after.album?.version }})</p>
      <p>{{ t.editionHint }}</p>
    </ConfirmAction>
  </section>
</template>

<style scoped>
.favorite-row { grid-template-columns:minmax(0, 1fr) auto 52px; }
.remove-favorite { grid-column:3; justify-self:center; }
.update, .list-filter { min-height:44px; }
.check-summary { width:100%; flex-wrap:wrap; gap:.6rem; }
</style>
