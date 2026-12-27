<script setup lang="ts">
import { useRoute } from 'vue-router'
import MediaGrid from './MediaGrid.vue'
import CardArtwork from './CardArtwork.vue'
import { loadAlbumCover } from './browse-content'
import { t, locale } from './i18n'
import type { AlbumEntry } from './album-query'

defineProps<{ entries: readonly AlbumEntry[]; showSource?: boolean; emptyText?: string }>()
const route = useRoute()
function publishedDate(seconds: number) {
  return new Intl.DateTimeFormat({cn:'zh-Hans',tw:'zh-Hant',ja:'ja',en:'en'}[locale.value], {dateStyle:'medium'}).format(seconds * 1000)
}
</script>

<template>
  <MediaGrid v-if="entries.length" class="gallery-grid album-grid">
    <li v-for="{ album, source } in entries" :key="source.sourceName + ':' + album.ipfsHash" class="gallery-card">
      <CardArtwork kind="album" :cover-cid="album.ipfsHash" :label="album.name" :load="signal => loadAlbumCover(album, signal)" />
      <RouterLink :to="{ name: 'album', params: { cid: album.ipfsHash }, query: { source: source.sourceName, _invitation: route.query._invitation } }" class="gallery-link">
        <div class="card-meta">
          <strong>{{ album.name }}</strong>
          <span class="card-detail"><span>{{ album.sceneNum }} {{ t.scenes }}</span><span v-if="album.rating !== undefined">{{ album.rating.toFixed(1) }} ★</span></span>
          <span v-if="album.publishedTimestamp && album.publishedTimestamp > 0 && album.publishedTimestamp <= 8.64e12">{{ publishedDate(album.publishedTimestamp) }}</span>
          <span v-if="showSource">{{ source.name || source.sourceName }}</span>
        </div>
      </RouterLink>
    </li>
  </MediaGrid>
  <div v-else class="empty-state" role="status"><p>{{ emptyText ?? t.noResults }}</p></div>
</template>
