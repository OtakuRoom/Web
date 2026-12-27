<script setup lang="ts">
import { computed, ref, useId, watch } from 'vue'
import { currentPolicy, isProductionReading } from './browse-content'
import { locale, t } from './i18n'
import { canSubscribe, customSources, setSubscription } from './source-preferences'

const props = defineProps<{ name: string }>()
const labels = {
  cn: { add: '订阅', saved: '已订阅', remove: '取消订阅', saving: '保存中' },
  tw: { add: '訂閱', saved: '已訂閱', remove: '取消訂閱', saving: '儲存中' },
  ja: { add: '登録', saved: '登録済み', remove: '登録を解除', saving: '保存中' },
  en: { add: 'Subscribe', saved: 'Subscribed', remove: 'Unsubscribe', saving: 'Saving…' },
}
const copy = computed(() => labels[locale.value])
const visible = computed(() => isProductionReading() && canSubscribe(props.name, currentPolicy.value))
const subscribed = computed(() => customSources.value.includes(props.name))
const saving = ref(false)
const failure = ref<'sourceBlocked' | 'sourceStorage'>()
const statusId = useId()
watch([() => props.name, visible, subscribed], () => { failure.value = undefined })

async function toggle() {
  if (!visible.value || saving.value) return
  const name = props.name
  saving.value = true
  failure.value = undefined
  const result = await setSubscription(name, !subscribed.value, currentPolicy)
  saving.value = false
  if (name !== props.name || !visible.value || result === 'saved' || result === 'duplicate') return
  failure.value = result === 'storage' ? 'sourceStorage' : 'sourceBlocked'
}
</script>

<template>
  <template v-if="visible">
    <button type="button" class="source-subscription compact" :class="{ secondary: subscribed }"
      :aria-pressed="subscribed" :aria-busy="saving" :aria-disabled="saving" :aria-describedby="failure ? statusId : undefined"
      :title="failure ? t[failure] : subscribed ? copy.remove : copy.add" :data-size="copy.saved" :data-intent="'subscription:' + name" @click="toggle">
      <span>{{ saving ? copy.saving : failure ? t.retry : subscribed ? copy.saved : copy.add }}</span>
    </button>
    <span :id="statusId" class="sr-only" role="status">{{ failure ? t[failure] : '' }}</span>
  </template>
</template>

<style scoped>
.source-subscription { display: inline-grid; min-height: 44px; white-space: nowrap; }
.source-subscription::before, .source-subscription > span { grid-area: 1 / 1; }
.source-subscription::before { content: attr(data-size); visibility: hidden; }
.source-subscription[aria-busy="true"] { cursor: progress; }
</style>
