<script setup lang="ts">
import { computed, nextTick, ref, useId, watch } from 'vue'
import type { SourceView } from '../app/runtime'
import type { PublicationSource } from '../catalog/publications'
import { personalScope } from '../account/personalScope'
import { t } from '../locales'
import Icon from '../ui/Icon.vue'
import Sheet from '../ui/Sheet.vue'
import { sourceFilters } from './categoryFilters'
import { activeFilters, type GalleryQuery } from './gallery'
import { gallery } from './galleryLabels'
import { categoryOptions } from './labels'
import { albumRank, albumSorts, emptyAlbumQuery, knownSceneCount, type AlbumEntry, type AlbumQuery } from './query'
import AlbumCriteria, { validRange } from './AlbumCriteria.vue'

const props = defineProps<{
  publisher?: SourceView
  sources: readonly PublicationSource[]
  entries: readonly AlbumEntry[]
  allSources?: boolean
  categoryPage?: boolean
  globalSearch?: boolean
  results?: readonly AlbumEntry[]
}>()
const model = defineModel<GalleryQuery>({ required: true })
const emit = defineEmits<{ random: []; commit: []; interact: []; reset: [] }>()
const open = ref(false)
const trigger = ref<HTMLButtonElement>()
const search = ref<HTMLInputElement>()
const draft = ref<GalleryQuery>(emptyAlbumQuery())
const criteriaKey = ref(0)
watch(personalScope, (_, previous) => {
  if (!previous) return
  open.value = false
  draft.value = emptyAlbumQuery()
}, { flush: 'sync' })
const canSort = computed(() => {
  const now = Date.now() / 1000
  const sceneCount = props.entries.some(({ album }) => knownSceneCount(album) !== undefined)
  return {
    published: props.entries.some(({ album }) => album.publishedTimestamp !== undefined),
    popular: props.entries.some(({ album }) => albumRank(album, 'popular', 0, now) !== undefined),
    rating: props.entries.some(({ album }) => albumRank(album, 'rating', 0, now) !== undefined),
    relevance: true,
    sceneCountAsc: sceneCount,
    sceneCountDesc: sceneCount,
  }
})
const valid = computed(() => validRange(draft.value))
const presets = computed(() => props.publisher ? sourceFilters(props.publisher) : [])
const active = computed(() => activeFilters(model.value, props.categoryPage))
const summary = computed(() => {
  const { scope, sort } = model.value
  const count = active.value - Number(!!scope)
  return [scope && t.value[scope], count ? gallery.value.advanced + ' · ' + count : '', sort !== 'relevance' && gallery.value[sort]]
    .filter(Boolean).join(' · ')
})
const suggested = ref(false)
const suggestionList = ref<HTMLElement>()
const composing = ref(false)
const searchText = ref(model.value.name)
const listId = useId()
const suggestions = computed(() => {
  const name = model.value.name.trim().toLowerCase()
  if (!suggested.value || composing.value || !name) return []
  const found = new Set<string>()
  for (const entry of props.results ?? []) {
    const title = entry.album.name
    if (title.toLowerCase().includes(name) && title.toLowerCase() !== name) found.add(title)
    if (found.size >= 5) break
  }
  return [...found]
})

// Native v-model keeps draft text in the field during composition. Watching the
// committed value also coalesces compositionend and a matching final input.
watch(() => model.value.name, name => { searchText.value = name })
watch(searchText, name => {
  if (name !== model.value.name) change(name, true)
})
function change(name: string, suggest: boolean) {
  suggested.value = suggest
  model.value = { ...model.value, name }
  emit('commit')
}
function searchKey(event: KeyboardEvent) {
  // WebKit may already have ended composition when it delivers the IME Enter.
  if (composing.value || event.isComposing || event.keyCode === 229 ||
      event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return
  const { key, target } = event
  if (key === 'Escape' && suggestions.value.length) {
    event.preventDefault()
    suggested.value = false
    search.value?.focus()
  } else if (target === search.value) {
    if (key === 'Enter') {
      suggested.value = false
      emit('commit')
    } else if (key === 'ArrowDown') {
      suggested.value = true
      if (!suggestions.value.length) return
      event.preventDefault()
      void nextTick(() => suggestionList.value?.querySelector('button')?.focus())
    }
  } else if (target instanceof HTMLButtonElement && (key === 'ArrowUp' || key === 'ArrowDown')) {
    event.preventDefault()
    const next = key === 'ArrowUp' ? target.previousElementSibling ?? search.value : target.nextElementSibling
    if (next instanceof HTMLElement) next.focus()
  }
}
// A source preset replaces the draft so readers can review it before Apply.
// A category filter stays separate to let manual criteria narrow its results.
function edit(query: GalleryQuery) {
  draft.value = {
    ...query, sources: [...query.sources], required: [...query.required], any: [...query.any], excluded: [...query.excluded],
  }
  criteriaKey.value++
}
function apply() {
  if (!open.value || !valid.value) return
  model.value = { ...draft.value, preset: model.value.preset, minScenes: draft.value.minScenes || 0, maxScenes: draft.value.maxScenes || 0 }
  open.value = false
  emit('commit')
}
</script>

<template>
  <div class="catalog-search" @focusin="emit('interact')" @pointerdown="emit('interact')">
    <div class="input" @keydown="searchKey"
         @focusout="!($event.currentTarget as HTMLElement).contains($event.relatedTarget as Node) && (suggested = false)">
      <Icon name="search" :size="20" />
      <input ref="search" v-model="searchText" type="search" :aria-label="gallery.search" :placeholder="gallery.search"
             autocomplete="off" maxlength="160" :aria-controls="suggestions.length ? listId : undefined"
             @compositionstart="composing = true" @compositionend="composing = false" @change="composing = false">
      <div v-if="suggestions.length" :id="listId" ref="suggestionList" class="suggestions" role="group" :aria-label="gallery.suggestions">
        <button v-for="name of suggestions" :key="name" class="list-row" type="button" @pointerdown.prevent
                @click="change(name, false); search?.focus()">
          <Icon name="search" :size="16" /><span class="ellipsis">{{ name }}</span>
        </button>
      </div>
    </div>
    <label class="sort icon-button" :title="gallery.sort + ' · ' + gallery[model.sort]">
      <Icon name="sort" :size="21" />
      <select :value="model.sort" :aria-label="gallery.sort"
              @change="model = { ...model, sort: ($event.target as HTMLSelectElement).value as AlbumQuery['sort'] }; emit('commit')">
        <option v-for="key of albumSorts" :key="key" :value="key" :disabled="!canSort[key]">{{ gallery[key] }}</option>
      </select>
    </label>
    <button v-if="results && results.length > 1" class="icon-button shuffle" type="button"
            :title="gallery.random" :aria-label="gallery.random" @click="emit('random')"><Icon name="random" :size="21" /></button>
    <span v-else-if="results" class="shuffle-placeholder" aria-hidden="true" />
    <slot />
    <button ref="trigger" type="button" class="filter-trigger icon-button" :class="{ active }" aria-haspopup="dialog"
            :title="gallery.advanced" :aria-label="gallery.advanced" :aria-expanded="open" @click="edit(model); open = true">
      <Icon name="filter" :size="21" /><b v-if="active">{{ active }}</b>
    </button>
  </div>
  <div v-if="summary" class="filter-summary row">
    <span class="ellipsis">{{ summary }}</span>
    <button v-if="!results || results.length || (!active && !model.name.trim() && !model.preset)" class="button" type="button"
            @click="emit('reset')">{{ gallery.clear }}<Icon name="close" :size="16" /></button>
  </div>
  <Sheet v-if="open" :title="gallery.advanced" class="filters-dialog" :anchor="trigger" wide @close="open = false">
    <div class="stack editor">
      <fieldset v-if="globalSearch">
        <legend>{{ gallery.scope }}</legend>
        <div class="chips">
          <button type="button" class="choice" :aria-pressed="!draft.scope" @click="draft.scope = undefined">{{ gallery.all }}</button>
          <button v-for="key in (['watchlist', 'history'] as const)" :key="key" type="button" class="choice"
                  :aria-pressed="draft.scope === key" @click="draft.scope = key">{{ t[key] }}</button>
        </div>
      </fieldset>
      <fieldset v-if="presets.length">
        <legend>{{ gallery.presets }}</legend>
        <div class="chips">
          <button v-for="preset of presets" :key="preset.identity" class="choice" type="button" @click="edit(preset.query)">
            {{ preset.name }}
          </button>
        </div>
        <p v-if="draft.name" class="muted">{{ draft.name }}</p>
      </fieldset>
      <fieldset v-if="!categoryPage">
        <legend>{{ t.categories }}</legend>
        <div class="chips">
          <button v-for="item of categoryOptions" :key="item.key" class="choice" type="button"
                  :aria-pressed="draft.category === item.id" @click="draft.category = item.id">{{ item.name }}</button>
        </div>
      </fieldset>
      <AlbumCriteria :key="criteriaKey" v-model="draft" :sources="sources" :entries="entries"
                     :all-sources="allSources" @apply="apply" />
    </div>
    <template #actions>
      <button class="button" type="button" @click="edit({ ...emptyAlbumQuery(), category: categoryPage ? model.category : null })">{{ gallery.reset }}</button>
      <button class="button primary" type="button" :disabled="!valid" @click="apply">{{ gallery.apply }}</button>
    </template>
  </Sheet>
</template>

<style scoped>
.shuffle-placeholder { width: 44px; flex: none }
.catalog-search { display: flex; width: 100%; gap: 6px; align-items: center; max-width: 940px }
.input {
  position: relative;
  display: flex;
  align-items: center;
  gap: 9px;
  color: var(--muted);
  height: 44px;
  border-radius: 22px;
  padding: 0 14px;
  background: var(--soft);
  min-width: 0;
  flex: 1;
}
.input input { width: 100%; height: 100%; outline: none; color: var(--ink) }
.input:focus-within, .sort:focus-within { outline: solid 2px var(--primary) }
.suggestions {
  position: absolute;
  z-index: 6;
  background: var(--surface);
  top: calc(100% + 4px);
  left: 0;
  width: max(100%, min(296px, 88vw));
  border-radius: 12px;
  box-shadow: var(--shadow);
  padding: 6px;
}
.suggestions button { min-height: 44px; color: var(--ink) }
.filter-trigger, .sort { position: relative; flex: none }
.sort { overflow: hidden }
.sort select { position: absolute; inset: 0; width: 100%; opacity: 0 }
.active { background: var(--tonal); color: var(--on-tonal) }
.filter-trigger b {
  position: absolute;
  top: 0;
  right: 0;
  color: var(--on-primary);
  background: var(--primary);
  font-size: 11px;
  border-radius: 10px;
  min-width: 16px;
}
.filter-summary { justify-content: space-between; color: var(--muted); font-size: .9rem; max-width: 940px }
.filter-summary .button { flex: none }
fieldset, legend { min-width: 0; padding: 0; margin: 0; border: 0 }
legend { margin-bottom: 6px; font-weight: 600 }
.chips { display: flex; flex-wrap: wrap; gap: 5px }
.choice { min-height: 44px; min-width: 44px; padding: 6px 12px; border-radius: 14px; border: 1px solid var(--line); font-size: 14px }
.choice[aria-pressed=true] { background: var(--tonal); color: var(--on-tonal); border-color: var(--tonal); font-weight: 600 }
.chips:not(:empty) { margin-bottom: 6px }
@media (max-width: 540px) {
  .catalog-search { gap: 1px }
  .input { padding: 0 10px }
}
</style>
