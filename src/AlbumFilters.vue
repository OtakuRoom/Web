<script setup lang="ts">
import { computed, ref, useId } from 'vue'
import { t, locale } from './i18n'
import { categories, emptyAlbumQuery, systemTag, sourceTag, albumRank, type AlbumEntry, type AlbumQuery, type TagMode } from './album-query'
import { parseSourceFilter } from './album-tags'
import type { PublicationSource } from './content/publications'

const props = defineProps<{
  sources: readonly PublicationSource[]
  entries: readonly AlbumEntry[]
  allSources?: boolean
}>()
const model = defineModel<AlbumQuery>({ required: true })
const tagToAdd = ref('')
const tagMode = ref<TagMode>('required')
const rangeHintId = useId()
const invalidRange = computed(() => model.value.minScenes > 0 && model.value.maxScenes > 0 &&
  model.value.minScenes > model.value.maxScenes)
const hasActiveFilters = computed(() => {
  const query = model.value
  return !!query.name || query.category !== null || query.sort !== 'relevance' || query.minRating > 1 ||
    query.minScenes > 0 || query.maxScenes > 0 ||
    [query.sources, query.required, query.any, query.excluded].some(values => values.length)
})
const localeIndex = { en: '0', cn: '1', tw: '2', ja: '3' } as const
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
const tagOptions = computed(() => {
  const options = new Map<string,string>()
  for (const entry of props.entries) {
    for (const id of entry.album.systemTagIds) {
      if (id === 100) continue
      const name = t.value.categoryLabels[id] ?? (id === 1000 ? t.value.attachment : id === 1001 ? t.value.video : id === 200 ? t.value.englishTag : id === 201 ? t.value.chineseTag : String(id))
      options.set(systemTag(id), name)
    }
    for (const key of entry.album.customTagKeys) {
      const name = entry.source.tags[key]?.l10nName[localeIndex[locale.value]] ?? entry.source.tags[key]?.l10nName['0'] ?? key.split('/').at(-1) ?? key
      options.set(sourceTag(entry.source.sourceName, key), props.allSources ? name + ' · ' + entry.source.name : name)
    }
  }
  return options
})
const sortOptions = computed(() => [
  { value: 'relevance', name: t.value.relevance, available: true },
  { value: 'published', name: t.value.published, available: props.entries.some(({album}) => album.publishedTimestamp !== undefined) },
  { value: 'rating', name: t.value.rating, available: props.entries.some(({album}) => albumRank(album,'rating',0,Date.now()/1000) !== undefined) },
  { value: 'popular', name: t.value.popular, available: props.entries.some(({album}) => albumRank(album,'popular',0,Date.now()/1000) !== undefined) },
])
const advancedSummary = computed(() => {
  const query = model.value
  return [
    query.minRating > 1 ? t.value.minRating + ' ' + query.minRating + ' ★' : '',
    query.minScenes > 0 ? t.value.minScenes + ' ' + query.minScenes : '',
    query.maxScenes > 0 ? t.value.maxScenes + ' ' + query.maxScenes : '',
    query.sources.length ? t.value.sourceLibrary + ' ' + query.sources.length : '',
    ...modes.flatMap(mode => query[mode].map(key => modeName.value[mode] + ': ' + (tagOptions.value.get(key) ?? key))),
  ].filter(Boolean).join(' · ')
})
function applyPreset(query: AlbumQuery) {
  model.value = { ...query, sources: [...query.sources], required: [...query.required], any: [...query.any], excluded: [...query.excluded] }
}
function addTag() {
  const key = tagToAdd.value
  if (!key) return
  const current = model.value
  model.value = {
    ...current,
    required: current.required.filter(value => value !== key),
    any: current.any.filter(value => value !== key),
    excluded: current.excluded.filter(value => value !== key),
    [tagMode.value]: [...current[tagMode.value].filter(value => value !== key), key],
  }
  tagToAdd.value = ''
}
function removeTag(mode: TagMode, key: string) {
  model.value = { ...model.value, [mode]: model.value[mode].filter(value => value !== key) }
}
function toggleSource(address: string) {
  const selected = model.value.sources
  model.value.sources = selected.includes(address) ? selected.filter(value => value !== address) : [...selected,address]
}
</script>

<template>
  <div class="catalog-controls">
    <div class="catalog-search">
      <label class="grow"><span class="sr-only">{{ t.searchAlbums }}</span>
        <input v-model.trim="model.name" :placeholder="t.searchAlbums" type="search" maxlength="160" />
      </label>
      <label class="sort-control"><span class="sr-only">{{ t.sortBy }}</span>
        <select v-model="model.sort" :aria-label="t.sortBy">
          <option v-for="option in sortOptions" :key="option.value" :value="option.value" :disabled="!option.available">{{ option.name }}</option>
        </select>
      </label>
    </div>
    <div class="category-tabs" :aria-label="t.category">
      <button type="button" class="chip" :aria-pressed="model.category === null" @click="model.category = null">{{ t.all }}</button>
      <button v-for="category in categories" :key="category" type="button" class="chip" :aria-pressed="model.category === category" @click="model.category = category">{{ t.categoryLabels[category] }}</button>
      <button v-if="hasActiveFilters" type="button" class="secondary compact" @click="model = emptyAlbumQuery()">{{ t.clearFilters }}</button>
    </div>
    <div v-if="presets.length" class="category-tabs preset-tabs" :aria-label="t.presets">
      <span>{{ t.presets }}</span>
      <button v-for="preset in presets" :key="preset.identity" type="button" class="chip" @click="applyPreset(preset.query)">{{ preset.name }}</button>
    </div>
    <details class="advanced-filters">
      <summary>{{ t.advanced }} <span v-if="advancedSummary" class="active-filter-summary">{{ advancedSummary }}</span></summary>
      <fieldset v-if="allSources && sources.length > 1">
        <legend>{{ t.allSources }}</legend>
        <label v-for="source in sources" :key="source.sourceName" class="source-choice">
          <input type="checkbox" :checked="model.sources.includes(source.sourceName)" @change="toggleSource(source.sourceName)" />{{ source.name || source.sourceName }}
        </label>
      </fieldset>
      <div class="range-filters">
        <label>{{ t.minRating }}
          <select v-model.number="model.minRating">
            <option v-for="rating in [1,2,3,4,5]" :key="rating" :value="rating">{{ rating === 1 ? t.unlimited : rating + ' ★' }}</option>
          </select>
        </label>
        <label>{{ t.minScenes }} <input v-model.number="model.minScenes" type="number" min="0" step="1" :placeholder="t.unlimited"
          :aria-invalid="invalidRange || undefined" :aria-describedby="invalidRange ? rangeHintId : undefined" /></label>
        <label>{{ t.maxScenes }} <input v-model.number="model.maxScenes" type="number" min="0" step="1" :placeholder="t.unlimited"
          :aria-invalid="invalidRange || undefined" :aria-describedby="invalidRange ? rangeHintId : undefined" /></label>
      </div>
      <p v-if="invalidRange" :id="rangeHintId" class="error" role="alert">{{ t.invalidSceneRange }}</p>
      <div v-if="tagOptions.size" class="tag-picker">
        <label><span class="sr-only">{{ t.tag }}</span><select v-model="tagToAdd">
          <option value="">{{ t.tag }}</option>
          <option v-for="[tag,name] in tagOptions" :key="tag" :value="tag">{{ name }}</option>
        </select></label>
        <label><span class="sr-only">{{ t.addTag }}</span><select v-model="tagMode">
          <option v-for="mode in modes" :key="mode" :value="mode">{{ modeName[mode] }}</option>
        </select></label>
        <button type="button" class="secondary compact" :disabled="!tagToAdd" @click="addTag">{{ t.addTag }}</button>
      </div>
      <div class="active-tags">
        <template v-for="mode in modes" :key="mode">
          <button v-for="key in model[mode]" :key="key" type="button" class="chip" @click="removeTag(mode,key)">
            {{ modeName[mode] }}: {{ tagOptions.get(key) ?? key }} ×
          </button>
        </template>
      </div>
    </details>
  </div>
</template>
