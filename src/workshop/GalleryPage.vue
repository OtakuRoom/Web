<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { onBeforeRouteLeave, useRoute, useRouter } from 'vue-router'
import { personalScope, personalViewMarker, personalViewMatches } from '../account/personalScope'
import { sourceHintOf } from '../app/links'
import { goBack, openPage, preserveListFocus, saveView, viewRevision, viewState } from '../app/navigation'
import { pendingPolicy } from '../app/runtime'
import UnavailablePage from '../app/UnavailablePage.vue'
import { fixedSources } from '../catalog/subscriptions'
import { t, useLabels } from '../locales'
import { sourceEntry } from '../records/edition'
import FollowButton from '../records/FollowButton.vue'
import { favorites, history as visits } from '../records/storage'
import { privateVisitKey } from '../records/scope'
import Artwork from '../ui/Artwork.vue'
import Icon from '../ui/Icon.vue'
import ShareButton from '../ui/ShareButton.vue'
import AlbumActions from './AlbumActions.vue'
import AlbumFilters from './AlbumFilters.vue'
import AlbumLayout from './AlbumLayout.vue'
import AlbumShelf from './AlbumShelf.vue'
import AlbumTile from './AlbumTile.vue'
import { galleryScope, rememberCategory } from './categoryFilters'
import { activeFilters, initialQuery, pageSize, pathFor, publicGalleryName, shelfKeys, useGallery, type Shelf } from './gallery'
import { gallery } from './galleryLabels'
import { useGalleryLayout } from './galleryLayout'
import { categoryOptions, status } from './labels'
import PresetBar from './PresetBar.vue'
import { filters } from './presetLabels'
import { emptyAlbumQuery, type AlbumEntry } from './query'
import SourceFacts from './SourceFacts.vue'
import SourceRatingDistribution from './SourceRatingDistribution.vue'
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
const albumLayout = useGalleryLayout(page)
const selected = computed(() => shelfKeys.find(key => key === route.query.section))
const globalSearch = computed(() => route.name === 'search' && !selected.value)
const readQuery = (restorePrivate = true) => initialQuery(route.query, category?.id, globalSearch.value, category?.key, scoped, restorePrivate, route.path)
const {
  query, sources, loading, waiting, failed, slow, offline, partial, shown, verified, refresh, entries, results,
  deferred, accept, interact, canAct, currentPublication, invalidate, applied, shelf, updates, filtering, searchFailed, retrySearch,
  enabled, active, missingCriteria, book, read: readFilters, update: updateFilters,
} = useGallery(route.path, invalid ? '' : scoped, readQuery(), selected, category?.key)
let pendingVisit = personalScope.value ? undefined : privateVisitKey()
let pendingEdit: { visit: string; owner: unknown; replacement?: string; position?: number; revision: string } | undefined
let presentationVisit = privateVisitKey()
const pendingPresentation = ref(!personalScope.value && !!viewState().gallery?.viewOwner)
function dismissPending() {
  if (!personalScope.value && !pendingPresentation.value) pendingVisit = undefined
}
function userInteraction() {
  interact()
  dismissPending()
}
watch(personalScope, (next, previous) => {
  if (previous && publicGalleryName(route.query, route.path) !== undefined) saveView({ gallery: undefined })
  if (!next) {
    pendingVisit = presentationVisit = privateVisitKey()
    pendingEdit = undefined
    pendingPresentation.value = !!viewState().gallery?.viewOwner
    query.value = readQuery(false)
    return
  }
  if (previous) {
    pendingEdit = undefined
    query.value = readQuery(false)
  } else if (!leaving && pendingVisit === privateVisitKey()) {
    query.value = readQuery()
    normalizeEntry()
  } else if (!leaving && pendingEdit?.visit === privateVisitKey()) {
    // A fresh public draft is local while unresolved. Only a verified same owner can retain it on Back.
    if (pendingEdit.owner && !personalViewMatches(pendingEdit.owner)) {
      pendingEdit = undefined
      query.value = readQuery(false)
    } else if (personalViewMatches(pendingEdit.owner)) {
      if (category) rememberCategory(category.key, query.value)
      saveEntry()
    }
  }
  pendingVisit = undefined
  if (!pendingEdit?.replacement || pendingEdit.visit !== privateVisitKey()) pendingEdit = undefined
  pendingPresentation.value = pendingPresentation.value && applied.value !== query.value
}, { flush: 'sync' })
watch(applied, () => {
  if (personalScope.value && applied.value === query.value) pendingPresentation.value = false
}, { flush: 'sync' })
const emptyRelevance = computed(() => selected.value === 'relevance' && !query.value.name.trim())
const busy = computed(() => loading.value || filtering.value || pendingPresentation.value)
const missing = computed(() => (active.value === null || missingCriteria.value) && !loading.value)
const slowSearch = ref(false)
watch(filtering, (pending, _, cleanup) => {
  slowSearch.value = false
  if (pending) {
    const timer = setTimeout(() => { slowSearch.value = true }, 200)
    cleanup(() => clearTimeout(timer))
  }
})
watch([visits, favorites, albumLayout], preserveListFocus)
const source = computed(() => scoped ? sources.value[0] : undefined)
// The source identifies what to follow or share, but does not establish
// who may receive a reader's report about it.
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
  if (selected.value || globalSearch.value || results.value.length <= 8 || applied.value.sort !== 'relevance') return []
  return shelfKeys.flatMap(key => {
    if (key === 'relevance' && !query.value.name.trim()) return []
    const albums = shelf(key, true)
    return albums.length ? [{ key, albums }] : []
  })
})
const pageCount = computed(() => Math.ceil(results.value.length / pageSize))
const requested = computed(() => Math.max(1, Math.floor(Number(route.query.page)) || 1))
const relocating = ref<number>()
const current = computed(() => Math.min(relocating.value ?? requested.value, Math.max(1, pageCount.value)))
const visible = computed(() => results.value.slice((current.value - 1) * pageSize, current.value * pageSize))
const overview = computed(() => current.value === 1 && shelves.value.length > 0)
const shelfUpdates = computed(() => {
  const row = overview.value && shelves.value.find(entry => entry.key === 'watchlist')
  return new Set(row ? row.albums.slice(0, 12).map(pathFor) : [])
})
// Offer a next step in place of a tour only for a genuinely empty category.
// A filter, a pending read or a failure can still hide valid results.
const filtered = computed(() => !!active.value || !!query.value.name.trim() || activeFilters(query.value, categoryPage) > 0)
const partialAlbums = computed(() => shown.value.some(item => item.partial))
const gridHead = ref<HTMLElement>()
const actions = ref<InstanceType<typeof AlbumActions>>()

function showActions(item: AlbumEntry, anchor: HTMLButtonElement) {
  actions.value?.open(item, anchor)
}

function linkedTag() {
  const tag = route.query.tag
  if (query.value.invalidCriteria || typeof tag === 'string' && query.value.required.includes(tag)) return tag
}
function snapshot(preferOwner = false) {
  const viewOwner = personalViewMarker()
  const publicName = publicGalleryName(route.query, route.path)
  const tag = linkedTag()
  const model = query.value
  const plainPublic = (!selected.value || selected.value === 'relevance') && !model.preset && !model.invalidCriteria && model.sort === 'relevance' &&
    model.category === (category?.id ?? null) && activeFilters(model, categoryPage) === Number(typeof tag === 'string')
  const urlName = typeof route.query.q === 'string' ? route.query.q.slice(0, 160) : ''
  const newPublicName = !viewOwner && pendingEdit?.visit === privateVisitKey() && !pendingEdit.owner &&
    model.name !== (publicName ?? urlName)
  const keepPublicName = (!viewOwner || !preferOwner) && publicName !== undefined && model.name === publicName
  // Keep this newly entered public text with the visit, never assign it to a later account.
  const publicDraft = plainPublic && (newPublicName || keepPublicName)
  const gallery = publicDraft ? { publicName: model.name.slice(0, 160), publicPath: route.path, linkedTag: tag }
    : viewOwner ? JSON.parse(JSON.stringify(model)) : undefined
  if (gallery && !publicDraft) {
    gallery.viewOwner = viewOwner
    gallery.linkedTag = tag
  }
  return { viewRevision: viewRevision.value, galleryScope: galleryScope.value, gallery }
}
function saveEntry(preferOwner = false) {
  saveView(snapshot(preferOwner))
}
// Snapshot even a default or inherited selection on entry. A later visit
// to this category can otherwise change what the Back button restores.
function normalizeEntry() {
  if (emptyRelevance.value) {
    // A copied section link has no search snapshot. Keep any explicit tag.
    const params = { ...route.query, section: undefined, page: undefined }
    void router.replace({ path: route.path, query: params, hash: route.hash, state: snapshot() })
  } else if (category) saveEntry()
}
onMounted(() => {
  // Preserve a marked visit until its identity resolves. An untouched public
  // category can still park a neutral initial visit while waiting.
  if (personalScope.value || !viewState().gallery?.viewOwner) normalizeEntry()
})
function select(id?: string) {
  query.value = { ...query.value, preset: id }
  commit()
}
function commit() {
  if (!personalScope.value) {
    pendingVisit = undefined
    const visit = privateVisitKey()
    const owner = pendingEdit?.visit === visit ? pendingEdit.owner : viewState().gallery?.viewOwner
    pendingEdit = { visit, owner, revision: viewRevision.value }
  } else pendingEdit = undefined
  pendingPresentation.value = false
  if (category) rememberCategory(category.key, query.value)
  interact()
  accept()
  // Only the current browser entry owns the filter draft. Shared source links
  // remain canonical and cannot carry private history or an account identifier.
  if (emptyRelevance.value || route.query.page || route.query.q || route.query.tag !== linkedTag()) {
    const section = emptyRelevance.value ? undefined : selected.value
    const target = { path: route.path, query: { section, tag: linkedTag() }, state: snapshot(true) }
    const edit = pendingEdit
    if (edit) {
      edit.replacement = router.resolve(target).fullPath
      edit.position = history.state?.position
    }
    void router.replace(target).finally(() => {
      if (edit && pendingEdit === edit) {
        pendingEdit = !personalScope.value && !leaving && privateVisitKey() === edit.visit
          ? { visit: edit.visit, owner: edit.owner, revision: edit.revision } : undefined
      }
    })
  } else saveEntry(true)
}
function reset(scope: 'manual' | 'all') {
  const previous = query.value.preset
  const focused = document.activeElement
  const restoreSearch = scope === 'all' && !previous && focused?.matches('.empty-state button:focus-visible') &&
    page.value?.contains(focused)
  query.value = { ...emptyAlbumQuery(), category: category?.id ?? null, preset: scope === 'manual' ? previous : undefined }
  commit()
  if (previous && scope === 'all') {
    void nextTick(() => page.value?.querySelector<HTMLElement>('.presets [aria-pressed=true]')?.focus({ preventScroll: true }))
  } else if (restoreSearch) void nextTick(() => {
    if (!focused?.isConnected && document.activeElement === document.body)
      page.value?.querySelector<HTMLInputElement>('.catalog-search input[type=search]')?.focus({ preventScroll: true })
  })
}
function update() {
  accept()
  void nextTick(() => page.value?.focus({ preventScroll: true }))
}
function random() {
  if (filtering.value) return
  const choice = results.value[Math.floor(Math.random() * results.value.length)]
  if (choice) openPage(pathFor(choice))
}
function backToGallery() {
  // A section opened directly may have no parent visit. Its fallback must
  // retain even invalid public conditions until the reader clears them.
  const { tag, q } = route.query
  goBack(router.resolve({ path: route.path, query: { tag, q } }).fullPath)
}
function navigate(section?: Shelf, to?: number) {
  if (!personalScope.value) {
    pendingVisit = undefined
    pendingEdit = undefined
  }
  if (section === 'relevance' && !query.value.name.trim()) return
  const target = { path: route.path, query: { section, tag: linkedTag(), page: to && to > 1 ? to : undefined }, state: snapshot() }
  void router.push(target).then(async () => {
    await nextTick()
    gridHead.value?.focus({ preventScroll: true })
    gridHead.value?.scrollIntoView({ block: 'start' })
  })
}

// A pending lazy route must win over any background correction to this URL.
let leaving = false
onBeforeRouteLeave(() => { leaving = true })
onBeforeUnmount(router.afterEach(() => { leaving = false }))
onBeforeUnmount(router.onError(() => { leaving = false }))

// Retire the rejected rows immediately. Pick the new slice before Vue patches
// the keyed grid so the surviving link or More button never gets unmounted.
watch([shown, visible, query, router.currentRoute], ([views, , model, to], [before, cards, prior, from]) => {
  if (leaving || !page.value || to !== from || model !== prior || views === before ||
      (!personalScope.value && pendingVisit === privateVisitKey())) return
  const withdrawn = before.some(row => {
    const next = views.find(view => view.source.sourceName === row.source.sourceName)
    return !next || next.source.signedPath !== row.source.signedPath ||
      (next.conflictingIdentities?.size ?? 0) > (row.conflictingIdentities?.size ?? 0)
  })
  if (!withdrawn) return
  const focus = document.activeElement
  const focused = focus?.closest<HTMLElement>('.album-grid .gallery-card')
  if (!focused && (!scrollY || !focus?.matches('body, #main, .search-view, .grid-heading'))) return
  const nodes = [...page.value.querySelectorAll<HTMLElement>('.album-grid .gallery-card')]
  const edge = document.querySelector('.site-header')?.getBoundingClientRect().bottom ?? 0
  const index = focused ? nodes.indexOf(focused) : nodes.findIndex((node, i) => {
    const top = node.getBoundingClientRect().top
    return top >= edge && top < innerHeight && views.some(view => view.source === cards[i]?.source)
  })
  const item = cards[index]
  if (!item) return
  const position = results.value.findIndex(row => row.source === item.source && row.album === item.album)
  if (position < 0) return

  if (focused) void preserveListFocus()
  else {
    const node = nodes[index]
    const top = node.getBoundingClientRect().top
    void nextTick(() => {
      if (node.isConnected && document.activeElement === focus) window.scrollBy(0, node.getBoundingClientRect().top - top)
    })
  }
  const target = Math.floor(position / pageSize) + 1
  if (target === requested.value) return
  relocating.value = target
  const params = { ...to.query, page: target > 1 ? target : undefined }
  void router.replace({ path: to.path, query: params, hash: to.hash, state: snapshot() }).finally(() => {
    if (relocating.value === target) relocating.value = undefined
  })
})

// Clearing relevance can leave two entries with the same URL but different searches.
watch(router.currentRoute, (to, from) => {
  const visit = privateVisitKey()
  if (pendingEdit?.replacement === to.fullPath && pendingEdit.visit === presentationVisit &&
      pendingEdit.position === history.state?.position && pendingEdit.revision === viewRevision.value) {
    // A canonical replacement initiated by this edit stays in the same visit.
    presentationVisit = visit
    if (personalScope.value) {
      if (personalViewMatches(pendingEdit.owner)) saveEntry()
      pendingEdit = undefined
    } else pendingEdit = { visit, owner: pendingEdit.owner, revision: viewRevision.value }
    return
  }
  if (presentationVisit !== visit) {
    presentationVisit = visit
    pendingEdit = undefined
    if (!personalScope.value) {
      pendingVisit = visit
      pendingPresentation.value = !!viewState().gallery?.viewOwner
    }
  }
  if (to.path === from.path) query.value = readQuery()
})
</script>

<template>
  <UnavailablePage v-if="unavailable" :offline="offline" :retryable="!invalid && (failed || partial)" @retry="refresh('all')" />
  <section v-else ref="page" tabindex="-1" class="page search-view" :style="albumLayout" :aria-busy="busy" :data-loading="busy"
           @focusin="interact" @pointerdown="userInteraction" @touchstart.passive="userInteraction"
           @keydown="dismissPending" @wheel.passive="dismissPending">
    <article v-if="source && entry && !selected" class="source-heading">
      <div class="source-icon"><Artwork :source="source" /></div>
      <div class="source-info">
        <h2>{{ entry.title }}</h2>
        <p v-if="source.publisherName" class="muted ellipsis" :title="source.publisherName">{{ sourceLabels.publisher }} · {{ source.publisherName }}</p>
        <div class="row facts"><SourceFacts :source="source" show-tags /></div>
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
      <SourceRatingDistribution :source="source" :entries="entries" :eligible="canAct" />
    </article>
    <div v-else-if="scoped && !selected && loading" class="source-heading source-placeholder" aria-hidden="true">
      <div class="source-icon skeleton" />
      <div class="source-info skeleton" />
      <div class="actions" />
      <div class="intro skeleton" />
    </div>
    <AlbumFilters :key="JSON.stringify(route.query.tag)" v-model="query" :sources="sources" :entries="entries" :all-sources="!scoped" :results="pendingPresentation ? [] : results"
                  :category-page="categoryPage" :global-search="globalSearch" :publisher="scoped ? verified[0] : undefined"
                  @interact="interact" @commit="commit" @random="random" @reset="reset('manual')">
      <AlbumLayout v-if="!category" />
    </AlbumFilters>
    <PresetBar v-if="category" :category="category.key" :views="shown" :entries="entries" :enabled="enabled"
               :selection="query.preset" :book="book" :current="() => verified" @read="readFilters" @update="updateFilters" @select="select">
      <AlbumLayout />
    </PresetBar>

    <div v-if="deferred || offline || waiting || slowSearch || (!loading && (partial || failed))" class="notice row" role="status"
         :class="{ 'catalog-new-results': deferred, 'offline-list': offline, 'loading-panel': loading, 'catalog-warning': !loading && (partial || failed) }">
      <span v-if="waiting || slowSearch" class="spinner" />
      <span v-if="offline">{{ entries.length ? status.offline : t.offline }}</span>
      <span v-else>
        <span v-if="deferred">{{ scoped ? words.moreAlbums : gallery.added }} </span>
        <span v-if="waiting">{{ slow ? status.slow : entries.length && !scoped ? gallery.working : t.loading }}</span>
        <span v-else-if="slowSearch">{{ filters.loading }}</span>
        <span v-else-if="!loading && (failed || partial)">{{ partialAlbums ? words.partial : gallery.partial }}</span>
      </span>
      <button v-if="deferred" class="button tonal" type="button" @click="update">{{ gallery.update }}</button>
      <button v-else-if="!busy && !offline" class="button tonal" type="button" @click="refresh()">{{ t.retry }}</button>
    </div>
    <template v-if="!pendingPresentation && overview">
      <AlbumShelf v-for="row in shelves" :key="row.key" :name="row.key" :title="titles[row.key]"
                  :albums="row.albums" :updates="row.key === 'watchlist' ? updates : undefined"
                  :can-act="canAct" @all="navigate(row.key)" @more="showActions" />
    </template>
    <div v-if="selected || (!pendingPresentation && results.length)" ref="gridHead" tabindex="-1" class="grid-heading row"
         :class="{ 'sr-only': !selected && !overview && pageCount <= 1 }">
      <button v-if="selected" type="button" class="icon-button" :aria-label="t.back" @click="backToGallery"><Icon name="back" /></button>
      <h2>{{ titles[selected ?? applied.scope ?? 'all'] }}</h2>
      <span v-if="!pendingPresentation && (results.length || !(loading || partial || failed || offline))" class="muted">{{ results.length }}</span>
    </div>
    <div v-if="pendingPresentation" class="placeholders" aria-hidden="true">
      <div v-for="n in 12" :key="n" class="skeleton" />
    </div>
    <div v-else-if="searchFailed" class="empty-state" role="alert">
      <p>{{ t.failed }}</p>
      <button type="button" class="button tonal" @click="retrySearch">{{ t.retry }}</button>
    </div>
    <div v-else-if="missing" class="empty-state" role="status">
      <Icon name="filter" :size="36" />
      <p>{{ missingCriteria ? filters.missingCriteria : filters.missing }}</p>
      <button v-if="missingCriteria" class="button tonal" type="button" @click="reset('manual')">{{ gallery.clear }}</button>
    </div>
    <div v-else-if="!results.length && busy" class="placeholders" :class="{ shelves: !selected && (scoped || categoryPage) && (source?.albumCount ?? 9) > 8 }" aria-hidden="true">
      <div v-for="n in 12" :key="n" class="skeleton" />
    </div>
    <div v-else-if="!results.length" class="empty-state">
      <Icon :name="offline || partial || failed ? 'alert' : 'book'" :size="36" />
      <p v-if="!offline && !partial && !failed" role="status">{{ filtered ? gallery.nothing : gallery.empty }}</p>
      <button v-if="filtered" type="button" class="button tonal" @click="reset('all')">{{ gallery.clear }}</button>
      <RouterLink v-else-if="categoryPage && !selected && !scoped && !fixedSources && !pendingPolicy && !deferred && !offline && !partial && !failed"
                  to="/" class="button tonal">{{ sourceLabels.subscriptions }}</RouterLink>
    </div>
    <template v-else>
      <ul class="album-grid">
        <li v-for="item of visible" :key="pathFor(item)" class="gallery-card">
          <AlbumTile :album="item.album" :source="item.source" :actions="canAct(item)"
                     :newer="updates.has(pathFor(item)) && !shelfUpdates.has(pathFor(item))"
                     @more="showActions(item, $event)" />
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
    <AlbumActions :key="route.fullPath" ref="actions" :items="pendingPresentation ? [] : results" :current="currentPublication" @invalid="invalidate" />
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
.album-grid, .placeholders { display: grid; padding: 0; list-style: none; gap: var(--album-gap); margin: 10px 0 0 }
.source-placeholder .source-info { height: 68px }
.source-placeholder .intro { height: 44px; width: 90% }
.source-placeholder .actions { min-height: 44px }
.placeholders.shelves { grid-template-columns: none; grid-auto-flow: column; grid-auto-columns: var(--shelf-size); overflow: hidden; padding-top: 48px }
.album-grid, .placeholders { grid-template-columns: repeat(var(--album-columns), minmax(0, 1fr)) }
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
}
@media (max-width: 347px) {
  .pagination .button { padding-inline: 7px }
}
</style>
