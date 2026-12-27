<script setup lang="ts">
import { computed } from 'vue'
import { albumPath } from '../app/links'
import type { PublicAlbum, PublicationSource } from '../catalog/publications'
import { t } from '../locales'
import { rememberArtwork } from '../records/edition'
import Artwork from '../ui/Artwork.vue'
import Icon from '../ui/Icon.vue'
import { categoryOptions } from './labels'
import PublicationLink from './PublicationLink.vue'

const props = defineProps<{ album: PublicAlbum; source: PublicationSource; place?: string }>()
const path = computed(() => albumPath(props.album.ipfsHash, props.source.sourceName))
const type = computed(() => categoryOptions.value.find(option =>
  option.id !== null && props.album.systemTagIds?.includes(option.id)))
</script>

<template>
  <article class="album-tile">
    <Artwork fill :album="album" />
    <div v-if="type || album.sceneNum" class="badges">
      <span v-if="type" class="ellipsis">{{ type.name }}</span>
      <span v-if="album.sceneNum" class="count" :title="t.scene + ' ' + album.sceneNum">
        <Icon :name="album.systemTagIds?.includes(1001) ? 'video' : album.systemTagIds?.includes(1000) ? 'attachment' : 'image'" :size="13" />{{ album.sceneNum }}
      </span>
    </div>
    <PublicationLink :to="path" :album="album" :source="source" class="card-meta gallery-link" :aria-label="[album.name || album.ipfsHash, album.sceneNum ? t.scene + ' ' + album.sceneNum : ''].filter(Boolean).join(' · ')" :data-place="(place ?? '') + path"
                     @click="rememberArtwork(album)">
      <strong>{{ album.name || album.ipfsHash }}</strong>
    </PublicationLink>
  </article>
</template>

<style scoped>
.album-tile {
  position: relative;
  overflow: hidden;
  border-radius: 8px;
  isolation: isolate;
  aspect-ratio: 4/5;
  min-width: 0;
  background: var(--soft);
}
.album-tile:has(a:hover) { box-shadow: var(--shadow) }
.album-tile:focus-within { outline: 3px solid var(--primary); outline-offset: 1px }
.badges {
  position: absolute;
  inset: 5px 5px auto;
  display: flex;
  align-items: center;
  gap: 4px;
  pointer-events: none;
}
.badges > span {
  font-size: 11px;
  font-weight: 550;
  color: #fff;
  background: #100c19b8;
  padding: 1px 5px;
  border-radius: 5px;
  line-height: 17px;
}
.count { flex: none; white-space: nowrap; display: inline-flex; align-items: center; gap: 3px; margin-left: auto }
.card-meta {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: flex-end;
  padding: 7px 8px;
  color: #fff;
  background: linear-gradient(to top, #090611db, #0906119e 19%, transparent 39%);
}
.card-meta strong {
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  overflow: hidden;
  font-size: 14px;
  line-height: 1.35;
  font-weight: 600;
  text-shadow: 0 1px 3px #000;
}
.album-tile:has(.thumbnail-retry) .card-meta { top: auto; min-height: 32%; background: #171221b8 }
@media (max-width: 380px) {
  .card-meta { padding: 5px }
  .card-meta strong { font-size: 13px }
  .badges > span { font-size: 10px }
}
</style>
