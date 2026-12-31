<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import { accountRevision } from '../account/browser'
import { personalScope } from '../account/personalScope'
import type { SourceView } from '../app/runtime'
import { fixedSources } from '../catalog/subscriptions'
import { t } from '../locales'
import Icon from '../ui/Icon.vue'
import Sheet from '../ui/Sheet.vue'
import { publishedFilters, subscribedPublishers, type PresetChoice } from './categoryFilters'
import PresetEditor from './PresetEditor.vue'
import { filters, presetTitles } from './presetLabels'
import { matchesCategory, maxEnabled, maxItems, savePresets, type PresetBook, type PresetChange, type SavedPreset } from './presets'
import type { AlbumEntry, CategoryKey } from './query'

const props = defineProps<{
  initial: PresetBook
  category: CategoryKey
  views: SourceView[]
  entries: AlbumEntry[]
  current: () => SourceView[]
}>()
const emit = defineEmits<{ update: [book: PresetBook]; close: [] }>()
const book = shallowRef(props.initial)
const sources = computed(() => props.views.map(view => view.source))
const custom = computed(() => book.value.items.filter(item => matchesCategory(item, props.category)))
const offers = computed(() => publishedFilters(props.current(), props.category, book.value))
const saved = computed(() => new Map(book.value.items.map(item => [item.id, item])))
const order = shallowRef<PresetChoice[]>((book.value.enabled[props.category] ?? []).map(id => ({ item: saved.value.get(id)! })))
const copies = computed(() => order.value.filter(entry => entry.source))
const names = computed(() => presetTitles([...custom.value, ...copies.value.map(row => row.item)], props.views))
const ordered = ref<HTMLOListElement>()
const editing = shallowRef<SavedPreset | 'new'>()
const editor = ref<InstanceType<typeof PresetEditor>>()
const add = ref<HTMLButtonElement>()
const busy = ref(false)
const waiting = ref(false)
const progress = ref<HTMLElement>()
const error = ref('')
const life = new AbortController()
let trigger: HTMLElement | undefined
watch([fixedSources, accountRevision, personalScope], () => { life.abort(); emit('close') }, { flush: 'sync' })
onBeforeUnmount(() => life.abort())

function sameChoice(a: PresetChoice, b: PresetChoice) {
  if (!a.source || !b.source) return a.item.id === b.item.id
  return a.source.sourceName === b.source.sourceName && a.item.publisher!.identity === b.item.publisher!.identity
}
function selected(choice: PresetChoice) {
  return order.value.some(row => sameChoice(row, choice))
}
function remove(at: number) {
  order.value = order.value.filter((_, index) => index !== at)
  error.value = ''
}
function focusOrder(target?: HTMLElement) {
  const control = target ?? add.value
  control?.focus({ preventScroll: true })
  control?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
}
function removeFromOrder(at: number) {
  remove(at)
  void nextTick(() => {
    const row = ordered.value?.children.item(Math.min(at, order.value.length - 1))
    focusOrder(row?.querySelector<HTMLButtonElement>('[data-remove]') ?? undefined)
  })
}
function move(at: number, direction: number, event: MouseEvent) {
  const control = event.currentTarget as HTMLButtonElement
  const next = [...order.value]
  const to = at + direction
  if (to < 0 || to >= next.length) return
  next.splice(to, 0, ...next.splice(at, 1))
  order.value = next
  void nextTick(() => focusOrder(control))
}
function toggle(entry: PresetChoice, target?: EventTarget | null) {
  if (target instanceof HTMLInputElement) target.checked = selected(entry)
  const index = order.value.findIndex(row => sameChoice(row, entry))
  if (index >= 0) return remove(index)
  if (order.value.length >= maxEnabled) {
    error.value = filters.value.orderLimit.replace('{maxCount}', String(maxEnabled))
  } else if (entry.source && book.value.items.length + copies.value.length >= maxItems) {
    error.value = filters.value.libraryLimit.replace('{maxCount}', String(maxItems))
  } else {
    error.value = ''
    order.value = [...order.value, entry]
  }
}
function edit(item: SavedPreset | 'new', event: MouseEvent) {
  error.value = ''
  trigger = event.currentTarget as HTMLElement
  editing.value = item
}
function back() {
  error.value = ''
  editing.value = undefined
  void nextTick(() => (trigger?.isConnected ? trigger : add.value)?.focus())
}
function close() {
  if (busy.value) return
  if (editor.value) editor.value.requestBack()
  else emit('close')
}
function escape(event: KeyboardEvent) {
  if (event.defaultPrevented || event.isComposing || event.keyCode === 229) return
  event.preventDefault()
  if (!event.repeat) close()
}

// A publisher choice is a copy of the signed definition the reader saw.
// If the catalog changed while waiting for the storage lock, recompute the offer.
function currentCopies() {
  if (!copies.value.length) return true
  const subscriptions = subscribedPublishers(true)
  return copies.value.every(choice => subscriptions.has(choice.source!.sourceName) && offers.value.some(offer =>
    sameChoice(choice, offer) && offer.source!.signedPath === choice.source!.signedPath))
}

async function save(change: PresetChange) {
  if (busy.value) return
  const control = document.activeElement
  busy.value = true
  error.value = ''
  // Brief writes should not resize the editor or interrupt keyboard input.
  const delay = window.setTimeout(() => {
    if (life.signal.aborted) return
    waiting.value = true
    void nextTick(() => {
      if (document.activeElement === document.body) progress.value?.focus({ preventScroll: true })
    })
  }, 350)
  const result = await savePresets(fixedSources.value, book.value, change, life.signal,
    change.kind === 'apply' ? currentCopies : undefined)
  window.clearTimeout(delay)
  waiting.value = false
  busy.value = false
  if (life.signal.aborted || result === 'aborted') return
  if (typeof result === 'string') {
    error.value = filters.value[result]
    await nextTick()
    if (control instanceof HTMLElement && control.isConnected && document.activeElement === document.body) {
      control.focus({ preventScroll: true })
    }
    return
  }
  book.value = result
  emit('update', result)
  if (change.kind === 'apply') return emit('close')
  // Library edits are immediate. Only enablement, ordering and imports wait for Done.
  order.value = order.value.flatMap(row => {
    if (row.source) return [row]
    const item = saved.value.get(row.item.id)
    return item ? [{ item }] : []
  })
  back()
  if (change.kind === 'create') toggle({ item: change.item })
}
function done() {
  void save({ kind: 'apply', category: props.category, ids: order.value.map(row => row.item.id),
    copies: copies.value.map(row => row.item) })
}
</script>

<template>
  <Sheet wide :title="editing === 'new' ? filters.add : filters.edit" class="preset-dialog" @close="close" @keydown.esc="escape">
    <PresetEditor v-if="editing" ref="editor" :item="editing === 'new' ? undefined : editing" :category="category"
                  :book="book" :busy="busy" :entries="entries" :sources="sources" @save="save" @back="back" />
    <div v-show="!editing" class="columns">
      <section>
        <div class="spread">
          <h3>{{ filters.saved }}</h3>
          <button ref="add" type="button" class="button" :disabled="busy" @click="edit('new', $event)">
            <Icon name="add" :size="18" />{{ filters.add }}
          </button>
        </div>
        <p v-if="!custom.length" class="muted">{{ filters.intro }}</p>
        <div v-for="item in custom" :key="item.id" class="row entry">
          <label>
            <input type="checkbox" :disabled="busy" :checked="selected({ item })" @change="toggle({ item }, $event.target)">
            <span dir="auto">{{ names.get(item.id) }}</span>
          </label>
          <button type="button" class="icon-button" :disabled="busy" :aria-label="t.edit + ' · ' + names.get(item.id)"
                  :title="t.edit" @click="edit(item, $event)"><Icon name="edit" :size="19" /></button>
        </div>
        <template v-if="offers.length">
          <h3>{{ t.subscribed }}</h3>
          <p class="muted">{{ filters.copy }}</p>
          <label v-for="entry in offers" :key="entry.key">
            <input type="checkbox" :disabled="busy" :checked="selected(entry)" @change="toggle(entry, $event.target)">
            <span dir="auto">{{ entry.item.title }} <small>{{ entry.source?.name || entry.source?.sourceName }}</small></span>
          </label>
        </template>
      </section>
      <section>
        <h3>{{ filters.enabled }} <small>{{ order.length }}</small></h3>
        <p v-if="!order.length" class="muted">{{ filters.empty }}</p>
        <ol ref="ordered">
          <li v-for="({ item }, index) of order" :key="item.id" class="row entry">
            <span dir="auto">{{ names.get(item.id) }}</span>
            <button type="button" class="icon-button" :aria-disabled="index === 0 || busy" :title="filters.earlier"
                    :aria-label="filters.earlier + ' · ' + names.get(item.id)" @click="!busy && move(index, -1, $event)"><Icon name="up" /></button>
            <button type="button" class="icon-button" :aria-disabled="index === order.length - 1 || busy" :title="filters.later"
                    :aria-label="filters.later + ' · ' + names.get(item.id)" @click="!busy && move(index, 1, $event)"><Icon name="down" /></button>
            <button type="button" class="icon-button" :disabled="busy" :title="t.remove"
                    :aria-label="t.remove + ' · ' + names.get(item.id)" data-remove @click="removeFromOrder(index)"><Icon name="close" :size="19" /></button>
          </li>
        </ol>
      </section>
    </div>
    <template v-if="!editing || waiting || error" #actions>
      <p v-if="waiting" ref="progress" class="row muted" role="status" tabindex="-1">
        <span class="spinner" />{{ filters.saving }}
      </p>
      <p v-else-if="error" class="problem" role="alert">{{ error }}</p>
      <template v-if="!editing">
        <button type="button" class="button" :disabled="busy" @click="close">{{ t.cancel }}</button>
        <button type="button" class="button primary" :disabled="busy" @click="done">{{ filters.done }}</button>
      </template>
    </template>
  </Sheet>
</template>

<style scoped>
.columns { display: grid; gap: 14px; font-size: .95rem }
section { min-width: 0; min-height: 0; padding-inline: 3px }
@media (min-height: 500px) {
  .columns { max-height: calc(100dvh - 188px - env(safe-area-inset-bottom)); grid-template-rows: minmax(0, 1fr) auto }
  section { overflow: auto; overscroll-behavior: contain; scroll-padding-block: 6px }
  section + section { max-height: 26dvh; border-block-start: 1px solid var(--line) }
}
h3 { font-size: 1rem; min-height: 44px; display: flex; gap: 8px; align-items: center }
ol { list-style: none; padding: 0; margin: 0 }
.entry { gap: 0 }
.entry > span, label { flex: 1; min-width: 0 }
label { display: flex; min-height: 44px; align-items: center; cursor: pointer; gap: 10px; padding: 5px }
label:hover { background: var(--pressed); border-radius: 8px }
input { width: 18px; height: 18px; flex: none }
span { overflow-wrap: anywhere }
small, .muted { color: var(--muted); font-size: .87rem; font-weight: normal }
small { display: block }
p[role] { flex: 1 0 100%; font-size: .9rem; max-height: 22dvh; overflow: auto }
.problem { color: var(--danger) }
@media (min-width: 660px) {
  .columns { grid-template-columns: 1fr 1fr; grid-template-rows: auto; gap: 18px }
  section + section { max-height: none; border-block-start: none; border-inline-start: 1px solid var(--line); padding-inline-start: 16px }
}
</style>
