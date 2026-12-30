<script setup lang="ts">
import { computed } from 'vue'
import type { PublicationSource } from '../catalog/publications'
import { languageTag, t } from '../locales'
import Icon from '../ui/Icon.vue'
import { gallery } from './galleryLabels'
import { fileSize, publicationDate } from './metadataFormat'
import { systemLabel } from './tags'

const props = defineProps<{ source: PublicationSource; showTags?: boolean }>()
const format = computed(() => new Intl.NumberFormat(languageTag.value, { notation: 'compact', maximumFractionDigits: 1 }))
const date = computed(() => publicationDate(props.source.publishedTimestamp))
const size = computed(() => fileSize(props.source.sizeBytes))
// Source tags describe the collection. Each album has its own classifications.
const tags = computed(() => props.source.tagIds.map(systemLabel).filter(Boolean).join(' · '))
</script>

<template>
  <small v-if="date || size" class="source-date muted">{{ [date, size].filter(Boolean).join(' · ') }}</small>
  <span v-if="source.albumCount !== undefined || source.sceneCount !== undefined" class="source-facts">
    <span v-if="source.albumCount !== undefined" :title="t.album + ' ' + source.albumCount">
      <Icon name="book" :size="15" /><span class="sr-only">{{ t.album }}</span>{{ format.format(source.albumCount) }}
    </span>
    <span v-if="source.sceneCount !== undefined" :title="t.scene + ' ' + source.sceneCount">
      <Icon name="image" :size="15" /><span class="sr-only">{{ t.scene }}</span>{{ format.format(source.sceneCount) }}
    </span>
  </span>
  <small v-if="showTags && tags" class="source-tags muted">{{ gallery.sourceTags }} · {{ tags }}</small>
</template>

<style scoped>
.source-date { font-size: 12px; text-align: center }
.source-tags { flex-basis: 100%; font-size: 12px }
.source-facts, .source-facts > span { display: inline-flex; align-items: center; gap: 8px }
.source-facts { flex-wrap: wrap; justify-content: space-between; font-size: 12px; color: var(--muted) }
.source-facts > span { padding: 2px 6px; background-color: var(--soft); border-radius: 7px; gap: 4px }
.source-facts svg { color: var(--primary) }
</style>
