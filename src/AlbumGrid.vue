<script setup lang="ts">
import { useRoute } from 'vue-router'
import CardArtwork from './CardArtwork.vue'
import { loadAlbumCover } from './browse-content'
import { t } from './i18n'
import type { AlbumEntry } from './album-query'

defineProps<{ entries: readonly AlbumEntry[]; showSource?: boolean }>()
const route = useRoute()
</script>

<template>
  <ul v-if="entries.length" class="gallery-grid album-grid">
    <li v-for="{ album, source } in entries" :key="source.sourceName + ':' + album.ipfsHash" class="gallery-card">
      <CardArtwork kind="album" :label="album.name" :load="signal => loadAlbumCover(album, signal)">
        <span class="artwork-badge">{{ album.sceneNum }} P</span>
      </CardArtwork>
      <RouterLink :to="{ name: 'album', params: { cid: album.ipfsHash }, query: { source: source.sourceName, _invitation: route.query._invitation } }" class="gallery-link">
        <div class="card-meta">
          <strong>{{ album.name }}</strong>
          <span>{{ album.sceneNum }} {{ t.scenes }}<template v-if="album.rating !== undefined"> · {{ album.rating.toFixed(1) }} ★</template></span>
          <span v-if="showSource">{{ source.name || source.sourceName }}</span>
        </div>
      </RouterLink>
    </li>
  </ul>
  <div v-else class="empty-state"><p>{{ t.noResults }}</p></div>
</template>
