<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { t } from './i18n'
import { socialShareLinks, type PublicShareTarget } from './share'

const props = defineProps<{
  target: PublicShareTarget
  allowedSources: readonly string[]
}>()
const links = computed(() => socialShareLinks(props.target, props.allowedSources))
const url = computed(() => links.value?.url)
const menu = ref<HTMLDetailsElement>()
const summary = ref<HTMLElement>()
const fallback = ref<HTMLInputElement>()
const status = ref<'copied' | 'fallback' | ''>('')
const nativeAvailable = typeof navigator.share === 'function'
watch(url, () => {
  status.value = ''
  if (menu.value) menu.value.open = false
})
function close(event: KeyboardEvent) {
  if (!menu.value?.open) return
  event.stopPropagation()
  event.preventDefault()
  menu.value.open = false
  summary.value?.focus()
}
async function showCopyFallback() {
  status.value = 'fallback'
  await nextTick()
  fallback.value?.focus()
  fallback.value?.select()
}
async function copy() {
  const value = url.value
  if (!value) return
  try {
    await navigator.clipboard.writeText(value)
    if (value === url.value) status.value = 'copied'
  } catch { if (value === url.value) await showCopyFallback() }
}
async function nativeShare() {
  const value = url.value
  if (!value) return
  const data = { title: 'OtakuRoom Web', url: value }
  try {
    if (navigator.canShare && !navigator.canShare(data)) return await showCopyFallback()
    await navigator.share(data)
  } catch (error) {
    if (!(error instanceof DOMException && error.name === 'AbortError') && value === url.value) await showCopyFallback()
  }
}
</script>

<template>
  <details v-if="url && links" ref="menu" class="publication-share" @keydown.esc="close">
    <summary ref="summary" class="button secondary">{{ t.share }}</summary>
    <div class="publication-share-options">
      <p>{{ t.shareHint }}</p>
      <button type="button" class="secondary compact" @click="copy">{{ t.copyLink }}</button>
      <button v-if="nativeAvailable" type="button" class="secondary compact" @click="nativeShare">{{ t.shareSystem }}</button>
      <a class="button secondary compact" :href="links.x" target="_blank" rel="noopener noreferrer">X</a>
      <a class="button secondary compact" :href="links.telegram" target="_blank" rel="noopener noreferrer">Telegram</a>
      <a class="button secondary compact" :href="links.facebook" target="_blank" rel="noopener noreferrer">Facebook</a>
      <p v-if="status === 'copied'" role="status">{{ t.shareCopied }}</p>
      <label v-else-if="status === 'fallback'">
        <span role="status">{{ t.shareCopyUnavailable }}</span>
        <input ref="fallback" :value="url" readonly type="text" @focus="fallback?.select()" />
      </label>
    </div>
  </details>
</template>

<style scoped>
.publication-share { min-width: 0; }
.publication-share > summary { cursor: pointer; list-style: none; }
.publication-share > summary::-webkit-details-marker { display: none; }
.publication-share-options { display: flex; flex-wrap: wrap; align-items: center; gap: .5rem; padding: .5rem 0; }
.publication-share-options p, .publication-share-options label { flex-basis: 100%; margin: 0; }
.publication-share-options input { display: block; width: 100%; }
</style>
