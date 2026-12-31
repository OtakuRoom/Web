<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { PublicScene } from '../app/runtime'
import { t, useLabels } from '../locales'
import Icon from '../ui/Icon.vue'
import Sheet from '../ui/Sheet.vue'
import { gallery } from './galleryLabels'

const props = defineProps<{
  scenes: readonly PublicScene[]
  matches: readonly { index: number }[]
  last?: number
}>()
const emit = defineEmits<{ jump: [identity: string]; random: [] }>()
const labels = useLabels({
  bookmark: ['书签', '書籤', 'Bookmark', 'しおり'],
  recent: ['最近阅读：', '最近閱讀：', 'Last read: ', '前回の閲覧：'],
  reset: ['定位时清除筛选', '定位時清除篩選', 'Jumping clears filters', '移動時に絞り込みを解除'],
  page: ['书签分页', '書籤分頁', 'Bookmark pages', 'しおりのページ'],
  random: ['随机定位场景', '隨機定位場景', 'Locate a random scene', 'ランダムなシーンカードを表示'],
})
const trigger = ref<HTMLButtonElement>()
const panel = ref<HTMLElement>()
const open = ref(false)
const page = ref(0)
const pageSize = 48
// Use published positions, including duplicate titles and numeric bookmarks.
const marks = computed(() => {
  const indices: number[] = []
  props.scenes.forEach((scene, index) => { if (scene.bookmark) indices.push(index) })
  return indices
})
const pages = computed(() => Math.ceil(marks.value.length / pageSize))
const lastRead = computed(() => props.last !== undefined && props.scenes[props.last] ? props.last : undefined)
const available = computed(() => marks.value.length > 0 || lastRead.value !== undefined)
const visible = computed(() => props.matches.length === props.scenes.length
  ? undefined : new Set(props.matches.map(item => item.index)))

// Another tab can remove the last entry. Undo should restore the button only.
watch(available, value => { if (!value) open.value = false })

function entry(index: number, recent = false) {
  const scene = props.scenes[index]
  const number = t.value.scene + ' ' + (index + 1)
  const title = recent ? labels.value.recent + (index + 1) + '/' + props.scenes.length : scene.bookmark
  const hidden = visible.value && !visible.value.has(index)
  const name = [!recent && number, title, hidden && labels.value.reset].filter(Boolean).join(' · ')
  return { identity: scene.identity, recent, number, title, hidden, name }
}

const entries = computed(() => {
  const start = page.value * pageSize
  const rows = marks.value.slice(start, start + pageSize).map(index => entry(index))
  if (lastRead.value !== undefined) rows.unshift(entry(lastRead.value, true))
  return rows
})

function changePage(next: number) {
  if (next < 0 || next >= pages.value) return
  page.value = next
  // Scroll only the Sheet content, keeping the album and pager in place.
  panel.value?.parentElement?.scrollTo({ top: 0, behavior: 'instant' })
}

function jump(identity: string) {
  open.value = false
  emit('jump', identity)
}

function random() {
  open.value = false
  emit('random')
}
</script>

<template>
  <template v-if="available">
    <button ref="trigger" class="button bookmark-trigger" type="button" aria-haspopup="dialog"
            :aria-expanded="open" :aria-label="marks.length ? labels.bookmark + ' ' + marks.length : labels.bookmark"
            @click="open = true">
      {{ labels.bookmark }}<span v-if="marks.length">{{ marks.length }}</span>
    </button>
    <Sheet v-if="open" :anchor="trigger" :title="labels.bookmark" @close="open = false">
      <div ref="panel">
        <button v-if="matches.length > 1" class="list-row bookmark" type="button" @click="random">
          <Icon name="random" :size="21" /><span>{{ labels.random }}</span>
        </button>
        <nav v-if="pages > 1" class="spread bookmark-pages" :aria-label="labels.page">
          <button type="button" class="icon-button" :aria-label="gallery.previous" :aria-disabled="!page"
                  @click="changePage(page - 1)"><Icon name="left" /></button>
          <select :aria-label="labels.page" :value="page" @change="changePage(Number(($event.target as HTMLSelectElement).value))">
            <option v-for="n in pages" :key="n" :value="n - 1">
              {{ (n - 1) * pageSize + 1 }}–{{ Math.min(n * pageSize, marks.length) }} / {{ marks.length }}
            </option>
          </select>
          <button type="button" class="icon-button" :aria-label="gallery.next" :aria-disabled="page + 1 >= pages"
                  @click="changePage(page + 1)"><Icon name="right" /></button>
        </nav>
        <button v-for="item in entries" :key="(item.recent ? 'last-' : 'mark-') + item.identity" type="button"
                class="list-row bookmark" :class="{ recent: item.recent }" :aria-label="item.name"
                :title="item.title" @click="jump(item.identity)">
          <Icon v-if="item.recent" name="history" :size="18" />
          <span v-else class="number">{{ item.number }}</span>
          <span class="label">
            <span dir="auto" class="title">{{ item.title }}</span>
            <small v-if="item.hidden">{{ labels.reset }}</small>
          </span>
        </button>
      </div>
    </Sheet>
  </template>
  <button v-else-if="matches.length > 1" class="icon-button" type="button" :aria-label="labels.random" :title="labels.random" @click="random">
    <Icon name="random" :size="21" />
  </button>
</template>

<style scoped>
.bookmark-trigger { padding-inline: 12px; gap: 6px }
.bookmark-trigger span {
  border-radius: 12px; padding-inline: 6px; font-size: 12px; line-height: 20px;
  background: var(--tonal); color: var(--on-tonal); font-variant-numeric: tabular-nums;
}
.bookmark-pages {
  position: sticky; top: -6px; z-index: 1; padding-block: 5px; margin-bottom: 4px;
  background: var(--surface); color: var(--primary); border-bottom: 1px solid var(--line);
}
.bookmark-pages select {
  min-height: 44px; text-align: center; font-variant-numeric: tabular-nums;
  color: var(--ink); background: var(--surface); border-radius: 8px;
}
.bookmark { min-height: 48px; padding: 8px; gap: 10px; scroll-margin-top: 60px }
.bookmark.recent { color: var(--on-tonal); background: var(--tonal); font-weight: 600; margin-bottom: 6px }
.number { flex: none; font-size: 13px; color: var(--muted); font-variant-numeric: tabular-nums }
.label { min-width: 0; overflow-wrap: anywhere }
.title { display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden }
.bookmark small { display: block; color: var(--primary); font-weight: 500; margin-top: 2px }
@container (max-width: 280px) {
  .bookmark-trigger { flex-direction: column; padding: 2px; gap: 0; font-size: 13px }
}
</style>
