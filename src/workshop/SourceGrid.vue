<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import { useRoute } from 'vue-router'
import { personalScope } from '../account/personalScope'
import { viewRevision } from '../app/navigation'
import { type PublicationSource, currentPolicy, isProductionReading, loadSourceSummary, pendingPolicy, previewSourceNames } from '../app/runtime'
import { currentPublication } from '../catalog/snapshots'
import { customSources, fixedSources, orderableSources, refreshSubscriptions, subscriptionsUnavailable } from '../catalog/subscriptions'
import { t } from '../locales'
import { retryRead } from '../network/read-retry'
import Artwork from '../ui/Artwork.vue'
import Icon from '../ui/Icon.vue'
import ShareButton from '../ui/ShareButton.vue'
import { useDirectory } from './directory'
import { status } from './labels'
import { sourceTitle } from './metadataFormat'
import PublicationLink from './PublicationLink.vue'
import SourceFacts from './SourceFacts.vue'
import SourceTools from './SourceTools.vue'
import { sourceLabels as labels } from './sourceLabels'
import { useSourceRetry } from './sourceRetry'

// Custom subscriptions belong to the current confirmed personal scope in this browser.
const editable = computed(() => isProductionReading() && !fixedSources.value)
// A saved address can identify a subscription after reload. A previous
// title could misidentify the source until its current details are verified.
const saved = computed(() => new Set(editable.value ? orderableSources(customSources.value, currentPolicy.value) : []))
const tools = ref<InstanceType<typeof SourceTools>>()
const route = useRoute()
const visit = viewRevision.value
const { list, loading, waiting, failed, slow, offline, refresh } = useDirectory<PublicationSource>({
  activeSubscriptions: () => editable.value && route.name === 'home' && visit === viewRevision.value,
  select(all) {
    if (!editable.value || !currentPolicy.value) return all
    const included = new Set([...previewSourceNames('official'), ...customSources.value])
    return [...included].filter(name => all.includes(name))
  },
  load(name, signal, previous) {
    return retryRead(() => {
      // While cards are paused, a batch can evict its first icons before they are shown.
      const admission = tools.value?.opened ? 'if-space' : 'lru'
      return loadSourceSummary(name, signal, previous, admission)
    }, signal)
  },
})
const { retry, retrying } = useSourceRetry(list, refresh)
const sources = computed(() => list.value.flatMap(row => row.data ? [row.data] : []))

function retryLabel(address: string, name?: string) {
  const title = sourceTitle(name)
  const duplicate = title && list.value.some(row => row.name !== address &&
    (sourceTitle(row.data?.name) || row.name) === title)
  return t.value.retry + ' · ' + (title ? duplicate ? title + ' · ' + address : title : address)
}

const shareableSources = computed(() => new Set(list.value.flatMap(row =>
  row.data && row.name === row.data.sourceName && !row.loading && !row.failed ? [row.data] : [])))

function canShare(source?: PublicationSource) {
  return !!source && !pendingPolicy.value && currentPublication(source) && shareableSources.value.has(source)
}

function shareLabel(address: string, name?: string) {
  const title = sourceTitle(name)
  return t.value.share + ' · ' + (title && title !== address ? title + ' · ' + address : address)
}

async function retrySaved(event: MouseEvent) {
  const button = event.currentTarget as HTMLButtonElement
  const owner = personalScope.value
  const path = route.fullPath
  const focused = document.activeElement === button
  if (!owner) return
  refreshSubscriptions()
  if (!focused || subscriptionsUnavailable.value) return
  await nextTick()
  if (personalScope.value === owner && visit === viewRevision.value && route.fullPath === path &&
      !button.isConnected && document.activeElement === document.body) tools.value?.focusAdd()
}
</script>

<template>
  <section class="page subscriptions" :data-loading="loading">
    <span class="sr-only" role="status">{{ retrying ? labels.loading : '' }}</span>
    <div v-if="editable && (!personalScope || subscriptionsUnavailable)" class="row card" role="status">
      <span>{{ personalScope ? labels.readUnavailable : labels.scopeUnavailable }}</span>
      <button v-if="personalScope && subscriptionsUnavailable" type="button" class="button" @click="retrySaved">{{ labels.retrySaved }}</button>
    </div>
    <div v-if="offline || slow || failed && list.length" class="network-status row card" role="status">
      <span>{{ offline ? sources.length ? status.offline : t.offline : slow ? status.slow : labels.failure }}</span>
      <button v-if="failed && !offline && !loading" class="button" @click="refresh('all')">{{ t.retry }}</button>
    </div>
    <div v-if="failed && !list.length" class="empty-state" role="alert">
      <Icon name="alert" :size="36" />{{ labels.failure }}
      <button class="button tonal" :disabled="offline" @click="refresh()">{{ t.retry }}</button>
    </div>
    <ul v-else-if="list.length || loading" class="source-grid" :aria-busy="loading" :aria-label="t.subscribed">
      <template v-if="!list.length">
        <li v-for="n in 4" :key="n" class="skeleton" />
      </template>
      <li v-for="row in list" :key="row.name" tabindex="-1" :class="{ skeleton: row.loading && !row.data }">
        <template v-if="row.data">
          <div class="source-icon">
            <Artwork :source="row.data" :demand="tools?.opened ? 'paused' : 'visible'" />
          </div>
          <PublicationLink :to="'/source/view/' + row.name" :source="row.data" :data-place="row.name" class="source-name">
            <strong>{{ row.data.name || row.name }}</strong>
          </PublicationLink>
          <span v-if="row.data.publisherName" class="publisher ellipsis" :title="row.data.publisherName">
            {{ labels.publisher }} <b>{{ row.data.publisherName }}</b>
          </span>
          <SourceFacts :source="row.data" />
          <div v-if="canShare(row.data)" class="source-share">
            <ShareButton :key="row.data.signedPath" :target="{ kind: 'source', sourceName: row.name }" compact
                         :title="shareLabel(row.name, row.data.name)" :available="() => canShare(row.data)" />
          </div>
          <span v-if="row.failed" class="stale muted">{{ labels.stale }}</span>
          <button v-if="row.failed" class="icon-button retry" :disabled="offline"
                  :aria-label="retryLabel(row.name, row.data.name)" @click="retry($event, row.name)">
            <Icon name="retry" />
          </button>
        </template>
        <template v-else-if="row.failed">
          <Icon v-if="!saved.has(row.name)" name="alert" class="muted" :size="32" />
          <span>{{ labels.failure }}</span>
          <template v-if="saved.has(row.name)">
            <small class="muted">{{ labels.retained }}</small>
            <code class="saved-address">{{ row.name }}</code>
          </template>
          <code v-else class="ellipsis" :title="row.name">{{ row.name }}</code>
          <button class="button" :disabled="offline" :aria-label="retryLabel(row.name)" @click="retry($event, row.name)">{{ t.retry }}</button>
        </template>
      </li>
    </ul>
    <div v-else-if="!editable || (personalScope && !subscriptionsUnavailable)" class="empty-state">
      <Icon name="pin" :size="40" />
      <p>{{ editable ? labels.empty : labels.nothing }}</p>
      <RouterLink v-if="editable" to="/explore" class="button tonal">{{ labels.discover }}</RouterLink>
    </div>
    <div v-if="editable || list.length || failed" class="bottom-tools row">
      <button class="button" :disabled="offline || loading" @click="refresh('all')">
        <span v-if="waiting" class="spinner" /><Icon v-else name="refresh" :size="20" />{{ t.refresh }}
      </button>
      <SourceTools v-if="editable" ref="tools" :sources="sources" />
    </div>
  </section>
</template>

<style scoped>
.subscriptions {
  --tools-inset: 68px;
  padding-bottom: calc(var(--tools-inset) + 16px);
  display: grid;
  gap: 12px;
}
.source-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(190px, 100%), 1fr));
  margin: 0;
  padding: 0;
  gap: 12px;
  list-style: none;
}
/* A status message with a retry button can appear above the toolbar after focus moves. */
.source-grid :deep(:is(a, button)) { scroll-margin-block-end: calc(var(--tools-inset) + 84px) }
.source-grid li {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 4px;
  min-width: 0;
  min-height: 244px;
  border-radius: 12px;
  background-color: var(--surface);
  border: 1px solid var(--line);
  padding: 12px 8px 10px;
}
.network-status {
  position: fixed; width: max-content; max-width: calc(100% - var(--rail) - 24px);
  bottom: calc(var(--bottom-height) + var(--tools-inset)); right: max(12px, env(safe-area-inset-right));
  padding: 10px 14px; z-index: 5; box-shadow: var(--shadow); font-size: 14px;
}
.stale { font-size: 12px; color: var(--danger) }
.saved-address { overflow-wrap: anywhere; font-size: 13px }
.source-grid li:has(a:hover) { border-color: var(--primary); box-shadow: 0 2px 8px #2415300c }
.source-grid li > * { max-width: 100% }
.source-icon:has(.thumbnail-retry) { position: relative; z-index: 2; pointer-events: none }
.source-icon :deep(.thumbnail-retry) { pointer-events: auto }
.source-grid li:has(a:active) { background-color: var(--pressed) }
.source-icon { width: min(120px, 100%); aspect-ratio: 1; border-radius: 20%; margin-bottom: 2px }
.source-name { font-size: 16px; line-height: 1.25 }
.source-name strong { display: block; overflow: hidden; white-space: nowrap; text-overflow: ellipsis }
.source-name::after { content: ''; position: absolute; inset: 0; border-radius: 12px }
.source-name:focus-visible { outline: none }
.source-name:focus-visible::after { outline: 3px solid var(--primary); outline-offset: 1px }
.publisher { font-size: 12px; color: var(--muted) }
.publisher b { font-size: 14px; color: var(--primary); font-weight: 500 }
.source-facts { margin-top: auto; width: 100% }
.retry { position: absolute; right: 6px; top: 6px; background: var(--surface); color: var(--danger) }
.source-share { position: absolute; right: 6px; top: 6px; z-index: 1 }
.source-share :deep(.publication-share) { background: var(--surface) }
.bottom-tools {
  position: fixed;
  inset: auto env(safe-area-inset-right) var(--bottom-height) calc(var(--rail) + env(safe-area-inset-left));
  justify-content: center;
  padding: 6px 4px;
  border-top: 1px solid var(--line);
  background: var(--bg);
  z-index: 4;
}
@media (max-width: 600px) {
  .source-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px }
  .bottom-tools .button, .bottom-tools :deep(.button) { padding-inline: 12px }
}
@media (max-width: 350px) {
  .bottom-tools { gap: 4px }
  .bottom-tools :deep(.button) { gap: 4px; padding-inline: 7px; font-size: 14px }
}
</style>
