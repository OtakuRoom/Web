<script lang="ts">
import { t, locale, type Locale } from './i18n'
import { systemTag, sourceTag, type AlbumEntry } from './album-query'

const localeIndex = { en: '0', cn: '1', tw: '2', ja: '3' } as const
export function albumTagOptions(entries: readonly AlbumEntry[], language: Locale, labels: typeof t.value, allSources = false) {
  const options = new Map<string,string>()
  for (const entry of entries) {
    for (const id of entry.album.systemTagIds) {
      if (id === 100) continue
      const name = labels.categoryLabels[id] ?? (id === 1000 ? labels.attachment : id === 1001 ? labels.video : id === 200 ? labels.englishTag : id === 201 ? labels.chineseTag : String(id))
      options.set(systemTag(id), name)
    }
    for (const key of entry.album.customTagKeys) {
      const name = entry.source.tags[key]?.l10nName[localeIndex[language]] ?? entry.source.tags[key]?.l10nName['0'] ?? key.split('/').at(-1) ?? key
      options.set(sourceTag(entry.source.sourceName, key), allSources ? name + ' · ' + entry.source.name : name)
    }
  }
  return options
}
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, useId } from 'vue'
import { categories, emptyAlbumQuery, albumRank, type AlbumQuery, type TagMode } from './album-query'
import { parseSourceFilter } from './album-tags'
import type { PublicationSource } from './content/publications'

const props = defineProps<{
  sources: readonly PublicationSource[]
  entries: readonly AlbumEntry[]
  allSources?: boolean
}>()
const model = defineModel<AlbumQuery>({ required: true })
const titleQuery = computed({get:()=>model.value.name,set:name=>{model.value={...model.value,name}}})
const sortOrder = computed({get:()=>model.value.sort,set:sort=>{model.value={...model.value,sort}}})
const draft = ref(emptyAlbumQuery())
const editing = ref(false)
const trigger = ref<HTMLButtonElement>()
const dialog = ref<HTMLDialogElement>()
const search = ref<HTMLInputElement>()
const pressedBackdrop = ref(false)
const tagToAdd = ref('')
const tagMode = ref<TagMode>('required')
const panelId = useId()
const rangeHintId = useId()
const invalidRange = computed(() => draft.value.maxScenes > 0 && draft.value.minScenes > draft.value.maxScenes)
const count = computed(() => {
  const query = model.value
  return Number(query.category !== null) + Number(query.minRating > 1) + Number(query.minScenes > 0 || query.maxScenes > 0) +
    query.sources.length + query.required.length + query.any.length + query.excluded.length
})
const hasActiveFilters = computed(() => !!(model.value.name || count.value || model.value.sort !== 'relevance'))
const modes = ['required', 'any', 'excluded'] as const
const modeName = computed(() => ({ required: t.value.requiredTags, any: t.value.anyTags, excluded: t.value.excludedTags }))
const presets = computed(() => {
  if (props.allSources || props.sources.length !== 1) return []
  const source = props.sources[0]
  return source.filters.flatMap(preset => {
    const query = parseSourceFilter(preset.code, source)
    return query ? [{ name: preset.name, identity: preset.identity, query }] : []
  })
})
const tagOptions = computed(() => albumTagOptions(props.entries, locale.value, t.value, props.allSources))
const sortOptions = computed(() => [
  { value: 'relevance', name: t.value.relevance, available: true },
  { value: 'published', name: t.value.published, available: props.entries.some(({album}) => album.publishedTimestamp !== undefined) },
  { value: 'rating', name: t.value.rating, available: props.entries.some(({album}) => albumRank(album,'rating',0,Date.now()/1000) !== undefined) },
  { value: 'popular', name: t.value.popular, available: props.entries.some(({album}) => albumRank(album,'popular',0,Date.now()/1000) !== undefined) },
])

function position() {
  const panel = dialog.value
  const anchor = trigger.value?.getBoundingClientRect()
  if (!panel?.open || !anchor) return
  const below = window.innerHeight - anchor.bottom
  const above = below < 300 && anchor.top > below
  const edge = (above ? window.innerHeight - anchor.top : anchor.bottom) + 8
  panel.style.setProperty('--x', Math.max(12, anchor.right - panel.offsetWidth) + 'px')
  panel.style.setProperty('--top', above ? 'auto' : edge + 'px')
  panel.style.setProperty('--bottom', above ? edge + 'px' : 'auto')
  panel.style.setProperty('--room', window.innerHeight - edge - 12 + 'px')
  // Freeze the natural height for this viewport. Extra options should scroll
  // inside the panel instead of pushing a focused field away from the user.
  panel.style.removeProperty('--panel-height')
  panel.style.setProperty('--panel-height', panel.clientHeight + 'px')
}

// Keep changes local until Apply. Late catalog entries can update the options
// without replacing the query, moving the results or resetting the draft.
function reset(query = emptyAlbumQuery()) {
  draft.value = { ...query }
  tagToAdd.value = ''
  tagMode.value = 'required'
}
async function open() {
  reset(model.value)
  editing.value = true
  await nextTick()
  const panel = dialog.value
  if (!panel || panel.open) return
  panel.classList.toggle('keep-gutter', window.innerWidth > document.documentElement.clientWidth)
  panel.showModal()
  position()
  window.addEventListener('resize', position)
}
function close() {
  window.removeEventListener('resize', position)
  editing.value = false
  if (!dialog.value?.open) return
  dialog.value.close()
  trigger.value?.focus({ preventScroll: true })
}
onBeforeUnmount(close)
function apply() {
  if (invalidRange.value) return
  model.value = draft.value
  close()
}
function clear(event: MouseEvent) {
  model.value = emptyAlbumQuery()
  // Returning keyboard focus is useful, but a tap should not open a soft keyboard.
  if (event.detail === 0) search.value?.focus({ preventScroll: true })
}
function addTag() {
  const key = tagToAdd.value
  if (!key) return
  const current = draft.value
  draft.value = {
    ...current,
    required: current.required.filter(value => value !== key),
    any: current.any.filter(value => value !== key),
    excluded: current.excluded.filter(value => value !== key),
    [tagMode.value]: [...current[tagMode.value].filter(value => value !== key), key],
  }
  tagToAdd.value = ''
}
function removeTag(mode: TagMode, key: string) {
  draft.value[mode] = draft.value[mode].filter(value => value !== key)
}
</script>

<template>
  <div class="catalog-controls">
    <div class="catalog-search">
      <div class="search-field">
        <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10" cy="10" r="7" /><path d="m15 15 6 6" /></svg>
        <input ref="search" v-model.trim="titleQuery" type="search" maxlength="160"
          :aria-label="t.searchAlbums" :placeholder="t.searchAlbums" />
        <button v-if="hasActiveFilters" class="icon-button" type="button" :aria-label="t.clearFilters" :title="t.clearFilters" @click="clear">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>
        </button>
      </div>
      <button ref="trigger" type="button" class="filter-trigger secondary" :class="{ active: count }"
        aria-haspopup="dialog" :aria-controls="panelId" :aria-label="t.advanced" :title="t.advanced"
        :aria-describedby="count ? panelId + '-count' : undefined" @click="open">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7h4m6 0h8M3 17h9m6 0h3" /><circle cx="10" cy="7" r="3" /><circle cx="15" cy="17" r="3" /></svg>
        <span>{{ t.advanced }}</span>
        <small v-if="count" :id="panelId + '-count'">{{ count }}</small>
      </button>
      <label class="sort-control" :class="{ active: model.sort !== 'relevance' }" :title="t.sortBy">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 20V4M2 8l4-4 4 4m8-4v16m-4-4 4 4 4-4" /></svg>
        <select v-model="sortOrder" :aria-label="t.sortBy">
          <option v-for="option in sortOptions" :key="option.value" :value="option.value" :disabled="!option.available">{{ option.name }}</option>
        </select>
      </label>
    </div>

    <dialog ref="dialog" :id="panelId" class="advanced-filters" :aria-labelledby="panelId + '-title'"
      @keydown.stop @cancel.prevent="close" @pointerdown="pressedBackdrop = $event.target === dialog"
      @click.self="pressedBackdrop && close()">
      <form v-if="editing" @submit.prevent="apply">
        <header>
          <h2 :id="panelId + '-title'">{{ t.advanced }}</h2>
          <button type="button" class="icon-button" autofocus :aria-label="t.close" @click="close">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>
          </button>
        </header>
        <div class="filter-body">
          <fieldset v-if="presets.length">
            <legend>{{ t.presets }}</legend>
            <div class="choices">
              <button v-for="preset in presets" :key="preset.identity" type="button" class="chip" @click="reset(preset.query)">{{ preset.name }}</button>
            </div>
          </fieldset>
          <fieldset>
            <legend>{{ t.category }}</legend>
            <div class="choices">
              <button type="button" class="chip" :aria-pressed="draft.category === null" @click="draft.category = null">{{ t.all }}</button>
              <button v-for="category in categories" :key="category" type="button" class="chip" :aria-pressed="draft.category === category"
                @click="draft.category = category">{{ t.categoryLabels[category] }}</button>
            </div>
          </fieldset>

          <div>
            <div class="range-filters">
              <label>{{ t.minRating }}
                <select v-model.number="draft.minRating">
                  <option v-for="rating in [1,2,3,4,5]" :key="rating" :value="rating">{{ rating === 1 ? t.unlimited : rating + ' ★' }}</option>
                </select>
              </label>
              <label v-for="key in (['minScenes', 'maxScenes'] as const)" :key="key">{{ t[key] }}
                <input type="number" inputmode="numeric" min="0" step="1" :placeholder="t.unlimited"
                  :value="draft[key] || ''" @input="draft[key] = ($event.target as HTMLInputElement).valueAsNumber || 0"
                  :aria-invalid="invalidRange || undefined" :aria-describedby="invalidRange ? rangeHintId : undefined" />
              </label>
            </div>
            <p v-if="invalidRange" :id="rangeHintId" class="error" role="alert">{{ t.invalidSceneRange }}</p>
          </div>

          <fieldset v-if="draft.name">
            <legend>{{ t.searchAlbums }}</legend>
            <div class="choices">
              <button type="button" class="chip" @click="draft.name = ''">{{ draft.name }} ×</button>
            </div>
          </fieldset>
          <fieldset v-if="tagOptions.size || modes.some(mode => draft[mode].length)">
            <legend>{{ t.tag }}</legend>
            <div v-if="tagOptions.size" class="tag-picker">
              <select v-model="tagToAdd" :aria-label="t.tag">
                <option value="">{{ t.tag }}</option>
                <option v-for="[tag, name] in tagOptions" :key="tag" :value="tag">{{ name }}</option>
              </select>
              <select v-model="tagMode" :aria-label="t.addTag">
                <option v-for="mode in modes" :key="mode" :value="mode">{{ modeName[mode] }}</option>
              </select>
              <button type="button" class="secondary compact" :disabled="!tagToAdd" @click="addTag">{{ t.addTag }}</button>
            </div>
            <div class="choices">
              <template v-for="mode in modes" :key="mode">
                <button v-for="key in draft[mode]" :key="key" type="button" class="chip" @click="removeTag(mode,key)">
                  {{ modeName[mode] }} · {{ tagOptions.get(key) ?? key }} ×
                </button>
              </template>
            </div>
          </fieldset>

          <fieldset v-if="allSources && sources.length > 1">
            <legend>{{ t.allSources }}</legend>
            <div class="source-choices">
              <label v-for="source in sources" :key="source.sourceName">
                <input v-model="draft.sources" type="checkbox" :value="source.sourceName" />
                {{ source.name || source.sourceName }}
              </label>
            </div>
          </fieldset>
        </div>
        <footer>
          <button type="button" class="secondary" @click="reset()">{{ t.clearFilters }}</button>
          <button type="submit" :disabled="invalidRange">{{ t.applyFilters }}</button>
        </footer>
      </form>
    </dialog>
  </div>
</template>

<style scoped>
.catalog-controls { margin-top: .75rem; min-width: 0; }
.catalog-search { display: grid; grid-template-columns: minmax(0, 1fr) auto auto; gap: .5rem; }
.catalog-controls :is(input:not([type=checkbox]), select, button) { min-height: 44px; }
.catalog-controls :is(input:not([type=checkbox]), select) { width: 100%; font-size: .9rem; }
svg { width: 20px; height: 20px; flex: none; stroke: currentColor; stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; fill: none; }
.search-field, .sort-control, .filter-trigger { position: relative; }
.search-field svg { position: absolute; inset: 12px auto auto .75rem; color: var(--muted); pointer-events: none; }
.search-field input { height: 44px; padding: .5rem 2.75rem .5rem 2.45rem; }
.search-field input::-webkit-search-cancel-button { appearance: none; }
.icon-button { width: 44px; height: 44px; padding: 0; color: var(--muted); background: transparent; }
.icon-button:hover { color: var(--accent); }
.search-field .icon-button { position: absolute; top: 0; right: 0; }
.search-field .icon-button svg { position: static; }
.filter-trigger { gap: .45rem; font-size: .9rem; padding: 0 .9rem; }
.filter-trigger small {
  position: absolute; top: -.35rem; right: -.15rem; padding: 0 .2rem; border-radius: 1rem;
  min-width: 1.15rem; line-height: 1.15rem; font-size: .7rem; background: var(--accent); color: #292032;
}
.sort-control select { max-width: 12rem; height: 44px; padding-block: .45rem; }
.sort-control svg { display: none; }
.catalog-search .active { color: var(--accent); border-color: var(--accent); }

.advanced-filters {
  position: fixed; inset: var(--top, 12px) auto var(--bottom, auto) var(--x, 12px);
  width: min(32rem, 100% - 24px); max-height: var(--room, calc(100dvh - 24px));
  margin: 0; padding: 0; overflow: hidden; border-radius: 16px; border: 1px solid var(--line);
  background: var(--surface); color: inherit; box-shadow: 0 16px 56px #0005;
}
.advanced-filters::backdrop { background: #08061355; touch-action: none; }
.advanced-filters form { display: flex; flex-direction: column; height: var(--panel-height, auto); max-height: inherit; }
header, footer { display: flex; gap: .6rem; align-items: center; justify-content: space-between; flex: none; }
header { padding: .35rem .5rem .35rem 1rem; border-bottom: 1px solid var(--line); }
header h2 { font-size: 1.08rem; }
footer { padding: .7rem 1rem; border-top: 1px solid var(--line); }
footer button { flex: 1; padding: .55rem .4rem; font-size: .9rem; }
.filter-body { display: grid; flex: 1 1 auto; align-content: start; grid-template-columns: minmax(0, 1fr); gap: 1rem; overflow: auto; overscroll-behavior: contain; padding: 1rem; }
fieldset { min-width: 0; margin: 0; padding: 0; border: 0; }
legend, .range-filters label { color: var(--muted); font-size: .84rem; }
legend { margin-bottom: .4rem; padding: 0; }
.choices { display: flex; gap: .4rem; flex-wrap: wrap; }
.choices button { max-width: 100%; overflow-wrap: anywhere; }
.range-filters, .tag-picker { display: grid; align-items: end; gap: .5rem; grid-template-columns: repeat(3, minmax(0, 1fr)); }
.range-filters label { display: grid; gap: .4rem; }
.filter-body :is(input:not([type=checkbox]), select) { padding: .45rem .55rem; }
.filter-body [aria-invalid] { border-color: #ffc4d4; }
.filter-body .error { font-size: .86rem; margin-top: .45rem; }
.tag-picker { grid-template-columns: minmax(0, 1.5fr) minmax(0, 1fr) auto; margin-bottom: .5rem; }
.source-choices { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 11rem), 1fr)); gap: .25rem; }
.source-choices label { display: flex; gap: .55rem; align-items: center; min-height: 44px; overflow-wrap: anywhere; font-size: .88rem; }
.source-choices input { flex: none; width: 1.15rem; height: 1.15rem; margin: 0; accent-color: var(--accent); }

@media (pointer: coarse) {
  .catalog-controls :is(input:not([type=checkbox]), select) { font-size: 1rem; }
}
@media (max-width: 620px) {
  .filter-trigger, .sort-control { display: grid; place-items: center; width: 44px; padding: 0; }
  .sort-control { border-radius: 9px; border: 1px solid #474352; background: var(--surface-raised); }
  .sort-control:focus-within { outline: 2px solid var(--accent); outline-offset: 3px; }
  .catalog-controls .sort-control select { position: absolute; inset: -1px; width: 44px; padding: 0; opacity: 0; cursor: pointer; }
  .sort-control svg { display: block; }
  .filter-trigger span { display: none; }
}
@media (max-width: 620px), (max-height: 480px) {
  .advanced-filters {
    inset: auto 0 0; margin-inline: auto; width: min(100%, 32rem); max-width: 100%;
    max-height: calc(100dvh - max(12px, env(safe-area-inset-top))); border-radius: 20px 20px 0 0;
  }
  footer { padding-bottom: max(.7rem, env(safe-area-inset-bottom)); }
}
@media (max-width: 450px) {
  .range-filters, .tag-picker { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .range-filters label:first-child, .tag-picker select:first-child { grid-column: 1 / -1; }
}
@media (max-width: 360px) {
  .search-field > svg { display: none; }
  .search-field input { padding-inline-start: .65rem; }
}
</style>
