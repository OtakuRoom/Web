<script setup lang="ts">
import { computed } from 'vue'
import type { PublicAlbum } from '../catalog/publications'
import Icon from '../ui/Icon.vue'
import RecordLink from './RecordLink.vue'
import { resumeFor } from './scope'

const props = defineProps<{ names: readonly string[]; album?: PublicAlbum }>()
const entry = computed(() => resumeFor(props.names, props.album))
</script>

<template>
  <RecordLink v-if="entry" class="card resume-link" :entry="entry" list resume>
    <Icon name="right" class="muted" />
  </RecordLink>
</template>

<style scoped>
.resume-link { max-width: 38rem; width: 100% }
.resume-link :deep(.actions) { pointer-events: none }
</style>
