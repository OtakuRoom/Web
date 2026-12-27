<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import { accountRevision, accountSession, accountState } from './account/browser'
import { onBeforeRouteLeave, useRoute, useRouter } from 'vue-router'
import { albumDirections, lastAlbumQueries, lastSceneFilters, visit, type CardPosition, type SourceGroup } from './browse-position'
import type { ReadingDirection, ReadingPosition } from './reader-state'
import { t, locale } from './i18n'
import { accountLink, t as accountLabels } from './account-ui'
import { clearHistory, favorites, favoritesUnavailable, history, remember, lastReadFor, lastReadForAlbum, forgetLastRead } from './library'
import { nativeShare, parseSceneHint, parseShare, sharedSource, type PublicShareTarget } from './share'
import { catalogAllowsStoredPath } from './content/source-policy'
import { retryRead } from './network/read-retry'
import { useCatalog } from './use-catalog'
import { useSceneReading } from './use-scene-reading'
import { customSources, fixedSources } from './source-preferences'
import SourceTools from './SourceTools.vue'
import SharedSourceNotice from './SharedSourceNotice.vue'
import SourceInfo from './SourceInfo.vue'
import LoadState from './LoadState.vue'
import CardArtwork from './CardArtwork.vue'
import MediaGrid from './MediaGrid.vue'
import AlbumFilters from './AlbumFilters.vue'
import AlbumGrid from './AlbumGrid.vue'
import CatalogStatus from './CatalogStatus.vue'
import SceneReader from './SceneReader.vue'
import PublicationActions from './PublicationActions.vue'
import FavoriteNotice from './FavoriteNotice.vue'
import { favoriteEntry } from './favorite-edition'
import { useFavorites } from './use-favorites'
import { emptyAlbumQuery, filterAlbums, filterScenes, sceneEntryTitle, sceneTitle, type AlbumQuery } from './album-query'
import { loadAlbum, loadSourceIcon, loadSceneThumbnail, previewSourceNames, loadSourceNames, sourceCatalogRevision, currentPolicy, isProductionReading, isPublicMetadataOnly, canReadScenes, type AlbumView, type SourceView, type PublicScene } from './browse-content'

const route = useRoute()
const router = useRouter()
const fixed = fixedSources.value
const single = fixed?.length === 1
const singleHome = computed(() => single && route.name === 'home')
const searching = computed(() => route.name === 'search' || singleHome.value)
const production = isProductionReading()
const metadataOnly = isPublicMetadataOnly()
const readerEnabled=canReadScenes()
const {cards: homeSources, views: globalViews, visibleViews, pending: pendingSources, protectResults, acceptResults,
  failures: failedSources, load: loadCatalog, clear: clearCatalog, restore: restoreCatalog} = useCatalog()
const searchView = ref<HTMLElement>()
const listingAlbums = computed(() => searching.value || route.name === 'source')
const catalogPointers = new Set<number>()
function catalogPointerDown(event: PointerEvent) {
  if (!listingAlbums.value) return
  catalogPointers.add(event.pointerId)
  protectCatalog()
}
function catalogPointerEnd(event: PointerEvent) { catalogPointers.delete(event.pointerId) }
function clearCatalogPointers() { catalogPointers.clear() }
function protectCatalog() {
  if (listingAlbums.value && filteredAlbums.value.length) protectResults()
}
async function showNewResults() {
  const restoreFocus = searchView.value?.querySelector('.catalog-new-results button:focus')
  acceptResults()
  if (restoreFocus) {
    await nextTick()
    searchView.value?.focus({preventScroll:true})
  }
}
function applySearch(query: AlbumQuery) {
  // Changing filters is an explicit request for a new ordered result list.
  if (pendingSources.value) acceptResults()
  albumQuery.value = query
}
const filter = ref('')
const albumQuery = ref<AlbumQuery>(emptyAlbumQuery())
const sceneKind = ref<number | null>(null)
function albumFilterKey(view: AlbumView) {
  return JSON.stringify([view.source.sourceName, view.album.ipfsHash])
}
function rememberDirection(direction: ReadingDirection) {
  if (!albumView.value) return
  const key = albumFilterKey(albumView.value)
  albumDirections.delete(key)
  if (direction !== 'auto') albumDirections.set(key, direction)
  if (albumDirections.size > 24) albumDirections.delete(albumDirections.keys().next().value!)
}
const homeFilter = ref('')
const sourceGroup = ref<SourceGroup>('all')
const sourceGroups = computed(() => ({
  all: t.value.allSources, official: t.value.officialSources, great: t.value.featuredSources,
}))
// Discovery is not a subscription. Search and incoming links still use
// the full verified catalog, independent of this browser’s home collection.
const homeGroups = computed(() => ({all:t.value.all, official:t.value.officialSources, subscribed:t.value.subscriptions}))
const subscriptions = computed(() => route.name === 'home' && production && !fixed ? customSources.value : undefined)
const homeNames = computed(() => {
  if (!subscriptions.value) return
  const names = new Set([...previewSourceNames('official'), ...subscriptions.value])
  return previewSourceNames().filter(name => names.has(name))
})
// Reclassifying a source can change the home list without revoking a reader.
// Hide unverified cards while pending and keep the current load until resolved.
const homeMembership = computed<string | undefined>(previous =>
  !subscriptions.value ? undefined : currentPolicy.value ? homeNames.value?.join(',') : previous)
const groupedSources = computed(() => {
  if (sourceGroup.value === 'subscribed') return new Set(homeNames.value?.filter(name => customSources.value.includes(name)))
  if (sourceGroup.value === 'all' && homeNames.value) return new Set(homeNames.value)
  return new Set(previewSourceNames(sourceGroup.value))
})
function matchesSourceGroup(address: string) {
  return !production || groupedSources.value.has(address)
}
function selectSourceGroup(group: SourceGroup) {
  if (group === sourceGroup.value) return
  sourceGroup.value = group
  if (route.name === 'search') applySearch({ ...albumQuery.value, sources: [] })
}
const path = computed(() => parseShare(route.fullPath))
const outsideSite = computed(() => !!fixed &&
  (route.name === 'source' || route.query.source !== undefined) &&
  (!path.value || !catalogAllowsStoredPath(path.value, fixed)))
// An App share selects a card. It never initiates a read or implies a purchase.
const sceneHint = computed(() => route.name === 'album' && path.value ? parseSceneHint(route.query.scene) : undefined)
const linkedScene = computed(() => sceneHint.value && albumView.value?.scenes.find(scene => scene.identity === sceneHint.value))
const native = computed(() => outsideSite.value || (sceneHint.value && !linkedScene.value) ||
  (route.name === 'scene' && currentSceneIndex.value < 0) ? undefined : nativeShare(route.fullPath))
const download = computed(() => 'https://www.otakuroom.net/' + locale.value + '/')
const libraryPath = computed(() => {
  if (!path.value || !albumView.value) return path.value
  const url = new URL(path.value, 'https://app.otakuroom.net')
  url.searchParams.delete('scene')
  if (production || fixed) url.searchParams.set('source', albumView.value.source.sourceName)
  return url.pathname + url.search
})
function canShowLocalPath(value: string): boolean {
  return (!production && !fixed) || catalogAllowsStoredPath(value, previewSourceNames())
}
const siteItems = computed(() => (route.name === 'favorites' ? favorites.value : history.value)
  .filter(item => canShowLocalPath(item.path)))
const continuation = computed(() => {
  const account = accountState.value
  return readerEnabled && account.status === 'signed-in'
    ? lastReadFor(account.userId, path => catalogAllowsStoredPath(path, previewSourceNames())) : undefined
})
const matchesTitle = (title: string) => title.toLocaleLowerCase().includes(filter.value.trim().toLocaleLowerCase())
const historyResume = computed(() => route.name === 'history' && continuation.value && matchesTitle(continuation.value.title)
  ? continuation.value : undefined)
const localItems = computed(() => siteItems.value.filter(item => item.path !== historyResume.value?.path && matchesTitle(item.title)))
const hasHistory = computed(() => fixed ? siteItems.value.length || continuation.value :
  history.value.length || (accountState.value.status === 'signed-in' && lastReadFor(accountState.value.userId)))
function clearLocalHistory() {
  // A fixed deployment cannot delete another catalog's hidden entries.
  // Search text affects display only.
  const inScope = fixed ? canShowLocalPath : undefined
  clearHistory(inScope)
  if (accountState.value.status === 'signed-in') forgetLastRead(accountState.value.userId, inScope)
}
const sourceView = computed(() => route.name === 'source' ? visibleViews.value[0] : undefined)
const albumView = shallowRef<AlbumView>()
const loading = ref(false)
const failed = ref(false)
const catalogWarning = computed(() => {
  if (failed.value || (failedSources.value && !globalViews.value.length)) return t.value.sourceUnavailable
  if (failedSources.value) return globalViews.value.some(view => view.partial) ? t.value.partialAlbums : t.value.partialCatalog
})
const offline = ref(!navigator.onLine)
// Keep only the last public listing as the reader opens an album. Preserve
// verified object identity. No scene, purchase or access key belongs here.
let lastListing: { path: string; views: SourceView[] } | undefined
let restored = false
function forgetListing() {
  lastListing = undefined
  if (restored || (offline.value && listingAlbums.value)) {
    restored = false
    clearCatalog()
    failed.value = true
  }
}
const listingUser = () => accountState.value.status === 'signed-in' ? accountState.value.userId : undefined
watch([accountRevision, sourceCatalogRevision, listingUser], forgetListing, {flush:'sync'})
watch(currentPolicy, policy => { if (!policy) forgetListing() }, {flush:'sync'})
function connectionChanged() {
  const reconnect = offline.value && navigator.onLine
  offline.value = !navigator.onLine
  // Only retry catalog reads. Never restart a reader or a wallet operation.
  if (reconnect && !loading.value && (restored || failed.value || failedSources.value)) reload.value++
}
const {
  sceneIndex: currentSceneIndex, content: sceneContent, state: readState, stop: stopReading, load: prepareReading,
  read: readCurrentScene, ready: contentReady, resumeSlides, reserveReading, assetsUnavailable: handleAssetsUnavailable,
} = useSceneReading(albumView)
const attachmentDue = computed(() => readState.value === 'attachment' || readState.value === 'attachment-insufficient')
const insufficient = computed(() => readState.value === 'insufficient' || readState.value === 'attachment-insufficient')
const pendingVideo = computed(() => {
  const scene = albumView.value?.scenes[currentSceneIndex.value]
  return attachmentDue.value && scene?.kind === 2 ? scene : undefined
})
const checking = ref(false)
const balanceFailed = ref(false)
watch([readState, accountRevision], () => { balanceFailed.value = false })
async function checkBalance() {
  if (checking.value || accountState.value.status !== 'signed-in') return
  const revision = accountRevision.value
  const current = readState.value
  checking.value = true
  balanceFailed.value = false
  try {
    await accountSession.refreshBalance()
    if (accountState.value.coin !== undefined && !accountState.value.issue) return
  } catch { /* A refresh cannot reconcile a purchase on its own. */ }
  finally { checking.value = false }
  if (current === readState.value && revision === accountRevision.value) balanceFailed.value = true
}
const initialAction = ref<'first' | 'last'>('first')
const reader = ref<InstanceType<typeof SceneReader>>()
const initialPosition = shallowRef<ReadingPosition>()
let pendingRead: {
  path: string; user: string; revision: number; source: string; cid: string
  action: 'first' | 'last'; automatic: boolean
} | undefined
const reload = ref(0)
const sourceRequest = shallowRef<{address: string; signal: AbortSignal}>()
const contentRoute = computed(() => ['source', 'album', 'scene'].includes(String(route.name)))

function sourceAdded() {
  sourceGroup.value = 'all'
  homeFilter.value = ''
}
const favorite = useFavorites(() => {
  if (!libraryPath.value) return
  const title = sourceView.value?.source.name || albumView.value?.album.name || String(route.params.name ?? route.params.cid ?? '')
  const scene = route.name === 'scene' ? albumView.value?.scenes[currentSceneIndex.value] : undefined
  const name = scene ? sceneEntryTitle(title, scene, currentSceneIndex.value, t.value.scene) : title
  return favoriteEntry(libraryPath.value, name, route.name === 'album' ? albumView.value?.album : undefined)
}, canShowLocalPath)

function albumLink(cid: string, source: string) {
  return { name: 'album', params: { cid }, query: { source } }
}
function sceneLink(sceneIdentity: string) {
  return { name: 'scene', params: { cid: route.params.cid, sceneIdentity }, query: { source: route.query.source } }
}
// A fast transition can put the next paid control under the second click
// of a double click. The DOM node may be new, so event.detail can reset.
let lastPress: {time: number; x: number; y: number; path: string; reader: boolean; accessAction?: string} | undefined
function preventRepeatPress(event: MouseEvent) {
  if (!event.detail || !(event.target instanceof Element) ||
      !event.target.closest('.source-dialog button[type=submit], .add-shared-source, .scene-grid .gallery-link, .reader-controls button, .reader-pagination a, .reader-access button')) return
  const prior = lastPress
  const {timeStamp:time, clientX:x, clientY:y} = event
  const reader = !!sceneContent.value
  // A scene and a video attachment are separate paid actions even on the same route.
  const accessAction = event.target.closest('.add-shared-source') ? 'add-source' :
    event.target.closest('.reader-access > button') ? readState.value : undefined
  if (prior && (prior.path !== route.fullPath || prior.reader !== reader || prior.accessAction !== accessAction) &&
      time - prior.time < 400 && Math.hypot(x - prior.x, y - prior.y) < 16) {
    prior.time = time
    event.preventDefault()
    event.stopPropagation()
    return
  }
  lastPress = {time, x, y, path:route.fullPath, reader, accessAction}
}
function markRead(sceneIdentity:string, event?:MouseEvent, action: 'first' | 'last' = 'first', automatic = false) {
  if (event && (event.button!==0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.defaultPrevented)) return
  const destination=router.resolve(sceneLink(sceneIdentity)).fullPath
  const view = albumView.value
  const scene = view?.scenes.find(entry => entry.identity === sceneIdentity)
  if (destination === route.fullPath || !scene || !view || accountState.value.status !== 'signed-in') return
  pendingRead = {
    path: destination, user: accountState.value.userId, revision: accountRevision.value,
    source: view.source.sourceName, cid: scene.ipfsHash, action, automatic,
  }
}
function backToAlbum() {
  const view = albumView.value
  if (view) void router.push(albumLink(view.album.ipfsHash, view.source.sourceName))
}
function navigateScene(offset: -1 | 1, action: 'first' | 'last' = 'first', automatic = false) {
  const scene = albumView.value?.scenes[currentSceneIndex.value + offset]
  if (!scene) return
  markRead(scene.identity, undefined, action, automatic)
  const location = sceneLink(scene.identity)
  if (automatic) void router.replace(location)
  else void router.push(location)
}
const availableSources = computed(() => searching.value ? globalViews.value.filter(view => matchesSourceGroup(view.source.sourceName)) : sourceView.value ? [sourceView.value] : [])
function collectAlbums(views: readonly SourceView[]) {
  const unique = new Set<string>()
  return views.flatMap(view => view.albums.flatMap(album => {
    const key = JSON.stringify([view.source.sourceName,album.ipfsHash])
    if (unique.has(key)) return []
    unique.add(key)
    return [{source:view.source,album}]
  }))
}
const allAlbumEntries = computed(() => collectAlbums(availableSources.value))
const albumEntries = computed(() => searching.value
  ? collectAlbums(visibleViews.value.filter(view => matchesSourceGroup(view.source.sourceName))) : allAlbumEntries.value)
const filteredAlbums = computed(() => filterAlbums(albumEntries.value, albumQuery.value))
// A search field or held pointer can already be active before the first
// usable batch arrives. Freeze that batch only while the interaction exists.
watch([filteredAlbums, pendingSources], ([entries,pending]) => {
  if (!listingAlbums.value) return
  // An empty result has no cards to displace. Let the active filter receive
  // newly available matches without making the user acknowledge them first.
  if (!entries.length && pending) { acceptResults(); return }
  if (entries.length && !document.hidden &&
      (catalogPointers.size || searchView.value?.contains(document.activeElement))) protectResults()
}, {flush:'sync'})
// Only first-frame progress can locate a card on a fresh album visit.
const albumResume = computed(() => {
  const view = albumView.value
  const account = accountState.value
  if (!readerEnabled || route.name !== 'album' || sceneHint.value || !view || account.status !== 'signed-in' ||
      !previewSourceNames().includes(view.source.sourceName)) return
  const entry = lastReadForAlbum(account.userId, view.source.sourceName, view.album.ipfsHash)
  if (!entry) return
  const id = router.resolve(entry.path).params.sceneIdentity
  return view.scenes.find(scene => scene.identity === id)
})
const sceneKinds = computed(() => [...new Set(albumView.value?.scenes.map(scene => scene.kind) ?? [])].sort())
const filteredScenes = computed(() => filterScenes(albumView.value?.scenes ?? [], filter.value, sceneKind.value))
function sceneLabel(scene: PublicScene, index: number) {
  return [t.value.scene + ' ' + (index + 1), sceneTitle(scene, index),
    scene.kind ? t.value.sceneKinds[scene.kind] : ''].filter(Boolean).join(' · ')
}
const filteredHomeSources = computed(() => {
  const query = homeFilter.value.trim().toLocaleLowerCase()
  return homeSources.value.filter(card => matchesSourceGroup(card.address) && (!query || [card.address,card.source?.name,card.source?.publisherName].some(value => value?.toLocaleLowerCase().includes(query))))
})
function randomAlbum() {
  const entries = filteredAlbums.value
  if (!entries.length) return
  const { album, source } = entries[Math.floor(Math.random() * entries.length)]
  void router.push(albumLink(album.ipfsHash, source.sourceName))
}
// Only verified, currently visible catalog objects can produce a public share link.
const shareTarget = computed<PublicShareTarget | undefined>(() => {
  if (!production || loading.value || failed.value) return undefined
  if (route.name === 'source' && sourceView.value) {
    return { kind: 'source', sourceName: sourceView.value.source.sourceName }
  }
  const view = albumView.value
  if (!view) return undefined
  const common = { sourceName: view.source.sourceName, albumCid: view.album.ipfsHash }
  if (route.name === 'album') return { kind: 'album', ...common }
  const scene = view.scenes[currentSceneIndex.value]
  if (route.name === 'scene' && scene) return { kind: 'scene', ...common, sceneIdentity: scene.identity }
  return undefined
})
onMounted(() => {
  window.addEventListener('scroll', protectCatalog, {passive:true})
  window.addEventListener('pointerup', catalogPointerEnd, true)
  window.addEventListener('pointercancel', catalogPointerEnd, true)
  window.addEventListener('blur', clearCatalogPointers)
  window.addEventListener('pagehide', forgetListing)
  window.addEventListener('online', connectionChanged)
  window.addEventListener('offline', connectionChanged)
})
onBeforeUnmount(() => {
  window.removeEventListener('scroll', protectCatalog)
  window.removeEventListener('pointerup', catalogPointerEnd, true)
  window.removeEventListener('pointercancel', catalogPointerEnd, true)
  window.removeEventListener('blur', clearCatalogPointers)
  window.removeEventListener('pagehide', forgetListing)
  window.removeEventListener('online', connectionChanged)
  window.removeEventListener('offline', connectionChanged)
})

const cardSelector = 'main :is(.gallery-link, .library-view .saved-list a)'
const rowSelector = '.gallery-card, .saved-list li'
function galleryLink(href: string) {
  return document.querySelector<HTMLAnchorElement>(`${cardSelector}[href="${CSS.escape(href)}"]`)
}

function rememberGallery(page: string, name: unknown, href?: string) {
  const library = name === 'favorites' || name === 'history'
  if (!library && !['album','source','home','search'].includes(String(name))) return
  const link = (href && galleryLink(href)) || [...document.querySelectorAll<HTMLAnchorElement>(cardSelector)]
    .find(item => (item.closest(rowSelector)?.getBoundingClientRect().bottom ?? 0) > 110)
  const top = link?.closest(rowSelector)?.getBoundingClientRect().top
  const card = link && top !== undefined ? {href:link.getAttribute('href')!, top} : undefined
  if (name === 'album' && albumView.value) {
    lastSceneFilters.set(albumFilterKey(albumView.value), {query:filter.value, kind:sceneKind.value, card})
    if (lastSceneFilters.size > 24) lastSceneFilters.delete(lastSceneFilters.keys().next().value!)
  } else {
    lastAlbumQueries.set(page, {query:albumQuery.value, group:sourceGroup.value, search:library ? filter.value : homeFilter.value, card})
    if (lastAlbumQueries.size > 24) lastAlbumQueries.delete(lastAlbumQueries.keys().next().value!)
  }
}

onBeforeRouteLeave((to, from) => {
  rememberGallery(from.fullPath, from.name)
  const view = albumView.value
  const scene = view?.scenes[currentSceneIndex.value]
  const index = window.history.state?.position
  if (view && scene && reader.value && Number.isInteger(index) && ['account','security','invitations','gifts'].includes(String(to.name))) {
    visit.reader = {path:from.fullPath, index, source:view.source.sourceName, cid:scene.ipfsHash, position:reader.value.capturePosition()}
  }
})

// Restore when the selected card arrives, even if another source is still
// loading. Do not pull a user back after they have started another interaction.
function scenePosition(identity: string, top = Math.max(90, innerHeight / 4)): CardPosition {
  return { href: router.resolve(sceneLink(identity)).href, top }
}
function restoreCard(position: CardPosition | undefined, signal: AbortSignal, useProgress = false) {
  if (!position && !useProgress) return
  const revision = accountRevision.value
  const listener = new AbortController()
  const done = () => { listener.abort(); stop() }
  const stop = watch([homeSources,albumView,sourceView,loading,albumResume,accountState], () => {
    const resume = useProgress && albumResume.value
    const selected = position ?? (resume ? scenePosition(resume.identity) : undefined)
    if (!selected && ['idle','connecting'].includes(accountState.value.status)) return
    const link = selected && galleryLink(selected.href)
    if (!link && loading.value) return
    requestAnimationFrame(() => {
      if (signal.aborted || listener.signal.aborted) return
      done()
      const card = link?.closest<HTMLElement>(rowSelector)
      if (!selected || !card || !link?.isConnected || revision !== accountRevision.value ||
          window.scrollY > 1 || document.activeElement !== document.body) return
      // A partially visible first card should return at the same offset.
      const target = Math.min(Math.max(110 - card.getBoundingClientRect().height,selected.top),innerHeight - 110)
      window.scrollBy(0,card.getBoundingClientRect().top - target)
      // A second Enter after a form submit or Back must not buy a scene.
      // Focus its card first. Tab takes the reader to the actual link.
      const focusTarget = card.matches('.scene-grid li') ? card : link
      focusTarget.focus({preventScroll:true})
      protectCatalog()
    })
  }, {flush:'post', immediate:true})
  signal.addEventListener('abort',done,{once:true})
  for (const event of ['pointerdown','keydown','wheel']) {
    window.addEventListener(event,done,{signal:listener.signal,capture:true,passive:true})
  }
}

watch([() => route.fullPath, reload, sourceCatalogRevision, homeMembership], async ([current], previous, onCleanup) => {
  const from = previous?.[0] && current !== previous[0] ? router.resolve(previous[0]) : undefined
  const continuingShare = !from && !!sourceRequest.value
  sourceRequest.value = undefined
  const previousAlbum = from?.name === 'scene' && albumView.value ? albumFilterKey(albumView.value) : undefined
  if (from) {
    rememberGallery(from.fullPath, from.name, current)
    if (visibleViews.value.length) {
      lastListing = {path: from.fullPath, views: visibleViews.value}
    }
    restored = false
  }
  const revalidate = restored && !offline.value
  // Keep this position through a failed directory read, but never carry it
  // to a different history entry or account.
  if (visit.reader?.path !== current || visit.reader.index !== window.history.state?.position) visit.reader = undefined
  initialPosition.value = undefined
  if (current !== previous?.[0]) {
    clearCatalogPointers()
    const saved = lastAlbumQueries.get(current)
    sourceGroup.value = saved?.group ?? 'all'
    homeFilter.value = saved?.search ?? ''
    albumQuery.value = saved?.query ?? emptyAlbumQuery()
    filter.value = route.name === 'favorites' || route.name === 'history' ? saved?.search ?? '' : ''
    sceneKind.value = null
  }
  albumView.value = undefined
  failed.value = false
  const gesture = pendingRead?.path === current ? pendingRead : undefined
  pendingRead = undefined
  stopReading()
  const reservation = gesture && reserveReading({
    sourceAddress: gesture.source, sceneIdentity: String(route.params.sceneIdentity), sceneIpfsHash: gesture.cid,
  }, gesture.automatic)
  initialAction.value = gesture?.action ?? 'first'
  loading.value = false
  const controller = new AbortController()
  onCleanup(() => controller.abort())
  const homeUpdate = current === previous?.[0] && homeMembership.value !== previous[3] && sourceCatalogRevision.value === previous[2]
  const partialRetry = homeUpdate || (current === previous?.[0] && reload.value !== previous[1] &&
    sourceCatalogRevision.value === previous[2])
  if (!partialRetry) clearCatalog()
  loading.value = true
  try {
    if (outsideSite.value) return
    const {signal} = controller
    // Back can arrive after the network changed but before the offline event.
    offline.value = !navigator.onLine
    if (offline.value && (production || listingAlbums.value)) {
      reservation?.controller.abort()
      if (route.name === 'history' || route.name === 'favorites') {
        restoreCard(lastAlbumQueries.get(current)?.card, signal)
      } else if (listingAlbums.value && lastListing?.path === current &&
          lastListing.views.every(view => previewSourceNames().includes(view.source.sourceName))) {
        restored = true
        restoreCard(lastAlbumQueries.get(current)?.card, signal)
        restoreCatalog(lastListing.views)
      } else failed.value = true
      return
    }
    if (listingAlbums.value) lastListing = undefined
    const sources = await retryRead(() => loadSourceNames(signal, production && !homeUpdate), signal)
    if (signal.aborted) return
    restored = false
    failed.value = false
    const mode = revalidate ? 'refresh' : partialRetry ? 'retry' : 'initial'
    if (searching.value || route.name === 'home') {
      if (current !== previous?.[0]) restoreCard(lastAlbumQueries.get(current)?.card,signal)
      await loadCatalog(homeNames.value ?? sources, searching.value, signal, mode)
      return
    }
    if (route.name === 'favorites' || route.name === 'history') {
      if (current !== previous?.[0]) restoreCard(lastAlbumQueries.get(current)?.card,signal)
      return
    }
    if (!contentRoute.value || !path.value) return
    // A shared URL can identify a source, never add it or open a paid scene.
    // An explicit add changes the catalog and resumes this exact route.
    const address = production && !fixed ? sharedSource(path.value) : undefined
    if (address && !sources.includes(address)) {
      reservation?.controller.abort()
      visit.reader = undefined
      sourceRequest.value = {address, signal}
      return
    }
    if (route.name === 'source') {
      await loadCatalog([String(route.params.name)], true, signal, mode)
      if (signal.aborted) return
      const result = sourceView.value
      if (!result) { failed.value = true; return }
      if (current !== previous?.[0]) restoreCard(lastAlbumQueries.get(current)?.card,signal)
      remember({ path: path.value, title: result.source.name || result.source.sourceName })
    } else {
      const hint = route.query.source
      if (hint !== undefined && typeof hint !== 'string') throw new Error('Invalid source link.')
      const result = await loadAlbum(String(route.params.cid), hint, signal)
      if (controller.signal.aborted) return
      if (lastListing?.views.some(({source}) => source.sourceName === result.source.sourceName &&
          source.signedPath !== result.source.signedPath)) lastListing = undefined
      albumView.value = result
      if (linkedScene.value) {
        restoreCard(scenePosition(linkedScene.value.identity),signal)
      } else if (route.name === 'album' && current !== previous?.[0]) {
        const key = albumFilterKey(result)
        const remembered = lastSceneFilters.get(key)
        if (remembered) {
          filter.value = remembered.query
          sceneKind.value = remembered.kind
        }
        // From a reader, restore its current scene when it still matches this
        // album and filter. Otherwise keep the card that opened the reader.
        const previousId = previousAlbum === key ? from?.params.sceneIdentity : undefined
        const original = remembered?.card && router.resolve(remembered.card.href).params.sceneIdentity
        const visible = (id: string | string[] | undefined) => id && filteredScenes.value.find(({scene}) => scene.identity === id)
        const card = visible(previousId) || visible(original)
        if (!sceneHint.value) restoreCard(card ? scenePosition(card.scene.identity, remembered?.card?.top) : undefined,signal,!remembered)
      }
      const index = currentSceneIndex.value
      if (route.name !== 'scene' || index >= 0) {
        const title = index < 0 ? result.album.name : sceneEntryTitle(result.album.name, result.scenes[index], index, t.value.scene)
        remember({ path: libraryPath.value ?? path.value, title })
      }
      // Only a fresh explicit navigation from a scene control can consume coins.
      // Direct URLs, reload and browser history show the manual read action.
      if (route.name === 'scene' && readerEnabled) {
        const explicit = gesture && gesture.revision === accountRevision.value &&
          accountState.value.status === 'signed-in' && gesture.user === accountState.value.userId &&
          gesture.source === result.source.sourceName && gesture.cid === result.scenes[currentSceneIndex.value]?.ipfsHash
        if (!explicit) reservation?.controller.abort()
        // This can only reopen the original history entry. The session's
        // reload intent independently refuses every uncached authorization.
        const returning = visit.reader
        visit.reader = undefined
        if (!explicit && returning &&
            returning.source === result.source.sourceName && returning.cid === result.scenes[currentSceneIndex.value]?.ipfsHash) {
          initialPosition.value = returning.position
        }
        void prepareReading(explicit ? 'open' : initialPosition.value ? 'reload' : undefined, explicit ? reservation : undefined, gesture?.automatic)
      }

    }
  } catch {
    reservation?.controller.abort()
    if (!controller.signal.aborted) {
      if (revalidate) clearCatalog()
      failed.value = true
    }
  } finally {
    if (!controller.signal.aborted) {
      loading.value = false
      if (continuingShare && !sourceRequest.value && !linkedScene.value) {
        await nextTick()
        if (!controller.signal.aborted && document.activeElement === document.body) searchView.value?.focus({preventScroll:true})
      }
    }
  }
}, { immediate: true })
</script>

<template>
  <section v-if="route.name === 'home' && !single" class="home-view">
    <div class="home-intro">
      <h1>{{ t.browse }}</h1>
      <SourceTools v-if="!fixed" :editable="production" :sources="homeSources" @added="sourceAdded" @click.capture="preventRepeatPress" />
    </div>

    <p v-if="metadataOnly" class="mode-banner" role="status">{{ t.metadataOnly }}</p>
    <template v-if="continuation">
      <div class="section-heading"><h2>{{ t.continueReading }}</h2></div>
      <ul class="saved-list"><li><RouterLink :to="continuation.path">{{ continuation.title }} <span aria-hidden="true">›</span></RouterLink></li></ul>
    </template>
    <div class="section-heading">
      <h2>{{ t.sourceLibrary }} <span class="section-count">{{ filteredHomeSources.length }}</span></h2>
      <input v-model="homeFilter" type="search" :placeholder="t.searchSources" :aria-label="t.searchSources" class="list-filter" />
      <button v-if="failed || failedSources" class="secondary compact" :disabled="loading || offline" @click="reload++">{{ t.retry }}</button>
    </div>
    <div v-if="subscriptions" class="category-tabs source-groups home-groups" role="group" :aria-label="t.sourceLibrary">
      <button v-for="(label, group) in homeGroups" :key="group" type="button" class="chip"
        :aria-pressed="sourceGroup === group" @click="selectSourceGroup(group)">{{ label }}</button>
    </div>
    <p v-if="offline && filteredHomeSources.length" class="connection-note" role="status">{{ t.offline }}</p>
    <ul v-if="filteredHomeSources.length" class="gallery-grid source-grid">
      <li v-for="card in filteredHomeSources" :key="card.address" class="gallery-card">
        <CardArtwork v-if="card.source" :key="card.source.signedPath" kind="source"
            :label="card.source.name" :load="() => loadSourceIcon(card.source!)" />
        <CardArtwork v-else kind="source" :label="card.address" />
        <RouterLink :to="{ name: 'source', params: { name: card.address } }" class="gallery-link">
          <div class="card-meta">
            <strong>{{ card.source?.name || (card.loading ? t.loading : t.sourceUnavailable) }}</strong>
            <span v-if="card.source?.publisherName">{{ card.source.publisherName }}</span>
            <span v-if="card.source?.albumCount !== undefined || card.source?.sceneCount !== undefined">
              <template v-if="card.source.albumCount !== undefined">{{ t.albumCount(card.source.albumCount) }}</template>
              <template v-if="card.source.albumCount !== undefined && card.source.sceneCount !== undefined"> · </template>
              <template v-if="card.source.sceneCount !== undefined">{{ t.sceneCount(card.source.sceneCount) }}</template>
            </span>
            <span v-else-if="!card.source?.publisherName" class="source-address" :title="card.address">{{ card.address }}</span>
          </div>
        </RouterLink>
      </li>
    </ul>
    <LoadState v-else-if="loading" kind="source" :offline="offline" />
    <div v-else class="empty-state" role="status"><p>{{ offline ? t.offline : failed ? t.sourceUnavailable : homeFilter || sourceGroup !== 'all' ? t.noResults : t.noItems }}</p></div>
  </section>

  <section v-else-if="searching" ref="searchView" class="directory-view search-view" tabindex="-1" @focusin="protectCatalog" @pointerdown="catalogPointerDown">
    <div class="section-heading heading-page">
      <h1>{{ single ? availableSources[0]?.source.name || t.albums : t.searchAlbums }}
        <span v-if="albumEntries.length && (!single || albumEntries.length > 1)" class="section-count">{{ filteredAlbums.length }}</span>
      </h1>
      <button v-if="albumEntries.length > 1" :disabled="filteredAlbums.length < 2" class="secondary compact random-album" :title="t.randomAlbum" :aria-label="t.randomAlbum" @click="randomAlbum">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h3l10 12h5m-3-3 3 3-3 3M3 18h3l3-4m5-6 2-2h5m-3-3 3 3-3 3"/></svg>
        <span>{{ t.randomAlbum }}</span>
      </button>
    </div>
    <RouterLink v-if="singleHome && continuation" class="continue-link" :to="continuation.path">{{ t.continueReading }} · {{ continuation.title }}</RouterLink>
    <p v-if="metadataOnly" class="mode-banner" role="status">{{ t.metadataOnly }}</p>
    <AlbumFilters :model-value="albumQuery" @update:model-value="applySearch" :sources="availableSources.map(view => view.source)" :entries="allAlbumEntries" :all-sources="!single" />
    <div v-if="production && !fixed" class="category-tabs source-groups" role="group" :aria-label="t.sourceLibrary">
      <button v-for="(label, group) in sourceGroups" :key="group" type="button" class="chip"
        :aria-pressed="sourceGroup === group" @click="selectSourceGroup(group)">{{ label }}</button>
    </div>
    <CatalogStatus :pending="pendingSources" :has-items="!!filteredAlbums.length" :warning="catalogWarning"
      :loading="loading" :offline="offline" @update="showNewResults" @retry="reload++" />
    <AlbumGrid v-if="filteredAlbums.length || (!loading && !failed && !failedSources)" :entries="filteredAlbums"
      :empty-text="albumEntries.length || sourceGroup !== 'all' ? t.noResults : t.noItems" :show-source="!single" />
  </section>

  <section v-else-if="route.name === 'favorites' || route.name === 'history'" class="directory-view library-view">
    <div class="section-heading heading-page">
      <h1>{{ route.name === 'favorites' ? t.favorites : t.history }}</h1>
      <button v-if="route.name === 'history' && hasHistory" class="secondary compact" @click="clearLocalHistory">{{ t.clearHistory }}</button>
    </div>
    <template v-if="historyResume">
      <div class="section-heading"><h2>{{ t.continueReading }}</h2></div>
      <ul class="saved-list"><li><RouterLink :to="historyResume.path">{{ historyResume.title }} <span aria-hidden="true">›</span></RouterLink></li></ul>
    </template>
    <input v-model="filter" :placeholder="t.search" :aria-label="t.search" class="list-filter" />
    <FavoriteNotice v-if="route.name === 'favorites'" :favorite="favorite" />
    <div v-if="!localItems.length && !historyResume && (route.name !== 'favorites' || !favoritesUnavailable)" class="empty-state" role="status"><p>{{ filter ? t.noResults : t.noItems }}</p></div>
    <ul v-if="localItems.length" class="saved-list">
      <li v-for="(item,index) in localItems" :key="item.path" :class="{ 'favorite-row': route.name === 'favorites' }">
        <RouterLink :to="item.path">
          <span><small v-if="route.name === 'history' && item.path.includes('/album/')">{{ item.path.includes('/scene/') ? t.scene : t.categoryLabels[0] }}</small>{{ item.title }}</span>
          <span v-if="route.name === 'history'" aria-hidden="true">›</span>
        </RouterLink>
        <button v-if="route.name === 'favorites'" type="button" class="secondary remove-favorite"
          :aria-label="t.unsave + ' ' + item.title" :title="t.unsave" :aria-disabled="favorite.busy"
          @click="favorite.remove(item,index)">
          <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
            <path fill="currentColor" d="M6 4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v17l-6-4-6 4Z" />
          </svg>
        </button>
      </li>
    </ul>
  </section>

  <section v-else-if="contentRoute && outsideSite" class="empty-state" role="status">
    <h1>{{ t.siteSourceOnly }}</h1>
    <RouterLink to="/" class="button">{{ t.browse }}</RouterLink>
  </section>
  <SharedSourceNotice v-else-if="sourceRequest" :key="route.fullPath" :address="sourceRequest.address" :signal="sourceRequest.signal"
    :offline="offline" @click.capture="preventRepeatPress" />
  <section v-else-if="contentRoute && path" ref="searchView" class="directory-view" tabindex="-1"
    :class="{ 'source-view': route.name === 'source', 'album-view': route.name === 'album' }"
    @focusin="protectCatalog" @pointerdown="catalogPointerDown" @click.capture="preventRepeatPress">
    <nav v-if="route.name !== 'scene' || !albumView" class="breadcrumbs" :aria-label="t.browse">
      <RouterLink to="/">{{ single ? t.albums : t.sourceLibrary }}</RouterLink>
      <span v-if="albumView && !single" aria-hidden="true">›</span>
      <RouterLink v-if="albumView && !single" :to="{ name: 'source', params: { name: albumView.source.sourceName } }">{{ albumView.source.name }}</RouterLink>
    </nav>

    <p v-if="metadataOnly" class="mode-banner" role="status">{{ t.metadataOnly }}</p>
    <header v-if="route.name !== 'scene' || !albumView" class="publication-heading">
      <CardArtwork v-if="sourceView" :key="sourceView.source.signedPath" kind="source" :label="sourceView.source.name"
        :load="() => loadSourceIcon(sourceView!.source)" />
      <SourceInfo v-if="sourceView" :key="sourceView.source.signedPath" :source="sourceView.source" />
      <div v-else class="publication-info">
        <h1>{{ albumView?.album.name || (route.name === 'source' ? t.sourceLibrary : t.albums) }}</h1>
      </div>
      <PublicationActions :favorite="sourceView || albumView ? favorite : undefined" :native="native"
        :share-target="shareTarget" :allowed-sources="previewSourceNames()" />
    </header>

    <LoadState v-if="loading && !sourceView" :kind="route.name === 'scene' ? 'reader' : route.name === 'album' ? 'scene' : 'album'" :offline="offline" />
    <div v-else-if="failed" class="panel" role="status">
      <p>{{ offline ? t.offline : t.unavailable }}</p><button class="secondary" :disabled="offline" @click="reload++">{{ t.retry }}</button>
      <p><a :href="download">{{ t.download }}</a></p>
    </div>

    <template v-else-if="sourceView">
      <AlbumFilters :model-value="albumQuery" @update:model-value="applySearch" :sources="[sourceView.source]" :entries="albumEntries" />
      <div class="section-heading album-heading"><h2>{{ t.albums }} <span class="section-count">{{ filteredAlbums.length }}</span></h2>
        <button v-if="albumEntries.length > 1" :disabled="filteredAlbums.length < 2" class="secondary compact" @click="randomAlbum">{{ t.randomAlbum }}</button>
      </div>
      <CatalogStatus :pending="pendingSources" :has-items="!!filteredAlbums.length" :warning="catalogWarning"
        :loading="loading" :offline="offline" @update="showNewResults" @retry="reload++" />
      <AlbumGrid v-if="filteredAlbums.length || (!loading && !failedSources)" :entries="filteredAlbums"
        :empty-text="albumEntries.length ? t.noResults : t.noItems" />
    </template>

    <template v-else-if="albumView && route.name !== 'scene'">
      <div class="scene-tools">
        <h2>{{ t.scenes }} <span class="section-count">{{ filteredScenes.length }}</span></h2>
        <div v-if="sceneKinds.length > 1 || sceneKind !== null" class="category-tabs scene-types" role="group" :aria-label="t.sceneKind">
          <button class="chip" type="button" :aria-pressed="sceneKind === null" @click="sceneKind = null">{{ t.all }}</button>
          <button v-for="kind in sceneKinds" :key="kind" type="button" class="chip" :aria-pressed="sceneKind === kind" @click="sceneKind = kind">{{ t.sceneKinds[kind] }}</button>
        </div>
        <input v-if="albumView.scenes.length > 1 || filter" v-model="filter" type="search" :placeholder="t.filterShort" :aria-label="t.search" class="list-filter" />
      </div>
      <p v-if="sceneHint && !linkedScene" role="status">{{ t.sceneUnavailable }}</p>
      <p v-if="readerEnabled && filteredScenes.length" id="reading-cost" class="reading-cost">{{ t.readingCostNotice }}</p>
      <MediaGrid v-if="filteredScenes.length" class="gallery-grid scene-grid" :aria-describedby="readerEnabled ? 'reading-cost' : undefined">
        <li v-for="{ scene,index } in filteredScenes" :key="scene.identity" class="gallery-card" tabindex="-1"
          :aria-label="sceneLabel(scene,index)">
          <CardArtwork :key="scene.ipfsHash" kind="scene" :label="sceneTitle(scene, index) || sceneLabel(scene, index)"
            :style="{ '--art-ratio': scene.thumbnailSize ? Math.max(.4, Math.min(2.3, scene.thumbnailSize.width / scene.thumbnailSize.height)) : '4 / 3' }"
            :load="signal => loadSceneThumbnail(scene, signal)">
            <span class="artwork-badge" aria-hidden="true">{{ index + 1 }}</span>
            <span v-if="scene.kind" class="scene-medium" aria-hidden="true">
              <svg v-if="scene.kind === 2" viewBox="0 0 20 20"><path d="M5 3L17 10 5 17Z" /></svg>
              <template v-else>{{ t.sceneKinds[scene.kind] }}</template>
            </span>
          </CardArtwork>
          <RouterLink :to="sceneLink(scene.identity)" class="gallery-link" :aria-current="(linkedScene || albumResume) === scene ? 'location' : undefined" :aria-label="sceneLabel(scene, index)" @click.capture="markRead(scene.identity,$event)">
            <div v-if="sceneTitle(scene,index)" class="card-meta"><strong :title="scene.bookmark">{{ sceneTitle(scene,index) }}</strong></div>
          </RouterLink>
        </li>
      </MediaGrid>
      <div v-else class="empty-state" role="status"><p>{{ filter || sceneKind !== null ? t.noResults : t.noItems }}</p></div>
    </template>

    <template v-else-if="albumView">
      <SceneReader ref="reader" :position="initialPosition" v-if="sceneContent && currentSceneIndex >= 0 && accountState.status==='signed-in'"
        :initial-direction="albumDirections.get(albumFilterKey(albumView))" @direction="rememberDirection"
        :client-link="native || download" :reloading="readState === 'loading'" :actions="sceneContent.actions" :layout="sceneContent.layout" :scene-index="currentSceneIndex" :scene-count="albumView.scenes.length"
        :title="albumView.scenes[currentSceneIndex]?.bookmark || albumView.album.name" :initial-action="initialAction" :resume-slides="resumeSlides"
        @ready="contentReady" @reload="readCurrentScene" @navigate-scene="navigateScene" @back="backToAlbum" @assets-unavailable="handleAssetsUnavailable">
        <template #options>
          <PublicationActions :favorite="favorite" :native="native"
            :share-target="shareTarget" :allowed-sources="previewSourceNames()" />
          <div class="reader-account-links">
            <RouterLink class="button secondary" :to="accountLink(route, '/account')">{{ accountLabels.account }}</RouterLink>
            <RouterLink class="button secondary" :to="accountLink(route, '/gifts')">{{ accountLabels.gifts }}</RouterLink>
          </div>
        </template>
      </SceneReader>
      <template v-else>
      <PublicationActions class="scene-actions" :favorite="currentSceneIndex >= 0 ? favorite : undefined" :native="native"
        :share-target="shareTarget" :allowed-sources="previewSourceNames()" />
      <h1 class="reader-page-title">{{ albumView.scenes[currentSceneIndex]?.bookmark || albumView.album.name }}</h1>
      <div class="reader-toolbar">
        <RouterLink :to="albumLink(albumView.album.ipfsHash, albumView.source.sourceName)" class="button secondary">{{ t.back }}</RouterLink>
        <span v-if="currentSceneIndex >= 0" class="reader-count">{{ currentSceneIndex + 1 }} / {{ albumView.scenes.length }}</span>
        <div class="reader-pagination">
          <RouterLink v-if="currentSceneIndex > 0" :to="sceneLink(albumView.scenes[currentSceneIndex - 1].identity)" class="button secondary" @click.capture="markRead(albumView.scenes[currentSceneIndex - 1].identity,$event)">‹ {{ t.previous }}</RouterLink>
          <RouterLink v-if="currentSceneIndex >= 0 && currentSceneIndex + 1 < albumView.scenes.length" :to="sceneLink(albumView.scenes[currentSceneIndex + 1].identity)" class="button secondary" @click.capture="markRead(albumView.scenes[currentSceneIndex + 1].identity,$event)">{{ t.next }} ›</RouterLink>
        </div>
      </div>
      <LoadState v-if="readState === 'loading'" kind="reader" :offline="offline" />
      <div v-else class="panel reader-access" role="status">
        <template v-if="readerEnabled && currentSceneIndex >= 0">
          <p v-if="offline">{{ t.offline }}</p>
          <p v-if="accountState.status !== 'signed-in'">{{ t.readerSignIn }}</p>
          <template v-else-if="readState === 'pending'">
            <p>{{ t.purchaseUncertain }}</p>
            <p class="balance-hint">{{ t.walletOnly }}</p>
          </template>
          <p v-else-if="readState === 'assets'">{{ t.readerAssetsUnavailable }}</p>
          <template v-else-if="readState === 'busy' || readState === 'interrupted'">
            <p>{{ readState === 'busy' ? t.readingElsewhere : t.interruptedGrant }}</p>
            <button type="button" @click="readCurrentScene()">{{ t.checkAccess }}</button>
          </template>
          <p v-else-if="readState === 'attachment-limit'">{{ t.attachmentLimit }}</p>
          <p v-else-if="readState === 'unavailable-attachment'">{{ t.unavailableAttachment }}</p>
          <template v-else-if="readState === 'unsupported' || readState === 'corrupt'">
            <p>{{ readState === 'corrupt' ? t.corruptMedia : t.unsupportedMedia }}</p>
            <a class="button secondary" :href="native || download">{{ t.openClient }}</a>
          </template>
          <p v-else-if="readState === 'limit'">{{ t.dailyLimit }}</p>
          <template v-else>
            <p v-if="readState === 'reload'">{{ t.authorizedLoadFailed }}</p>
            <p v-else-if="readState === 'decode' || readState === 'read'">{{ readState === 'decode' ? t.decodeFailed : t.readFailed }}</p>
            <p v-else-if="attachmentDue">{{ pendingVideo ? t.videoAttachmentNeeded : t.attachmentNeeded }}</p>
            <p v-else-if="readState === 'failed'">{{ t.loadBeforePurchase }}</p>
            <p v-else-if="readState === 'blocked'">{{ t.authorizationBlocked }}</p>
            <p v-else-if="readState === 'denied'">{{ t.deniedRead }}</p>
            <template v-if="insufficient">
              <p>{{ t.notEnoughCoin }}</p>
              <p class="balance-hint">{{ t.refreshBalanceHint }}</p>
            </template>
            <button type="button" :disabled="offline" @click="readCurrentScene()">
              {{ readState === 'authorized' ? t.read : readState === 'reload' || readState === 'decode' || readState === 'read' ? t.reloadContent :
                attachmentDue ? (pendingVideo ? t.playWithCoins : t.readAttachment) : readState === 'blocked' ? t.retry : t.readWithCoins }}
            </button>
            <CardArtwork v-if="pendingVideo" :key="pendingVideo.ipfsHash" class="video-access-preview" kind="scene"
              :label="pendingVideo.bookmark || t.video" :load="signal => loadSceneThumbnail(pendingVideo!, signal)" />
          </template>
          <template v-if="accountState.status === 'signed-in' && (readState === 'pending' || insufficient)">
            <button type="button" class="secondary" :disabled="checking || offline" :aria-busy="checking" @click="checkBalance">
              {{ t.checkWallet }}<template v-if="accountState.coin !== undefined"> · {{ accountState.coin }}</template>
            </button>
            <p v-if="balanceFailed">{{ accountLabels.refreshFailed }}</p>
          </template>
        </template>
        <p v-else>{{ currentSceneIndex < 0 ? t.sceneUnavailable : t.previewUnavailable }}</p>
      </div>
      </template>
    </template>
  </section>
  <section v-else class="panel"><h1>{{ t.unknown }}</h1><p>{{ t.notFound }}</p><RouterLink to="/">{{ t.browse }}</RouterLink></section>
</template>
