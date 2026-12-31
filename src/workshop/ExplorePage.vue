<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { goBack, previousPath } from '../app/navigation'
import { customSources } from '../catalog/subscriptions'
import { loadSourceSummary, pendingPolicy, previewSourceNames, type PublicationSource } from '../app/runtime'
import { retryRead } from '../network/read-retry'
import { t } from '../locales'
import Artwork from '../ui/Artwork.vue'
import Icon from '../ui/Icon.vue'
import Sheet from '../ui/Sheet.vue'
import SourcePreview from './SourcePreview.vue'
import { useDirectory } from './directory'
import { status } from './labels'
import { sourceLabels as labels } from './sourceLabels'
import { useSourceRetry } from './sourceRetry'

const media = matchMedia('(min-width: 960px)')
const split = ref(media.matches)
const adjust = () => { split.value = media.matches }
media.addEventListener('change', adjust)
onBeforeUnmount(() => media.removeEventListener('change', adjust))

const { list, loading, waiting, failed, slow, offline, refresh } = useDirectory<PublicationSource>({
  select: all => {
    // Keep discovery in the permitted catalog so browsing never forwards a query to a search engine.
    const featured = previewSourceNames('great')
    return featured.filter(name => all.includes(name))
  },
  load: (name, signal, prior) => retryRead(() => loadSourceSummary(name, signal, prior), signal),
})
// A recommendation can identify an address without confirming its details.
// Keep that address available for a targeted retry.
const { retry, retrying } = useSourceRetry(list, refresh)

const subscribed = computed(() => new Set([...previewSourceNames('official'), ...customSources.value]))
const route = useRoute()
const router = useRouter()
const selected = computed(() => typeof route.query.preview === 'string' ? route.query.preview : undefined)
const detail = computed(() => list.value.find(row => row.name === selected.value)?.data)

function select(name: string) {
  if (selected.value === name) return
  const location = { path: route.path, query: { preview: name } }
  // A modal is one browser Back step. Side-by-side previews share a list entry.
  if (split.value || detail.value) void router.replace(location)
  else void router.push({ ...location, state: { fromExplore: true } })
}
function close() {
  if (history.state?.fromExplore && previousPath() === route.path) goBack(route.path, 'route-layer')
  else void router.replace(route.path)
}
// A preview restored by browser Back no longer has its original dialog
// opener. Return to the matching source when that preview is dismissed.
watch(selected, (next, prior) => {
  if (!next && prior && route.name === 'explore') {
    document.querySelector<HTMLElement>('.details[data-place="' + CSS.escape(prior) + '"]')?.focus({ preventScroll: true })
  }
}, { flush: 'post' })
watch(loading, active => {
  if (!active && !failed.value && !offline.value && selected.value && !list.value.some(row => row.name === selected.value)) close()
})
</script>

<template>
  <section class="explore page" :data-loading="loading" :class="{ split }">
    <div class="directory">
      <span class="sr-only" role="status">{{ retrying ? labels.loading : '' }}</span>
      <div class="spread">
        <p v-if="offline" role="status">{{ t.offline }}</p>
        <p v-else-if="failed && list.length" role="alert">{{ labels.failure }}</p>
        <p v-else-if="slow" role="status">{{ status.slow }}</p>
        <span v-else />
        <button type="button" class="icon-button" :disabled="loading || offline" :aria-label="t.refresh" @click="refresh('all')">
          <span v-if="waiting" class="spinner" /><Icon v-else name="refresh" :size="20" />
        </button>
      </div>
      <div v-if="failed && !list.length" class="empty-state" role="alert">
        {{ labels.failure }}
        <button class="button tonal" :disabled="offline" @click="refresh()">{{ t.retry }}</button>
      </div>
      <div v-else-if="!list.length && !loading" class="empty-state">
        <Icon name="broadcast" :size="36" />{{ labels.nothing }}
        <RouterLink v-if="!offline && !pendingPolicy" to="/" class="button tonal">{{ labels.subscriptions }}</RouterLink>
      </div>
      <ul v-else class="source-list" :aria-busy="loading">
        <template v-if="!list.length"><li v-for="i in 5" :key="i" class="skeleton" /></template>
        <li v-for="row in list" :key="row.name" tabindex="-1" :class="{ selected: selected === row.name, skeleton: !row.data && row.loading }">
          <template v-if="row.data">
            <div class="icon"><Artwork :source="row.data" /></div>
            <button class="details" :data-place="row.name" :aria-pressed="selected === row.name"
                    :aria-haspopup="split ? undefined : 'dialog'" @click="select(row.name)">
              <strong class="ellipsis">{{ row.data.name || row.name }}</strong>
              <small class="muted ellipsis">{{ row.data.publisherName || row.name }}</small>
              <small v-if="row.failed" class="muted">{{ labels.stale }}</small>
            </button>
            <span v-if="subscribed.has(row.name)" class="subscribed" role="img" :aria-label="t.subscriptionSaved" :title="t.subscriptionSaved">
              <Icon name="check" :size="20" />
            </span>
          </template>
          <template v-if="row.failed">
            <span v-if="!row.data" class="ellipsis" role="alert" :title="row.name">{{ labels.failure }} · {{ row.name }}</span>
            <button class="button" :disabled="offline" @click="retry($event, row.name)">{{ t.retry }}</button>
          </template>
        </li>
      </ul>
    </div>
    <aside v-if="split && list.length" :aria-label="labels.details">
      <SourcePreview v-if="detail" :key="detail.sourceName + detail.signedPath" :source="detail" />
      <div v-else class="empty-state"><Icon name="broadcast" :size="44" />{{ labels.select }}</div>
    </aside>
    <Sheet v-else-if="detail" data-back-layer="route" :title="labels.details" @close="close">
      <SourcePreview :key="detail.sourceName + detail.signedPath" :source="detail" />
    </Sheet>
  </section>
</template>

<style scoped>
.explore { padding-top: 0 }
.split { display: grid; grid-template-columns: min(400px, 40%) minmax(0, 1fr); gap: 32px }
.source-list { list-style: none; padding: 0; margin: 0; display: grid; gap: 6px }
.source-list li {
  display: flex;
  position: relative;
  align-items: center;
  gap: 10px;
  padding: 12px;
  min-height: 82px;
  border-radius: 12px;
  min-width: 0;
}
.source-list li:hover { background-color: var(--pressed) }
.source-list .selected { background-color: var(--soft) }
.icon { width: 56px; aspect-ratio: 1; flex: none; border-radius: 20% }
.icon:has(.thumbnail-retry) { position: relative; z-index: 1; pointer-events: none }
.icon :deep(.thumbnail-retry) { pointer-events: auto }
.source-list .button { position: relative; z-index: 1; flex: none }
.details { min-width: 0; text-align: start; flex: 1; display: grid; gap: 2px; grid-template-columns: minmax(0, 1fr); justify-items: start }
.details::after { content: ''; position: absolute; inset: 0; border-radius: 12px }
.details > * { width: 100% }
.details:focus-visible { outline: none }
.details:focus-visible::after { outline: 3px solid var(--primary); outline-offset: 1px }
.subscribed { color: var(--primary); width: 32px; display: grid; place-items: center }
aside { position: sticky; top: var(--scroll-inset); align-self: start; padding: 28px; max-height: calc(100dvh - var(--scroll-inset)); overflow: auto }
@media (max-width: 380px) {
  .source-list li { padding-inline: 6px; gap: 8px }
}
</style>
