<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch, type ObjectDirective } from 'vue'
import type { PublicScene, SceneContent } from '../app/runtime'
import { t } from '../locales'
import { recordPreview } from '../records/artwork'
import type { LibraryEntry } from '../records/storage'
import Artwork from '../ui/Artwork.vue'
import Icon from '../ui/Icon.vue'
import { labels } from './labels'
import { isOrdinaryScene } from './browseIntent'
import { attachmentParentKeys, attachmentRows, visualMedia, type ReaderAction } from './state'

const props = defineProps<{
  scenes: readonly PublicScene[]
  visits?: readonly LibraryEntry[]
  sceneIndex: number
  index: number
  content?: SceneContent
}>()
const emit = defineEmits<{ scene: [index: number, event: MouseEvent]; select: [index: number] }>()
const pane = ref<HTMLElement>()
const files = computed(() => props.content?.layout === 'attachment')
const pages = computed(() => props.content?.actions ?? [])
const multiple = computed(() => pages.value.length > 1 || files.value)
const browse = ref(!multiple.value)
const expanded = ref(new Set<string>())
const folders = computed(() => attachmentRows(pages.value, expanded.value))
const count = 48
const section = ref(Math.floor(props.sceneIndex / count))
const first = computed(() => count * section.value)
const all = computed(() => props.visits ?? props.scenes)
const scenes = computed(() => all.value.slice(first.value, first.value + count).map(item =>
  'path' in item
    ? { key: item.path, title: item.title || t.value.scene, preview: recordPreview(item.path) }
    : { key: item.identity, title: item.bookmark || item.identity, preview: { scene: item } },
))

function possibleOrdinary(n: number) {
  return props.visits ? !!props.visits[n] : isOrdinaryScene(props.scenes[n])
}
function toggle(key: string) {
  if (expanded.value.has(key)) expanded.value.delete(key)
  else expanded.value.add(key)
}
function icon(page: ReaderAction) {
  if (page.problem) return 'alert'
  if (page.video) return 'video'
  if (!page.media) return 'image'
  const type = visualMedia(page.media.type)
  return type === 'unsupported' ? 'alert' : type
}
function preview(page: ReaderAction) {
  return page.thumbnail ?? (page.media && visualMedia(page.media.type) === 'image' ? page.media : undefined)
}

const thumbs = new WeakMap<HTMLImageElement, () => void>()
function loadThumb(image: HTMLImageElement, blob?: Blob) {
  thumbs.get(image)?.()
  if (!blob) return
  let url = ''
  function release() {
    if (!url) return
    image.removeAttribute('src')
    URL.revokeObjectURL(url)
    url = ''
  }
  const observer = new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting) return release()
    url ||= URL.createObjectURL(blob)
    image.src = url
  }, { rootMargin: '96px' })
  observer.observe(image)
  thumbs.set(image, () => { observer.disconnect(); release() })
}
const vPreview: ObjectDirective<HTMLImageElement, Blob | undefined> = {
  mounted: (image, binding) => loadThumb(image, binding.value),
  updated: (image, { value, oldValue }) => { if (value !== oldValue) loadThumb(image, value) },
  unmounted: image => thumbs.get(image)?.(),
}

async function reveal() {
  if (browse.value) section.value = Math.floor(props.sceneIndex / count)
  else for (const key of attachmentParentKeys(pages.value[props.index])) expanded.value.add(key)
  await nextTick()
  pane.value?.querySelector('[aria-current=true]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
}
watch([() => props.index, () => props.sceneIndex, browse, multiple], reveal)
watch(multiple, value => { browse.value = !value })
onMounted(reveal)
</script>

<template>
  <div class="reader-list">
    <div v-if="multiple" class="mode row">
      <button :aria-pressed="!browse" @click="browse = false">{{ files ? labels.attachment : labels.pageList }}</button>
      <button :aria-pressed="browse" @click="browse = true">{{ t.scene }}</button>
    </div>
    <slot v-if="!browse || !multiple" />
    <div ref="pane" class="entries">
      <template v-if="browse || !multiple">
        <div v-if="all.length > count" class="spread list-page">
          <button class="icon-button" :aria-label="t.back" :disabled="!section" @click="section--"><Icon name="left" /></button>
          <span>{{ first + 1 }}–{{ first + scenes.length }} / {{ all.length }}</span>
          <button class="icon-button" :aria-label="labels.next" :disabled="first + count >= all.length" @click="section++"><Icon name="right" /></button>
        </div>
        <div v-for="(scene, i) of scenes" :key="scene.key" class="scene-row">
          <div class="thumb">
            <Artwork v-if="scene.preview" v-bind="scene.preview" />
            <Icon v-else name="history" />
          </div>
          <button :aria-current="first + i === sceneIndex" :data-intent="'go-scene-' + scene.key" :data-browse-entry="possibleOrdinary(first + i) || undefined" @click="emit('scene', first + i, $event)">
            <span>{{ first + i + 1 }}</span>{{ scene.title }}
          </button>
        </div>
      </template>
      <template v-else-if="files">
        <button v-for="row of folders" :key="row.key" class="file"
                :style="{ paddingInlineStart: Math.min(6, row.depth) * 12 + 8 + 'px' }"
                :aria-current="row.action === index" :aria-expanded="row.folder ? expanded.has(row.key) : undefined"
                @click="row.action === undefined ? toggle(row.key) : emit('select', row.action)">
          <Icon :name="row.action === undefined ? (expanded.has(row.key) ? 'down' : 'right') : icon(pages[row.action])" :size="19" />
          <Icon v-if="row.folder" name="folder" :size="19" />{{ row.name }}
        </button>
      </template>
      <div v-else class="thumb-grid">
        <button v-for="(item, i) of pages" :key="item.id" class="reader-thumb" :aria-current="index === i"
                :aria-label="item.label || labels.page.replace('{n}', String(i + 1))" @click="emit('select', i)">
          <img v-if="preview(item)" v-preview="preview(item)" alt="" decoding="async" draggable="false">
          <Icon v-else :name="icon(item)" />
          <span>{{ i + 1 }}</span>
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.reader-list { display: flex; flex-direction: column; height: 100%; min-height: 0; }
.mode { padding: 4px; gap: 4px; }
.mode button { flex: 1; min-height: 44px; border-radius: 22px; }
.mode [aria-pressed=true], [aria-current=true] { background: var(--tonal); color: var(--on-tonal); font-weight: 650; }
.entries { flex: 1; overflow: auto; overscroll-behavior: contain; font-size: .94rem; padding: 4px; }
.thumb-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(70px, 1fr)); gap: 6px; }
.reader-thumb { aspect-ratio: 4 / 5; background: var(--soft); overflow: hidden; position: relative; border-radius: 6px; }
.reader-thumb[aria-current=true] { border: 3px solid var(--primary); }
.reader-thumb span { position: absolute; color: white; background: #000b; inset: auto 3px 3px auto; padding: 0 6px; border-radius: 4px; }
.reader-thumb img { width: 100%; height: 100%; object-fit: cover; }
.file, .scene-row button { width: 100%; min-height: 48px; justify-content: start; padding: 8px; text-align: start; border-radius: 8px; }
.scene-row { display: flex; align-items: center; gap: 6px; position: relative; margin: 4px 0; }
.scene-row button { min-height: 56px; }
.scene-row button::after { content: ''; position: absolute; inset: 0; }
.scene-row button span { font-size: 12px; min-width: 2em; text-align: center; }
.thumb { display: grid; place-items: center; width: 60px; height: 56px; flex: none; border-radius: 6px; }
.list-page { position: sticky; top: 0; padding: 2px; background: var(--surface); z-index: 4; font-variant-numeric: tabular-nums; }
</style>
