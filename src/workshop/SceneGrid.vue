<script setup lang="ts">
import { returnOrigin, saveView, browseControlsReady, viewRevision, viewState } from '../app/navigation'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { personalScope, personalViewMarker, personalViewMatches } from '../account/personalScope'
import { privateVisitKey } from '../records/scope'
import { beginBrowse, isOrdinaryScene } from '../reader/browseIntent'
import { sceneGridDensity, sceneGridUnsaved } from '../app/preferences'
import { albumPath, historyAlbumKey } from '../app/links'
import { canReadScenes, type AlbumView, type PublicScene } from '../app/runtime'
import { t, useLabels } from '../locales'
import Artwork from '../ui/Artwork.vue'
import Icon from '../ui/Icon.vue'
import { albumLocation } from './albumDetails'
import { gallery } from './galleryLabels'
import { types } from './labels'
import { filterScenes, sceneTitle } from './query'
import SceneBookmarks from './SceneBookmarks.vue'

const props = defineProps<{ view: AlbumView; selected?: number; last?: number; displayed?: PublicScene }>()
const labels = useLabels({
  search: ['搜索书签或场景编号', '搜尋書籤或場景編號', 'Bookmark or scene number', 'しおり・シーン番号を検索'],
  image: ['图片', '圖片', 'Image', '画像'],
  text: ['文本', '文字', 'Text', 'テキスト'],
  other: ['其他', '其他', 'Other', 'その他'],
  type: ['场景类型', '場景類型', 'Scene type', 'シーンの種類'],
  page: ['场景分页', '場景分頁', 'Scene pages', 'シーンのページ'],
  random: ['随机定位场景', '隨機定位場景', 'Locate a random scene', 'ランダムなシーンカードを表示'],
  density: ['场景布局', '場景佈局', 'Scene layout', 'シーン表示'],
  densityUnsaved: ['无法保存场景布局，刷新后可能失效。', '無法儲存場景佈局，重新整理後可能失效。', 'Scene layout could not be saved and may reset on reload.', 'シーン表示を保存できません。再読み込みすると設定が戻る場合があります。'],
  compact: ['紧凑布局', '緊湊佈局', 'Compact grid', 'コンパクト'],
  standard: ['默认布局', '預設佈局', 'Default grid', '標準'],
  spacious: ['宽松布局', '寬鬆佈局', 'Spacious grid', 'ゆったり'],
  recent: ['最近阅读', '最近閱讀', 'Last read', '前回の閲覧'],
  noMatch: ['没有匹配的场景', '沒有符合的場景', 'No matching scenes', '該当するシーンはありません'],
  empty: ['空相册', '空相簿', 'Empty album', '空のアルバム'],
  cost: ['打开场景可能消耗金币，文件与视频需要另行确认。', '開啟場景可能消耗金幣，檔案與影片需要另行確認。', 'Opening a scene may cost coins. Files and video require separate approval.', 'シーンを開くとコインを消費する場合があります。ファイルと動画は別途確認が必要です。'],
})

const pageSize = 96
const album = computed(() => props.view.album)
const path = (scene?: PublicScene) => albumPath(album.value.ipfsHash, album.value.sourceName, scene?.identity)
const grid = ref<HTMLUListElement>()
const tools = ref<HTMLElement>()
const history = window.history
const initialScope = personalScope.value
function readPrevious() {
  const saved = viewState().sceneList
  return personalViewMatches(saved?.viewOwner) && saved?.album === path() && saved.route === history.state?.current ? saved : undefined
}
let previous = readPrevious()
const router = useRouter()
const browser = router.options.history
// A cold Back has no in-memory tab parent. Retain only the saved card's
// same-scope presentation hint for this exact publication, not a route to
// activate or permission to resume reading.
function returning() {
  const entry = history.state
  const forward = entry?.forward
  const coldReader = previous && entry?.viewRevision === viewRevision.value &&
    entry.current === path() && Number.isSafeInteger(entry.position) && entry.position >= 0 &&
    browser.location === entry.current && browser.state.current === entry.current &&
    browser.state.position === entry.position && browser.state.forward === forward &&
    typeof forward === 'string' && forward.startsWith('/') && !forward.startsWith('//') &&
    albumLocation(forward)?.reading && historyAlbumKey(forward) === path() ? forward : undefined
  const origin = returnOrigin() ?? coldReader
  return { restoring: typeof origin === 'string', fromReader: typeof origin === 'string' && albumLocation(origin)?.reading }
}
let { restoring, fromReader } = returning()
const choices = computed(() => {
  const kinds = new Set(props.view.scenes.map(scene => scene.kind))
  return Array.from(kinds).sort((a, b) => a - b)
})
const names = computed(() => [labels.value.image, gallery.value.attachment, gallery.value.video, labels.value.text])
const icons = ['image', 'folder', 'video', 'text'] as const
const query = ref<string>(typeof previous?.query === 'string' ? previous.query : '')
const kind = ref<number | null>(choices.value.includes(previous?.kind) ? previous.kind : null)
const matches = computed(() => filterScenes(props.view.scenes, query.value, kind.value))
const pages = computed(() => Math.ceil(matches.value.length / pageSize))
// Only a visible frame can advance the return location. Preserve the old
// filter and card if the next scene only reached consent or was filtered out.
function presentationPage() {
  const initialPage = !restoring && props.selected !== undefined ? Math.floor(props.selected / pageSize) : 0
  const advanced = fromReader && previous?.anchor && props.displayed && previous.anchor !== props.displayed.identity
    ? matches.value.findIndex(item => item.scene === props.displayed) : -1
  return { destination: advanced >= 0 ? props.displayed : undefined,
    page: advanced >= 0 ? Math.floor(advanced / pageSize)
      : Number.isSafeInteger(previous?.page) ? Math.max(0, previous.page) : initialPage }
}
const initial = presentationPage()
let destination = initial.destination
const page = ref<number>(initial.page)
const start = computed(() => Math.min(page.value, Math.max(0, pages.value - 1)) * pageSize)
const results = computed(() => matches.value.slice(start.value, start.value + pageSize)
  .map(({ scene, index }) => ({ scene, index, title: sceneTitle(scene, index) })))
defineExpose({ results })
const several = computed(() => choices.value.length > 1)
const life = new AbortController()
let interacted = false
let pendingVisit = personalScope.value ? undefined : privateVisitKey()
let hydrating = false
function dismissPending() { if (!personalScope.value) pendingVisit = undefined }
function restore() {
  previous = readPrevious()
  const context = returning()
  restoring = context.restoring
  fromReader = context.fromReader
  hydrating = true
  query.value = typeof previous?.query === 'string' ? previous.query : ''
  kind.value = choices.value.includes(previous?.kind) ? previous.kind : null
  const restored = presentationPage()
  destination = restored.destination
  page.value = restored.page
  hydrating = false
}

function aspect(scene: PublicScene) {
  const size = scene.thumbnailSize
  if (!size || !size.width || !size.height) return 4 / 3
  // Keep mixed orientations in a compact row and fit each image without cropping.
  return Math.max(1 / .975, Math.min(1 / .577, size.width / size.height))
}

function save(anchor?: string) {
  const viewOwner = personalViewMarker()
  if (!viewOwner) return
  const sceneList = { viewOwner, album: path(), route: history.state?.current, query: query.value, kind: kind.value, page: page.value, anchor }
  saveView({ sceneList })
}

function choose(scene: PublicScene, event: MouseEvent) {
  if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey || event.button !== 0) return
  // Restore focus to the non-activating card, so a repeated Enter cannot reopen it.
  const link = event.currentTarget as HTMLElement
  link.closest('li')?.focus({ preventScroll: true })
  save(scene.identity)
  const cancel = beginBrowse(router, props.view, scene, event)
  if (cancel) {
    event.preventDefault()
    void router.push(path(scene)).then(failure => { if (failure) cancel() }, cancel)
  }
}

function clear() {
  query.value = ''
  kind.value = null
  tools.value?.querySelector('input')?.focus()
}

async function changePage(next: number) {
  if (next < 0 || next >= pages.value) return
  dismissPending()
  page.value = next
  await nextTick()
  const first = grid.value?.querySelector('li')
  first?.focus({ preventScroll: true })
  first?.scrollIntoView({ block: 'start' })
}

function sceneCard(identity: string) {
  return grid.value?.querySelector<HTMLElement>('[data-place="scene-' + CSS.escape(identity) + '"]')
}

function center(card?: HTMLElement | null) {
  if (!card || document.querySelector('dialog[open]')) return
  card.focus({ preventScroll: true })
  card.scrollIntoView({ block: 'center' })
}

async function jump(identity: string) {
  dismissPending()
  let index = matches.value.findIndex(item => item.scene.identity === identity)
  if (index < 0) {
    index = props.view.scenes.findIndex(scene => scene.identity === identity)
    if (index < 0) return
    query.value = ''
    kind.value = null
  }
  interacted = true
  page.value = Math.floor(index / pageSize)
  await nextTick()
  center(sceneCard(identity))
}

function random() {
  const candidates = matches.value
  if (candidates.length < 2) return
  void jump(candidates[Math.floor(Math.random() * candidates.length)].scene.identity)
}

async function locate(index?: number) {
  if (interacted) return
  if (!restoring && !query.value && kind.value === null && index !== undefined) page.value = Math.floor(index / pageSize)
  await nextTick()
  if (interacted || !grid.value) return
  if (!restoring) {
    const card = grid.value.querySelector<HTMLElement>('li:has([aria-current])')
    // A late selection must not reclaim focus from another control.
    const active = document.activeElement
    if (active && active !== card && !active.matches('body, #main')) return
    return center(card)
  }
  if (destination || !fromReader || typeof previous?.anchor !== 'string') return
  const card = sceneCard(previous.anchor)
  // Keep the control or exact card offset restored by navigation. Reloading
  // the reader drops that memory, leaving only the directory's saved anchor.
  const active = document.activeElement
  if (!card || (active && active !== card && !active.matches('body, #main'))) return
  if (active === card) {
    const box = card.getBoundingClientRect()
    if (box.bottom > 0 && box.top < innerHeight) return
  }
  center(card)
}

// Reset before a bookmark chooses its page, without rendering an interim first page.
watch(personalScope, (next, previousScope) => {
  if (!next) {
    pendingVisit = privateVisitKey()
    restore()
    return
  }
  if (previousScope || pendingVisit === privateVisitKey()) {
    restore()
    if (destination) save(destination.identity)
    void locate(props.selected)
  }
  pendingVisit = undefined
}, { flush: 'sync' })
watch([query, kind], () => {
  if (!hydrating) dismissPending()
  page.value = 0
}, { flush: 'sync' })
watch([query, kind, page], () => { if (!hydrating) save() }, { flush: 'sync' })
watch(() => props.selected, locate)
onMounted(() => {
  browseControlsReady()
  // A restored reader can land on a different page before the watchers
  // start. Park the displayed card, never a pending purchase.
  if (personalScope.value === initialScope && (destination || (!previous && page.value))) save(destination?.identity)
  for (const event of ['pointerdown', 'touchstart', 'wheel', 'keydown']) {
    window.addEventListener(event, () => { interacted = true; dismissPending() }, { passive: true, signal: life.signal })
  }
  void locate(props.selected)
})
onBeforeUnmount(() => life.abort())
</script>

<template>
  <section class="directory" :aria-label="t.scene">
    <div v-if="view.scenes.length > 1" ref="tools" class="scene-tools" :class="{ mixed: several }">
      <label class="find">
        <Icon name="search" :size="20" />
        <input v-model="query" class="list-filter" type="search" autocomplete="off" maxlength="160"
               :aria-label="labels.search" :placeholder="labels.search" data-place="scene-search">
      </label>
      <SceneBookmarks :scenes="view.scenes" :matches="matches" :last="last" @jump="jump" />
      <button v-if="matches.length > 1" type="button" class="icon-button" :aria-label="labels.random" :title="labels.random" @click="random">
        <Icon name="random" :size="21" />
      </button>
      <label class="scene-density" :title="labels.density">
        <Icon name="grid" :size="21" />
        <select v-model="sceneGridDensity" :aria-label="labels.density">
          <option value="compact">{{ labels.compact }}</option>
          <option value="default">{{ labels.standard }}</option>
          <option value="spacious">{{ labels.spacious }}</option>
        </select>
      </label>
      <div v-if="several" class="scene-types" role="group" :aria-label="labels.type">
        <button class="chip" type="button" :aria-pressed="kind === null" @click="kind = null">{{ types.all }}</button>
        <button v-for="id of choices" :key="id" type="button" class="chip" :aria-pressed="kind === id"
                :aria-label="names[id] ?? labels.other" :title="names[id] ?? labels.other" @click="kind = id">
          <Icon :name="icons[id] ?? 'help'" :size="19" /><span>{{ names[id] ?? labels.other }}</span>
        </button>
      </div>
    </div>
    <p v-if="view.scenes.length > 1 && sceneGridUnsaved" class="danger" role="status">{{ labels.densityUnsaved }}</p>
    <p v-if="!view.scenes.length" class="empty-state" role="status">{{ labels.empty }}</p>
    <div v-else-if="!results.length" class="empty-state">
      <p role="status">{{ labels.noMatch }}</p>
      <button type="button" class="button tonal" @click="clear">{{ gallery.clear }}</button>
    </div>
    <template v-else>
      <div class="scene-summary">
        <span v-if="query || kind !== null" role="status">{{ matches.length }} / {{ view.scenes.length }}</span>
        <p v-if="canReadScenes()" id="reading-cost">{{ labels.cost }}</p>
      </div>
      <nav v-if="pages > 1" class="spread pagination" :aria-label="labels.page">
        <button type="button" class="icon-button" :disabled="!page" :aria-label="gallery.previous" @click="changePage(page - 1)">
          <Icon name="left" />
        </button>
        <select :value="page" :aria-label="labels.page" @change="changePage(Number(($event.target as HTMLSelectElement).value))">
          <option v-for="n in pages" :key="n" :value="n - 1">
            {{ (n - 1) * pageSize + 1 }}–{{ Math.min(n * pageSize, matches.length) }} / {{ matches.length }}
          </option>
        </select>
        <button type="button" class="icon-button" :disabled="page + 1 >= pages" :aria-label="gallery.next" @click="changePage(page + 1)">
          <Icon name="right" />
        </button>
      </nav>
      <ul ref="grid" class="scene-grid gallery-grid" :data-density="sceneGridDensity">
        <li v-for="{ scene, index, title } of results" :key="scene.identity" class="gallery-card"
            tabindex="-1" :data-return-focus="scene === destination || undefined" :data-place="'scene-' + scene.identity" :aria-posinset="index + 1"
            :aria-setsize="view.scenes.length" :style="{ aspectRatio: aspect(scene) }">
          <Artwork fill :scene="scene" fit="contain" />
          <div class="artwork-badge" aria-hidden="true">
            <span>{{ index + 1 }}</span>
            <span v-if="index === last" class="last"><Icon name="history" :size="14" />{{ labels.recent }}</span>
            <span v-if="scene.actionNum > 1 || scene.kind" class="kind">
              <Icon :name="icons[scene.kind] ?? 'help'" :size="14" />
              <template v-if="scene.actionNum > 1">{{ scene.actionNum }}P</template>
            </span>
          </div>
          <RouterLink :to="path(scene)" class="gallery-link" :data-intent="'open-scene-' + scene.identity" :data-browse-entry="isOrdinaryScene(scene) || undefined"
                      :title="scene.bookmark || t.scene + ' ' + (index + 1)"
                      :aria-label="[t.scene + ' ' + (index + 1), title, index === last && labels.recent].filter(Boolean).join(' · ')"
                      :aria-current="index === selected ? 'location' : undefined"
                      @click.capture="choose(scene, $event)">
            <strong v-if="title" dir="auto">{{ title }}</strong>
          </RouterLink>
        </li>
      </ul>
      <div v-if="pages > 1" class="spread pagination">
        <button type="button" class="button" :disabled="!page" @click="changePage(page - 1)">
          <Icon name="left" :size="19" />{{ gallery.previous }}
        </button>
        <button type="button" class="button" :disabled="page + 1 >= pages" @click="changePage(page + 1)">
          {{ gallery.next }}<Icon name="right" :size="19" />
        </button>
      </div>
    </template>
  </section>
</template>

<style scoped>
.directory { min-width: 0; container-type: inline-size }
.scene-tools { display: flex; align-items: center; gap: 6px; flex-wrap: wrap }
.find {
  display: flex; align-items: center; gap: 8px; flex: 1 1 185px; min-width: 0;
  padding-inline: 14px; border-radius: 22px; background: var(--soft); color: var(--muted);
}
.find:focus-within { outline: 2px solid var(--primary) }
.find input { height: 44px; flex: 1; padding: 0; color: var(--ink); outline: none }
.scene-density svg { display: none }
.scene-density select {
  min-width: 44px; min-height: 44px; max-width: 100%;
  padding-inline: 10px; border-radius: 22px; color: var(--ink); background: var(--soft);
}
.scene-types { display: flex; gap: 2px; flex-wrap: wrap }
.chip {
  padding: 6px 12px; min-width: 44px; min-height: 44px; border-radius: 22px;
  color: var(--muted); font-size: 14px;
}
.chip:hover { background-color: var(--pressed) }
.chip[aria-pressed=true] { background: var(--tonal); color: var(--on-tonal); font-weight: 650 }
.chip[aria-pressed=true] svg { stroke-width: 2.5 }
.scene-summary {
  color: var(--muted); font-size: 12px; line-height: 1.4;
  display: flex; gap: 8px; align-items: baseline; margin-block: 6px 10px;
}
.scene-summary > span { flex: none; font-weight: 600 }
.scene-summary:empty { display: none }
.pagination { margin-block: 6px; color: var(--primary); font-variant-numeric: tabular-nums }
.pagination select { min-height: 44px; text-align: center; border-radius: 8px; color: var(--ink); background: var(--surface) }
.scene-grid {
  list-style: none; padding: 0; margin: 0; display: grid; gap: 10px; align-items: center;
  grid-template-columns: repeat(auto-fill, minmax(min(170px, (100% - 10px) / 2), 1fr));
  /* Recalculate the tallest card on resize. WebKit can retain an auto row's previous height. */
  grid-auto-rows: max-content;
}
.scene-grid[data-density=spacious] {
  grid-template-columns: repeat(auto-fill, minmax(min(240px, 100%), 1fr));
}
@container (width < 138px) {
  .scene-grid { grid-template-columns: 1fr }
}
.gallery-card {
  width: 100%; min-height: 64px; min-width: 0; border-radius: 8px; position: relative;
  background: var(--soft); align-self: center; isolation: isolate;
}
.artwork-badge {
  position: absolute; inset: 5px 5px auto; z-index: 2; pointer-events: none;
  display: flex; gap: 4px; align-items: start; color: #fff;
}
.artwork-badge span {
  font-size: 12px; line-height: 18px; font-weight: 550; background: #14111ec7;
  padding: 1px 5px; display: flex; align-items: center; gap: 4px; border-radius: 5px;
}
.artwork-badge .kind { margin-left: auto }
.artwork-badge .last { background: #25529c; text-align: center; font-size: 11px }
.gallery-link {
  display: flex; align-items: flex-end; position: absolute; inset: 0;
  border-radius: inherit; color: #fff; text-align: center; overflow: hidden;
}
.gallery-link::after { content: ''; position: absolute; inset: 0; border-radius: inherit }
.gallery-link:hover::after { background: #16111e21 }
.gallery-card:has([aria-current]) { box-shadow: 0 0 0 3px var(--primary) }
.gallery-card:focus { outline: 3px solid var(--ink); outline-offset: 2px }
.gallery-link:focus-visible::after { outline: 3px solid #fff; outline-offset: -4px; box-shadow: inset 0 0 0 6px #2d195e }
.gallery-link strong {
  padding: 3px 6px; width: 100%; display: -webkit-box; -webkit-line-clamp: 2;
  -webkit-box-orient: vertical; overflow: hidden; font-size: 14px; line-height: 1.35;
  background: #151022c9; font-weight: 550;
}
/* Keep the default geometry until three 112px cards and two gaps fit. */
@container (min-width: 356px) {
  .scene-grid[data-density=compact] { grid-template-columns: repeat(auto-fill, minmax(112px, 1fr)) }
  .scene-grid[data-density=compact] .gallery-card { min-height: 112px }
}
.scene-grid[data-density=compact] .artwork-badge { flex-wrap: wrap; gap: 2px }
.scene-grid[data-density=compact] .gallery-link strong { -webkit-line-clamp: 1 }
.gallery-card:has(.thumbnail-retry) .card-artwork { pointer-events: none; z-index: 1 }
.gallery-card:has(.thumbnail-retry) .gallery-link strong { -webkit-line-clamp: 1 }
@container (height < 146px) {
  .card-artwork:has(.thumbnail-retry) :deep(> :is(svg, span)) { position: absolute; clip-path: inset(50%) }
  .gallery-card :deep(.thumbnail-retry) { transform: translateY(-8px) }
}
.gallery-card :deep(.thumbnail-retry) { pointer-events: auto }
.gallery-card:has(.thumbnail-retry) .gallery-link strong { position: relative; z-index: 2; pointer-events: none }
@container (width < 356px) {
  /* A 64px card leaves 18px below the retry button. */
  .scene-grid[data-density=compact] .gallery-card:has(.thumbnail-retry) .gallery-link strong {
    padding-block: 0; line-height: 18px;
  }
}
@container (max-width: 730px) {
  .chip { padding-inline: 7px }
  .chip span { display: none }
}
@container (max-width: 430px) {
  /* Keep the cost notice and first card in view without adding a toolbar row. */
  .find { flex-basis: 78px; padding-inline: 6px 4px; gap: 4px }
  .find input { text-overflow: ellipsis }
  .scene-density {
    position: relative; display: grid; place-items: center; flex: none; overflow: hidden;
    width: 44px; height: 44px; border-radius: 50%; background: var(--soft);
  }
  .scene-density svg { display: block }
  .scene-density select { position: absolute; inset: 0; width: 44px; opacity: 0 }
  .scene-density:focus-within { outline: 3px solid var(--primary) }
  .scene-types { width: 100%; justify-content: space-between; gap: 0 }
  .chip { flex: 1; padding-inline: 3px }
}
@container (width < 220px) {
  .find { flex-basis: 64px }
  .find svg { display: none }
  .scene-types:has(:nth-child(5)) .chip { flex-basis: 30% }
}
</style>
