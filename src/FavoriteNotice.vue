<script setup lang="ts">
import { t } from './i18n'
import type { useFavorites } from './use-favorites'

defineProps<{ favorite: ReturnType<typeof useFavorites> }>()
</script>

<template>
  <div v-if="favorite.notice" class="favorite-notice catalog-warning floating" @keydown.esc.stop="favorite.clear">
    <span role="status">{{ t[favorite.notice.message] }}</span>
    <button v-if="favorite.notice.action" type="button" class="secondary compact" :disabled="favorite.busy"
      @click="favorite.notice.action">{{ favorite.notice.message === 'favoriteRemoved' ? t.undo : t.retry }}</button>
    <button v-if="favorite.notice.message !== 'favoriteRead'" type="button" class="secondary compact"
      :aria-label="t.dismiss" @click="favorite.clear">×</button>
  </div>
</template>
