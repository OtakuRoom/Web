<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import MediaGrid from './MediaGrid.vue'
import CardArtwork from './CardArtwork.vue'
import { loadAlbumCover } from './browse-content'
import { t, locale } from './i18n'
import type { AlbumEntry } from './album-query'

const props = defineProps<{ entries: readonly AlbumEntry[]; showSource?: boolean; emptyText?: string; limit?: number }>()
const emit = defineEmits<{ more: [] }>()
const route = useRoute()
const dates = computed(() => new Intl.DateTimeFormat(
  {cn:'zh-Hans',tw:'zh-Hant',ja:'ja',en:'en'}[locale.value], {dateStyle:'medium'},
))
const more = ref<HTMLButtonElement>()
const visible = computed(() => props.entries.slice(0, props.limit))

// A focused button stays put until activated. It also works without IntersectionObserver.
watch(more, (button, _, cleanup) => {
  if (!button || !('IntersectionObserver' in window)) return
  const observer = new IntersectionObserver(entries => {
    if (entries.at(-1)?.isIntersecting && button === more.value && button !== document.activeElement) emit('more')
  }, { rootMargin: '0px 0px 600px' })
  observer.observe(button)
  cleanup(() => observer.disconnect())
})

async function showMore() {
  const list = more.value?.previousElementSibling
  const start = visible.value.length
  emit('more')
  await nextTick()
  const first = list?.children[start]?.querySelector<HTMLAnchorElement>('.gallery-link')
  first?.focus({ preventScroll: true })
  first?.scrollIntoView({ block: 'center' })
}
</script>

<template>
  <MediaGrid v-if="entries.length" class="gallery-grid album-grid">
    <li v-for="({ album, source }, index) in visible" :key="source.sourceName + ':' + album.ipfsHash"
      v-memo="[album, source, index, entries.length, locale, showSource, route.query._invitation]"
      class="gallery-card" :aria-posinset="index + 1" :aria-setsize="entries.length">
      <CardArtwork kind="album" :cover-cid="album.ipfsHash" :label="album.name" :load="signal => loadAlbumCover(album, signal)" />
      <RouterLink :to="{ name: 'album', params: { cid: album.ipfsHash }, query: { source: source.sourceName, _invitation: route.query._invitation } }" class="gallery-link">
        <div class="card-meta">
          <strong>{{ album.name }}</strong>
          <span class="card-detail"><span>{{ t.sceneCount(album.sceneNum) }}</span><span v-if="album.rating !== undefined">{{ album.rating.toFixed(1) }} ★</span></span>
          <span v-if="album.publishedTimestamp && album.publishedTimestamp > 0 && album.publishedTimestamp <= 8.64e12">{{ dates.format(album.publishedTimestamp * 1000) }}</span>
          <span v-if="showSource">{{ source.name || source.sourceName }}</span>
        </div>
      </RouterLink>
    </li>
  </MediaGrid>
  <div v-else class="empty-state" role="status"><p>{{ emptyText ?? t.noResults }}</p></div>
  <!-- Reobserve after an append, even when fast scrolling kept the end in view. -->
  <button v-if="visible.length < entries.length" :key="visible.length" ref="more" type="button" class="album-more secondary" @click="showMore">
    {{ t.showMoreAlbums }} · {{ visible.length }} / {{ entries.length }}
  </button>
</template>
