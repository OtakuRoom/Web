<script setup lang="ts">
import { t } from './i18n'
import ShareMenu from './ShareMenu.vue'
import type { PublicShareTarget } from './share'

defineProps<{ canFavorite: boolean; saved: boolean; native?: string; shareTarget?: PublicShareTarget; allowedSources: readonly string[] }>()
const emit = defineEmits<{ favorite: [] }>()
</script>

<template>
  <div class="actions">
    <button v-if="canFavorite" type="button" class="secondary bookmark" :aria-pressed="saved"
      :aria-label="saved ? t.unsave : t.save" :title="saved ? t.unsave : t.save" @click="emit('favorite')">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v17l-6-4-6 4Z"/></svg>
      <span>{{ saved ? t.unsave : t.save }}</span>
    </button>
    <a v-if="native" :href="native" class="button secondary open-client" :aria-label="t.openClient" :title="t.openClient">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 4h6v6M11 13l9-9M10 5H5v14h14v-5"/></svg>
      <span>{{ t.openClient }}</span>
    </a>
    <ShareMenu v-if="shareTarget" :target="shareTarget" :allowed-sources="allowedSources" />
  </div>
</template>
