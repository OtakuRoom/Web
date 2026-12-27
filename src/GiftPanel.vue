<script setup lang="ts">
import { computed, onBeforeUnmount, ref, shallowRef, useId, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { accountLink } from './account-ui'
import { accountState } from './account/browser'
import { locale, t } from './i18n'
import { currentPolicy, isProductionReading, loadSourceSummary, previewSourceNames } from './browse-content'
import { canonicalSource } from './content/source-identity'

const labels = {
  cn: { title: '礼物', sample: '示例广告', headline: '让故事点亮夜晚', note: '网页版暂未开放礼物兑换。此示例不会发放奖励。', cancel: '取消' },
  tw: { title: '禮物', sample: '範例廣告', headline: '讓故事點亮夜晚', note: '網頁版尚未開放禮物兌換。此範例不會發放獎勵。', cancel: '取消' },
  en: { title: 'Gifts', sample: 'Sample ad', headline: 'Let stories light up your night', note: 'Gift redemption is not available on the web yet. This sample gives no rewards.', cancel: 'Cancel' },
  ja: { title: 'ギフト', sample: 'サンプル広告', headline: '物語で夜を照らそう', note: 'ウェブ版ではまだギフトを交換できません。このサンプルでは報酬は付与されません。', cancel: 'キャンセル' },
}
const copy = computed(() => labels[locale.value])
const props = defineProps<{ actionLabel?: string; navigate?: boolean }>()
const user = computed(() => accountState.value.status === 'signed-in' ? accountState.value.userId : undefined)
const route = useRoute()
const router = useRouter()
const id = useId()
const trigger = ref<HTMLButtonElement>()
const panel = ref<HTMLDialogElement>()

const ad = shallowRef<{publisher: string; domain: string}>()
const loading = ref(false)
const inventoryNotice = ref<'empty' | 'unavailable'>()
let openedSource: string | undefined
let request: AbortController | undefined

function selectedSource(): string | undefined {
  if (!isProductionReading() || !currentPolicy.value) return undefined
  const official = previewSourceNames('official')
  // A deep-link hint is only a candidate. It must be in the current signed official inventory.
  if (route.query.source !== undefined || ['source','album','scene'].includes(String(route.name))) {
    const hint = route.name === 'source' ? route.params.name : route.query.source
    if (typeof hint !== 'string') return undefined
    try {
      const name = canonicalSource(hint)
      return official.includes(name) ? name : undefined
    } catch { return undefined }
  }
  // With no explicit source, only an unambiguous signed site inventory is used.
  return official.length === 1 ? official[0] : undefined
}

async function open() {
  if (props.navigate) {
    void router.push(accountLink(route, '/gifts'))
    return
  }
  const dialog = panel.value
  if (!dialog || dialog.open) return
  dialog.classList.toggle('keep-gutter', window.innerWidth > document.documentElement.clientWidth)
  dialog.showModal()
  dialog.scrollTop = 0
  const name = openedSource = selectedSource()
  if (!name) return
  const controller = new AbortController()
  request = controller
  loading.value = true
  const current = () => !controller.signal.aborted && request === controller && dialog.open && selectedSource() === name
  try {
    const source = await loadSourceSummary(name, controller.signal)
    if (!current()) return
    if (source.sourceName !== name) { inventoryNotice.value = 'unavailable'; return }
    inventoryNotice.value = 'empty'
    const publisher = (source.publisherName.trim() || source.name.trim()).slice(0, 160)
    const inventory = source.giftAdvertisements ?? []
    const total = inventory.reduce((sum, item) => sum+item.weight, 0)
    if (!publisher || !Number.isSafeInteger(total) || total <= 0) return
    let position = Math.random()*total
    const item = inventory.find(item => (position -= item.weight) < 0)
    if (item) { ad.value = {publisher,domain:item.domain}; inventoryNotice.value = undefined }
  } catch {
    if (current()) inventoryNotice.value = 'unavailable'
  }
  finally {
    if (request === controller) { request = undefined; loading.value = false }
  }
}
function close() {
  request?.abort()
  request = undefined
  loading.value = false
  inventoryNotice.value = undefined
  openedSource = undefined
  ad.value = undefined
  if (!panel.value?.open) return
  panel.value.close()
  trigger.value?.focus({ preventScroll: true })
}
watch([user, () => route.fullPath], close, { flush: 'sync' })
// Only a loss/change of the source selected on opening invalidates this dialog.
// An unverified policy returns no source; an identical verified refresh need not interrupt it.
watch(selectedSource, name => { if (openedSource && name !== openedSource) close() }, { flush: 'sync' })
onBeforeUnmount(close)
</script>

<template>
  <template v-if="user">
    <button ref="trigger" :class="actionLabel ? 'gift-action' : 'gift-trigger'" type="button" :aria-label="actionLabel || copy.title" :title="actionLabel || copy.title"
      :aria-current="navigate && route.name === 'gifts' ? 'page' : undefined"
      :aria-haspopup="navigate ? undefined : 'dialog'" :aria-controls="navigate ? undefined : id" @click="open">
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <rect x="3" y="8" width="18" height="4" rx="1.5" />
        <path d="M5 12v7.5A1.5 1.5 0 0 0 6.5 21h11a1.5 1.5 0 0 0 1.5-1.5V12M12 8v13M12 8C11 1 5 1.5 6 5.5 6.5 7.5 9 8 12 8Zm0 0c1-7 7-6.5 6-2.5C17.5 7.5 15 8 12 8Z" />
      </svg>
      {{ actionLabel }}
    </button>
    <Teleport v-if="!navigate" to="body">
      <dialog ref="panel" :id="id" class="gift-dialog" :aria-labelledby="id+'-title'" :aria-describedby="loading || ad || inventoryNotice ? undefined : id+'-note'"
        @keydown.stop @cancel.prevent="close" @click.self="close">
        <div class="gift-body">
          <div class="gift-heading">
            <h2 :id="id+'-title'">{{ copy.title }}</h2>
            <button type="button" class="gift-close" :aria-label="t.close" @click="close">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>
            </button>
          </div>
          <div v-if="ad" class="gift-sample gift-ad">
            <span>{{ t.giftAdLabel }}</span>
            <dl><dt>{{ t.giftAdPublisher }}</dt><dd>{{ ad.publisher }}</dd><dt>{{ t.giftAdTarget }}</dt><dd>{{ ad.domain }}</dd></dl>
          </div>
          <div v-else-if="!loading" class="gift-sample">
            <div><span>{{ copy.sample }}</span><strong>{{ copy.headline }}</strong></div>
            <svg viewBox="0 0 160 144" aria-hidden="true">
              <circle cx="82" cy="64" r="56" fill="#f4c6ec" opacity=".07" />
              <path fill="#ffe1b3" d="M91 20a24 24 0 1 0 18 36A26 26 0 0 1 91 20Z" />
              <path fill="#ffedcb" d="m44 33 2 7 7 2-7 2-2 7-2-7-7-2 7-2Zm77 26 2 6 6 2-6 2-2 6-2-6-6-2 6-2Zm-7-36 1 4 4 1-4 1-1 4-1-4-4-1 4-1Z" />
              <path fill="#be89b7" d="m12 95 56 9 13 8 12-8 55-9-6 24q-41-3-61 11-25-14-63-11Z" />
              <path fill="#f6d3e6" d="M22 83q34-4 59 20v22q-27-15-58-13Z" />
              <path fill="#fff2db" d="M139 83q-34-4-58 20v22q26-15 57-13Z" />
              <path fill="none" stroke="#a3729f" stroke-width="2" stroke-linecap="round" d="M34 93q22 0 37 12m-37-4q22 0 37 12m55-20q-22 0-36 12m36-4q-22 0-36 12" />
            </svg>
          </div>
          <div :id="id+'-note'" class="gift-status" role="status" aria-live="polite" aria-atomic="true">
            <p v-if="loading">{{ t.giftInventoryLoading }}</p>
            <template v-else>
              <p v-if="!ad && inventoryNotice">{{ inventoryNotice === 'unavailable' ? t.giftInventoryUnavailable : t.giftNoInventory }}</p>
              <p>{{ ad ? t.giftAdNoReward : copy.note }}</p>
            </template>
          </div>
          <button type="button" class="secondary" autofocus @click="close">{{ copy.cancel }}</button>
        </div>
      </dialog>
    </Teleport>
  </template>
</template>

<style scoped>
.gift-action { gap: .55rem; min-height: 44px; }
.gift-trigger, .gift-close {
  width: 44px; height: 44px; padding: 0; flex: none;
  background: transparent; color: var(--accent);
}
.gift-trigger[aria-current] { color: #292032; background: var(--accent); }
.gift-trigger:hover:not([aria-current]), .gift-close:hover { background: var(--surface-raised); }
button svg { width: 23px; height: 23px; fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }
.gift-dialog {
  position: fixed; inset: 0; margin: auto; padding: 0; width: min(26rem, 100% - 24px);
  max-height: calc(100dvh - 24px); overflow: auto; overscroll-behavior: contain;
  color: inherit; background: var(--surface); border: 1px solid var(--line); border-radius: 18px;
  box-shadow: 0 20px 64px #0006;
}
.gift-dialog::backdrop { background: #0a0715a8; touch-action: none; }
.gift-body { display: grid; gap: 1rem; padding: .75rem 1.25rem 1.25rem; }
.gift-heading { display: flex; align-items: center; justify-content: space-between; margin-right: -.5rem; }
.gift-close { color: inherit; }
.gift-sample {
  display: grid; grid-template-columns: 56% 44%; align-items: center; padding: .75rem .5rem .75rem 1rem;
  background: linear-gradient(115deg, #39253f, #4e385d 55%, #35315a); border-radius: 12px;
}
.gift-sample span { font-size: .78rem; color: #f5cee7; }
.gift-sample strong { display: block; margin-top: .5rem; font-size: 1.25rem; line-height: 1.3; text-wrap: balance; color: #fff4e4; }
.gift-sample svg { width: 100%; max-height: min(9rem, 30dvh); }
.gift-ad { grid-template-columns: minmax(0, 1fr); gap: .75rem; overflow-wrap: anywhere; }
.gift-ad dl { display: grid; gap: .25rem; margin: 0; color: #fff4e4; }
.gift-ad dt { font-size: .78rem; color: #f5cee7; }
.gift-ad dd { margin: 0; }
.gift-dialog p { font-size: .94rem; line-height: 1.55; }
.gift-status { display: grid; gap: inherit; }
.gift-body > button { min-height: 44px; }
@media (max-width: 620px), (max-height: 480px) and (pointer: coarse) {
  .gift-dialog {
    inset: auto 0 0; width: min(100%, 32rem); max-width: 100%; max-height: calc(100dvh - max(8px, env(safe-area-inset-top)));
    border-radius: 20px 20px 0 0;
  }
  .gift-body { padding-bottom: max(1.25rem, env(safe-area-inset-bottom)); }
}
@media (max-height: 420px) {
  .gift-body { gap: .5rem; padding-top: .25rem; }
  .gift-sample { padding-block: .5rem; }
  .gift-sample svg { max-height: 22dvh; }
}
</style>
