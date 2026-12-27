<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import type { PublicationSource } from './browse-content'
import SourceSubscription from './SourceSubscription.vue'
import { t } from './i18n'

defineProps<{ source: PublicationSource }>()
const text = ref<HTMLElement>()
const expanded = ref(false)
const clipped = ref(false)
const sizes = new ResizeObserver(() => {
  if (text.value && !expanded.value) clipped.value = [...text.value.children].some(el => el.scrollHeight > el.clientHeight + 1)
})
onMounted(() => { if (text.value) sizes.observe(text.value) })
onBeforeUnmount(() => sizes.disconnect())
</script>

<template>
  <div class="publication-info">
    <div ref="text" :class="{ collapsed: !expanded }">
      <h1>{{ source.name || source.sourceName }}</h1>
      <p v-if="source.publisherName">{{ source.publisherName }}</p>
      <p v-if="source.description" class="description">{{ source.description.replaceAll('**', '').replaceAll(' --- ', '\n') }}</p>
    </div>
    <div class="source-controls">
      <SourceSubscription :name="source.sourceName" />
      <button v-if="expanded || clipped" type="button" class="description-toggle" :aria-expanded="expanded"
        @click="expanded = !expanded">{{ expanded ? t.lessDescription : t.moreDescription }}</button>
    </div>
  </div>
</template>

<style scoped>
.description { max-width: 760px; white-space: pre-line; }
.collapsed :is(h1, p) { display:-webkit-box; -webkit-line-clamp:2; -webkit-box-orient:vertical; overflow:hidden; }
.collapsed p:not(.description) { -webkit-line-clamp:1; }
.source-controls { display:flex; flex-wrap:wrap; align-items:center; gap:.5rem; }
.description-toggle { padding:.25rem; color:var(--accent); background:transparent; border:0; min-width:44px; min-height:44px; font-size:.86rem; }
</style>
