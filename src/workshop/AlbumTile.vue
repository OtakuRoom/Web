<script setup lang="ts">
import { computed } from 'vue'
import { albumPath } from '../app/links'
import type { PublicAlbum, PublicationSource } from '../catalog/publications'
import { t } from '../locales'
import { rememberArtwork } from '../catalog/snapshots'
import { labels } from '../records/labels'
import Artwork from '../ui/Artwork.vue'
import Icon from '../ui/Icon.vue'
import { categoryOptions } from './labels'
import PublicationLink from './PublicationLink.vue'

const props = defineProps<{ album: PublicAlbum; source: PublicationSource; place?: string; actions?: boolean; newer?: boolean }>()
defineEmits<{ more: [anchor: HTMLButtonElement] }>()
const title = computed(() => props.album.name || props.album.ipfsHash)
const path = computed(() => albumPath(props.album.ipfsHash, props.source.sourceName))
const type = computed(() => categoryOptions.value.find(option =>
  option.id !== null && props.album.systemTagIds?.includes(option.id)))
</script>

<template>
  <article class="album-tile" :class="{ newer }">
    <Artwork fill :album="album" />
    <div v-if="type || album.sceneNum" class="badges" :class="{ compact: actions }">
      <span v-if="type" class="ellipsis">{{ type.name }}</span>
      <span v-if="album.sceneNum" class="count" :title="t.scene + ' ' + album.sceneNum">
        <Icon :name="album.systemTagIds?.includes(1001) ? 'video' : album.systemTagIds?.includes(1000) ? 'attachment' : 'image'" :size="13" />{{ album.sceneNum }}
      </span>
    </div>
    <PublicationLink :to="path" :album="album" :source="source" class="card-meta gallery-link"
                     :aria-label="[newer && labels.viewAlbum, title, album.sceneNum ? t.scene + ' ' + album.sceneNum : '', newer && labels.newer].filter(Boolean).join(' · ')" :data-place="(place ?? '') + path"
                     @click="rememberArtwork(album, undefined, source.signedPath)">
      <strong>{{ title }}</strong>
      <span v-if="newer" class="edition-note">{{ labels.newer }}</span>
    </PublicationLink>
    <button v-if="actions" type="button" class="album-more" aria-haspopup="dialog"
            :aria-label="t.more + ' · ' + title" :title="t.more" :data-place="'more-' + (place ?? '') + path"
            @click="$emit('more', $event.currentTarget as HTMLButtonElement)">
      <Icon name="more" :size="28" />
    </button>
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
.album-tile.newer { overflow: visible; margin-block-end: 2.1rem }
.newer .card-meta { border-radius: inherit }
.edition-note {
  position: absolute;
  top: calc(100% + 4px);
  left: 0;
  right: 0;
  color: var(--primary);
  font-size: .78rem;
  line-height: 1.2;
  font-weight: 600;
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
.badges.compact { right: 44px; flex-wrap: wrap; gap: 2px }
.compact > span { padding-inline: 3px }
.compact .count { margin-left: 0; max-width: 100%; white-space: normal; gap: 2px }
.album-more {
  position: absolute;
  top: 0;
  right: 0;
  width: 44px;
  height: 44px;
  padding: 5px;
  align-items: flex-start;
  justify-content: flex-end;
  color: #fff;
}
.album-more svg { padding: 4px; border-radius: 50%; transform: rotate(90deg); background: #100c19c9 }
.album-more:is(:hover, :focus-visible) svg { background: #100c19 }
.album-more:focus-visible { outline: solid 2px transparent; outline-offset: -3px }
.album-more:focus-visible svg { box-shadow: 0 0 0 2px #fff, 0 0 0 4px #100c19 }
@media (min-width: 721px) and (hover: hover) and (pointer: fine) and (not (any-pointer: coarse)) {
  .album-tile:not(:hover, :focus-within) .album-more { opacity: 0; pointer-events: none }
}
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
/* Keep the full retry target between the corner controls and the title. */
.album-tile:has(.thumbnail-retry) .card-meta { top: auto; min-height: min(32%, 52px); padding-block: 3px; background: #171221b8 }
@container (height < 200px) {
  .album-tile :deep(.card-artwork:has(.thumbnail-retry) > :is(svg, span)) { position: absolute; clip-path: inset(50%) }
}
@media (max-width: 380px) {
  .card-meta { padding: 5px }
  .card-meta strong { font-size: 13px }
  .badges > span { font-size: 10px }
}
</style>
