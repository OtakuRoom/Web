<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, useId, watch } from 'vue'
import { useRoute } from 'vue-router'
import { accountLink } from '../account/links'
import { accountSession, accountState } from '../account/browser'
import type { AlbumView, PublicScene } from '../app/runtime'
import { t } from '../locales'
import type { AttachmentCheck } from '../media/attachments'
import { abortScope, waitFor } from '../network/abort-scope'
import Artwork from '../ui/Artwork.vue'
import Icon from '../ui/Icon.vue'
import { accessNotice, labels } from './labels'
import type { Purchase, ReaderNotice, ReaderPhase } from './session'
import { readingPaused } from './visibility'

const props = defineProps<{
  phase: ReaderPhase
  awaitingDisplay: boolean
  sceneOnly: boolean
  notice?: ReaderNotice
  attachmentCheck?: AttachmentCheck
  view: AlbumView
  scene: PublicScene
  appUrl?: string
  online: boolean
}>()
const route = useRoute()
const emit = defineEmits<{ confirm: [kind: Purchase]; retry: [] }>()
const purchase = computed<Purchase | undefined>(() =>
  props.phase === 'scene' || props.phase === 'attachment' ? props.phase : undefined)
const isClip = computed(() => props.scene.kind === 2)
// A cached scene cannot supply the separate grant required by an attachment or video.
const needsConnection = computed(() => !props.online && props.phase === 'reload' && props.sceneOnly &&
  (props.scene.kind === 1 || isClip.value))
const receipt = computed(() => accountState.value.status === 'signed-in' ? accountState.value : undefined)
const displayWarning = computed(() => props.awaitingDisplay ? accessNotice(true, undefined, props.sceneOnly) : undefined)
const slow = ref(false)
const checking = ref(false)
const balanceFailed = ref(false)
const keepTab = computed(() => props.phase === 'reload' || props.phase === 'attachment')
const balanceHint = useId()
const previousPurchase = computed(() => props.phase === 'pending' || props.phase === 'interrupted')
const changed = computed(() => props.notice === 'availabilityChanged')
const refusal = computed(() => purchase.value &&
  (props.notice === 'denied' || props.notice === 'insufficient' || props.notice === 'dailyLimit')
  ? props.notice : undefined)
const decision = ref(0)
const showBalance = computed(() => previousPurchase.value ||
  (!!purchase.value && (receipt.value?.coin === undefined || (props.notice && !changed.value))))
const disabled = computed(() => !props.online || checking.value || !receipt.value || receipt.value.coin === undefined)
const life = new AbortController()
const walletHint = useId()
const chargeHint = useId()
const riskHint = useId()
const noticeHint = useId()
const attachmentHint = useId()
const moreHint = useId()
const warning = computed(() => {
  const check = props.attachmentCheck
  if (purchase.value !== 'attachment' || !check?.some(file => file.status !== 'candidate')) return
  const words = labels.value
  const types: Record<AttachmentCheck[number]['format'], string> = {
    'video/mp4': 'MP4/M4V', 'video/quicktime': 'MOV', 'video/webm': 'WebM', 'video/x-matroska': 'MKV',
    'text/plain': 'TXT', 'text/markdown': 'Markdown', 'text/html': 'HTML',
    image: words.image, unsupported: words.otherFile,
  }
  const rows = check.flatMap(({ format, status }, index) => {
    if (status === 'candidate') return []
    const number = words.fileNumber.replace('{n}', String(index + 1))
    const type = types[format] + (format.startsWith('video/') ? ' ' + words.video : '')
    const result = status === 'unavailable' ? words.cannotOpen : words.notChecked
    return [{ status, text: [number, type, result].join(' · ') }]
  })
  const rest = rows.slice(3)
  const unavailable = rest.filter(row => row.status === 'unavailable').length
  const unknown = rest.length - unavailable
  return {
    hint: rest.length ? attachmentHint + ' ' + moreHint : attachmentHint,
    group: words.attachmentGroup.replace('{n}', String(check.length)),
    first: rows.slice(0, 3), rest,
    more: [
      unavailable && words.moreUnavailable.replace('{n}', String(unavailable)),
      unknown && words.moreUnchecked.replace('{n}', String(unknown)),
    ].filter(Boolean).join(' · '),
  }
})

const purchaseHints = computed(() => [
  receipt.value && walletHint, purchase.value === 'attachment' && chargeHint, warning.value?.hint, riskHint, noticeHint,
].filter(Boolean).join(' '))

const charge = ref<HTMLElement>()
const refusalAlert = ref<HTMLElement>()
let requested: Purchase | 'retry' | undefined
function requestAccess(action: Purchase | 'retry') {
  requested = action
  if (action === 'retry') emit('retry')
  else emit('confirm', action)
}

watch(() => props.phase, (phase, _, cleanup) => {
  // A purchase offered again under the same tap needs fresh consent, even if preflight failed before sending.
  if (purchase.value) decision.value++
  slow.value = balanceFailed.value = false
  if (phase === 'loading') {
    const timer = setTimeout(() => { slow.value = true }, 5500)
    cleanup(() => clearTimeout(timer))
  } else if (requested) {
    // Loading removes the trigger. Restore lost focus to its result, never the next purchase.
    const target = requested === phase && refusal.value ? refusalAlert
      : phase === 'attachment' && requested !== 'attachment' ? charge : undefined
    requested = undefined
    if (target) void nextTick(() => {
      const node = target.value
      if (props.phase !== phase || !node?.isConnected || node.closest('[inert]') ||
          document.activeElement !== document.body || !document.hasFocus() || readingPaused()) return
      if (target === charge) return node.focus()
      node.focus({ preventScroll: true })
      if (document.activeElement === node) node.scrollIntoView({ block: 'nearest' })
    })
  }
}, { immediate: true })

async function checkBalance() {
  if (checking.value) return
  checking.value = true
  balanceFailed.value = false
  const check = abortScope(15_000, life.signal)
  try {
    await waitFor(accountSession.refreshBalance(check.signal), check.signal)
    balanceFailed.value = receipt.value?.coin === undefined
  } catch { balanceFailed.value = true }
  finally {
    checking.value = false
    check.dispose()
  }
}

onBeforeUnmount(() => life.abort())
</script>

<template>
  <div class="reader-access">
    <div v-if="phase === 'loading'" class="loading-reader" role="status">
      <span class="spinner" />
      <p>{{ slow ? labels.slow : t.loading }}</p>
      <p v-if="displayWarning" class="load-message">{{ displayWarning }}</p>
    </div>
    <section v-else class="card access-card">
      <div v-if="purchase" class="video-access-preview">
        <Artwork fill :key="scene.identity" :scene="scene" fit="contain" />
      </div>
      <div class="access-body">
        <div>
          <div class="muted byline">{{ view.source.name || view.source.sourceName }} · {{ view.album.name }}</div>
          <h2>{{ scene.bookmark || scene.identity }}</h2>
        </div>
        <div v-if="receipt" :id="walletHint" class="wallet row">
          <Icon name="coin" :size="18" />
          <span>{{ labels.balance }} {{ receipt.coin ?? '—' }} {{ t.coins }}</span>
          <span v-if="keepTab && receipt.lastCost !== undefined" class="muted">{{ labels.cost }} {{ receipt.lastCost }} {{ t.coins }}</span>
        </div>
        <p v-if="changed" role="alert" class="danger">{{ labels.availabilityChanged }}</p>
        <p v-if="refusal" ref="refusalAlert" tabindex="-1" role="alert" class="danger">{{ labels[refusal] }}</p>
        <template v-if="purchase">
          <p v-if="purchase === 'attachment'" ref="charge" :id="chargeHint" tabindex="-1">
            {{ accessNotice(awaitingDisplay, isClip ? 'videoCharge' : 'fileCharge') }}
          </p>
          <div v-if="warning" class="attachment-check">
            <div :id="attachmentHint">
              <strong>{{ warning.group }}</strong>
              <p v-for="row of warning.first" :key="row.text">{{ row.text }}</p>
            </div>
            <details v-if="warning.rest.length">
              <summary :id="moreHint">{{ warning.more }}</summary>
              <div class="check-list" tabindex="0" role="region" :aria-labelledby="moreHint">
                <p v-for="row of warning.rest" :key="row.text">{{ row.text }}</p>
              </div>
            </details>
            <button type="button" class="button" data-intent="recheck-attachments" :disabled="!online || checking"
                    @click="requestAccess('retry')"><Icon name="refresh" :size="18" />{{ labels.recheck }}</button>
          </div>
          <p :id="riskHint" class="muted">{{ purchase === 'attachment' ? labels.mediaRisk : labels.risk }}</p>
          <p :id="noticeHint" class="muted">{{ labels.notice }}</p>
        </template>
        <template v-else-if="needsConnection">
          <p v-if="displayWarning">{{ displayWarning }}</p>
          <p role="status">{{ labels.attachmentOffline.replace('{action}', labels.reload) }}</p>
        </template>
        <p v-else-if="phase === 'reload'">{{ accessNotice(awaitingDisplay, 'reload', sceneOnly) }}</p>
        <p v-else-if="phase === 'retry'" role="alert">{{ t.failed }}</p>
        <p v-else-if="phase === 'pending' && sceneOnly" role="status">{{ labels.attachmentPending }}</p>
        <p v-else-if="phase !== 'ready' && phase !== 'attachment' && phase !== 'scene'" role="status">{{ labels[phase] }}</p>
        <p v-if="displayWarning && !purchase && phase !== 'reload'">{{ displayWarning }}</p>
        <p v-if="notice && !changed && !refusal" role="alert" class="danger">{{ labels[notice] }}</p>
        <p v-if="previousPurchase" :id="balanceHint" class="muted">{{ labels.checkLimit }}</p>
        <p v-if="balanceFailed" role="alert" class="danger">{{ labels.checkFailure }}</p>
        <p v-if="!online && (purchase || showBalance || phase === 'retry')" role="status">{{ t.offline }}</p>
        <div class="access-actions">
          <button v-if="purchase" class="button primary" :data-testid="'confirm-' + purchase"
                  :data-intent="decision > 1 ? 'review-' + purchase + '-' + decision : 'confirm-' + purchase"
                  :aria-describedby="purchaseHints" :disabled="disabled" @click="requestAccess(purchase)">
            <Icon :name="purchase === 'attachment' && isClip ? 'play' : 'lock'" :size="19" />
            {{ purchase === 'scene' ? labels.buyScene : isClip ? labels.buyVideo : labels.buyFile }}
          </button>
          <button v-if="showBalance" class="button tonal" :disabled="!online || checking"
                  :aria-describedby="previousPurchase ? balanceHint : undefined" @click="checkBalance">
            <span v-if="checking" class="spinner" />{{ labels.check }}
            <span v-if="receipt?.coin !== undefined">{{ receipt.coin }} {{ t.coins }}</span>
          </button>
          <button v-else-if="phase === 'retry' || phase === 'busy' || phase === 'reload'" class="button primary"
                  :disabled="needsConnection" @click="requestAccess('retry')">
            <Icon name="retry" :size="18" />{{ phase === 'reload' ? labels.reload : t.retry }}
          </button>
          <RouterLink v-else-if="phase === 'login'" :to="accountLink(route, '/account')" class="button primary">{{ t.account }}</RouterLink>
          <a v-else-if="!purchase && appUrl && phase !== 'assets'" :href="appUrl" class="button tonal" target="_blank" rel="noreferrer noopener">
            <Icon name="external" :size="18" />{{ labels.app }}
          </a>
        </div>
      </div>
    </section>
  </div>
</template>

<style scoped>
.reader-access {
  display: flex;
  width: 100%;
  height: 100%;
  min-width: 0;
  min-height: 0;
  overflow: auto;
  padding: clamp(8px, 2.5vw, 24px);
  overscroll-behavior: contain;
}
.loading-reader {
  margin: auto;
  display: grid;
  justify-items: center;
  gap: 10px;
  width: min(100%, 380px);
  color: var(--muted);
  text-align: center;
}
.access-card { margin: auto; width: min(100%, 432px); }
.video-access-preview { position: relative; width: 100%; aspect-ratio: 16 / 9; border-radius: 11px 11px 0 0; }
.access-body { padding: clamp(12px, 3vw, 20px); display: grid; grid-template-columns: minmax(0,1fr); gap: 11px; }
.access-body p, .byline, .wallet { font-size: .93rem; }
.wallet { color: var(--primary); flex-wrap: wrap; gap: 4px; }
.wallet .muted { margin-inline-start: auto; }
.access-card:has(.attachment-check) .video-access-preview { max-height: clamp(92px, 24vw, 154px); }
.access-body:has(.attachment-check) { gap: 8px; }
.attachment-check { background: var(--soft); padding: 10px 12px 0; border-radius: 8px; font-size: .93rem; }
.attachment-check p { margin-top: 4px; }
.attachment-check summary { color: var(--primary); min-height: 44px; align-content: center; }
.attachment-check summary:hover { text-decoration: underline; }
.attachment-check .button { margin-inline-start: -10px; padding-inline: 10px; }
.check-list { max-height: 24dvh; overflow: auto; }
.access-actions { display: grid; gap: 8px; }
.access-actions:empty { display: none; }
@media (min-width: 600px) and (max-height: 560px) {
  .access-card:has(.video-access-preview) { display: flex; width: min(100%, 788px); align-items: center; }
  .video-access-preview { width: 36%; flex: none; margin-inline: 12px 0; border-radius: 8px; }
  .access-body { padding: 12px; gap: 6px; }
}
</style>
