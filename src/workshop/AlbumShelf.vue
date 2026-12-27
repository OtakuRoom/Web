<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import Icon from '../ui/Icon.vue'
import AlbumTile from './AlbumTile.vue'
import { pathFor, type Shelf } from './gallery'
import { gallery } from './galleryLabels'
import type { AlbumEntry } from './query'

const props = defineProps<{ name: Shelf; title: string; albums: AlbumEntry[] }>()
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

function move(direction: number) {
  const el = strip.value
  if (!el || !el.firstElementChild) return
  const step = el.firstElementChild.clientWidth + parseFloat(getComputedStyle(el).columnGap)
  const count = Math.max(1, Math.floor(el.clientWidth / step))
  el.scrollBy({ left: direction * step * count })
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
        <AlbumTile :album="item.album" :source="item.source" :place="name" actions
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
  grid-auto-columns: clamp(162px, 15%, 196px);
  gap: 10px;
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
@media (prefers-reduced-motion: no-preference) {
  .album-strip { scroll-behavior: smooth }
}
@media (max-width: 720px) {
  .album-strip { gap: 8px }
}
@media (max-width: 540px) and (hover: none) {
  .icon-button { display: none }
}
</style>
