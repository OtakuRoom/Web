<script setup lang="ts">
import { computed, onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import { personalScope } from '../account/personalScope'
import { currentPolicy, isProductionReading, loadSourceNames } from '../app/runtime'
import { canSubscribe, customSources, setSubscription } from '../catalog/subscriptions'
import { t, useLabels } from '../locales'
import Icon from '../ui/Icon.vue'
import Sheet from '../ui/Sheet.vue'
import { sourceTitle } from './metadataFormat'
import { sourceLabels } from './sourceLabels'

const props = defineProps<{ name: string; title?: string }>()
const eligible = computed(() => !!personalScope.value && isProductionReading() && canSubscribe(props.name, currentPolicy.value))
const saved = computed(() => customSources.value.includes(props.name))
const active = shallowRef<AbortController>()
const busy = computed(() => !!active.value)
const failed = ref(false)
const asking = ref(false)
const displayTitle = computed(() => sourceTitle(props.title))
const labels = useLabels({
  failed: ['无法更新订阅，请重试。', '無法更新訂閱，請重試。', 'Could not update subscription. Try again.', '購読を変更できませんでした。再試行してください。'],
})

function cancel() {
  active.value?.abort()
  active.value = undefined
  failed.value = false
  asking.value = false
}

async function change(subscribe: boolean) {
  if (!eligible.value || busy.value || saved.value === subscribe) return
  const name = props.name
  const run = new AbortController()
  active.value = run
  failed.value = false
  try {
    await loadSourceNames(run.signal, true)
    if (run.signal.aborted || name !== props.name || !eligible.value || saved.value === subscribe) return
    const result = await setSubscription(name, subscribe, currentPolicy, 'Unknown', run.signal)
    if (run.signal.aborted) return
    if (result === 'saved' || result === 'duplicate') asking.value = false
    else failed.value = true
  } catch {
    // A failed refresh or write leaves the current choice available for explicit retry.
    if (!run.signal.aborted) failed.value = true
  } finally {
    if (active.value === run) active.value = undefined
  }
}

function toggle() {
  if (busy.value || !eligible.value) return
  if (saved.value) asking.value = true
  else void change(true)
}
watch(personalScope, cancel, { flush: 'sync' })
watch([() => props.name, saved, eligible], cancel)
onBeforeUnmount(cancel)
</script>

<template>
  <template v-if="eligible">
    <button class="button subscription" :class="saved ? 'tonal' : 'primary'" :aria-pressed="saved" type="button"
            :aria-label="saved ? t.unsubscribe : t.subscribe" :aria-haspopup="saved ? 'dialog' : undefined"
            :aria-disabled="busy" :aria-busy="busy" :data-intent="'subscribe-' + name" @click="toggle">
      <span v-if="busy" class="spinner" />
      <Icon v-else :name="saved ? 'check' : 'add'" :size="18" />
      <span v-if="saved" class="action">
        <span>{{ t.subscriptionSaved }}</span>
        <span>{{ t.unsubscribe }}</span>
      </span>
      <span v-else>{{ t.subscribe }}</span>
    </button>
    <span v-if="failed && !asking" role="alert" class="danger">{{ labels.failed }}</span>
    <Sheet v-if="asking" :title="sourceLabels.remove" @close="cancel">
      <bdi v-if="displayTitle && displayTitle !== name">{{ displayTitle }}</bdi>
      <bdi dir="ltr" class="source-id muted">{{ name }}</bdi>
      <p v-if="failed" role="alert" class="danger">{{ labels.failed }}</p>
      <template #actions>
        <button type="button" class="button" autofocus @click="cancel">{{ t.cancel }}</button>
        <button type="button" class="button primary danger" data-intent="confirm-unsubscribe"
                :aria-disabled="busy" :aria-busy="busy" @click="change(false)">
          <span v-if="busy" class="spinner" />{{ failed ? t.retry : t.unsubscribe }}
        </button>
      </template>
    </Sheet>
  </template>
</template>

<style scoped>
.source-id { display: block; font-size: 14px; overflow-wrap: anywhere }
.action { display: grid }
.action span { grid-area: 1 / 1 }
.action span:first-child { visibility: hidden }
.subscription[aria-pressed=true] { color: var(--danger); background: var(--pressed) }
@media (hover: hover) {
  .subscription[aria-pressed=true]:not(:hover,:focus-visible) { background: var(--soft); color: var(--primary) }
  .subscription:not(:hover,:focus-visible) .action span:first-child { visibility: visible }
  .subscription:not(:hover,:focus-visible) .action span:last-child { visibility: hidden }
}
</style>
