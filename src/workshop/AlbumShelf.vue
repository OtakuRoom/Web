<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { albumGridRatio } from '../app/preferences'
import Icon from '../ui/Icon.vue'
import AlbumTile from './AlbumTile.vue'
import { pathFor, type Shelf } from './gallery'
import { gallery } from './galleryLabels'
import type { AlbumEntry } from './query'

const props = defineProps<{
  name: Shelf
  title: string
  albums: AlbumEntry[]
  updates?: Set<string>
  canAct: (item: AlbumEntry) => boolean
}>()
defineEmits<{ all: []; more: [item: AlbumEntry, anchor: HTMLButtonElement] }>()
const strip = ref<HTMLUListElement>()
const before = ref(false)
const after = ref(false)
let observer: ResizeObserver | undefined

function measure() {
  const el = strip.value
  if (!el) return
  before.value = el.scrollLeft > 1
  after.value = el.scrollLeft + el.clientWidth < el.scrollWidth - 1
}

function spacing(el: HTMLUListElement) {
  return el.firstElementChild!.getBoundingClientRect().width + parseFloat(getComputedStyle(el).columnGap)
}

// Snap engines disagree when a resize briefly clamps the strip to its end.
// Keep the same leading album instead of the old pixel offset.
watch(albumGridRatio, async () => {
  const el = strip.value
  if (!el?.scrollLeft || !el.firstElementChild) return
  const column = Math.round(el.scrollLeft / spacing(el))
  await nextTick()
  if (el.isConnected && el.firstElementChild) el.scrollTo({ left: column * spacing(el), behavior: 'instant' })
}, { flush: 'sync' })

function move(direction: number) {
  const el = strip.value
  if (!el || !el.firstElementChild) return
  const step = spacing(el)
  const count = Math.max(1, Math.floor(el.clientWidth / step))
  const behavior = matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'
  el.scrollBy({ left: direction * step * count, behavior })
}

onMounted(() => {
  observer = new ResizeObserver(measure)
  observer.observe(strip.value!)
})
watch(() => props.albums.length, measure, { flush: 'post' })
onBeforeUnmount(() => observer?.disconnect())
</script>

<template>
  <section class="shelf">
    <div class="spread">
      <h2>{{ title }}</h2>
      <div class="row">
        <template v-if="before || after">
          <button class="icon-button" :aria-label="title + ' · ' + gallery.previous"
                  :aria-disabled="!before" @click="before && move(-1)"><Icon name="left" :size="20" /></button>
          <button class="icon-button" :aria-label="title + ' · ' + gallery.next"
                  :aria-disabled="!after" @click="after && move(1)"><Icon name="right" :size="20" /></button>
        </template>
        <button type="button" class="button" :data-place="'all-' + name" @click="$emit('all')">
          {{ gallery.seeAll }}<Icon name="right" :size="18" />
        </button>
      </div>
    </div>
    <ul ref="strip" class="album-strip" :data-shelf="name" :aria-label="title" @scroll.passive="measure">
      <li v-for="item of albums.slice(0, 12)" :key="pathFor(item)">
        <AlbumTile :album="item.album" :source="item.source" :place="name" :actions="canAct(item)" :newer="updates?.has(pathFor(item))"
                   @more="$emit('more', item, $event)" />
      </li>
    </ul>
  </section>
</template>

<style scoped>
.shelf { margin-top: 10px }
.row { gap: 2px }
.button { padding-inline: 10px 4px }
.album-strip {
  display: grid;
  grid-auto-flow: column;
  grid-auto-columns: var(--shelf-size);
  gap: var(--album-gap);
  list-style: none;
  overflow-x: auto;
  overscroll-behavior-inline: contain;
  margin: 0 -4px;
  padding: 4px;
  scroll-snap-type: x proximity;
  scroll-padding-inline: 4px;
  scrollbar-width: thin;
}
.album-strip li { scroll-snap-align: start }
@media (max-width: 540px) and (hover: none) {
  .icon-button { display: none }
}
</style>
