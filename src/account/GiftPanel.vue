<script setup lang="ts">
import { onMounted, ref, shallowRef, useId, watch } from 'vue'
import { loadSourceSummary } from '../app/runtime'
import { t } from '../locales'
import { abortScope, waitFor } from '../network/abort-scope'
import { retryRead } from '../network/read-retry'
import Icon from '../ui/Icon.vue'
import { labels } from './labels'
import { useGiftSource } from './gift'
import { onAccountExit, signedIn } from './view'

const props = defineProps<{ source?: string }>()
const emit = defineEmits<{ close: [] }>()
const description = useId()
const note = ref<HTMLElement>()
const source = useGiftSource(() => props.source)

// Snapshot the choice on open. A sample cannot turn into a network request
// when a policy arrives later. An identical policy refresh can keep the view.
const chosen = source.value
const lifetime = new AbortController()
const phase = ref<'sample' | 'loading' | 'ad' | 'noAds' | 'failedAds'>(chosen ? 'loading' : 'sample')
// Samples and ads cannot establish participation, eligibility or weekly
// progress. Viewing one neither authorizes an external visit nor earns a reward.
const display = shallowRef<{ publisher: string; domain: string }>()

function close() {
  if (lifetime.signal.aborted) return
  lifetime.abort()
  display.value = undefined
  emit('close')
}
onAccountExit(close)
watch(source, next => { if (chosen && next !== chosen) close() }, { flush: 'sync' })

async function load() {
  if (!chosen || source.value !== chosen || lifetime.signal.aborted) return
  phase.value = 'loading'
  const scope = abortScope(20_000, lifetime.signal)
  try {
    const read = retryRead(() => loadSourceSummary(chosen, scope.signal), scope.signal)
    const publication = await waitFor(read, scope.signal)
    if (lifetime.signal.aborted || source.value !== chosen) return
    if (publication.sourceName !== chosen) throw Error('Unexpected publisher.')
    // Signed Source metadata has already filtered destinations and restricted ads.
    const publisher = publication.publisherName.trim().slice(0, 160)
    const inventory = publication.giftAdvertisements ?? []
    const total = inventory.reduce((n, item) => n + item.weight, 0)
    if (publisher && Number.isSafeInteger(total) && total > 0) {
      const pick = Math.random() * total
      let offset = 0
      for (const ad of inventory) {
        offset += ad.weight
        if (offset > pick) {
          display.value = { publisher, domain: ad.domain }
          phase.value = 'ad'
          return
        }
      }
    }
    phase.value = 'noAds'
  } catch {
    if (!lifetime.signal.aborted) phase.value = 'failedAds'
  } finally { scope.dispose() }
}

onMounted(() => {
  if (!signedIn.value || document.hidden) return close()
  if (chosen) void load()
  else note.value?.closest('dialog')?.setAttribute('aria-describedby', description)
})
</script>

<template>
  <div v-if="signedIn" class="gift-panel stack">
    <div v-if="display" class="gift-ad banner">
      <span class="tag">{{ labels.ad }}</span>
      <dl>
        <dt>{{ labels.publisher }}</dt>
        <dd><bdi>{{ display.publisher }}</bdi></dd>
        <dt>{{ labels.target }}</dt>
        <dd><bdi dir="ltr">{{ display.domain }}</bdi></dd>
      </dl>
    </div>
    <div v-else-if="phase === 'loading'" class="skeleton banner" aria-hidden="true" />
    <div v-else class="banner gift-sample spread">
      <div>
        <span class="tag">{{ labels.sample }}</span>
        <strong>{{ labels.sampleText }}</strong>
      </div>
      <Icon name="book" :size="54" />
    </div>
    <div :id="description" ref="note" role="status" aria-live="polite" aria-atomic="true">
      <p v-if="phase === 'noAds' || phase === 'failedAds'">{{ labels[phase] }}</p>
      <p class="muted">{{ phase === 'loading' ? labels.loadingAds : display ? labels.displayOnly : labels.sampleOnly }}</p>
    </div>
    <div class="row actions">
      <button v-if="phase === 'failedAds'" type="button" class="button" data-intent="retry-gift" @click="load">
        {{ t.retry }}
      </button>
      <button type="button" class="button tonal" autofocus @click="close">{{ t.cancel }}</button>
    </div>
  </div>
</template>

<style scoped>
.banner { min-height: 152px; padding: 16px; border-radius: 14px }
.banner:not(.skeleton) { color: var(--on-tonal); background: var(--tonal) }
.tag { display: inline-block; padding: 2px 8px; border: 1px solid currentColor; font-size: .8rem; border-radius: 6px }
.gift-sample strong { display: block; margin-top: 12px; font-size: 1.24rem; text-wrap: balance }
.gift-ad dl { display: grid; margin-top: 10px; gap: 3px; font-weight: 600 }
.gift-ad dl dt { color: var(--muted); font-size: .86rem; font-weight: 400 }
.gift-ad dd + dt { margin-top: 8px }
.actions { justify-content: flex-end; flex-wrap: wrap }
@media (orientation: landscape) and (max-height: 430px) {
  .gift-panel { gap: 6px }
  .banner { min-height: 80px; padding: 6px 12px }
  .gift-ad dl { grid-template-columns: auto minmax(0, 1fr); gap: 0 10px; align-items: center; margin-top: 4px }
  .gift-ad dd + dt { margin-top: 0 }
  .gift-sample strong { margin-top: 4px; font-size: 1rem }
}
</style>
