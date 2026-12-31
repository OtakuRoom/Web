<script setup lang="ts">
import { computed, nextTick, onMounted, ref, shallowRef, watch } from 'vue'
import { personalScope } from '../account/personalScope'
import type { SourceView } from '../app/runtime'
import { t } from '../locales'
import Icon from '../ui/Icon.vue'
import PresetDialog from './PresetDialog.vue'
import { filters, presetTitles } from './presetLabels'
import type { PresetBook, PresetRead, SavedPreset } from './presets'
import type { AlbumEntry, CategoryKey } from './query'

const props = defineProps<{
  category: CategoryKey
  current: () => SourceView[]
  views: SourceView[]
  entries: AlbumEntry[]
  enabled: SavedPreset[]
  selection?: string
  book: PresetRead
}>()
const emit = defineEmits<{ select: [id?: string]; read: []; update: [book: PresetBook] }>()
const strip = ref<HTMLElement>()
const editButton = ref<HTMLButtonElement>()
const opening = ref(false)
const original = shallowRef<PresetBook>()
const names = computed(() => presetTitles(props.enabled, props.views))
function open() {
  if (!personalScope.value) return
  emit('read')
  opening.value = true
  void nextTick(() => {
    if (opening.value && typeof props.book !== 'string') original.value = props.book
  })
}
function retry(event: MouseEvent) {
  const owner = personalScope.value
  if (!owner) return
  if (opening.value) return open()
  const control = event.currentTarget as HTMLButtonElement
  const focused = document.activeElement === control
  const parent = strip.value
  const selection = props.selection
  emit('read')
  if (focused && parent) void nextTick(() => {
    if (personalScope.value !== owner || strip.value !== parent || props.selection !== selection ||
        control.isConnected || document.activeElement !== document.body) return
    const restored = selection ? parent.querySelector<HTMLButtonElement>('[aria-pressed=true]') : null
    const target = restored ?? editButton.value
    target?.focus({ preventScroll: true })
  })
}
function close() {
  opening.value = false
  original.value = undefined
}
watch(personalScope, close, { flush: 'sync' })

function reveal() {
  const parent = strip.value
  const active = parent?.querySelector<HTMLElement>('[aria-pressed=true]')
  if (!parent || !active) return
  // Do not move the page when restoring a category from browser history.
  const container = parent.getBoundingClientRect()
  const box = active.getBoundingClientRect()
  if (box.left < container.left) parent.scrollLeft += box.left - container.left - 4
  else if (box.right > container.right) parent.scrollLeft += box.right - container.right + 4
}
onMounted(reveal)
watch([() => props.selection, names], reveal, { flush: 'post' })
</script>

<template>
  <div class="preset-bar">
    <div ref="strip" class="presets" role="group" :aria-label="filters.title">
      <button type="button" class="button" :aria-pressed="!selection" @click="emit('select')">
        <Icon v-if="!selection" name="check" :size="16" />{{ filters.all }}
      </button>
      <button v-for="item in enabled" :key="item.id" type="button" class="button" :title="names.get(item.id)"
              :aria-pressed="selection === item.id" @click="emit('select', item.id)">
        <Icon v-if="selection === item.id" name="check" :size="16" />
        <span class="ellipsis" dir="auto">{{ names.get(item.id) }}</span>
      </button>
    </div>
    <button ref="editButton" type="button" class="button edit-presets" :aria-label="filters.edit" :title="filters.edit" :disabled="!personalScope"
            aria-haspopup="dialog" @click="open">
      <Icon name="edit" :size="19" /><span>{{ filters.edit }}</span>
    </button>
    <slot />
  </div>
  <div v-if="personalScope && !original && typeof book === 'string'" class="row problem" role="alert">
    <span>{{ filters[book] }}</span>
    <button type="button" class="button" @click="retry">{{ t.retry }}</button>
    <button v-if="opening" type="button" class="icon-button" :aria-label="t.close" @click="close"><Icon name="close" /></button>
  </div>
  <PresetDialog v-if="original" :category="category" :initial="original" :current="current" :views="views" :entries="entries"
                @update="emit('update', $event)" @close="close" />
</template>

<style scoped>
.preset-bar { display: flex; align-items: center; gap: 4px; margin-block: 4px }
.presets { display: flex; gap: 5px; flex: 1; min-width: 0; overflow-x: auto; overscroll-behavior-inline: contain; scrollbar-width: thin }
.presets .button { flex: none; max-width: min(100%, 20em); padding: 6px 14px; white-space: nowrap; color: var(--ink); font-size: 14px }
.presets .button:focus-visible { outline-offset: -3px }
.presets [aria-pressed=true] { font-weight: 600; background: var(--tonal); color: var(--on-tonal) }
.edit-presets { padding-inline: 12px; white-space: nowrap }
.problem { gap: 4px; font-size: 14px; color: var(--danger) }
.problem .button, .problem .icon-button { flex: none }
@media (max-width: 630px) {
  .edit-presets { padding-inline: 0; width: 44px }
  .edit-presets span { display: none }
}
</style>
