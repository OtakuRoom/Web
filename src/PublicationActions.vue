<script setup lang="ts">
import { t } from './i18n'
import ShareMenu from './ShareMenu.vue'
import FavoriteNotice from './FavoriteNotice.vue'
import type { useFavorites } from './use-favorites'
import type { PublicShareTarget } from './share'

defineProps<{ favorite?: ReturnType<typeof useFavorites>; native?: string; shareTarget?: PublicShareTarget; allowedSources: readonly string[] }>()
</script>

<template>
  <div class="actions">
    <button v-if="favorite" type="button" class="secondary bookmark" :aria-pressed="!!favorite.saved"
      :aria-busy="favorite.busy" :aria-disabled="favorite.busy" :aria-label="favorite.label" :title="favorite.label"
      data-intent="favorite" @click="favorite.toggle">
      <svg v-if="favorite.updating" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12a8 8 0 1 1 2.34 5.66M4 5v7h7"/></svg>
      <svg v-else viewBox="0 0 24 24" aria-hidden="true"><path d="M6 4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v17l-6-4-6 4Z"/></svg>
      <span>{{ favorite.label }}</span>
    </button>
    <FavoriteNotice v-if="favorite" :favorite="favorite" />
    <a v-if="native" :href="native" class="button secondary open-client" :aria-label="t.openClient" :title="t.openClient">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 4h6v6M11 13l9-9M10 5H5v14h14v-5"/></svg>
      <span>{{ t.openClient }}</span>
    </a>
    <ShareMenu v-if="shareTarget" :target="shareTarget" :allowed-sources="allowedSources" />
  </div>
</template>
