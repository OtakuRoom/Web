<script setup lang="ts">
import Icon from '../ui/Icon.vue'
import { labels } from './labels'

defineProps<{ zoom: number }>()
const emit = defineEmits<{ scale: [value: number] }>()
</script>

<template>
  <button class="icon-button" :aria-label="labels.zoomOut" :disabled="zoom <= 1" @click="emit('scale', zoom - .25)">
    <Icon name="zoomOut" />
  </button>
  <button class="reader-scale" :aria-label="labels.resetZoom" @click="emit('scale', 1)">{{ Math.round(zoom * 100) }}%</button>
  <button class="icon-button" :aria-label="labels.zoomIn" :disabled="zoom >= 4" @click="emit('scale', zoom + .25)">
    <Icon name="zoomIn" />
  </button>
</template>
