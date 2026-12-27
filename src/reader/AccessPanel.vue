<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { accountLink } from '../account/links'
import { accountSession, accountState } from '../account/browser'
import type { AlbumView, PublicScene } from '../app/runtime'
import { t } from '../locales'
import { abortScope, waitFor } from '../network/abort-scope'
import Artwork from '../ui/Artwork.vue'
import Icon from '../ui/Icon.vue'
import { labels } from './labels'
import type { Purchase, ReaderNotice, ReaderPhase } from './session'

const props = defineProps<{
  phase: ReaderPhase
  notice?: ReaderNotice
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
const receipt = computed(() => accountState.value.status === 'signed-in' ? accountState.value : undefined)
const slow = ref(false)
const checking = ref(false)
const balanceFailed = ref(false)
const keepTab = computed(() => props.phase === 'reload' || props.phase === 'attachment')
const showBalance = computed(() => props.phase === 'pending' || props.phase === 'interrupted' ||
  (!!purchase.value && (props.notice || receipt.value?.coin === undefined)))
const disabled = computed(() => !props.online || checking.value || !receipt.value || receipt.value.coin === undefined)
const life = new AbortController()

watch(() => props.phase, (phase, _, cleanup) => {
  slow.value = balanceFailed.value = false
  if (phase === 'loading') {
    const timer = setTimeout(() => { slow.value = true }, 5500)
    cleanup(() => clearTimeout(timer))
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
      <p class="load-message">{{ slow ? labels.slow : t.loading }}</p>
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
        <div v-if="receipt" class="wallet row">
          <Icon name="coin" :size="18" />
          <span>{{ labels.balance }} {{ receipt.coin ?? '—' }} {{ t.coins }}</span>
          <span v-if="keepTab && receipt.lastCost !== undefined" class="muted">{{ labels.cost }} {{ receipt.lastCost }} {{ t.coins }}</span>
        </div>
        <template v-if="purchase">
          <p v-if="purchase === 'attachment'">{{ isClip ? labels.videoCharge : labels.fileCharge }}</p>
          <p class="muted">{{ purchase === 'attachment' ? labels.mediaRisk : labels.risk }}</p>
          <p class="muted">{{ labels.notice }}</p>
        </template>
        <p v-else-if="phase === 'reload'">{{ labels.noRefresh }}</p>
        <p v-else-if="phase === 'retry'" role="alert">{{ t.failed }}</p>
        <p v-else-if="phase !== 'ready' && phase !== 'attachment' && phase !== 'scene'" role="status">{{ labels[phase] }}</p>
        <p v-if="notice" role="alert" class="danger">{{ labels[notice] }}</p>
        <p v-if="balanceFailed" role="alert" class="danger">{{ labels.checkFailure }}</p>
        <p v-if="!online && (purchase || showBalance || phase === 'retry')" role="status">{{ t.offline }}</p>
        <div class="access-actions">
          <button v-if="purchase" class="button primary" :data-intent="'confirm-' + purchase" :data-testid="'confirm-' + purchase"
                  :disabled="disabled" @click="emit('confirm', purchase)">
            <Icon :name="purchase === 'attachment' && isClip ? 'play' : 'lock'" :size="19" />
            {{ purchase === 'scene' ? labels.buyScene : isClip ? labels.buyVideo : labels.buyFile }}
          </button>
          <button v-if="showBalance" class="button tonal" :disabled="!online || checking" @click="checkBalance">
            <span v-if="checking" class="spinner" />{{ labels.check }}
            <span v-if="receipt?.coin !== undefined">{{ receipt.coin }} {{ t.coins }}</span>
          </button>
          <button v-else-if="phase === 'retry' || phase === 'busy' || phase === 'reload'" class="button primary"
                  @click="emit('retry')">
            <Icon name="retry" :size="18" />{{ phase === 'reload' ? labels.reload : t.retry }}
          </button>
          <RouterLink v-else-if="phase === 'login'" :to="accountLink(route, '/account')" class="button primary">{{ t.account }}</RouterLink>
          <a v-else-if="!purchase && appUrl" :href="appUrl" class="button tonal" target="_blank" rel="noreferrer noopener">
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
.access-actions { display: grid; gap: 8px; }
.access-actions:empty { display: none; }
@media (min-width: 600px) and (max-height: 560px) {
  .access-card:has(.video-access-preview) { display: flex; width: min(100%, 788px); align-items: center; }
  .video-access-preview { width: 36%; flex: none; margin-inline: 12px 0; border-radius: 8px; }
  .access-body { padding: 12px; gap: 6px; }
}
</style>
