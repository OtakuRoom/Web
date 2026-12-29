<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, shallowRef, useId, watch } from 'vue'
import { useRoute } from 'vue-router'
import { previewSourceNames, sourceCatalogRevision } from '../app/runtime'
import { t } from '../locales'
import Icon from '../ui/Icon.vue'
import { accountRevision, accountSession, receiptRevision } from './browser'
import { coins, labels } from './labels'
import { walletSources } from './links'
import { onAccountExit, signedIn } from './view'

const id = useId()
const route = useRoute()
const rules = shallowRef(false)
const request = shallowRef<AbortController>()
const failed = shallowRef<typeof signedIn.value>()
// Balance changes alone cannot explain why a purchase was refused.
const issue = computed(() => {
  const account = signedIn.value
  if (!account || request.value) return
  if (failed.value === account) return labels.value.balanceFailed
  if (typeof account.issue === 'number') return labels.value.serviceError + ' ' + account.issue
  if (account.issue === 'not-enough-coin') return labels.value.lowBalance
})

onAccountExit(() => {
  request.value?.abort()
  request.value = undefined
  failed.value = undefined
  rules.value = false
})

async function refreshBalance() {
  if (request.value || !signedIn.value) return
  const operation = new AbortController()
  request.value = operation
  failed.value = undefined
  try {
    await accountSession.refreshBalance(operation.signal)
    if (signedIn.value?.coin !== undefined && signedIn.value.issue === undefined) return
  } catch { /* Lock or storage failure may preclude a wallet update. */ }
  finally { if (request.value === operation) request.value = undefined }
  if (!operation.signal.aborted) failed.value = signedIn.value
}

// Reading the local ledger never requests a balance or retries a purchase.
const sources = computed<readonly string[]>(prior => {
  const next = walletSources(route, previewSourceNames())
  // Periodic policy checks can republish an identical directory. They must not
  // compete with an outstanding receipt for the account lock.
  return prior && prior.length === next.length && prior.every((name, i) => name === next[i]) ? prior : next
})
const visible = shallowRef(false)
const retry = shallowRef(0)
const reviewing = shallowRef(false)
const review = shallowRef<Awaited<ReturnType<typeof accountSession.readingReview>> | 'failed'>()
const life = new AbortController()
onMounted(() => {
  const update = () => { visible.value = !document.hidden }
  const { signal } = life
  document.addEventListener('visibilitychange', update, { signal })
  window.addEventListener('pageshow', update, { signal })
  window.addEventListener('pagehide', () => { visible.value = false }, { signal })
  update()
})
onBeforeUnmount(() => life.abort())

watch([signedIn, sources, accountRevision, visible, sourceCatalogRevision, receiptRevision, retry],
  async ([account, scope, revision, active], [previous, priorScope, priorRevision], cleanup) => {
    reviewing.value = false
    if (!account || !active || !scope.length) {
      review.value = undefined
      return
    }
    if (account.userId !== previous?.userId || scope !== priorScope || revision !== priorRevision) {
      review.value = undefined
    }
    const operation = new AbortController()
    const delay = window.setTimeout(() => { reviewing.value = true }, 350)
    cleanup(() => {
      window.clearTimeout(delay)
      operation.abort()
    })
    try {
      const next = await accountSession.readingReview(account.userId, scope, operation.signal)
      if (!operation.signal.aborted) review.value = next
    } catch {
      if (!operation.signal.aborted) review.value = 'failed'
    } finally {
      window.clearTimeout(delay)
      if (!operation.signal.aborted) reviewing.value = false
    }
  }, { flush: 'sync' })
</script>

<template>
  <div v-if="signedIn" class="account-wallet list-row">
    <div class="balance row" :aria-busy="!!request">
      <button type="button" class="coin-rules" :aria-controls="id" :aria-expanded="rules" @click="rules = !rules">
        <Icon name="coin" />
        <span>
          <strong aria-live="polite">{{ signedIn.coin === undefined ? labels.balanceMissing : coins(signedIn.coin) }}</strong>
          <span class="muted">{{ labels.coinRules }}<Icon :name="rules ? 'up' : 'down'" :size="18" /></span>
        </span>
      </button>
      <button type="button" class="icon-button" :aria-disabled="!!request" :aria-label="labels.refreshBalance"
              :title="labels.refreshBalance" @click="refreshBalance">
        <span v-if="request" class="spinner" />
        <Icon v-else name="refresh" />
      </button>
    </div>
    <p v-if="signedIn.lastCost !== undefined" class="muted">{{ labels.lastCost }} · {{ coins(signedIn.lastCost) }}</p>
    <p v-if="issue" role="status" class="danger">{{ issue }}</p>
    <p v-if="reviewing" role="status" class="muted">{{ labels.reviewing }}</p>
    <div v-if="review === 'failed' && !reviewing" class="row">
      <p role="status">{{ labels.reviewFailed }}</p>
      <button type="button" class="button" @click="retry++">{{ t.retry }}</button>
    </div>
    <div v-if="review && review !== 'failed' && (review.unknown || review.unseen)" class="receipts" role="status">
      <p v-if="review.unknown">{{ labels.unresolved.replace('{n}', String(review.unknown)) }}</p>
      <p v-if="review.unseen">{{ labels.awaitingDisplay.replace('{n}', String(review.unseen)) }}</p>
    </div>
    <div :id="id" :hidden="!rules" class="muted">
      <template v-if="rules">
        <p>{{ labels.coinUse }}</p>
        <p>{{ labels.coinDelivery }}</p>
      </template>
    </div>
  </div>
</template>

<style scoped>
.account-wallet { display: grid; grid-template-columns: minmax(0, 1fr); gap: 6px; padding-block: 10px; font-variant-numeric: tabular-nums }
.balance { justify-content: space-between }
.coin-rules { text-align: start; gap: 12px; min-height: 44px; padding-inline-end: 10px; border-radius: 8px }
.coin-rules > span { min-width: 0 }
.coin-rules strong { display: block; font-weight: 600; font-size: 1.13rem; overflow-wrap: anywhere }
.coin-rules .muted { display: inline-flex; align-items: center; gap: 3px; color: var(--primary) }
p, .muted { font-size: .91rem }
p + p { margin-top: 6px }
.receipts { padding: 10px 12px; background: var(--soft); border-radius: 8px }
.row .button { flex: none }
@media (max-width: 360px) {
  .coin-rules { gap: 8px; padding: 0 }
  .coin-rules strong { font-size: 1rem }
}
</style>
