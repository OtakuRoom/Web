<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { nativeShare, parseShare, sharedSource, sourceHintOf } from './links'
import { currentPolicy, isProductionReading, loadSourceNames, previewSourceNames } from './runtime'
import { addSource, fixedSources } from '../catalog/subscriptions'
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
const canAdd = computed(() => isProductionReading() && !fixedSources.value && source.value && currentPolicy.value &&
  !previewSourceNames().includes(source.value) && canListSource(currentPolicy.value, source.value, 'Unknown'))
const blocked = computed(() => isProductionReading() && !fixedSources.value && source.value && currentPolicy.value &&
  !previewSourceNames().includes(source.value) && !canListSource(currentPolicy.value, source.value, 'Unknown'))
const consent = ref<HTMLButtonElement>()
watch(canAdd, async possible => {
  if (!possible) return
  await nextTick()
  if (document.activeElement === document.body || document.activeElement?.id === 'main') consent.value?.focus()
}, { immediate: true })
const pending = ref(false)
const error = ref(false)
const lifetime = new AbortController()
const labels = useLabels({
  add: ['添加来源并打开', '新增來源並開啟', 'Add source and open', 'ソースを追加して開く'],
  notAdded: ['此链接来自未订阅的来源', '此連結來自尚未訂閱的來源', 'This link is from a source you haven’t added.', 'このリンクは未登録のソースです'],
  failed: ['无法添加来源', '無法新增來源', 'Could not add source', 'ソースを追加できませんでした'],
})

// A shared address can suggest a source, but only an explicit choice may add it to this browser.
async function add() {
  if (!canAdd.value || pending.value || !source.value) return
  const name = source.value
  error.value = false
  pending.value = true
  try {
    await loadSourceNames(lifetime.signal, true)
    const outcome = await addSource(name, currentPolicy, 'Unknown', lifetime.signal)
    if (outcome !== 'added' && outcome !== 'duplicate') error.value = true
    else emit('retry')
  } catch { error.value = true } finally { pending.value = false }
}
onBeforeUnmount(() => lifetime.abort())
</script>

<template>
  <section class="narrow empty-state">
    <Icon :name="canAdd ? 'link' : 'alert'" :size="36" />
    <p role="alert">{{ canAdd ? labels.notAdded : outside ? status.outside : blocked ? sourceLabels.blocked : offline ? t.offline : status.invalid }}</p>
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
