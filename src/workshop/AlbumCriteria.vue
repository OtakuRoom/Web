<script lang="ts">
import type { AlbumQuery } from './query'

export function validRange({ minScenes: min, maxScenes: max }: AlbumQuery): boolean {
  return [min, max].every(n => Number.isSafeInteger(n) && n >= 0) && (!max || max >= min)
}
</script>

<script setup lang="ts">
import { computed, nextTick, ref, useId, watch } from 'vue'
import type { PublicationSource } from '../catalog/publications'
import { locale, t, useLabels } from '../locales'
import Icon from '../ui/Icon.vue'
import { gallery } from './galleryLabels'
import { categoryOptions } from './labels'
import { systemTag, type AlbumEntry, type TagMode } from './query'
import { albumTagOptions } from './tags'

const props = defineProps<{
  sources: readonly PublicationSource[]
  entries: readonly AlbumEntry[]
  allSources?: boolean
  lockedTag?: string
}>()
const draft = defineModel<AlbumQuery>({ required: true })
const emit = defineEmits<{ apply: [] }>()
const labels = useLabels({
  unavailable: ['暂不可用', '暫時無法使用', 'Unavailable', '現在利用できません'],
  fixed: ['固定分类', '固定分類', 'Fixed category', '固定カテゴリ'],
})
const rangeId = useId()
const valid = computed(() => validRange(draft.value))
const bounds = ['minScenes', 'maxScenes'] as const
const modes = ['required', 'any', 'excluded'] as const
const mode = ref<TagMode>('required')
const selectedTag = ref('')
const tagField = ref<HTMLSelectElement>()
const ratingField = ref<HTMLSelectElement>()
const selectedSources = computed({
  get: () => draft.value.sources,
  set: sources => { draft.value = { ...draft.value, sources } },
})
const catalog = computed(() => new Map(props.sources.map(source => [source.sourceName, source])))
const missingSources = computed(() => draft.value.sources.filter(name => !catalog.value.has(name)))
const lockedName = computed(() => categoryOptions.value.find(item =>
  item.id !== null && systemTag(item.id) === props.lockedTag)?.name)
// Offer tags used by eligible albums. A source can also define labels
// that would leave readers with no matching works in this catalog.
const tags = computed(() => {
  const entries = props.entries.filter(({ source, album }) => album.sourceName === source.sourceName &&
    catalog.value.get(source.sourceName)?.signedPath === source.signedPath)
  const options = albumTagOptions(entries, locale.value, props.allSources)
  if (props.lockedTag) options.delete(props.lockedTag)
  return options
})
watch(tags, options => { if (!options.has(selectedTag.value)) selectedTag.value = '' })

// A saved condition can outlive the subscription. Keep it until explicitly
// removed, without displaying its original source or custom tag name.
const chips = computed(() => modes.flatMap(group => draft.value[group]
  .filter(id => group !== 'required' || id !== props.lockedTag)
  .map((id, index) => ({
    id, group, text: gallery.value[group] + ' · ' +
      ((id === props.lockedTag ? lockedName.value : tags.value.get(id)) ?? labels.value.unavailable + ' ' + (index + 1)),
  }))))

function remove(group: TagMode | 'sources', id: string) {
  draft.value = { ...draft.value, [group]: draft.value[group].filter(value => value !== id) }
  void nextTick(() => (tagField.value ?? ratingField.value)?.focus({ preventScroll: true }))
}
function assign() {
  const tag = selectedTag.value
  if (!tags.value.has(tag)) return
  const next = { ...draft.value }
  for (const group of modes) next[group] = next[group].filter(value => value !== tag)
  next[mode.value].push(tag)
  draft.value = next
  selectedTag.value = ''
  tagField.value?.focus({ preventScroll: true })
}
function updateBound(key: typeof bounds[number], event: Event) {
  const input = event.target as HTMLInputElement
  const value = !input.value && !input.validity.badInput ? 0 : input.valueAsNumber
  draft.value = { ...draft.value, [key]: value }
}
</script>

<template>
  <div class="stack criteria">
    <fieldset v-if="allSources && (sources.length > 1 || draft.sources.length)">
      <legend>{{ gallery.source }}</legend>
      <div class="source-options">
        <label v-for="source of sources" :key="source.sourceName" class="row">
          <input v-model="selectedSources" type="checkbox" :value="source.sourceName">
          <span>{{ source.name || source.sourceName }}</span>
        </label>
        <button v-for="(name, index) in missingSources" :key="name" type="button" class="tagged"
                @click="remove('sources', name)">
          <span class="sr-only">{{ t.remove }}</span>{{ t.source }} · {{ labels.unavailable }} {{ index + 1 }}
          <Icon name="close" :size="15" />
        </button>
      </div>
    </fieldset>
    <fieldset v-if="lockedTag || chips.length || tags.size">
      <legend>{{ gallery.tag }}</legend>
      <div v-if="lockedTag || chips.length" class="chips">
        <span v-if="lockedTag" class="tagged row">
          <Icon name="lock" :size="15" />{{ labels.fixed }} · {{ lockedName }}
        </span>
        <button v-for="chip in chips" :key="chip.group + ':' + chip.id" type="button" class="tagged"
                :aria-label="t.remove + ' ' + chip.text" @click="remove(chip.group, chip.id)">
          <span>{{ chip.text }}</span><Icon name="close" :size="15" />
        </button>
      </div>
      <template v-if="tags.size">
        <select ref="tagField" v-model="selectedTag" class="field" :aria-label="gallery.tag">
          <option value="">{{ t.select }}</option>
          <option v-for="[id, name] of tags" :key="id" :value="id">{{ name }}</option>
        </select>
        <div class="row assign">
          <select v-model="mode" class="field" :aria-label="gallery.addTag">
            <option v-for="key in modes" :key="key" :value="key">{{ gallery[key] }}</option>
          </select>
          <button type="button" class="button tonal" :disabled="!selectedTag" @click="assign">{{ gallery.addTag }}</button>
        </div>
      </template>
    </fieldset>
    <div class="limits">
      <label>{{ gallery.minRating }}
        <select ref="ratingField" class="field" :value="draft.minRating"
                @change="draft = { ...draft, minRating: Number(($event.target as HTMLSelectElement).value) }">
          <option v-for="n in 5" :key="n" :value="n">{{ n === 1 ? gallery.unlimited : '★ ' + n + '+' }}</option>
        </select>
      </label>
      <div class="range" @keydown.enter.prevent="valid && !$event.isComposing && emit('apply')">
        <label v-for="key in bounds" :key="key">{{ gallery[key] }}
          <input :value="draft[key] || ''" class="field" type="number" inputmode="numeric" min="0" placeholder="0"
                 :aria-invalid="!valid" :aria-describedby="valid ? undefined : rangeId" @input="updateBound(key, $event)">
        </label>
      </div>
    </div>
    <p v-if="!valid" :id="rangeId" class="danger" role="alert">{{ gallery.range }}</p>
  </div>
</template>

<style scoped>
fieldset, legend { min-width: 0; padding: 0; margin: 0; border: 0 }
legend { margin-bottom: 6px; font-weight: 600 }
.chips { display: flex; flex-wrap: wrap; gap: 5px; margin-bottom: 6px }
.tagged {
  min-height: 44px; min-width: 44px; max-width: 100%; padding: 6px 12px; border-radius: 14px;
  background: var(--tonal); color: var(--on-tonal); font-size: 14px; font-weight: 600
}
.source-options { max-height: 176px; overflow: auto }
.source-options label { min-height: 44px }
.source-options input { width: 18px; height: 18px; flex: none }
.assign { margin-top: 8px }
.assign .button { flex: none }
.limits, .range { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; align-items: end }
.limits { grid-template-columns: minmax(0, 1fr) minmax(0, 2fr) }
label .field { margin-top: 6px }
@media (max-width: 540px) {
  .limits { grid-template-columns: minmax(0, 1fr) }
}
</style>
