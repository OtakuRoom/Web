<script setup lang="ts">
import { computed, ref } from 'vue'
import type { PublicationSource } from '../catalog/publications'
import { languageTag, useLabels } from '../locales'
import type { AlbumEntry } from './query'

const props = defineProps<{
  source: PublicationSource
  entries: readonly AlbumEntry[]
  eligible: (item: AlbumEntry) => boolean
}>()
const labels = useLabels({
  title: ['已加载相册的评分分布', '已載入相簿的評分分布', 'Rating distribution of loaded albums', '読み込み済みアルバムの評価分布'],
  count: ['仅计入有评分的相册，每本计一次。', '僅計入有評分的相簿，每本計一次。', 'Each album with a rating counts once.', '評価のあるアルバムを1件ずつ集計します。'],
  unavailable: ['当前没有可用相册评分。', '目前沒有可用相簿評分。', 'No album ratings are available.', '利用できるアルバムの評価がありません。'],
})
const open = ref(false)
const distribution = computed(() => {
  if (!open.value) return
  const counts = [0, 0, 0, 0, 0]
  for (const item of props.entries) {
    const rating = item.album.rating
    if (item.source !== props.source || !props.eligible(item) || typeof rating !== 'number' ||
        !Number.isFinite(rating) || rating <= 0 || rating > 5) continue
    counts[Math.ceil(rating) - 1]++
  }
  return counts
})
const format = computed(() => new Intl.NumberFormat(languageTag.value))
</script>

<template>
  <details class="source-rating-distribution" @toggle="open = ($event.target as HTMLDetailsElement).open">
    <summary>{{ labels.title }}</summary>
    <template v-if="distribution">
      <p class="muted">{{ labels.count }}</p>
      <dl v-if="distribution.some(count => count)">
        <div v-for="(count, index) in distribution" :key="index">
          <dt>{{ index ? index + ' < ★ ≤ ' + (index + 1) : '★ ≤ 1' }}</dt>
          <dd>{{ format.format(count) }}</dd>
        </div>
      </dl>
      <p v-else class="muted">{{ labels.unavailable }}</p>
    </template>
  </details>
</template>

<style scoped>
.source-rating-distribution { grid-column: 1 / -1; font-size: .875rem; color: var(--muted) }
summary { cursor: pointer; min-height: 44px; align-content: center }
dl { display: flex; flex-wrap: wrap; gap: 8px 16px; margin: 6px 0 0 }
dl div { display: flex; gap: 6px }
dd { margin: 0; font-weight: 600 }
</style>
