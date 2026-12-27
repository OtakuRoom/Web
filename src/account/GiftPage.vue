<script setup lang="ts">
import { ref, useId } from 'vue'
import { t } from '../locales'
import Icon from '../ui/Icon.vue'
import Sheet from '../ui/Sheet.vue'
import AccountNotice from './AccountNotice.vue'
import GiftPanel from './GiftPanel.vue'
import { useGiftSource } from './gift'
import { labels } from './labels'
import { signedIn } from './view'

const source = useGiftSource()
const description = useId()
const opened = ref(false)
</script>

<template>
  <div class="narrow account-card">
    <AccountNotice v-if="!signedIn" />
    <section v-else class="card gifts">
      <div class="gift-icon"><Icon name="gift" :size="40" /></div>
      <div class="stack">
        <h2>{{ labels.giftRules }}</h2>
        <p :id="description" class="muted">{{ source ? labels.giftInfo : labels.sampleOnly }}</p>
        <button type="button" class="button primary gift-action" aria-haspopup="dialog"
                :aria-describedby="description" data-intent="view-gift" @click="opened = true">{{ labels.viewAd }}</button>
      </div>
    </section>
    <Sheet v-if="opened" :title="t.gifts" @close="opened = false">
      <GiftPanel @close="opened = false" />
    </Sheet>
  </div>
</template>

<style scoped>
.gifts { display: grid; align-items: start; gap: 20px; padding: clamp(20px, 4vw, 32px) }
.gifts .stack { gap: 12px }
.gift-icon { width: 72px; height: 72px; border-radius: 50%; display: grid; place-items: center; background: var(--tonal); color: var(--on-tonal) }
.gift-action { justify-self: start; margin-top: 4px }
@media (min-width: 520px) {
  .gifts { grid-template-columns: auto minmax(0, 1fr) }
}
</style>
