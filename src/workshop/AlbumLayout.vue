<script setup lang="ts">
import { ref } from 'vue'
import CoverControls from '../app/CoverControls.vue'
import { albumGridRatio, gridUnsaved, saveAlbumGridRatio } from '../app/preferences'
import { useLabels } from '../locales'
import Icon from '../ui/Icon.vue'
import Sheet from '../ui/Sheet.vue'

const labels = useLabels({
  view: ['视图', '檢視', 'View', '表示'],
  options: ['视图选项', '檢視選項', 'View options', '表示オプション'],
  grid: ['相册格大小', '相簿格大小', 'Grid Size', 'アルバムグリッドサイズ'],
  unsaved: ['无法保存相册格大小，刷新后可能失效。', '無法儲存相簿格大小，重新整理後可能失效。', 'Grid size could not be saved and may reset on reload.', 'グリッドサイズを保存できません。再読み込みすると設定が戻る場合があります。'],
})
const trigger = ref<HTMLButtonElement>()
const open = ref(false)
</script>

<template>
  <button ref="trigger" class="button album-layout" type="button" data-place="album-layout"
          :title="labels.options" :aria-label="labels.view" aria-haspopup="dialog" :aria-expanded="open" @click="open = true">
    <Icon name="grid" :size="20" /><span>{{ labels.view }}</span>
  </button>
  <Sheet v-if="open" :anchor="trigger" :title="labels.options" @close="open = false">
    <label class="grid-size">
      <span>{{ labels.grid }}</span>
      <input v-model.number="albumGridRatio" type="range" min="0" max="1" step="0.01"
             :aria-valuetext="Math.round(albumGridRatio * 100) + '%'" @change="saveAlbumGridRatio">
    </label>
    <p v-if="gridUnsaved" class="danger" role="status">{{ labels.unsaved }}</p>
    <CoverControls menu />
  </Sheet>
</template>

<style scoped>
.album-layout { flex: none; white-space: nowrap; padding-inline: 10px; gap: 5px }
.grid-size { display: flex; align-items: center; gap: 12px; min-height: 56px; border-bottom: 1px solid var(--line) }
.grid-size span { flex: 1 }
.grid-size input { width: min(58%, 180px); height: 44px; cursor: pointer }
@media (max-width: 720px) {
  .catalog-search .album-layout { padding: 0; width: 44px; color: var(--ink) }
  .catalog-search .album-layout span { display: none }
}
</style>
