<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { sourceHintOf } from '../app/links'
import { goBack, openPage, preserveListFocus } from '../app/navigation'
import UnavailablePage from '../app/UnavailablePage.vue'
import { t, useLabels } from '../locales'
import { sourceEntry } from '../records/edition'
import FollowButton from '../records/FollowButton.vue'
import ResumeLink from '../records/ResumeLink.vue'
import { favorites, history as visits } from '../records/storage'
import Artwork from '../ui/Artwork.vue'
import Icon from '../ui/Icon.vue'
import ShareButton from '../ui/ShareButton.vue'
import AlbumActions from './AlbumActions.vue'
import AlbumFilters from './AlbumFilters.vue'
import AlbumShelf from './AlbumShelf.vue'
import AlbumTile from './AlbumTile.vue'
import { activeFilters, initialQuery, pageSize, pathFor, shelfAlbums, shelfKeys, useGallery, type Shelf } from './gallery'
import { gallery } from './galleryLabels'
import { categoryOptions, status } from './labels'
import { emptyAlbumQuery, type AlbumEntry } from './query'
import SourceFacts from './SourceFacts.vue'
import { sourceLabels } from './sourceLabels'
import SourceSubscription from './SourceSubscription.vue'

const props = defineProps<{ dedicated?: string }>()
const route = useRoute()
const router = useRouter()
const categoryPage = route.name === 'categories'
const category = categoryPage ? categoryOptions.value.find(item => item.key === (route.params.category || 'all')) : undefined
const scoped = props.dedicated ?? (route.name === 'source' ? sourceHintOf(route.fullPath) ?? '' : undefined)
const invalid = scoped === '' || categoryPage && !category
const page = ref<HTMLElement>()
const selected = computed(() => shelfKeys.find(key => key === route.query.section))
const globalSearch = computed(() => route.name === 'search' && !selected.value)
const readQuery = () => initialQuery(route.query, category?.id, globalSearch.value)
const {
  query, sources, names, loading, waiting, failed, slow, offline, partial, shown, refresh, entries, results,
  deferred, accept, interact, currentPublication,
} = useGallery(route.path, invalid ? '' : scoped, readQuery(), selected)
watch([visits, favorites], preserveListFocus)
const source = computed(() => scoped ? sources.value[0] : undefined)
const entry = computed(() => source.value && sourceEntry(source.value))
const expanded = ref(false)
const intro = ref<HTMLParagraphElement>()
const clipped = ref(false)
watch([intro, () => source.value?.description, expanded], ([el, , open], _, cleanup) => {
  if (!el || open) return
  let frame = 0
  const measure = () => { clipped.value = el.scrollHeight > el.clientHeight + 1 }
  measure()
  // The More button can itself change the paragraph width. Apply resize
  // measurements outside the observer delivery cycle.
  const observer = new ResizeObserver(() => {
    cancelAnimationFrame(frame)
    frame = requestAnimationFrame(measure)
  })
  observer.observe(el)
  cleanup(() => { observer.disconnect(); cancelAnimationFrame(frame) })
}, { flush: 'post' })
const unavailable = computed(() => invalid || scoped && !source.value && !loading.value)
const words = useLabels({
  partial: ['部分相册未能加载。', '部分相簿無法載入。', 'Some albums could not be loaded.', '一部のアルバムを読み込めませんでした。'],
  moreAlbums: ['已加载更多相册。', '已載入更多相簿。', 'More albums have loaded.', 'さらにアルバムを読み込みました。'],
  collapse: ['收起', '收起', 'Show less', '閉じる'],
})

const titles = computed(() => ({ ...gallery.value, history: t.value.history, watchlist: t.value.watchlist }))
const shelves = computed(() => {
  if (selected.value || globalSearch.value || results.value.length <= 8 || query.value.sort !== 'relevance') return []
  return shelfKeys.flatMap(key => {
    const albums = shelfAlbums(key, results.value, query.value)
    return albums.length ? [{ key, albums }] : []
  })
})
const pageCount = computed(() => Math.ceil(results.value.length / pageSize))
const current = computed(() => Math.min(Math.max(1, Math.floor(Number(route.query.page)) || 1), Math.max(1, pageCount.value)))
const visible = computed(() => results.value.slice((current.value - 1) * pageSize, current.value * pageSize))
const overview = computed(() => current.value === 1 && shelves.value.length > 0)
const filtered = computed(() => query.value.name.trim() || activeFilters(query.value, categoryPage))
const partialAlbums = computed(() => shown.value.some(item => item.partial))
const gridHead = ref<HTMLElement>()
const actions = ref<InstanceType<typeof AlbumActions>>()

function showActions(item: AlbumEntry, anchor: HTMLButtonElement) {
  actions.value?.open(item, anchor)
}

function snapshot() {
  return { gallery: JSON.parse(JSON.stringify(query.value)) }
}
function commit() {
  interact()
  accept()
  // Only the current browser entry owns the filter draft. Shared source links
  // remain canonical and cannot carry private history or an account identifier.
  if (route.query.page || route.query.q || route.query.tag) {
    void router.replace({ path: route.path, query: { section: selected.value }, state: snapshot() })
  } else {
    // Some engines cap the rate of History API mutations. Keep filtering
    // usable if the current browser entry cannot be updated.
    try { history.replaceState({ ...history.state, ...snapshot() }, '') }
    catch (error) { if (!(error instanceof DOMException)) throw error }
  }
}
function reset() {
  query.value = { ...emptyAlbumQuery(), category: category?.id ?? null }
  commit()
}
function update() {
  accept()
  void nextTick(() => page.value?.focus({ preventScroll: true }))
}
function random() {
  const choice = results.value[Math.floor(Math.random() * results.value.length)]
  if (choice) openPage(pathFor(choice))
}
function navigate(section?: Shelf, to?: number) {
  const target = { path: route.path, query: { section, page: to && to > 1 ? to : undefined }, state: snapshot() }
  void router.push(target).then(async () => {
    await nextTick()
    gridHead.value?.focus({ preventScroll: true })
    gridHead.value?.scrollIntoView({ block: 'start' })
  })
}

watch(() => route.fullPath, () => {
  if (route.path === router.currentRoute.value.path) query.value = readQuery()
})
</script>

<template>
  <UnavailablePage v-if="unavailable" :offline="offline" :retryable="!invalid && (failed || partial)" @retry="refresh('all')" />
  <section v-else ref="page" tabindex="-1" class="page search-view" :aria-busy="loading" :data-loading="loading"
           @focusin="interact" @pointerdown="interact" @touchstart.passive="interact">
    <ResumeLink v-if="dedicated && !selected" :names="names" />
    <article v-if="source && entry && !selected" class="source-heading">
      <div class="source-icon"><Artwork :source="source" /></div>
      <div class="source-info">
        <h2>{{ entry.title }}</h2>
        <p v-if="source.publisherName" class="muted ellipsis" :title="source.publisherName">{{ sourceLabels.publisher }} · {{ source.publisherName }}</p>
        <div class="row facts"><SourceFacts :source="source" /></div>
      </div>
      <div class="row actions">
        <SourceSubscription :name="source.sourceName" :title="source.name" />
        <FollowButton v-if="actions?.watchlist" :entry="entry" :signed-path="source.signedPath" compact :shared="actions.watchlist"
                      @select="actions.selectSource(source, $event)" />
        <ShareButton :target="{ kind: 'source', sourceName: source.sourceName }" compact />
      </div>
      <div v-if="source.description" class="intro">
        <p ref="intro" :class="{ clipped: !expanded }">{{ source.description }}</p>
        <button v-if="clipped || expanded" class="button" :aria-expanded="expanded"
                @click="expanded = !expanded">{{ expanded ? words.collapse : t.more }}
          <Icon :name="expanded ? 'up' : 'down'" :size="18" />
        </button>
      </div>
    </article>
    <div v-else-if="scoped && !selected && loading" class="source-heading source-placeholder" aria-hidden="true">
      <div class="source-icon skeleton" />
      <div class="source-info skeleton" />
      <div class="actions" />
      <div class="intro skeleton" />
    </div>
    <AlbumFilters v-model="query" :sources="sources" :entries="entries" :all-sources="!scoped" :results="results"
                  :category-page="categoryPage" :global-search="globalSearch"
                  @interact="interact" @commit="commit" @random="random" @reset="reset" />

    <div v-if="deferred || offline || waiting || (!loading && (partial || failed))" class="notice row" role="status"
         :class="{ 'catalog-new-results': deferred, 'offline-list': offline, 'loading-panel': loading, 'catalog-warning': !loading && (partial || failed) }">
      <span v-if="waiting" class="spinner" />
      <span v-if="offline">{{ entries.length ? status.offline : t.offline }}</span>
      <span v-else>
        <span v-if="deferred">{{ scoped ? words.moreAlbums : gallery.added }} </span>
        <span v-if="waiting">{{ slow ? status.slow : entries.length && !scoped ? gallery.working : t.loading }}</span>
        <span v-else-if="!loading && (failed || partial)">{{ partialAlbums ? words.partial : gallery.partial }}</span>
      </span>
      <button v-if="deferred" class="button tonal" type="button" @click="update">{{ gallery.update }}</button>
      <button v-else-if="!loading && !offline" class="button tonal" type="button" @click="refresh()">{{ t.retry }}</button>
    </div>
    <template v-if="overview">
      <AlbumShelf v-for="row in shelves" :key="row.key" :name="row.key" :title="titles[row.key]"
                  :albums="row.albums" @all="navigate(row.key)" @more="showActions" />
    </template>
    <div v-if="selected || results.length" ref="gridHead" tabindex="-1" class="grid-heading row"
         :class="{ 'sr-only': !selected && !overview && pageCount <= 1 }">
      <button v-if="selected" type="button" class="icon-button" :aria-label="t.back" @click="goBack(route.path)"><Icon name="back" /></button>
      <h2>{{ titles[selected ?? query.scope ?? 'all'] }}</h2>
      <span v-if="results.length || !(loading || partial || failed || offline)" class="muted">{{ results.length }}</span>
    </div>
    <div v-if="!results.length && loading" class="placeholders" :class="{ shelves: !selected && (scoped || categoryPage) && (source?.albumCount ?? 9) > 8 }" aria-hidden="true">
      <div v-for="n in 12" :key="n" class="skeleton" />
    </div>
    <div v-else-if="!results.length" class="empty-state">
      <Icon :name="offline || partial || failed ? 'alert' : 'book'" :size="36" />
      <p v-if="!offline && !partial && !failed">{{ filtered ? gallery.nothing : gallery.empty }}</p>
      <button v-if="filtered" type="button" class="button tonal" @click="reset">{{ gallery.clear }}</button>
    </div>
    <template v-else>
      <ul class="album-grid">
        <li v-for="item of visible" :key="pathFor(item)" class="gallery-card">
          <AlbumTile :album="item.album" :source="item.source" actions @more="showActions(item, $event)" />
        </li>
      </ul>
      <div v-if="pageCount > 1" class="row pagination">
        <button class="button" :disabled="current <= 1" @click="navigate(selected, current - 1)">
          <Icon name="left" :size="18" />{{ gallery.previous }}
        </button>
        <span>{{ current }} / {{ pageCount }}</span>
        <button class="button" :disabled="current >= pageCount" @click="navigate(selected, current + 1)">
          {{ gallery.next }}<Icon name="right" :size="18" />
        </button>
      </div>
    </template>
    <AlbumActions :key="route.fullPath" ref="actions" :items="results" :current="currentPublication" />
  </section>
</template>

<style scoped>
.search-view { padding-bottom: 92px }
.search-view:focus, .grid-heading:focus { outline: none }
.source-heading {
  display: grid;
  grid-template-columns: 86px minmax(0, 1fr) auto;
  align-items: center;
  gap: 12px 16px;
  margin: 4px 0 16px;
}
.source-icon { aspect-ratio: 1; border-radius: 18px; overflow: hidden }
.source-info { display: grid; grid-template-columns: minmax(0, 1fr); gap: 3px }
.source-info h2 { font-size: 19px }
.source-info p { font-size: 13px }
.facts { flex-wrap: wrap; gap: 4px 10px }
.intro { grid-column: 1/-1; max-width: 72ch; display: flex; align-items: flex-end; gap: 4px; color: var(--muted) }
.intro p { white-space: pre-line; font-size: 14px; overflow-wrap: anywhere }
.intro .button { font-size: 13px; padding: 4px; flex: none }
.clipped { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow: hidden }
.album-grid, .placeholders { display: grid; padding: 0; list-style: none; gap: 10px; margin: 10px 0 0 }
.source-placeholder .source-info { height: 68px }
.source-placeholder .intro { height: 44px; width: 90% }
.source-placeholder .actions { min-height: 44px }
.placeholders.shelves { grid-template-columns: none; grid-auto-flow: column; grid-auto-columns: clamp(162px, 15%, 196px); overflow: hidden; padding-top: 48px }
.album-grid, .placeholders { grid-template-columns: repeat(auto-fill, minmax(min(150px, 100%), 1fr)) }
.placeholders .skeleton { aspect-ratio: 4/5 }
.grid-heading:not(.sr-only) { margin: 20px 0 10px; min-height: 40px }
.pagination { justify-content: center; margin-top: 12px }
.notice {
  position: fixed;
  bottom: calc(var(--bottom-height) + 12px + env(safe-area-inset-bottom));
  right: max(12px, env(safe-area-inset-right));
  width: max-content;
  max-width: min(calc(100% - var(--rail) - 24px - env(safe-area-inset-left) - env(safe-area-inset-right)), 440px);
  padding: 8px 12px;
  border-radius: 14px;
  box-shadow: var(--shadow);
  background: var(--surface);
  border: 1px solid var(--line);
  z-index: 7;
  font-size: 14px;
}
.notice .button { flex: none; margin-left: auto; max-width: 47% }
@media (max-width: 720px) {
  .source-heading { grid-template-columns: 72px minmax(0, 1fr); gap: 6px 12px; margin: 0 0 10px }
  .actions { grid-column: 1/-1; justify-content: flex-end; gap: 2px }
  .source-info h2 { font-size: 17px }
  .intro { grid-row: 2 }
  .album-grid, .placeholders { gap: 8px }
  .album-grid, .placeholders { grid-template-columns: repeat(auto-fill, minmax(min(119px, 100%), 1fr)) }
}
@media (min-width: 348px) and (max-width: 402px) {
  .album-grid, .placeholders { grid-template-columns: repeat(3, minmax(0, 1fr)) }
}
@media (max-width: 347px) {
  .pagination .button { padding-inline: 7px }
}
</style>
