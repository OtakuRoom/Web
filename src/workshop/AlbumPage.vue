<script setup lang="ts">
import { computed, nextTick, ref, shallowRef, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { accountRevision, accountState } from '../account/browser'
import { personalScope } from '../account/personalScope'
import { albumPath, nativeShare } from '../app/links'
import { activeTab, browseControlsReady, goBack, previousPath, viewRevision } from '../app/navigation'
import { canReadScenes, currentPolicy, pendingPolicy, previewSourceNames, type PublicScene } from '../app/runtime'
import UnavailablePage from '../app/UnavailablePage.vue'
import { currentPublication, peekVerifiedDirectory } from '../catalog/snapshots'
import { languageTag, locale, t, useLabels } from '../locales'
import { labels as readerLabels } from '../reader/labels'
import ReaderPage from '../reader/ReaderPage.vue'
import { beginBrowse, beginBrowseRecord, isOrdinaryScene, revokeBrowse } from '../reader/browseIntent'
import { albumEntry } from '../records/edition'
import FollowButton from '../records/FollowButton.vue'
import { useSceneHistory } from '../records/sceneHistory'
import { owner, resumeFor } from '../records/scope'
import { remember } from '../records/storage'
import Artwork from '../ui/Artwork.vue'
import Icon from '../ui/Icon.vue'
import ShareButton from '../ui/ShareButton.vue'
import Sheet from '../ui/Sheet.vue'
import { albumLocation, sameAlbum, useAlbum } from './albumDetails'
import { gallery } from './galleryLabels'
import { status } from './labels'
import { fileSize, publicationDate } from './metadataFormat'
import SceneGrid from './SceneGrid.vue'
import { findSimilarAlbums, stillListed, type SimilarAlbum } from './similarAlbums'
import { albumTagOptions, tagSearchTargets } from './tags'

const labels = useLabels({
  open: ['打开', '開啟', 'Open', '開く'],
  similar: ['相似作品', '相似作品', 'Similar albums', '類似のアルバム'],
  local: ['仅在已验证的目录中匹配标题', '僅在已驗證的目錄中比對標題', 'Titles from the verified gallery', '確認済みの一覧からタイトルを照合します'],
  limited: ['当前目录不足以完成匹配。', '目前的目錄不足以完成比對。', 'Couldn’t compare titles in the current gallery.', '現在の一覧では照合を完了できません。'],
  none: ['已加载的相册中没有相似作品。', '已載入的相簿中沒有相似作品。', 'No similar titles in the loaded albums.', '読み込んだアルバムに類似のタイトルはありません。'],
  byTitle: ['按标题搜索', '依標題搜尋', 'Search by title', 'タイトルで検索'],
  here: ['当前来源', '目前來源', 'This source', 'このソース'],
  everywhere: ['全部允许的来源', '全部允許的來源', 'All allowed sources', '許可されたすべてのソース'],
  detail: ['详情', '詳情', 'Detail', '詳細'],
  last: ['最近阅读', '最近閱讀', 'Last read', '前回の閲覧'],
  checking: ['正在核对账户与阅读记录', '正在核對帳號與閱讀記錄', 'Checking your account and reading progress', 'アカウントと読書履歴を確認しています'],
  choose: ['未能匹配原阅读进度，请重新选择场景。', '未能比對原閱讀進度，請重新選擇場景。', 'Saved progress doesn’t match. Choose a scene to continue.', '保存された読書履歴と一致しません。シーンを選び直してください。'],
  missing: ['在相册中找不到此场景。', '在相簿中找不到此場景。', 'This scene could not be found in the album.', 'このアルバムに該当するシーンがありません。'],
  back: ['返回相册', '返回相簿', 'Back to album', 'アルバムに戻る'],
  rating: ['评分', '評分', 'Rating', '評価'],
  version: ['版本', '版本', 'Version', 'バージョン'],
  published: ['发布时间', '發佈時間', 'Published', '公開日'],
  size: ['大小', '大小', 'Size', 'サイズ'],
})
const route = useRoute()
const router = useRouter()
const visits = useSceneHistory(() => route.fullPath)
const full = ref(false)
const sidebar = ref<boolean>()
function updateScreen() {
  if (!document.fullscreenElement) full.value = false
}
const expired = computed(() => visits.value?.index === -1)
watch(expired, removed => { if (removed) goBack('/history', 'expired') }, { immediate: true })
const { location, current, score, phase, offline, slow, open, withdraw } = useAlbum(() => expired.value ? '' : route.fullPath)
const hinted = computed(() => location.value?.scene ? current.value?.index.get(location.value.scene) : undefined)
const checkingResume = ref(false)
const resumeFallback = ref<string>()
watch(() => route.fullPath, path => {
  if (path !== resumeFallback.value) resumeFallback.value = undefined
})

// A copied scene URL is explicit. Only the Continue reading history entry
// needs a fresh match before mounting the reader or recording a scene visit.
function checkResume() {
  if (!checkingResume.value || !current.value || pendingPolicy.value) return
  const state = accountState.value
  if (canReadScenes() && (['idle', 'connecting'].includes(state.status) ||
      (state.status === 'signed-in' && owner.value !== state.userId))) return
  const { album } = current.value.view
  const saved = resumeFor(previewSourceNames(), album)
  if (saved?.path === route.fullPath && hinted.value !== undefined) checkingResume.value = false
  else {
    resumeFallback.value = albumPath(album.ipfsHash, album.sourceName)
    replacePublication(resumeFallback.value)
  }
}

// Read progress once on admission. Reading elsewhere in another tab must
// not dismiss an already open scene.
watch([location, current, owner, () => accountState.value.status], () => {
  checkingResume.value = !!location.value?.reading && window.history.state?.resumePath === route.fullPath
  checkResume()
}, { immediate: true })
watch(pendingPolicy, checkResume)

const view = computed(() => checkingResume.value || expired.value ? undefined : current.value?.view)
const album = computed(() => view.value?.album)
const entry = computed(() => album.value && albumEntry(album.value, undefined, view.value?.source.signedPath))
const missing = computed(() => !!location.value?.scene && hinted.value === undefined)
watch([phase, missing], ([status, absent]) => {
  if (status === 'failed' || status === 'blocked' || (status === 'ready' && absent)) {
    revokeBrowse()
    void nextTick(browseControlsReady)
  }
})
const reading = computed(() => route.name === 'scene')
const displayed = shallowRef<PublicScene>()
watch([reading, accountRevision], ([entered]) => { if (entered) displayed.value = undefined }, { flush: 'sync' })
const scene = computed(() => reading.value && hinted.value !== undefined ? view.value?.scenes[hinted.value] : undefined)
const last = computed(() => {
  if (!view.value) return
  const saved = resumeFor(previewSourceNames(), view.value.album)
  const link = saved && albumLocation(saved.path)
  if (link?.reading && link.scene && link.source && sameAlbum(link, view.value)) return current.value?.index.get(link.scene)
})
const selected = computed(() => location.value?.scene ? hinted.value : last.value)
const target = computed(() => !missing.value && view.value ? view.value.scenes[selected.value ?? 0] : undefined)
const native = computed(() => entry.value && !missing.value
  ? nativeShare(entry.value.path + (location.value?.scene ? '&scene=' + location.value.scene : '')) : undefined)
const sourcePath = computed(() => '/source/view/' + album.value?.sourceName)
const grid = shallowRef<InstanceType<typeof SceneGrid>>()
const shareButton = shallowRef<InstanceType<typeof ShareButton>>()
// Offer only the current filtered page so sharing stays manageable even in long albums.
const shareRows = computed(() => {
  const snapshot = view.value
  const rows = grid.value?.results
  if (!snapshot || pendingPolicy.value || !currentPublication(snapshot.source) ||
      !previewSourceNames().includes(snapshot.source.sourceName)) return
  if (rows?.every(row => snapshot.scenes[row.index] === row.scene)) return rows
})
watch(shareRows, () => shareButton.value?.close(), { flush: 'sync' })
const panel = ref<'detail' | 'similar' | 'scope'>()
const selectedTag = ref('')
const origin = ref('album-detail')
const scopePanel = ref<HTMLElement>()
function show(kind: NonNullable<typeof panel.value>, place: string, key = '') {
  const focused = document.activeElement
  const restore = panel.value === 'detail' && kind === 'scope' && focused?.closest('.album-detail')
  origin.value = place
  selectedTag.value = key
  panel.value = kind
  if (restore) void nextTick(() => {
    const active = document.activeElement
    if (panel.value === 'scope' && !focused?.isConnected &&
        (!active || active === document.body || active === scopePanel.value?.closest('dialog'))) {
      scopePanel.value?.querySelector<HTMLAnchorElement>('a')?.focus({ preventScroll: true })
    }
  })
}

const tags = computed(() => {
  const seed = view.value
  if (!seed || pendingPolicy.value || !currentPublication(seed.source)) return []
  const allowed = previewSourceNames()
  return Array.from(albumTagOptions([seed], locale.value)).flatMap(([key, name]) => {
    const targets = tagSearchTargets(key, seed.source.sourceName, allowed)
    return targets.length ? [{ key, name, targets }] : []
  })
})
const choice = computed(() => tags.value.find(tag => tag.key === selectedTag.value))
const title = computed(() => panel.value === 'similar' ? labels.value.similar :
  panel.value === 'scope' ? gallery.value.scope : labels.value.detail)

const matches = shallowRef<SimilarAlbum[]>()
const comparing = ref(false)
const directory = computed(peekVerifiedDirectory)
function eligible(item: SimilarAlbum) {
  const rows = directory.value
  const seed = view.value
  if (!seed || !rows || panel.value !== 'similar' || pendingPolicy.value || reading.value) return false
  const allowed = previewSourceNames()
  return currentPublication(seed.source) && currentPublication(item.source) &&
    allowed.includes(seed.source.sourceName) && allowed.includes(item.source.sourceName) && stillListed(item, rows)
}
function checkLink(event: Event, item: SimilarAlbum) {
  if (!matches.value?.includes(item) || !eligible(item)) event.preventDefault()
}

// Album and Reader share an instance for the same CID. A route or scope
// change must retire the sheet even when Vue keeps that instance alive.
watch([view, router.currentRoute, activeTab, viewRevision, accountRevision, pendingPolicy], () => {
  panel.value = undefined
  shareButton.value?.close()
}, { flush: 'sync' })
// A background refresh can decode the same policy again. Keep the share
// selection while shareRows still verifies the exact page and publisher.
watch(() => currentPolicy.value, () => { panel.value = undefined }, { flush: 'sync' })
watch(directory, () => { if (panel.value === 'similar') panel.value = undefined }, { flush: 'sync' })
watch(panel, async (kind, _, cleanup) => {
  matches.value = undefined
  comparing.value = false
  const rows = directory.value
  const seed = view.value
  if (kind !== 'similar' || !seed || !rows) return
  const task = new AbortController()
  cleanup(() => task.abort())
  comparing.value = true
  try {
    const result = await findSimilarAlbums(seed, rows, task.signal)
    if (!task.signal.aborted && rows === directory.value && result?.every(eligible)) matches.value = result
  } catch {
    // An interrupted or failed comparison cannot establish an empty result.
  } finally {
    if (!task.signal.aborted) comparing.value = false
  }
}, { flush: 'sync' })
const date = computed(() => publicationDate(album.value?.publishedTimestamp))
const size = computed(() => fileSize(album.value?.sizeBytes))
const ratingCount = computed(() => {
  const count = score.value?.ratingNum
  return count && count >= 100_000 ? count.toLocaleString(languageTag.value, { notation: 'compact' }) : count
})

// Navigation history describes a verified destination only. The reader records
// last-read separately after a genuine, visible frame for the current account.
let recorded: string | undefined
watch([view, location, pendingPolicy, personalScope], () => {
  if (!personalScope.value || visits.value || !view.value || !location.value || missing.value || pendingPolicy.value) return
  const item = albumEntry(view.value.album, scene.value, view.value.source.signedPath)
  if (item.path !== recorded) remember(item)
  recorded = item.path
}, { immediate: true })

function retry() {
  // Adding a source can already have restarted this read via the catalog revision.
  if (phase.value === 'blocked' || phase.value === 'failed') void open()
}

function replacePublication(to: string, sceneHistory: string | null = null) {
  // Vue Router merges state on replace, including when turning to another scene.
  const { path, query } = router.resolve(to)
  return router.replace({ path, query, state: { resumePath: null, sceneHistory } })
}

function visit(index: number, event?: Event) {
  const next = visits.value?.entries[index]
  if (!next || expired.value || pendingPolicy.value || next.path === route.fullPath) return
  const cancel = beginBrowseRecord(router, next.path, event)
  const result = replacePublication(next.path, window.history.state.sceneHistory)
  if (cancel) void result.then(failure => { if (failure) cancel() }, cancel)
}

function read(item: PublicScene, replace = false, event?: Event) {
  const snapshot = current.value
  if (!snapshot || pendingPolicy.value) return
  const { album, scenes } = snapshot.view
  const n = snapshot.index.get(item.identity)
  if (n === undefined || scenes[n] !== item) return
  const to = albumPath(album.ipfsHash, album.sourceName, item.identity)
  const cancel = beginBrowse(router, snapshot.view, item, event)
  const result = replace ? replacePublication(to) : router.push(to)
  if (cancel) void result.then(failure => { if (failure) cancel() }, cancel)
}

function backToAlbum() {
  if (visits.value) return goBack('/history')
  const previous = previousPath()
  const back = typeof previous === 'string' && albumLocation(previous)
  if (view.value && back && !back.reading && sameAlbum(back, view.value)) goBack()
  else if (entry.value) replacePublication(entry.value.path + (scene.value ? '&scene=' + scene.value.identity : ''))
  else goBack()
}
</script>

<template>
  <p v-if="expired" role="status" class="empty-state">{{ t.history }}</p>
  <section v-else-if="visits" class="history-reader" @fullscreenchange="updateScreen">
    <ReaderPage v-if="view && scene" v-model:full="full" v-model:sidebar="sidebar" :view="view" :scene="scene"
                :visits="visits" @visit="visit" @back="backToAlbum" />
    <div v-else class="visit-status narrow empty-state">
      <p v-if="phase === 'loading' || pendingPolicy" class="row" role="status" data-loading="true">
        <span class="spinner" />{{ pendingPolicy ? status.current : slow ? status.slow : t.loading }}
      </p>
      <template v-else>
        <Icon name="alert" :size="36" />
        <p role="alert">{{ view ? labels.missing : offline ? t.offline : status.invalid }}</p>
        <button v-if="phase === 'failed'" class="button tonal" :disabled="offline" @click="retry">{{ t.retry }}</button>
      </template>
      <div class="row">
        <button class="icon-button" :aria-label="readerLabels.previous" data-intent="previous-scene"
                :disabled="!visits.index || pendingPolicy" :data-browse-entry="!!visits.entries[visits.index - 1] || undefined" @click="visit(visits.index - 1, $event)"><Icon name="previous" /></button>
        <span>{{ visits.index + 1 }} / {{ visits.entries.length }}</span>
        <button class="icon-button" :aria-label="readerLabels.next" data-intent="next-scene"
                :disabled="visits.index + 1 >= visits.entries.length || pendingPolicy" :data-browse-entry="!!visits.entries[visits.index + 1] || undefined" @click="visit(visits.index + 1, $event)"><Icon name="next" /></button>
      </div>
      <button class="button" @click="backToAlbum"><Icon name="back" />{{ t.history }}</button>
    </div>
  </section>
  <ReaderPage v-else-if="view && scene" :view="view" :scene="scene" @change="(item, event) => read(item, true, event)"
              @displayed="displayed = $event" @back="backToAlbum" />
  <section v-else-if="view && reading" class="narrow empty-state">
    <Icon name="alert" :size="36" />
    <p role="alert">{{ labels.missing }}</p>
    <button class="button tonal" @click="backToAlbum"><Icon name="back" />{{ labels.back }}</button>
  </section>

  <article v-else-if="view && album && entry && !pendingPolicy" :key="viewRevision" class="album-view page">
    <aside class="album-info">
      <div class="cover"><Artwork :album="album" fit="contain" /></div>
      <div class="description">
        <h2 :title="album.name" dir="auto">{{ album.name || album.ipfsHash }}</h2>
        <div class="breadcrumbs">
          <RouterLink :to="sourcePath" data-place="album-source" :title="view.source.sourceName">
            <span class="ellipsis" dir="auto">{{ view.source.name || view.source.sourceName }}</span>
            <Icon name="right" :size="16" />
          </RouterLink>
        </div>
        <div class="facts">
          <span><Icon name="image" :size="15" />{{ t.scene }} {{ view.scenes.length }}</span>
          <span v-if="score?.rating !== undefined && score.rating > 0" class="rating" :title="labels.rating">
            <Icon name="starFill" :size="15" />{{ score.rating.toLocaleString(languageTag, { maximumFractionDigits: 1 }) }}
            <template v-if="score.ratingNum">({{ ratingCount }})</template>
          </span>
          <span v-else-if="view.loadRating" class="rating" aria-hidden="true" />
          <span v-if="size">{{ size }}</span>
        </div>
      </div>
      <div class="album-actions">
        <button v-if="target && canReadScenes()" class="button primary" type="button" data-place="album-open" data-intent="album-open" :data-browse-entry="isOrdinaryScene(target) || undefined"
                @click="read(target, false, $event)">
          <Icon name="book" :size="19" />
          <span>{{ !location?.scene && last !== undefined ? t.resume : labels.open }}</span>
          <span v-if="selected !== undefined">{{ selected + 1 }}</span>
        </button>
        <FollowButton :entry="entry" :signed-path="view.source.signedPath" compact
                      @invalid="withdraw(view.source.sourceName, $event)" />
        <ShareButton v-if="shareRows" ref="shareButton" :scenes="shareRows" compact
                     :target="{ kind: 'album', sourceName: album.sourceName, albumCid: album.ipfsHash }" />
        <button class="icon-button" type="button" :aria-label="labels.detail" :title="labels.detail"
                data-place="album-detail" aria-haspopup="dialog" @click="show('detail', 'album-detail')"><Icon name="info" :size="21" /></button>
      </div>
      <div class="album-options">
        <div v-if="tags.length" class="album-tags" data-shelf="album-tags" :aria-label="gallery.tag">
          <template v-for="{ key, name, targets } in tags.slice(0, 8)" :key="key">
            <button v-if="targets.length > 1" class="choose" :data-place="'tag-' + key" :title="name" aria-haspopup="dialog"
                    @click="show('scope', 'tag-' + key, key)"><span class="ellipsis">{{ name }}</span></button>
            <RouterLink v-else :to="targets[0]" :data-place="'tag-' + key" :title="name"><span class="ellipsis">{{ name }}</span></RouterLink>
          </template>
          <button v-if="tags.length > 8" class="icon-button" :aria-label="t.more" data-place="album-more" @click="show('detail', 'album-more')">
            <Icon name="more" :size="20" />
          </button>
        </div>
        <div class="album-links">
          <button class="similar" data-place="album-similar" aria-haspopup="dialog" @click="show('similar', 'album-similar')">{{ labels.similar }}</button>
          <a v-if="native" class="open-client" :aria-label="status.openApp" :title="status.openApp"
             :href="native" rel="noreferrer noopener" target="_blank">
            <Icon name="external" :size="19" /><span>{{ status.openApp }}</span>
          </a>
          <RouterLink to="/history" data-place="album-history" :aria-label="t.history" :title="t.history">
            <Icon name="history" :size="19" /><span>{{ t.history }}</span>
          </RouterLink>
        </div>
      </div>
    </aside>
    <div class="scene-list">
      <p v-if="offline" class="notice" role="status">{{ status.offline }}</p>
      <p v-if="resumeFallback === route.fullPath" class="notice" role="status">{{ labels.choose }}</p>
      <p v-if="missing" class="notice danger" role="alert">{{ labels.missing }}</p>
      <SceneGrid ref="grid" :key="entry.path + ':' + (location?.scene ?? '')" :view="view" :selected="selected" :last="last" :displayed="displayed" />
    </div>

    <Sheet v-if="panel" :title="title" :data-place="origin" @close="panel = undefined">
      <div v-if="panel === 'similar'" class="stack">
        <p role="status" class="muted">{{ comparing ? t.loading : !matches ? labels.limited : matches.length ? labels.local : labels.none }}</p>
        <template v-for="item of matches" :key="item.album.ipfsHash">
          <RouterLink v-if="eligible(item)" class="list-row result" :to="albumPath(item.album.ipfsHash, item.source.sourceName)"
                      @click.capture="checkLink($event, item)">
            <span dir="auto">{{ item.album.name }}</span>
            <small class="ellipsis muted" dir="auto">
              {{ item.source.name && item.source.name.length <= 160 ? item.source.name : item.source.sourceName }}
            </small>
          </RouterLink>
        </template>
        <RouterLink v-if="!comparing && album.name.length <= 160 && album.name.trim()" class="button tonal"
                    :to="{ path: '/search', query: { q: album.name } }">{{ labels.byTitle }}</RouterLink>
        <RouterLink v-else-if="!comparing" class="button tonal" to="/search">{{ gallery.search }}</RouterLink>
      </div>
      <div v-else-if="panel === 'scope'" ref="scopePanel" class="stack">
        <template v-if="choice">
          <h3 dir="auto">{{ choice.name }}</h3>
          <RouterLink v-for="(to, i) in choice.targets" :key="to.path" class="button tonal" :to="to">
            {{ i ? labels.everywhere : labels.here }}
          </RouterLink>
        </template>
        <p v-else role="status">{{ status.outside }}</p>
      </div>
      <div v-else class="stack album-detail">
        <h3 dir="auto">{{ album.name || album.ipfsHash }}</h3>
        <dl>
          <dt>{{ t.source }}</dt>
          <dd><RouterLink :to="sourcePath" dir="auto">{{ view.source.name || view.source.sourceName }}</RouterLink></dd>
          <template v-if="view.source.publisherName?.trim()">
            <dt>{{ gallery.sourcePublisher }}</dt><dd dir="auto">{{ view.source.publisherName }}</dd>
          </template>
          <dt>{{ t.scene }}</dt><dd>{{ view.scenes.length }}</dd>
          <template v-if="last !== undefined"><dt>{{ labels.last }}</dt><dd>{{ last + 1 }} / {{ view.scenes.length }}</dd></template>
          <template v-if="date"><dt>{{ labels.published }}</dt><dd>{{ date }}</dd></template>
          <template v-if="size"><dt>{{ labels.size }}</dt><dd>{{ size }}</dd></template>
          <template v-if="album.version"><dt>{{ labels.version }}</dt><dd>{{ album.version }}</dd></template>
          <dt>IPNS</dt><dd translate="no">{{ album.sourceName }}</dd>
          <dt>CID</dt><dd translate="no">{{ album.ipfsHash }}</dd>
        </dl>
        <div v-if="tags.length" class="album-tags" :aria-label="gallery.tag">
          <template v-for="{ key, name, targets } in tags" :key="key">
            <button v-if="targets.length > 1" class="choose" @click="show('scope', origin, key)"><span dir="auto">{{ name }}</span></button>
            <RouterLink v-else :to="targets[0]"><span dir="auto">{{ name }}</span></RouterLink>
          </template>
        </div>
      </div>
    </Sheet>
  </article>

  <template v-else>
    <section v-if="phase === 'loading' || (phase === 'ready' && (pendingPolicy || checkingResume))"
             class="album-view page loading-panel" data-loading="true">
      <div class="album-info" aria-hidden="true">
        <div class="skeleton cover" />
        <div class="skeleton description" />
      </div>
      <div>
        <p role="status">{{ pendingPolicy ? status.current : checkingResume && current ? labels.checking : slow ? status.slow : t.loading }}</p>
        <div class="placeholders" aria-hidden="true"><i v-for="n of 8" :key="n" class="skeleton" /></div>
      </div>
    </section>
    <UnavailablePage v-else :key="route.fullPath" :retryable="phase === 'failed'" :offline="offline" @retry="retry" />
  </template>
</template>

<style scoped>
.history-reader:fullscreen { background: var(--bg); overflow: auto }
.visit-status { min-height: 100dvh; font-variant-numeric: tabular-nums }
.album-view { display: grid; grid-template-columns: minmax(0, 1fr); gap: 10px; align-items: start }
.album-info {
  display: grid; grid-template-columns: clamp(76px, 26vw, 130px) minmax(0, 1fr);
  gap: 4px 12px; align-items: center; min-width: 0;
}
.cover { width: 100%; aspect-ratio: 4/5; border-radius: 8px; grid-row: span 2 }
.description, .scene-list, .breadcrumbs { min-width: 0 }
.description h2 {
  font-size: 1.2rem; line-height: 1.3; display: -webkit-box;
  -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow: hidden;
}
.breadcrumbs a, .facts span, .album-links a { display: inline-flex; align-items: center; gap: 4px }
.breadcrumbs a { max-width: 100%; color: var(--primary); min-height: 44px; font-size: 14px; font-weight: 550 }
.breadcrumbs a:hover, .album-links a:hover { text-decoration: underline }
.facts, .album-actions, .album-links, .album-tags { display: flex; align-items: center; flex-wrap: wrap; min-width: 0 }
.facts { font-size: 12px; color: var(--muted); gap: 4px 6px }
.facts .rating { flex: 0 0 12ch; min-height: 1lh; justify-content: center }
.facts svg { color: var(--primary) }
.album-actions { gap: 2px; color: var(--primary) }
.album-actions .primary { flex: 1; padding-inline: 8px; gap: 4px }
.album-options { grid-column: 1 / -1; display: flex; align-items: center; gap: 4px; min-width: 0 }
.album-options .album-tags { flex: 1 }
.album-options .album-links { flex: none; margin-left: auto; gap: 0 }
.album-links a { min-width: 44px; min-height: 44px; padding-inline: 4px; justify-content: center }
.album-links a span { display: none }
.album-tags { gap: 0 6px }
.similar { min-height: 44px; color: var(--primary); padding-inline: 5px }
.result { display: grid; min-height: 44px; overflow-wrap: anywhere; text-align: start }
.album-tags :is(a, .choose) { display: inline-flex; min-width: 44px; min-height: 44px; max-width: 100%; align-items: center }
.album-tags span {
  min-width: 44px; text-align: center; border-radius: 8px; background: var(--soft);
  color: var(--muted); font-size: 13px; padding: 5px 10px;
}
.album-tags :is(a, .choose):hover span { background: var(--tonal); color: var(--on-tonal) }
.album-info .album-tags { flex-wrap: nowrap; overflow-x: auto; scrollbar-width: thin; padding: 0 3px }
.album-info .album-tags :is(a, .choose) { flex: none; max-width: 85%; min-width: 0 }
.album-links { color: var(--muted); font-size: 13px; justify-content: space-between }
.album-links:only-child { width: 100% }
.album-detail dl { display: grid; grid-template-columns: minmax(5em, max-content) minmax(0, 1fr); gap: 10px 16px; font-size: 14px }
.album-detail dt { color: var(--muted) }
.album-detail a { color: var(--primary) }
.notice { padding: 8px 0; font-size: 14px }
.loading-panel p { display: flex; align-items: center; min-height: 64px; color: var(--muted) }
.loading-panel .description { height: 92px }
.placeholders {
  display: grid; gap: 10px; grid-template-columns: repeat(auto-fill, minmax(min(170px, (100% - 10px) / 2), 1fr));
}
.placeholders i { aspect-ratio: 4/3 }
@media (min-width: 381px) {
  .album-links:only-child a span { display: inline }
}
@media (max-width: 519px) {
  .album-info .cover { grid-row: auto }
  .album-actions { grid-column: 1 / -1 }
}
@media (max-width: 399px) {
  .album-info { column-gap: 8px }
  .album-actions .primary svg { display: none }
  .album-actions .primary { padding-inline: 5px; font-size: 14px; flex-wrap: wrap }
}
@media (min-width: 940px), (min-width: 520px) and (max-height: 560px) and (orientation: landscape) {
  .album-view { grid-template-columns: 300px minmax(0, 1fr); gap: 24px; padding-top: 16px }
  .album-info {
    display: flex; flex-direction: column; align-items: stretch; gap: 12px; background: var(--surface);
    border: 1px solid var(--line); padding: 16px; border-radius: 12px; position: sticky;
    top: calc(var(--header) + 16px); max-height: calc(100dvh - var(--header) - 32px); overflow: auto;
  }
  .album-info > * { flex: none }
  .cover { width: 200px; align-self: center }
  .description { text-align: center }
  .description h2 { font-size: 1.35rem; -webkit-line-clamp: 3 }
  .facts { justify-content: center }
  .album-options { display: grid; gap: 10px }
  .album-options .album-links { margin-left: 0; gap: 8px }
  .album-links a span { display: inline }
  .album-info .album-tags { flex-wrap: wrap; overflow: visible }
  .album-links { border-top: 1px solid var(--line); padding-top: 6px }
}
@media (max-height: 560px) and (orientation: landscape) {
  .album-info { grid-template-columns: 76px minmax(0, 1fr); gap: 4px; padding-block: 6px }
  .album-actions { grid-column: 1 / -1 }
  .album-info .cover { width: 76px; grid-row: auto }
  .album-view { padding-top: 6px; gap: 10px }
}
@media (min-width: 520px) and (max-width: 779px) and (max-height: 560px) and (orientation: landscape) {
  .album-view { grid-template-columns: 228px minmax(0, 1fr) }
  .album-info { padding-inline: 8px }
  .album-actions .primary svg { display: none }
  .album-actions .primary { flex-wrap: wrap }
}
</style>
