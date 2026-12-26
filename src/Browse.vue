<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import { accountRevision, accountState } from './account/browser'
import { useRoute, useRouter } from 'vue-router'
import { t, locale } from './i18n'
import { clearHistory, favorites, history, remember, toggleFavorite, lastReadFor, rememberLastRead, forgetLastRead } from './library'
import { nativeShare, parseShare, type PublicShareTarget } from './share'
import { catalogAllowsStoredPath } from './content/source-policy'
import { NativeAssetUnavailableError } from './media/native-assets'
import CardArtwork from './CardArtwork.vue'
import AlbumFilters from './AlbumFilters.vue'
import AlbumGrid from './AlbumGrid.vue'
import SceneReader from './SceneReader.vue'
import PublicationActions from './PublicationActions.vue'
import { emptyAlbumQuery, filterAlbums, filterScenes, type AlbumQuery } from './album-query'
import { loadAlbum, loadSource, loadSourceSummary, loadSourceIcon, loadSceneThumbnail, loadSceneContent, previewSourceNames, loadSourceNames, sourceCatalogRevision, isProductionReading, isPublicMetadataOnly, canReadScenes, initializeConfiguredAccount, type AlbumView, type SourceView, type PublicationSource, type SceneContent } from './browse-content'

const route = useRoute()
const router = useRouter()
const input = ref('')
type SourceCard = { address: string; source?: PublicationSource; loading: boolean; failed?: boolean }
const production = isProductionReading()
const metadataOnly = isPublicMetadataOnly()
const readerEnabled=canReadScenes()
const homeSources = shallowRef<SourceCard[]>(previewSourceNames().map(address => ({ address, loading: true })))
const filter = ref('')
const albumQuery = ref<AlbumQuery>(emptyAlbumQuery())
const lastAlbumQueries = new Map<string, AlbumQuery>()
const sceneKind = ref<number | null>(null)
const lastSceneFilters = new Map<string, { query: string; kind: number | null }>()
function albumFilterKey(view: AlbumView) {
  return JSON.stringify([view.source.sourceName, view.album.ipfsHash])
}
const globalViews = shallowRef<SourceView[]>([])
const failedSources = ref(0)
const homeFilter = ref('')
type SourceGroup = 'all' | 'official' | 'great'
const sourceGroup = ref<SourceGroup>('all')
const sourceGroups = computed(() => ({
  all: t.value.allSources, official: t.value.officialSources, great: t.value.featuredSources,
}))
const groupedSources = computed(() => new Set(previewSourceNames(sourceGroup.value)))
function matchesSourceGroup(address: string) {
  return !production || groupedSources.value.has(address)
}
function selectSourceGroup(group: SourceGroup) {
  if (group === sourceGroup.value) return
  sourceGroup.value = group
  if (route.name === 'search') albumQuery.value = { ...albumQuery.value, sources: [] }
}
const descriptionExpanded = ref(false)
const invalid = ref(false)
const path = computed(() => parseShare(route.fullPath))
const native = computed(() => nativeShare(route.fullPath))
const download = computed(() => 'https://www.otakuroom.net/' + locale.value + '/')
const libraryPath = computed(() => {
  if (!path.value || !production || !albumView.value) return path.value
  const url = new URL(path.value, 'https://app.otakuroom.net')
  url.searchParams.set('source', albumView.value.source.sourceName)
  return url.pathname + url.search
})
const saved = computed(() => favorites.value.some(item => item.path === libraryPath.value))
function canShowLocalPath(value: string): boolean {
  return !production || catalogAllowsStoredPath(value, previewSourceNames())
}
const localItems = computed(() => (route.name === 'favorites' ? favorites.value : history.value)
  .filter(item => canShowLocalPath(item.path) && item.title.toLocaleLowerCase().includes(filter.value.toLocaleLowerCase())))
const currentLastRead = computed(() => accountState.value.status === 'signed-in' ? lastReadFor(accountState.value.userId) : undefined)
const continuation = computed(() => {
  const entry = currentLastRead.value
  return readerEnabled && entry && catalogAllowsStoredPath(entry.path, previewSourceNames()) ? entry : undefined
})
function clearLocalHistory() {
  clearHistory()
  if (accountState.value.status === 'signed-in') forgetLastRead(accountState.value.userId)
}
const sourceView = shallowRef<SourceView>()
const albumView = shallowRef<AlbumView>()
const loading = ref(false)
const failed = ref(false)
const sceneContent = shallowRef<SceneContent>()
const initialAction = ref<'first' | 'last'>('first')
let pendingRead: string|undefined
let readController: AbortController|undefined
const reading=ref(false)
const readFailed=ref(false)
const assetsUnavailable=ref(false)
let pendingAction: { identity: string; action: 'first' | 'last' } | undefined
const reload = ref(0)
const contentRoute = computed(() => ['source', 'album', 'scene'].includes(String(route.name)))

function openLink() {
  const link = parseShare(input.value)
  invalid.value = !link
  if (link) void router.push(link)
}
function favorite() {
  if (!libraryPath.value) return
  const title = sourceView.value?.source.name || albumView.value?.album.name || String(route.params.name ?? route.params.cid ?? '')
  const scene = route.name === 'scene' ? albumView.value?.scenes[currentSceneIndex.value] : undefined
  toggleFavorite({ path: libraryPath.value, title: scene ? title + ' · ' + (scene.bookmark || t.value.scene + ' ' + (currentSceneIndex.value + 1)) : title })
}
function albumLink(cid: string, source: string) {
  return { name: 'album', params: { cid }, query: { source } }
}
function sceneLink(sceneIdentity: string) {
  return { name: 'scene', params: { cid: route.params.cid, sceneIdentity }, query: { source: route.query.source } }
}
function markRead(sceneIdentity:string,event?:MouseEvent) {
  if (event && (event.button!==0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.defaultPrevented)) return
  const destination=router.resolve(sceneLink(sceneIdentity)).fullPath
  if (destination!==route.fullPath) pendingRead=destination
}
function stopReading() {
  readController?.abort()
  readController=undefined
  reading.value=false
  sceneContent.value=undefined
}
watch(accountRevision,()=>{stopReading(); readFailed.value=false})
onBeforeUnmount(stopReading)
async function readCurrentScene() {
  if (!readerEnabled || reading.value || assetsUnavailable.value || route.name!=='scene') return
  const view = albumView.value
  const scene=view?.scenes.find(item=>item.identity===route.params.sceneIdentity)
  if (!view || !scene) return
  const currentRoute = route.fullPath
  stopReading()
  const controller=readController=new AbortController()
  readFailed.value=false
  reading.value=true
  try {
    await initializeConfiguredAccount()
    if (controller.signal.aborted || accountState.value.status!=='signed-in') throw new Error('Account not signed in.')
    const userId = accountState.value.userId
    const revision = accountRevision.value
    const content=await loadSceneContent(scene,controller.signal)
    if (readController === controller && !controller.signal.aborted && route.fullPath === currentRoute &&
        albumView.value === view && accountRevision.value === revision &&
        accountState.value.status === 'signed-in' && accountState.value.userId === userId) {
      sceneContent.value=content
      // A successfully decoded scene establishes a position, not a new purchase on resume.
      const destination = router.resolve({
        name: 'scene', params: { cid: view.album.ipfsHash, sceneIdentity: scene.identity },
        query: { source: view.source.sourceName },
      }).fullPath
      if (content.actions.length && catalogAllowsStoredPath(destination, previewSourceNames())) {
        rememberLastRead(userId, { path: destination, title: view.album.name + (scene.bookmark ? ' · ' + scene.bookmark : '') })
      }
    }
  } catch (error) {
    if (!controller.signal.aborted) {
      readFailed.value=true
      if (error instanceof NativeAssetUnavailableError) assetsUnavailable.value=true
    }
  }
  finally { if (readController===controller) { reading.value=false; readController=undefined } }
}
function handleAssetsUnavailable() {
  stopReading()
  assetsUnavailable.value=true
}
function backToAlbum() {
  const view = albumView.value
  if (view) void router.push(albumLink(view.album.ipfsHash, view.source.sourceName))
}
function navigateScene(offset: -1 | 1, action: 'first' | 'last' = 'first') {
  const scene = albumView.value?.scenes[currentSceneIndex.value + offset]
  if (!scene) return
  pendingAction = { identity: scene.identity, action }
  markRead(scene.identity)
  void router.push(sceneLink(scene.identity))
}
const availableSources = computed(() => route.name === 'search' ? globalViews.value.filter(view => matchesSourceGroup(view.source.sourceName)) : sourceView.value ? [sourceView.value] : [])
const albumEntries = computed(() => availableSources.value.flatMap(view => view.albums.map(album => ({ source: view.source, album }))))
const filteredAlbums = computed(() => filterAlbums(albumEntries.value, albumQuery.value))
const filteredScenes = computed(() => filterScenes(albumView.value?.scenes ?? [], filter.value, sceneKind.value))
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
async function loadGlobalCatalog(sources: readonly string[], signal: AbortSignal) {
  globalViews.value = []
  failedSources.value = 0
  const views: (SourceView | undefined)[] = Array(sources.length)
  for (let offset = 0; offset < sources.length && !signal.aborted; offset += 4) {
    await Promise.all(sources.slice(offset, offset + 4).map(async (name, index) => {
      try {
        const view = await loadSource(name, signal)
        if (signal.aborted) return
        // Keep catalog order independent of response timing.
        views[offset + index] = view
        globalViews.value = views.filter((item): item is SourceView => item !== undefined)
      } catch {
        if (!signal.aborted) failedSources.value++
      }
    }))
  }
}
const currentSceneIndex = computed(() => albumView.value?.scenes.findIndex(scene =>
  scene.identity === route.params.sceneIdentity) ?? -1)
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
function homeCardResult(address: string, value: Partial<SourceCard>) {
  homeSources.value = homeSources.value.map(card => card.address === address ? { ...card, ...value } : card)
}
async function loadHomeSources(sources: readonly string[], signal: AbortSignal) {
  homeSources.value = sources.map(address => ({ address, loading: true }))
  for (let offset = 0; offset < sources.length && !signal.aborted; offset += 4) {
    await Promise.all(sources.slice(offset, offset + 4).map(async address => {
      try {
        const source = await loadSourceSummary(address, signal)
        if (!signal.aborted) homeCardResult(address, { source, loading: false })
      } catch {
        if (!signal.aborted) homeCardResult(address, { loading: false, failed: true })
      }
    }))
  }
}

let policyTimer: ReturnType<typeof setInterval> | undefined
const policyLifetime = new AbortController()
function refreshVisiblePolicy() {
  if (production && !document.hidden) void loadSourceNames(policyLifetime.signal, true).catch(() => {})
}
onMounted(() => {
  if (!production) return
  document.addEventListener('visibilitychange', refreshVisiblePolicy)
  policyTimer = setInterval(refreshVisiblePolicy, 60_000)
})
onBeforeUnmount(() => {
  policyLifetime.abort()
  if (policyTimer !== undefined) clearInterval(policyTimer)
  document.removeEventListener('visibilitychange', refreshVisiblePolicy)
})

watch([() => route.fullPath, reload, sourceCatalogRevision], async ([current], previous, onCleanup) => {
  if (previous?.[0] && previous[0] !== current && (previous[0] === '/search' || previous[0].startsWith('/source/view/'))) {
    lastAlbumQueries.set(previous[0], albumQuery.value)
    if (lastAlbumQueries.size > 24) lastAlbumQueries.delete(lastAlbumQueries.keys().next().value!)
  }
  if (previous?.[0] && previous[0] !== current && router.resolve(previous[0]).name === 'album' && albumView.value) {
    lastSceneFilters.set(albumFilterKey(albumView.value), { query: filter.value, kind: sceneKind.value })
    if (lastSceneFilters.size > 24) lastSceneFilters.delete(lastSceneFilters.keys().next().value!)
  }
  if (current !== previous?.[0]) {
    sourceGroup.value = 'all'
    albumQuery.value = lastAlbumQueries.get(current) ?? emptyAlbumQuery()
    filter.value = ''
    sceneKind.value = null
    descriptionExpanded.value = false
  }
  sourceView.value = undefined
  albumView.value = undefined
  failed.value = false
  const explicitRead=pendingRead===current
  pendingRead=undefined
  stopReading()
  readFailed.value=false
  initialAction.value = pendingAction && pendingAction.identity === route.params.sceneIdentity ? pendingAction.action : 'first'
  pendingAction = undefined
  loading.value = false
  const controller = new AbortController()
  onCleanup(() => controller.abort())
  if (production) {
    homeSources.value = []
    globalViews.value = []
  }
  loading.value = true
  try {
    const sources = await loadSourceNames(controller.signal, production)
    if (controller.signal.aborted) return
    if (route.name === 'home') { await loadHomeSources(sources, controller.signal); return }
    if (route.name === 'search') { await loadGlobalCatalog(sources, controller.signal); return }
    if (!contentRoute.value || !path.value) return
    if (route.name === 'source') {
      const result = await loadSource(String(route.params.name), controller.signal)
      if (controller.signal.aborted) return
      sourceView.value = result
      remember({ path: path.value, title: result.source.name || result.source.sourceName })
    } else {
      const hint = route.query.source
      if (hint !== undefined && typeof hint !== 'string') throw new Error('Invalid source link.')
      const result = await loadAlbum(String(route.params.cid), hint, controller.signal)
      if (controller.signal.aborted) return
      albumView.value = result
      if (route.name === 'album' && current !== previous?.[0]) {
        const remembered = lastSceneFilters.get(albumFilterKey(result))
        if (remembered) {
          filter.value = remembered.query
          sceneKind.value = remembered.kind
        }
      }
      remember({ path: libraryPath.value ?? path.value, title: result.album.name })
      // Only a fresh explicit navigation from a scene control can consume coins.
      // Direct URLs, reload and browser history show the manual read action.
      if (route.name==='scene' && explicitRead && readerEnabled) void readCurrentScene()

    }
  } catch {
    if (!controller.signal.aborted) failed.value = true
  } finally {
    if (!controller.signal.aborted) loading.value = false
  }
}, { immediate: true })
</script>

<template>
  <section v-if="route.name === 'home'" class="home-view">
    <div class="home-intro">
      <h1>{{ t.browse }}</h1>
      <details class="share-link">
        <summary>{{ t.linkLabel }}</summary>
        <form class="link-form" @submit.prevent="openLink">
          <label class="sr-only" for="share-input">{{ t.linkLabel }}</label>
          <div class="link-form-row">
            <input id="share-input" v-model="input" type="text" autocomplete="off" spellcheck="false"
              :placeholder="t.linkLabel" :aria-invalid="invalid" @input="invalid = false" />
            <button type="submit">{{ t.open }}</button>
          </div>
          <p v-if="invalid" role="alert" class="error">{{ t.invalid }}</p>
        </form>
      </details>
    </div>

    <p v-if="metadataOnly" class="mode-banner" role="status">{{ t.metadataOnly }}</p>
    <template v-if="continuation">
      <div class="section-heading"><h2>{{ t.continueReading }}</h2></div>
      <ul class="saved-list"><li><RouterLink :to="continuation.path">{{ continuation.title }} <span aria-hidden="true">›</span></RouterLink></li></ul>
    </template>
    <div class="section-heading">
      <h2>{{ t.sourceLibrary }} <span class="section-count">{{ filteredHomeSources.length }}</span></h2>
      <input v-model="homeFilter" type="search" :placeholder="t.searchSources" :aria-label="t.searchSources" class="list-filter" />
      <button v-if="failed || homeSources.some(card => card.failed)" class="secondary compact" @click="reload++">{{ t.retry }}</button>
    </div>
    <div v-if="production" class="category-tabs" role="group" :aria-label="t.sourceLibrary">
      <button v-for="(label, group) in sourceGroups" :key="group" type="button" class="chip"
        :aria-pressed="sourceGroup === group" @click="selectSourceGroup(group)">{{ label }}</button>
    </div>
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
              <template v-if="card.source.albumCount !== undefined">{{ card.source.albumCount }} {{ t.albums }}</template>
              <template v-if="card.source.albumCount !== undefined && card.source.sceneCount !== undefined"> · </template>
              <template v-if="card.source.sceneCount !== undefined">{{ card.source.sceneCount }} {{ t.scenes }}</template>
            </span>
            <span v-else-if="!card.source?.publisherName" class="source-address" :title="card.address">{{ card.address }}</span>
          </div>
        </RouterLink>
      </li>
    </ul>
    <div v-else class="empty-state" role="status"><p>{{ loading ? t.loading : failed ? t.sourceUnavailable : homeFilter || sourceGroup !== 'all' ? t.noResults : t.noItems }}</p></div>
  </section>

  <section v-else-if="route.name === 'search'" class="directory-view">
    <div class="section-heading heading-page"><h1>{{ t.searchAlbums }}</h1></div>
    <p v-if="metadataOnly" class="mode-banner" role="status">{{ t.metadataOnly }}</p>
    <div v-if="production" class="category-tabs" role="group" :aria-label="t.sourceLibrary">
      <button v-for="(label, group) in sourceGroups" :key="group" type="button" class="chip"
        :aria-pressed="sourceGroup === group" @click="selectSourceGroup(group)">{{ label }}</button>
    </div>
    <AlbumFilters v-model="albumQuery" :sources="availableSources.map(view => view.source)" :entries="albumEntries" all-sources />
    <div class="section-heading"><h2>{{ t.albums }} <span class="section-count">{{ filteredAlbums.length }}</span></h2>
      <button v-if="filteredAlbums.length" class="secondary compact" @click="randomAlbum">{{ t.randomAlbum }}</button>
    </div>
    <div v-if="loading" class="panel loading-panel" role="status"><span class="spinner" aria-hidden="true"></span>{{ t.loading }}</div>
    <div v-else-if="failed || failedSources" class="panel" role="status"><p>{{ failed ? t.sourceUnavailable : t.partialCatalog }}</p><button class="secondary compact" @click="reload++">{{ t.retry }}</button></div>
    <AlbumGrid v-if="filteredAlbums.length || (!loading && !failed && !failedSources)" :entries="filteredAlbums"
      :empty-text="albumEntries.length || sourceGroup !== 'all' ? t.noResults : t.noItems" show-source />
  </section>

  <section v-else-if="route.name === 'favorites' || route.name === 'history'" class="directory-view">
    <div class="section-heading heading-page">
      <h1>{{ route.name === 'favorites' ? t.favorites : t.history }}</h1>
      <button v-if="route.name === 'history' && (history.length || currentLastRead)" class="secondary compact" @click="clearLocalHistory">{{ t.clearHistory }}</button>
    </div>
    <template v-if="route.name === 'history' && continuation">
      <div class="section-heading"><h2>{{ t.continueReading }}</h2></div>
      <ul class="saved-list"><li><RouterLink :to="continuation.path">{{ continuation.title }} <span aria-hidden="true">›</span></RouterLink></li></ul>
    </template>
    <input v-model="filter" :placeholder="t.search" :aria-label="t.search" class="list-filter" />
    <div v-if="localItems.length === 0" class="empty-state" role="status"><p>{{ filter ? t.noResults : t.noItems }}</p></div>
    <ul v-else class="saved-list">
      <li v-for="item in localItems" :key="item.path"><RouterLink :to="item.path">{{ item.title }} <span aria-hidden="true">›</span></RouterLink></li>
    </ul>
  </section>

  <section v-else-if="contentRoute && path" class="directory-view" :class="{ 'source-view': route.name === 'source' }">
    <nav v-if="route.name !== 'scene' || !albumView" class="breadcrumbs" :aria-label="t.browse">
      <RouterLink to="/">{{ t.sourceLibrary }}</RouterLink>
      <span aria-hidden="true">›</span>
      <RouterLink v-if="albumView" :to="{ name: 'source', params: { name: albumView.source.sourceName } }">{{ albumView.source.name }}</RouterLink>
      <span v-if="albumView" aria-hidden="true">›</span>
      <RouterLink v-if="albumView && route.name === 'scene'" :to="albumLink(albumView.album.ipfsHash, albumView.source.sourceName)">{{ albumView.album.name }}</RouterLink>
      <span v-else>{{ sourceView?.source.name || albumView?.album.name || (route.name === 'source' ? t.sourceLibrary : t.albums) }}</span>
      <template v-if="route.name === 'scene' && currentSceneIndex >= 0"><span aria-hidden="true">›</span><span>{{ t.scene }} {{ currentSceneIndex + 1 }}</span></template>
    </nav>

    <p v-if="metadataOnly" class="mode-banner" role="status">{{ t.metadataOnly }}</p>
    <header v-if="route.name !== 'scene' || !albumView" class="publication-heading">
      <CardArtwork v-if="sourceView" :key="sourceView.source.signedPath" kind="source" :label="sourceView.source.name"
        :load="() => loadSourceIcon(sourceView!.source)" />
      <div class="publication-info">
        <div class="eyebrow">{{ route.name === 'source' ? t.sourceLibrary : t.albums }}</div>
        <h1>{{ sourceView?.source.name || albumView?.album.name || (route.name === 'source' ? t.sourceLibrary : t.albums) }}</h1>
        <p v-if="sourceView?.source.publisherName">{{ sourceView.source.publisherName }}</p>
        <template v-if="sourceView?.source.description">
          <p class="publication-description" :class="{ collapsed: !descriptionExpanded }">{{ sourceView.source.description.replaceAll('**', '').replaceAll(' --- ', '\n') }}</p>
          <button class="description-toggle" :aria-expanded="descriptionExpanded" @click="descriptionExpanded = !descriptionExpanded">{{ descriptionExpanded ? t.lessDescription : t.moreDescription }}</button>
        </template>
        <p v-if="albumView">{{ albumView.scenes.length }} {{ t.scenes }}</p>
      </div>
      <PublicationActions :can-favorite="!!(sourceView || albumView)" :saved="saved" :native="native"
        :share-target="shareTarget" :allowed-sources="previewSourceNames()" @favorite="favorite" />
    </header>

    <div v-if="loading" class="panel loading-panel" role="status"><span class="spinner" aria-hidden="true"></span>{{ t.loading }}</div>
    <div v-else-if="failed" class="panel" role="status">
      <p>{{ t.unavailable }}</p><button class="secondary" @click="reload++">{{ t.retry }}</button>
      <p><a :href="download">{{ t.download }}</a></p>
    </div>

    <template v-else-if="sourceView">
      <AlbumFilters v-model="albumQuery" :sources="[sourceView.source]" :entries="albumEntries" />
      <div class="section-heading"><h2>{{ t.albums }} <span class="section-count">{{ filteredAlbums.length }}</span></h2>
        <button v-if="filteredAlbums.length" class="secondary compact" @click="randomAlbum">{{ t.randomAlbum }}</button>
      </div>
      <AlbumGrid :entries="filteredAlbums" :empty-text="albumEntries.length ? t.noResults : t.noItems" />
    </template>

    <template v-else-if="albumView && route.name !== 'scene'">
      <div class="section-heading"><h2>{{ t.scenes }} <span class="section-count">{{ filteredScenes.length }}</span></h2>
        <input v-model="filter" type="search" :placeholder="t.search" :aria-label="t.search" class="list-filter" />
      </div>
      <div class="category-tabs scene-types" :aria-label="t.sceneKind">
        <button class="chip" type="button" :aria-pressed="sceneKind === null" @click="sceneKind = null">{{ t.all }}</button>
        <button v-for="(label,kind) in t.sceneKinds" :key="kind" type="button" class="chip" :aria-pressed="sceneKind === kind" @click="sceneKind = kind">{{ label }}</button>
      </div>
      <ul v-if="filteredScenes.length" class="gallery-grid scene-grid">
        <li v-for="{ scene,index } in filteredScenes" :key="scene.identity" class="gallery-card">
          <CardArtwork kind="scene" :label="scene.bookmark || t.scene" :load="signal => loadSceneThumbnail(scene, signal)">
              <span class="artwork-badge">{{ String(index + 1).padStart(2, '0') }}</span>
          </CardArtwork>
          <RouterLink :to="sceneLink(scene.identity)" class="gallery-link" @click.capture="markRead(scene.identity,$event)">
            <div class="card-meta"><strong :title="scene.bookmark || t.scene + ' ' + (index + 1)">{{ scene.bookmark || t.scene + ' ' + (index + 1) }}</strong>
              <span class="card-detail"><span>{{ t.sceneKinds[scene.kind] ?? t.scene }}</span><span>{{ scene.actionNum }} {{ t.actions }}</span></span>
            </div>
          </RouterLink>
        </li>
      </ul>
      <div v-else class="empty-state" role="status"><p>{{ filter || sceneKind !== null ? t.noResults : t.noItems }}</p></div>
    </template>

    <template v-else-if="albumView">
      <SceneReader v-if="sceneContent && currentSceneIndex >= 0 && accountState.status==='signed-in'"
        :actions="sceneContent.actions" :layout="sceneContent.layout" :scene-index="currentSceneIndex" :scene-count="albumView.scenes.length"
        :title="albumView.scenes[currentSceneIndex]?.bookmark || albumView.album.name" :initial-action="initialAction"
        @navigate-scene="navigateScene" @back="backToAlbum" @assets-unavailable="handleAssetsUnavailable">
        <template #options>
          <PublicationActions :can-favorite="true" :saved="saved" :native="native"
            :share-target="shareTarget" :allowed-sources="previewSourceNames()" @favorite="favorite" />
        </template>
      </SceneReader>
      <template v-else>
      <PublicationActions class="scene-actions" :can-favorite="currentSceneIndex >= 0" :saved="saved" :native="native"
        :share-target="shareTarget" :allowed-sources="previewSourceNames()" @favorite="favorite" />
      <h1 class="reader-page-title">{{ albumView.scenes[currentSceneIndex]?.bookmark || albumView.album.name }}</h1>
      <div class="reader-toolbar">
        <RouterLink :to="albumLink(albumView.album.ipfsHash, albumView.source.sourceName)" class="button secondary">{{ t.back }}</RouterLink>
        <span v-if="currentSceneIndex >= 0" class="reader-count">{{ currentSceneIndex + 1 }} / {{ albumView.scenes.length }}</span>
        <div class="reader-pagination">
          <RouterLink v-if="currentSceneIndex > 0" :to="sceneLink(albumView.scenes[currentSceneIndex - 1].identity)" class="button secondary" @click.capture="markRead(albumView.scenes[currentSceneIndex - 1].identity,$event)">‹ {{ t.previous }}</RouterLink>
          <RouterLink v-if="currentSceneIndex >= 0 && currentSceneIndex + 1 < albumView.scenes.length" :to="sceneLink(albumView.scenes[currentSceneIndex + 1].identity)" class="button secondary" @click.capture="markRead(albumView.scenes[currentSceneIndex + 1].identity,$event)">{{ t.next }} ›</RouterLink>
        </div>
      </div>
      <div class="panel" role="status">
        <template v-if="readerEnabled && currentSceneIndex >= 0">
          <p v-if="reading">{{ t.loadingContent }}</p>
          <template v-else>
            <p v-if="accountState.status !== 'signed-in'">{{ t.readerSignIn }}</p>
            <template v-else>
              <p v-if="readFailed || assetsUnavailable">{{ accountState.issue === 'unknown-outcome' ? t.purchaseUncertain : assetsUnavailable ? t.readerAssetsUnavailable : accountState.issue === 'not-enough-coin' ? t.notEnoughCoin : t.previewUnavailable }}</p>
              <p v-if="readFailed && !assetsUnavailable && accountState.issue === 'not-enough-coin'" class="balance-hint">{{ t.refreshBalanceHint }}</p>
              <button v-if="!assetsUnavailable" type="button" @click="readCurrentScene">{{ t.readWithCoins }}</button>
            </template>
          </template>
        </template>
        <p v-else>{{ t.previewUnavailable }}</p>
      </div>
      </template>
    </template>
  </section>
  <section v-else class="panel"><h1>{{ t.unknown }}</h1><p>{{ t.notFound }}</p><RouterLink to="/">{{ t.browse }}</RouterLink></section>
</template>
