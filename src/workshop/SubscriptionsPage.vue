<script setup lang="ts">
import { computed } from 'vue'
import { fixedSources } from '../catalog/subscriptions'
import GalleryPage from './GalleryPage.vue'
import SourceGrid from './SourceGrid.vue'

const single = computed(() => fixedSources.value?.length === 1 ? fixedSources.value[0] : undefined)
</script>

<template>
  <GalleryPage v-if="single" :dedicated="single" />
  <SourceGrid v-else />
</template>
