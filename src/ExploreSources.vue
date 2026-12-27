<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import { onBeforeRouteLeave } from 'vue-router'
import AlbumGrid from './AlbumGrid.vue'
import CardArtwork from './CardArtwork.vue'
import LoadState from './LoadState.vue'
import SourceSubscription from './SourceSubscription.vue'
import { accountRevision } from './account/browser'
import { currentPolicy, isProductionReading, loadSourceIcon, loadSourceNames, loadSourcePreview, loadSourceSummary,
  previewSourceNames, sourceCatalogRevision, type PublicAlbum } from './browse-content'
import { visit } from './browse-position'
import { t, locale } from './i18n'
import { retryRead } from './network/read-retry'
import { fixedSources } from './source-preferences'
import { useCatalog } from './use-catalog'

const labels = {
  cn: { preview: '预览相册', hide: '收起预览', empty: '暂时没有推荐源。' },
  tw: { preview: '預覽相簿', hide: '收起預覽', empty: '目前沒有推薦來源。' },
  ja: { preview: 'プレビュー', hide: '閉じる', empty: 'おすすめのソースはまだありません。' },
  en: { preview: 'Preview albums', hide: 'Hide preview', empty: 'No featured sources yet.' },
}
const copy = computed(() => labels[locale.value])
const allowed = computed(() => isProductionReading() && !fixedSources.value)
const page = ref<HTMLElement>()
const offline = ref(!navigator.onLine)
const { cards, failures, load } = useCatalog()
const refresh = ref(0)
const verifying = ref(false)
const verified = ref(false)
const loading = ref(false)
const retryRows = ref(0)
let listSignal: AbortSignal

// Wait for the signed policy before resolving any source, including on a direct visit.
watch([allowed, refresh], async ([enabled], _, cleanup) => {
  verified.value = false
  if (!enabled) return
  const controller = new AbortController()
  cleanup(() => controller.abort())
  const { signal } = controller
  verifying.value = true
  try {
    await retryRead(() => loadSourceNames(signal, true), signal)
    verified.value = !signal.aborted
  } catch { /* Remain closed until a successful refresh. */ }
  finally { if (!signal.aborted) verifying.value = false }
}, { immediate: true })

// Pending verification temporarily clears the policy. A revision without a
// policy instead means the check failed, so offer recovery rather than waiting.
watch(sourceCatalogRevision, () => {
  if (allowed.value && !verifying.value) verified.value = !!currentPolicy.value
})
const ready = computed(() => allowed.value && verified.value && !!currentPolicy.value)
const names = computed(() => ready.value ? previewSourceNames('great') : [])
const notice = computed(() => {
  if (offline.value) return t.value.offline
  if (!ready.value) return verified.value ? t.value.sourceChecking : t.value.sourceUnavailable
})
// A subscription can update the catalog without changing the featured list.
// A different signed list, even with the same overall membership, must replace it.
watch([() => names.value.join(','), sourceCatalogRevision, retryRows], async ([key, revision], previous, cleanup) => {
  if (!key) { cards.value = []; loading.value = false; return }
  const controller = new AbortController()
  cleanup(() => controller.abort())
  listSignal = controller.signal
  loading.value = true
  const retry = key === previous[0] && revision === previous[1]
  await load(names.value, false, controller.signal, retry ? 'retry' : 'initial')
  if (!controller.signal.aborted) loading.value = false
})

async function retrySource(address: string) {
  if (loading.value || !names.value.includes(address)) return
  const signal = listSignal
  loading.value = true
  try {
    const source = await retryRead(() => loadSourceSummary(address, signal), signal)
    if (!signal.aborted) cards.value = cards.value.map(card => card.address === address ? { address, source, loading: false } : card)
  } catch { /* Keep the failed row and its retry action. */ }
  finally { if (!signal.aborted) loading.value = false }
}

const returning = allowed.value && visit.explore?.index === window.history.state?.position ? visit.explore : undefined
visit.explore = undefined
const search = ref(returning?.search ?? '')
const expanded = ref(returning?.expanded)
const visible = computed(() => {
  const term = search.value.trim().toLocaleLowerCase()
  return cards.value.filter(({ address, source }) => !term ||
    [address, source?.name, source?.publisherName].some(value => value?.toLocaleLowerCase().includes(term)))
})

const columns = ref(2)
function measure() {
  if (page.value) columns.value = matchMedia('(max-width: 620px)').matches ? 2 : Math.max(2, Math.floor((page.value.clientWidth + 16) / 192))
}
const sizes = new ResizeObserver(measure)
const selected = computed(() => visible.value.find(card => card.address === expanded.value)?.source)
const albums = shallowRef<readonly PublicAlbum[]>([])
const previewing = ref(false)
const previewFailed = ref(false)
const retryPreview = ref(0)
watch([selected, retryPreview], async ([source], _, cleanup) => {
  albums.value = []
  previewFailed.value = false
  previewing.value = !!source
  if (!source) return
  const controller = new AbortController()
  cleanup(() => controller.abort())
  const { signal } = controller
  // Cached summaries can resolve before the first ResizeObserver callback.
  measure()
  const limit = 2 * columns.value
  try {
    const result = await loadSourcePreview(source, limit, signal)
    if (!signal.aborted) albums.value = result
  } catch { if (!signal.aborted) previewFailed.value = true }
  finally { if (!signal.aborted) previewing.value = false }
})

function connectionChanged() {
  offline.value = !navigator.onLine
  if (offline.value || !allowed.value) return
  if (!ready.value && !verifying.value) refresh.value++
  else if (failures.value && !loading.value) retryRows.value++
  if (previewFailed.value) retryPreview.value++
}
onMounted(() => {
  // The header follows the available width without resizing as preview cards load.
  const header = page.value?.querySelector('header')
  if (header) sizes.observe(header)
  window.addEventListener('online', connectionChanged)
  window.addEventListener('offline', connectionChanged)
})
onBeforeUnmount(() => {
  sizes.disconnect()
  window.removeEventListener('online', connectionChanged)
  window.removeEventListener('offline', connectionChanged)
})

onBeforeRouteLeave(() => {
  if (!page.value || !ready.value) return
  const items = [...page.value.querySelectorAll<HTMLElement>('li[data-source]')]
  const covers = [...page.value.querySelectorAll<HTMLElement>('.album-grid .gallery-card')]
  const cover = covers.find(item => item.contains(document.activeElement)) ?? covers.reverse().find(item => {
    const box = item.getBoundingClientRect()
    return box.top < innerHeight - 76 && box.bottom > 88
  })
  const row = cover?.closest<HTMLElement>('li[data-source]') ?? items.find(item => item.contains(document.activeElement))
    ?? items.find(item => item.getBoundingClientRect().bottom > 88)
  visit.explore = { index: window.history.state?.position, search: search.value, expanded: expanded.value,
    address: row?.dataset.source, top: (cover ?? row)?.getBoundingClientRect().top,
    href: cover?.querySelector('.gallery-link')?.getAttribute('href') ?? undefined }
})
if (returning?.address) {
  // Wait for the actual card and its packed layout, not the source placeholder.
  const controller = new AbortController()
  const { signal } = controller
  const stop = watch([visible, albums], () => {
    const row = page.value?.querySelector<HTMLElement>(`li[data-source="${CSS.escape(returning.address!)}"]`)
    const link = row?.querySelector<HTMLAnchorElement>(returning.href ? `.gallery-link[href="${CSS.escape(returning.href)}"]` : 'h2 a')
    const anchor = returning.href ? link?.closest('.gallery-card') : row
    if (!link || !anchor) return
    stop()
    requestAnimationFrame(() => {
      if (signal.aborted) return
      controller.abort()
      if (!link.isConnected || !ready.value || window.scrollY || document.activeElement !== document.body) return
      const top = returning.top ?? 88
      window.scrollBy(0, anchor.getBoundingClientRect().top - (returning.href ? top : Math.max(76, top)))
      link.focus({ preventScroll: true })
    })
  }, { flush: 'post' })
  const cancel = () => { controller.abort(); stop() }
  for (const event of ['pointerdown', 'wheel', 'keydown']) window.addEventListener(event, cancel, { capture: true, passive: true, signal })
  window.addEventListener('scroll', () => { if (window.scrollY) cancel() }, { passive: true, signal })
  watch([accountRevision, sourceCatalogRevision], cancel)
  onBeforeUnmount(cancel)
}

async function togglePreview(address: string, event: Event) {
  const button = event.currentTarget as HTMLElement
  expanded.value = expanded.value === address ? undefined : address
  await nextTick()
  button.scrollIntoView({ block: 'nearest' })
}
</script>

<template>
  <section v-if="!allowed" class="empty-state" role="status">
    <h1>{{ t.siteSourceOnly }}</h1>
    <RouterLink to="/" class="button">{{ t.browse }}</RouterLink>
  </section>
  <section v-else ref="page" class="explore-view" :style="{ '--columns': columns }">
    <header>
      <RouterLink to="/" :aria-label="t.browse" class="explore-back">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m14 5-7 7 7 7" /></svg>
      </RouterLink>
      <h1>{{ t.exploreSources }}</h1>
      <input v-model="search" type="search" :aria-label="t.searchSources" :placeholder="t.searchSources" />
    </header>
    <LoadState v-if="verifying" kind="source" :offline="offline" />
    <div v-else-if="notice" class="catalog-warning" :class="{ floating: ready && visible.length }" role="status">
      <span>{{ notice }}</span>
      <button v-if="!ready" class="secondary compact source-retry" :disabled="offline" @click="refresh++">{{ t.retry }}</button>
    </div>
    <ul v-if="ready && visible.length" class="explore-list">
      <li v-for="card in visible" :key="card.address" :data-source="card.address">
        <div v-if="card.source" class="source-overview">
          <CardArtwork :key="card.source.signedPath" kind="source" :label="card.source.name" :load="() => loadSourceIcon(card.source!)" />
          <div class="source-meta">
            <h2><RouterLink :to="{ name: 'source', params: { name: card.address } }"><span>{{ card.source.name || card.address }}</span></RouterLink></h2>
            <p v-if="card.source.publisherName">{{ card.source.publisherName }}</p>
            <p v-if="card.source.albumCount !== undefined || card.source.sceneCount !== undefined">
              <template v-if="card.source.albumCount !== undefined">{{ t.albumCount(card.source.albumCount) }}</template>
              <template v-if="card.source.albumCount !== undefined && card.source.sceneCount !== undefined"> · </template>
              <template v-if="card.source.sceneCount !== undefined">{{ t.sceneCount(card.source.sceneCount) }}</template>
            </p>
          </div>
          <p v-if="card.source.description" class="source-about">{{ card.source.description.replaceAll('**', '').replaceAll(' --- ', ' ') }}</p>
          <div class="source-controls">
            <SourceSubscription :name="card.address" />
            <button class="secondary compact source-preview-toggle" :aria-expanded="expanded === card.address"
              @click="togglePreview(card.address, $event)">{{ expanded === card.address ? copy.hide : copy.preview }}</button>
          </div>
        </div>
        <div v-else class="source-overview source-placeholder" :aria-busy="card.loading">
          <CardArtwork kind="source" :label="card.address" />
          <div class="source-meta" role="status">
            <p>{{ card.loading ? t.loading : t.sourceUnavailable }}</p>
            <small v-if="!card.loading" class="source-address">{{ card.address }}</small>
          </div>
          <div v-if="card.failed" class="source-controls">
            <button class="secondary compact source-retry" :disabled="loading || offline" @click="retrySource(card.address)">{{ t.retry }}</button>
          </div>
        </div>
        <template v-if="card.source && card.source === selected">
          <p v-if="previewing" class="preview-loading" role="status">{{ offline ? t.offline : t.loading }}</p>
          <div v-else-if="previewFailed" class="catalog-warning" role="status">
            <span>{{ offline ? t.offline : t.unavailable }}</span>
            <button class="secondary compact" :disabled="offline" @click="retryPreview++">{{ t.retry }}</button>
          </div>
          <AlbumGrid v-else :entries="albums.slice(0, 2 * columns).map(album => ({ source: card.source!, album }))" :empty-text="t.noItems" />
        </template>
      </li>
    </ul>
    <p v-else-if="ready && !offline" class="empty-state" role="status">{{ loading ? t.loading : names.length ? t.noResults : copy.empty }}</p>
  </section>
</template>

<style scoped>
.explore-view { max-width: 68rem; margin-inline: auto; }
header, .source-controls, .explore-back { display: flex; align-items: center; gap: .5rem; }
header { flex-wrap: wrap; margin-bottom: .75rem; }
h1 { font-size: clamp(1.3rem, 3vw, 2rem); }
header input { margin-inline-start: auto; min-height: 44px; }
.explore-back { width: 44px; min-height: 44px; justify-content: center; border-radius: 50%; background: var(--surface); }
.explore-back svg { width: 24px; fill: none; stroke: currentColor; stroke-width: 2; }
.explore-list { list-style: none; margin: 0; padding: 0; }
.explore-list > li { border-top: 1px solid var(--line); padding-block: 1rem; }
.source-overview { display: grid; grid-template-columns: 96px minmax(0, 1fr) auto; gap: .4rem 1rem; align-items: center; min-height: 8.5rem; }
.source-overview .card-artwork { grid-row: 1 / span 2; border-radius: 14px; }
.source-meta, .source-about { grid-column: 2; min-width: 0; }
.source-meta:not(:has(+ .source-about)) { grid-row: 1 / span 2; }
.source-meta h2 { font-size: 1.12rem; line-height: 1.3; }
.source-meta a { display: flex; align-items: center; width: fit-content; max-width: 100%; min-height: 44px; color: inherit; }
.source-meta p, .source-about { line-height: 1.45; font-size: .86rem; }
.source-address { overflow-wrap: anywhere; }
.source-meta a span, .source-meta p, .source-about { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.source-controls { grid-column: 3; grid-row: 1 / span 2; flex-wrap: wrap; }
.source-preview-toggle, .source-retry { min-height: 44px; }
.catalog-warning.floating { pointer-events: none; }
.explore-list :is(a, button) { scroll-margin-block: calc(var(--header-height) + .5rem) calc(var(--bottom-nav-height) + .5rem); }
.explore-list :deep(.album-grid) { margin-top: 1rem; grid-template-columns: repeat(var(--columns), minmax(0, 1fr)); }
.preview-loading { text-align: center; padding: 2rem 1rem; }
@media(max-width: 820px) {
  .source-overview { grid-template-columns: 84px minmax(0, 1fr); gap: .6rem .8rem; }
  .source-overview .card-artwork, .source-overview .source-meta { grid-row: 1; }
  .source-controls, .source-about { grid-column: 1 / -1; grid-row: auto; }
  .source-controls > button { flex: 1; }
  .source-overview { min-height: 11rem; }
}
@media(max-width: 580px) {
  header input { width: 100%; }
}
</style>
