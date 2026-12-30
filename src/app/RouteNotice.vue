<script setup lang="ts">
import { onBeforeUnmount, onMounted, shallowRef } from 'vue'
import { useRoute } from 'vue-router'
import { t, useLabels } from '../locales'
import Icon from '../ui/Icon.vue'
import { failedPage, openPage, pageWait } from './navigation'

// Local loading messages are independent of any announcement or community feed.
// Opening this route cannot determine its audience or mark a notice as read.
const labels = useLabels({
  newTab: ['在新标签页重试', '在新分頁重試', 'Retry in a new tab', '新しいタブで再試行'],
  slow: ['加载时间较长', '載入時間較長', 'This is taking longer than usual.', '読み込みに時間がかかっています'],
})
const route = useRoute()
const trigger = document.activeElement
// A native modal makes every sibling inert. Fullscreen also hides siblings.
// Follow the top layer if a sheet closes or the phone rotates mid-request.
function destination() {
  const sheets = document.querySelectorAll('dialog[open]')
  return sheets[sheets.length - 1] ?? document.fullscreenElement ?? document.body
}
const host = shallowRef(destination())
function move() { host.value = destination() }
const observer = new MutationObserver(move)
onMounted(() => {
  observer.observe(document.body, { childList: true, subtree: true, attributeFilter: ['open'] })
  document.addEventListener('fullscreenchange', move)
})
onBeforeUnmount(() => {
  observer.disconnect()
  document.removeEventListener('fullscreenchange', move)
})
function dismiss() {
  if (failedPage.value) failedPage.value = ''
  else openPage(route.fullPath, true)
  if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus({ preventScroll: true })
}
</script>

<template>
  <Teleport :to="host">
    <div v-if="failedPage" class="route-note row" role="alert">
      <span>{{ t.failed }}</span>
      <a class="button" :href="failedPage" target="_blank" rel="noopener noreferrer">{{ labels.newTab }}</a>
      <button class="icon-button" :aria-label="t.close" @click="dismiss"><Icon name="close" /></button>
    </div>
    <div v-else-if="pageWait" class="route-note row" role="status">
      <template v-if="pageWait === 'loading'"><span class="spinner" />{{ t.loading }}</template>
      <span v-else>{{ labels.slow }}</span>
      <button class="button" @click="dismiss">{{ t.cancel }}</button>
    </div>
  </Teleport>
</template>

<style scoped>
.route-note {
  position: fixed;
  z-index: 40;
  inset: auto 8px calc(var(--bottom-height) + 12px) 8px;
  width: fit-content;
  max-width: calc(100% - 16px);
  margin: auto;
  border: 1px solid var(--line);
  border-radius: 12px;
  background: var(--surface);
  box-shadow: var(--shadow);
  padding: 4px 6px 4px 16px;
  flex-wrap: wrap;
}
</style>
