<script setup lang="ts">
import { t } from './i18n'
import LoadState from './LoadState.vue'

defineProps<{
  pending?: 'sources' | 'albums'
  loading: boolean
  offline: boolean
  hasItems: boolean
  warning?: string
}>()
defineEmits<{ update: []; retry: [] }>()
</script>

<template>
  <div v-if="pending" class="catalog-warning floating catalog-new-results" role="status">
    <span>{{ pending === 'albums' ? t.moreAlbums : t.newCatalogResults }}
      <small v-if="offline">{{ t.offline }}</small>
      <small v-else-if="loading">{{ t.catalogStillLoading }}</small>
      <small v-if="warning">{{ warning }}</small>
    </span>
    <button class="secondary compact" type="button" @click="$emit('update')">{{ t.showNewResults }}</button>
  </div>
  <LoadState v-else-if="loading" :kind="hasItems ? 'progress' : 'album'" :offline="offline" />
  <div v-else-if="offline && hasItems" class="catalog-warning floating offline-list" role="status">{{ t.offlineCatalog }}</div>
  <div v-else-if="warning" class="catalog-warning" :class="{ floating: hasItems }" role="status">
    <span>{{ offline ? t.offline : warning }}</span>
    <button class="secondary compact" type="button" :disabled="offline" @click="$emit('retry')">{{ t.retry }}</button>
  </div>
</template>

<style scoped>
.offline-list { pointer-events: none; }
</style>
