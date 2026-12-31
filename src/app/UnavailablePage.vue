<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { nativeShare, parseShare, sharedSource, sourceHintOf } from './links'
import { currentPolicy, isProductionReading, loadSourceNames, previewSourceNames } from './runtime'
import { addSource, fixedSources } from '../catalog/subscriptions'
import { personalScope } from '../account/personalScope'
import { canListSource } from '../catalog/policy'
import { t, useLabels } from '../locales'
import { sourceLabels } from '../workshop/sourceLabels'
import { status } from '../workshop/labels'
import Icon from '../ui/Icon.vue'

defineProps<{ retryable?: boolean; offline?: boolean }>()
const emit = defineEmits<{ retry: [] }>()
const route = useRoute()
const link = computed(() => parseShare(route.fullPath))
const native = computed(() => route.name === 'source' && source.value ? nativeShare(route.fullPath) : undefined)
const source = computed(() => sharedSource(link.value))
const outside = computed(() => !!fixedSources.value && !!sourceHintOf(route.fullPath) &&
  !fixedSources.value.includes(sourceHintOf(route.fullPath)!))
const canAdd = computed(() => !!personalScope.value && isProductionReading() && !fixedSources.value && source.value && currentPolicy.value &&
  !previewSourceNames().includes(source.value) && canListSource(currentPolicy.value, source.value, 'Unknown'))
const blocked = computed(() => isProductionReading() && !fixedSources.value && source.value && currentPolicy.value &&
  !previewSourceNames().includes(source.value) && !canListSource(currentPolicy.value, source.value, 'Unknown'))
const consent = ref<HTMLButtonElement>()
watch(canAdd, async possible => {
  if (!possible) return
  await nextTick()
  if (!canAdd.value) return
  if (document.activeElement === document.body || document.activeElement?.id === 'main') consent.value?.focus()
}, { immediate: true })
const pending = ref(false)
const error = ref(false)
let active: AbortController | undefined
function cancelAdd() {
  active?.abort()
  active = undefined
  pending.value = error.value = false
}
watch([personalScope, () => route.fullPath], cancelAdd, { flush: 'sync' })
const labels = useLabels({
  notFound: ['找不到此页面。', '找不到此頁面。', 'This page could not be found.', 'このページは見つかりません。'],
  add: ['添加来源并打开', '新增來源並開啟', 'Add source and open', 'ソースを追加して開く'],
  notAdded: ['此链接来自未订阅的来源', '此連結來自尚未訂閱的來源', 'This link is from a source you haven’t added.', 'このリンクは未登録のソースです'],
  failed: ['无法添加来源', '無法新增來源', 'Could not add source', 'ソースを追加できませんでした'],
})

// The choice belongs to the current visit and personal record owner.
async function add() {
  const owner = personalScope.value
  if (!owner || !canAdd.value || pending.value || !source.value) return
  const name = source.value
  const path = route.fullPath
  const task = new AbortController()
  active = task
  const current = () => active === task && !task.signal.aborted && personalScope.value === owner && route.fullPath === path
  error.value = false
  pending.value = true
  try {
    await loadSourceNames(task.signal, true)
    if (!current()) return
    const outcome = await addSource(name, currentPolicy, 'Unknown', task.signal)
    if (!current()) return
    if (outcome !== 'added' && outcome !== 'duplicate') error.value = true
    else emit('retry')
  } catch {
    if (current()) error.value = true
  } finally {
    if (active === task) {
      active = undefined
      pending.value = false
    }
  }
}
onBeforeUnmount(cancelAdd)
</script>

<template>
  <section class="narrow empty-state">
    <Icon :name="canAdd ? 'link' : 'alert'" :size="36" />
    <p role="alert">{{ route.name === 'not-found' ? labels.notFound : canAdd ? labels.notAdded : outside ? status.outside : blocked ? sourceLabels.blocked : offline ? t.offline : status.invalid }}</p>
    <template v-if="canAdd">
      <code>{{ source }}</code>
      <button ref="consent" type="button" class="button primary" :aria-disabled="pending" data-intent="add-source" @click="add"><span v-if="pending" class="spinner" />{{ labels.add }}</button>
      <p v-if="error" class="danger" role="alert">{{ labels.failed }}</p>
    </template>
    <button v-else-if="retryable && !outside" class="button tonal" :disabled="offline" @click="emit('retry')">{{ t.retry }}</button>
    <a v-if="native && !outside && !blocked" class="button" :href="native" rel="noreferrer">{{ status.openApp }}</a>
    <RouterLink v-if="!retryable || outside" class="button" to="/">{{ t.workshop }}</RouterLink>
  </section>
</template>
