<script setup lang="ts">
import { computed, onMounted, ref, useId } from 'vue'
import { currentPolicy, loadSourceNames } from './browse-content'
import { canAddSource, canViewSource } from './content/source-policy'
import { locale, t } from './i18n'
import { addSource } from './source-preferences'

const props = defineProps<{address: string; signal: AbortSignal; offline: boolean}>()
const labels = {
  en: { title: 'Add this source?', detail: 'Save this source in this browser only. Opening the link won’t spend coins.', add: 'Add and open', back: 'Back to browse' },
  cn: { title: '添加此源？', detail: '此源仅保存在当前浏览器。打开分享内容不会自动扣币。', add: '添加并打开', back: '返回浏览' },
  tw: { title: '新增此來源？', detail: '此來源僅儲存在目前的瀏覽器。開啟分享內容不會自動扣款。', add: '新增並開啟', back: '返回瀏覽' },
  ja: { title: 'このソースを追加しますか？', detail: 'このブラウザだけに保存し、共有されたコンテンツを開きます。コインは自動で消費されません。', add: '追加して開く', back: '閲覧に戻る' },
}
const copy = computed(() => labels[locale.value])
const allowed = computed(() => {
  const policy = currentPolicy.value
  return policy && canViewSource(policy, props.address, 'Unknown') && canAddSource(policy, props.address, 'Unknown')
})
const title = ref<HTMLHeadingElement>()
const statusId = useId()
const saving = ref(false)
const failure = ref<'sourceStorage' | 'sourceBlocked' | 'sourceUnavailable'>()
onMounted(() => {
  if (document.activeElement === document.body) title.value?.focus({preventScroll:true})
})

async function addAndOpen() {
  const { address, signal } = props
  if (signal.aborted || saving.value || !allowed.value || props.offline || !navigator.onLine) return
  saving.value = true
  failure.value = undefined
  try {
    // A shared address is only a hint. Recheck permission before saving it.
    const names = await loadSourceNames(signal, true)
    if (signal.aborted || names.includes(address) || !allowed.value || props.offline || !navigator.onLine) return
    const result = await addSource(address, currentPolicy, 'Unknown', signal)
    if (result === 'storage') failure.value = 'sourceStorage'
    else if (result === 'blocked' || result === 'invalid') failure.value = 'sourceBlocked'
  } catch {
    if (!signal.aborted) failure.value = 'sourceUnavailable'
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <section class="shared-source panel">
    <h1 ref="title" tabindex="-1">{{ allowed ? copy.title : currentPolicy ? t.sourceBlocked : t.sourceChecking }}</h1>
    <template v-if="allowed">
      <p>{{ copy.detail }}</p>
      <code>{{ address }}</code>
    </template>
    <p :id="statusId" role="status">{{ offline ? t.offline : allowed && failure ? t[failure] : '' }}</p>
    <div class="actions">
      <button v-if="allowed" type="button" class="add-shared-source" data-intent="add-source" :aria-busy="saving"
        :aria-disabled="saving || offline" :aria-describedby="statusId" @click="addAndOpen">
        {{ saving ? t.loading : copy.add }}
      </button>
      <RouterLink to="/" class="button secondary">{{ copy.back }}</RouterLink>
    </div>
  </section>
</template>

<style scoped>
.shared-source { max-width: 33rem; margin-inline: auto; display: grid; gap: 1rem; }
h1 { font-size: clamp(1.25rem, 4vw, 1.6rem); }
h1:focus { outline: none; }
.shared-source:has(h1:focus-visible) { border-color: var(--accent); }
code { background: #15141c; padding: .8rem; border-radius: .55rem; line-height: 1.5; overflow-wrap: anywhere; user-select: all; }
p:empty { display: none; }
button[aria-disabled="true"] { opacity: .65; cursor: default; }
@media (max-width: 480px), (max-height: 480px) {
  .shared-source { margin-block: 0; gap: .75rem; padding: 1rem; }
  code { padding: .65rem; }
  p { line-height: 1.45; }
}
@media (max-width: 480px) {
  .actions > * { width: 100%; }
}
</style>
