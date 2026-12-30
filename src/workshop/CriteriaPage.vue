<script setup lang="ts">
import { computed, ref, shallowRef, watch } from 'vue'
import { useLabels } from '../locales'
import Icon from '../ui/Icon.vue'
import { gallery } from './galleryLabels'
import { normalizeTitle, yieldToInput } from './query'

const props = defineProps<{
  label: string
  options?: ReadonlyMap<string, string>
  lookup?: string
  count?: number
}>()
const labels = useLabels({
  empty: ['没有匹配项', '沒有符合項目', 'No matches', '該当なし'],
})
const size = 24
const start = ref(0)
const text = ref('')
const term = computed(() => normalizeTitle(text.value))
const ids = shallowRef<string[]>([])
const hasNext = ref(false)
const end = computed(() => props.count === undefined ? start.value + ids.value.length :
  Math.min(props.count, start.value + size))
const more = computed(() => props.count === undefined ? hasNext.value : end.value < props.count)
const busy = ref(false)

// Search only the choices on this sheet. Never turn a single match into
// a filter or send typed names to the gallery's search and history.
watch(() => props.count, count => {
  if (count !== undefined && start.value >= count) start.value = Math.max(0, Math.ceil(count / size) - 1) * size
})
watch(() => props.lookup, lookup => { if (!lookup) text.value = '' })
watch([term, () => props.options], () => { start.value = 0 })
watch([term, () => props.options, start], async ([query, options, offset], _, cleanup) => {
  if (!options) return
  let cancelled = false
  cleanup(() => { cancelled = true })
  const found: string[] = []
  let matched = 0
  let scanned = 0
  let deadline = performance.now() + 6
  for (const [id, name] of options) {
    if (!query || normalizeTitle(name).includes(query)) {
      if (matched++ >= offset) found.push(id)
      if (found.length > size) break
    }
    if (++scanned % 32 === 0 && (scanned % 4096 === 0 || performance.now() >= deadline)) {
      if (!busy.value) ids.value = []
      busy.value = true
      await yieldToInput()
      if (cancelled) return
      deadline = performance.now() + 6
    }
  }
  hasNext.value = found.length > size
  ids.value = found.slice(0, size)
  busy.value = false
}, { immediate: true })

function key(event: KeyboardEvent) {
  if (event.key !== 'Escape' && event.key !== 'Enter') return
  if (event.isComposing || event.keyCode === 229) return
  if (event.key === 'Escape' && !text.value && !event.repeat) return
  event.preventDefault()
  event.stopPropagation()
  if (event.key === 'Escape' && !event.repeat) text.value = ''
}
</script>

<template>
  <input v-if="lookup" v-model="text" class="field lookup" type="search" autocomplete="off"
         maxlength="160" :aria-label="lookup" :placeholder="lookup" @keydown="key">
  <div v-if="start || more" class="spread pages">
    <button class="icon-button" type="button" :aria-label="label + ' · ' + gallery.previous"
            :aria-disabled="busy || !start" @click="!busy && start && (start -= size)"><Icon name="left" /></button>
    <span role="status">{{ busy ? '…' : (start + 1) + '–' + end }}</span>
    <button class="icon-button" type="button" :aria-label="label + ' · ' + gallery.next"
            :aria-disabled="busy || !more" @click="!busy && more && (start += size)"><Icon name="right" /></button>
  </div>
  <p v-else-if="options && !ids.length && !busy" class="muted" role="status">{{ labels.empty }}</p>
  <slot :ids="ids" :start="start" :end="end" />
</template>

<style scoped>
.lookup { margin-bottom: 6px }
.pages { font-variant-numeric: tabular-nums }
.pages [aria-disabled=true] { opacity: .45 }
</style>
