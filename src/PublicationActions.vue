<script setup lang="ts">
import { t } from './i18n'
import ShareMenu from './ShareMenu.vue'
import type { PublicShareTarget } from './share'

defineProps<{ canFavorite: boolean; saved: boolean; native?: string; shareTarget?: PublicShareTarget; allowedSources: readonly string[] }>()
const emit = defineEmits<{ favorite: [] }>()
</script>

<template>
  <div class="actions">
    <button v-if="canFavorite" class="secondary" :aria-pressed="saved" @click="emit('favorite')">{{ saved ? t.unsave : t.save }}</button>
    <a v-if="native" :href="native" class="button secondary">{{ t.openClient }}</a>
    <ShareMenu v-if="shareTarget" :target="shareTarget" :allowed-sources="allowedSources" />
  </div>
</template>
