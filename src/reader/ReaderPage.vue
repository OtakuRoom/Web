<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, useId, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { accountRevision, accountState } from '../account/browser'
import GiftPanel from '../account/GiftPanel.vue'
import { accountLink } from '../account/links'
import { albumPath, nativeShare, type PublicShareTarget } from '../app/links'
import { browseControlsReady, closeNavigationLayer, registerReaderBackLayer, switchTab, viewRevision } from '../app/navigation'
import { appearance } from '../app/preferences'
import { pendingPolicy, sourceCatalogRevision, type AlbumView, type PublicScene } from '../app/runtime'
import { locale, localeOptions, t } from '../locales'
import { albumEntry } from '../records/edition'
import FollowButton from '../records/FollowButton.vue'
import { labels as records } from '../records/labels'
import type { SceneHistory } from '../records/sceneHistory'
import { readingDirections, type ViewportHint } from '../records/viewport'
import Icon from '../ui/Icon.vue'
import ShareButton from '../ui/ShareButton.vue'
import Sheet from '../ui/Sheet.vue'
import { fileSize } from '../workshop/metadataFormat'
import AccessPanel from './AccessPanel.vue'
import { isOrdinaryScene } from './browseIntent'
import { accessNotice, labels } from './labels'
import { positionKey, recall, resumeViewport, type StartingPosition } from './position'
import PageSlider from './PageSlider.vue'
import ReaderList from './ReaderList.vue'
import ReaderStage from './ReaderStage.vue'
import ZoomControls from './ZoomControls.vue'
import { useReaderSession, videoAction } from './session'
import { moveAction, onReadingPause, presentation, readingPaused, rightToLeft, visualMedia, type ReaderAction, type ReadingDirection } from './state'
import './reader.css'

const props = defineProps<{ view: AlbumView; scene: PublicScene; visits?: SceneHistory }>()
const emit = defineEmits<{ back: []; change: [scene: PublicScene, event?: Event]; visit: [index: number, event?: Event]; displayed: [scene: PublicScene] }>()
const route = useRoute()
const router = useRouter()
const root = ref<HTMLElement>()
const listButton = ref<HTMLButtonElement>()
const listCounter = ref<HTMLButtonElement>()
const listAside = ref<HTMLElement>()
const stage = ref<InstanceType<typeof ReaderStage>>()
const index = ref(0)
const zoom = ref(1)
const direction = ref<ReadingDirection>('auto')
const albumIndex = computed(() => props.view.scenes.indexOf(props.scene))
const indexOfScene = computed(() => props.visits?.index ?? albumIndex.value)
const sceneCount = computed(() => props.visits?.entries.length ?? props.view.scenes.length)
const remaining = computed(() => Math.max(0, sceneCount.value - indexOfScene.value - 1))
const slideScenes = computed(() => props.visits ? 0 : remaining.value)
const albumLink = computed(() => albumPath(props.view.album.ipfsHash, props.view.album.sourceName) + '&scene=' + props.scene.identity)
const backLabel = computed(() => props.visits ? t.value.history : labels.value.backToAlbum)
const position = computed(() => positionKey(props.view, props.scene, accountRevision.value, sourceCatalogRevision.value))
const account = computed(() => accountState.value.status === 'signed-in' ? accountState.value : undefined)
const favorite = computed(() => albumEntry(props.view.album, props.scene, props.view.source.signedPath))
const track = computed(() => !props.visits)
const initial = shallowRef<StartingPosition>()
const share = computed<PublicShareTarget>(() => ({
  kind: 'scene', albumCid: props.view.album.ipfsHash, sourceName: props.view.source.sourceName,
  sceneIdentity: props.scene.identity,
}))
const overlay = ref<'options' | 'list' | 'slides' | 'gift'>()
const online = ref(navigator.onLine)
const hidden = ref(document.hidden)
const full = defineModel<boolean>('full', { default: false })
const hideTools = ref(false)
// On small screens, show the directory on demand and leave the clock to
// the device. Keep the toolbar compact by offering reading direction where
// supported without separate settings for page arrows or toolbar gestures.
const wide = matchMedia('(min-width: 1024px) and (min-height: 540px)')
const desktop = ref(wide.matches)
const details = defineModel<boolean>('sidebar', { default: true })
// Use one interval from the first slide onward to keep setup brief.
// Only this run can use the reader's approval, and it never covers attachments.
const duration = ref(4)
const paid = ref(false)
const slideReady = ref(false)
interface SlideRun {
  view: AlbumView
  paid: boolean
  width: number
  height: number
  next?: PublicScene
}
const run = shallowRef<SlideRun>()
let timer: ReturnType<typeof setTimeout> | undefined
let toolbarTimer: ReturnType<typeof setTimeout> | undefined
const reader = useReaderSession(props, allowedSlide, () => stage.value?.snapshot())
const { phase, content, notice, repairing, allowed, receiptFailed, savingReceipt } = reader
const pages = computed(() => content.value?.actions ?? [])
const item = computed(() => pages.value[index.value])
const mode = computed(() => presentation(content.value?.layout ?? 'stack', direction.value))
const rtl = computed(() => rightToLeft(content.value?.layout ?? 'stack', direction.value))
const video = computed(() => item.value && videoAction(item.value))
const previewPage = ref<number>()
const pictures = computed(() => {
  const scene = content.value
  return scene && ['stack', 'tileLeft', 'tileRight', 'tileTop'].includes(scene.layout) &&
    scene.actions.every(page => !videoAction(page) && (!page.media || visualMedia(page.media.type) !== 'text'))
})
const navigation = computed(() => {
  if (!pictures.value || !allowed.value || hidden.value || pendingPolicy.value) return
  if (mode.value === 'single' && pages.value.length > 1) {
    return { kind: 'page' as const, value: index.value + 1, total: pages.value.length }
  }
  const value = stage.value?.percent
  if (mode.value === 'cascade' && value !== undefined) return { kind: 'percent' as const, value, total: 100 }
})
const compactNavigation = computed(() => desktop.value ? undefined : navigation.value)
const counterLabel = computed(() => {
  const nav = compactNavigation.value
  if (!nav) return labels.value.sceneList
  const status = nav.kind === 'percent'
    ? labels.value.readingProgress + ' ' + nav.value + '%'
    : labels.value.pageOf.replace('{n}', String(nav.value)).replace('{total}', String(nav.total))
  return status + ' · ' + labels.value.sceneList
})
const noteId = useId()
const recoveryNote = computed(() => {
  const failure = stage.value?.failure
  if (!failure || !reader.awaitingDisplay.value) return
  const action = video.value ? 'reloadVideo' : 'reload'
  return accessNotice(reader.awaitingDisplay.value, failure.retryable ? action : undefined)
})
const files = computed(() => content.value?.layout === 'attachment')
const slideLayout = computed(() => !!content.value && ['stack', 'tileLeft', 'tileRight'].includes(content.value.layout) &&
  mode.value !== 'cascade')
const canSlide = computed(() => !receiptFailed.value && slideLayout.value && !video.value &&
  (index.value + 1 < pages.value.length || slideScenes.value > 0))
const canTurn = computed(() => content.value?.layout === 'tileLeft' || content.value?.layout === 'tileRight')
const showList = computed(() => desktop.value && details.value && !full.value)
const blocked = computed(() => hidden.value || !allowed.value || !!overlay.value)
// Opening a location in another app cannot transfer this tab's login or
// reading authorization. The device decides how to open the link.
const appUrl = computed(() => allowed.value
  ? nativeShare(albumPath(props.view.album.ipfsHash, props.view.source.sourceName, props.scene.identity)) : undefined)
const sceneName = computed(() => props.scene.bookmark || t.value.scene + ' ' + (albumIndex.value + 1))
const sceneCounter = computed(() => (indexOfScene.value + 1) + ' / ' + sceneCount.value)
// Opening details must not fetch a protected file to fill in missing publication data.
const sceneFacts = computed(() => {
  const { actionNum, materialNum, sizeBytes, attachmentSizeBytes } = props.scene
  const text = labels.value
  return ([
    [text.actions, actionNum],
    [text.materials, materialNum],
    [text.sceneSize, fileSize(sizeBytes)],
    [text.attachmentSize, fileSize(attachmentSizeBytes)],
  ] as const).filter(([, value]) => value)
})
const detailTitle = computed(() => props.visits ? records.value.scenes : labels.value.detail)
const overlayTitle = computed(() => overlay.value === 'slides' ? labels.value.slides : overlay.value === 'list'
  ? detailTitle.value : overlay.value === 'gift' ? t.value.gifts : t.value.more)

function focus() { root.value?.focus({ preventScroll: true }) }

function stopSlides() {
  clearTimeout(timer)
  run.value = undefined
}

function cancelAdvance() {
  stopSlides()
  reader.cancelConsent()
}
// Stop on intent. Waiting for scroll can let the paid timer expire under
// a held finger. Layout and restore scrolls have no input and may continue.
function interruptSlides() {
  if (run.value) cancelAdvance()
}
function pause() {
  // Opening the account or balance link also ends consent for this slideshow.
  // Keep an undecided attachment offer visible on return from settings.
  // Revoking consent blocks unsent purchases but cannot undo a request already sent.
  if (phase.value === 'attachment' && allowed.value && !document.hidden) stopSlides()
  else cancelAdvance()
  stage.value?.pause()
}

function openSettings(event: MouseEvent) {
  if (!switchTab(event, 'settings')) return
  pause()
  overlay.value = undefined
}

function allowedSlide(scene: PublicScene) {
  const consent = run.value
  return !props.visits && !!consent?.paid && consent.view === props.view && consent.next === scene && !readingPaused() &&
    consent.width === innerWidth && consent.height === innerHeight && innerHeight >= 180 && innerWidth >= 240
}

function schedule() {
  const plan = run.value
  if (!plan) return
  clearTimeout(timer)
  if (!canSlide.value || blocked.value || readingPaused() || !stage.value?.visible()) return stopSlides()
  timer = setTimeout(() => {
    if (plan !== run.value || blocked.value || readingPaused() || !stage.value?.visible() ||
        innerWidth !== plan.width || innerHeight !== plan.height) return stopSlides()
    const next = moveAction(index.value, pages.value.length, 1, indexOfScene.value, sceneCount.value)
    if (!next) return stopSlides()
    if ('action' in next) {
      index.value = next.action
      if (pages.value[next.action].problem || videoAction(pages.value[next.action])) stopSlides()
    } else {
      // Leaving the scene discards its only receipt retry. End this run even
      // if a delayed save later succeeds, so no further debit is automatic.
      if (props.visits || savingReceipt.value || receiptFailed.value) return stopSlides()
      reader.snapshotBeforeSceneChange()
      plan.next = props.view.scenes[indexOfScene.value + 1]
      emit('change', plan.next)
    }
  }, duration.value * 1000)
}

async function startSlides() {
  const consent = paid.value
  overlay.value = undefined
  await nextTick()
  if (!canSlide.value || !stage.value?.visible() || readingPaused() || !allowed.value) return
  run.value = { view: props.view, paid: consent, width: innerWidth, height: innerHeight }
  focus()
  schedule()
}

function toggleSlides() {
  if (run.value) return stopSlides()
  paid.value = false
  overlay.value = 'slides'
}

function presented(page: ReaderAction, element: Element, hint?: ViewportHint) {
  if (reader.visible(page, element, hint)) emit('displayed', props.scene)
  slideReady.value = true
  if (run.value) {
    run.value.next = undefined
    schedule()
  }
}

function possibleOrdinary(n: number) {
  return props.visits ? !!props.visits.entries[n] : isOrdinaryScene(props.view.scenes[n])
}
function changeScene(n: number, event?: Event) {
  if (n < 0 || n >= sceneCount.value || !allowed.value) return
  if (n !== indexOfScene.value) reader.snapshotBeforeSceneChange()
  pause()
  overlay.value = undefined
  if (n === indexOfScene.value) return
  if (props.visits) emit('visit', n, event)
  else emit('change', props.view.scenes[n], event)
}
function choose(n: number) {
  if (!pages.value[n]) return
  stopSlides()
  overlay.value = undefined
  if (n === index.value && mode.value === 'cascade') stage.value?.scrollToPage()
  index.value = n
}
function preview(value?: number) {
  if (value !== undefined) cancelAdvance()
  previewPage.value = value
  wake()
}
async function jump(value: number) {
  const current = stage.value
  const target = navigation.value
  if (!current || !target || !Number.isInteger(value) || value < 0 || value > target.total) return
  cancelAdvance()
  if (target.kind === 'page') return choose(value - 1)
  overlay.value = undefined
  await nextTick()
  if (stage.value === current && !blocked.value) current.seekPercent(value)
}
// Keep native text selection. Read access alone does not authorize a whole-document copy.
async function jumpText(edge: 'Home' | 'End') {
  const current = stage.value
  overlay.value = undefined
  await nextTick()
  if (current && stage.value === current && !blocked.value && current.seekText(edge)) focus()
}
function gesture(step: 1 | -1, event?: Event) {
  const next = moveAction(index.value, pages.value.length, step, indexOfScene.value, sceneCount.value)
  if (!next) return
  if ('action' in next) choose(next.action)
  else changeScene(indexOfScene.value + next.scene, event)
}
async function repair(page: ReaderAction) {
  stopSlides()
  await reader.repair(page)
  if (!overlay.value && !document.querySelector('dialog[open]')) focus()
}
function scale(value: number) {
  stopSlides()
  void stage.value?.zoomTo(value)
}
function toggleList() {
  pause()
  if (desktop.value && !full.value) {
    details.value = !details.value
    if (!details.value) void nextTick(() => listButton.value?.focus({ preventScroll: true }))
  } else overlay.value = 'list'
}

function wake() {
  clearTimeout(toolbarTimer)
  hideTools.value = false
  if (!full.value || !content.value || overlay.value) return
  toolbarTimer = setTimeout(() => {
    const target = document.activeElement
    if (!full.value || previewPage.value !== undefined || document.querySelector('dialog[open]') ||
        (target !== root.value && target?.matches(':focus-visible'))) return
    hideTools.value = true
  }, 2500)
}
function revealTools(event: PointerEvent | TouchEvent) {
  if (hideTools.value && (event.target as Element).closest('.reader-video,.reader-rich,.reader-text,.reader-message')) wake()
}
function tap() {
  if (!full.value) return
  if (hideTools.value) wake()
  else hideTools.value = true
}
let nativeExit: { host: HTMLElement; request: Promise<void> } | undefined
function fullscreenHost() { return root.value?.closest<HTMLElement>('.history-reader') ?? root.value }

async function fullscreen(value: boolean) {
  full.value = value
  focus()
  wake()
  try {
    const host = fullscreenHost()
    if (value) {
      nativeExit = undefined
      await host?.requestFullscreen?.({ navigationUI: 'hide' })
    } else if (host && document.fullscreenElement === host) {
      const exit = { host, request: document.exitFullscreen() }
      nativeExit = exit
      try { await exit.request }
      finally { if (nativeExit === exit) nativeExit = undefined }
    }
  } catch { /* Keep the in-page full view where the platform lacks fullscreen. */ }
}

// This pending exit belongs to the mounted reader in its current visit and scope.
watch([router.currentRoute, viewRevision, accountRevision, sourceCatalogRevision, pendingPolicy], () => {
  nativeExit = undefined
}, { flush: 'sync' })

function back() {
  if (!closeNavigationLayer()) emit('back')
}

// Keep reader shortcuts fixed so browser and system key combinations
// with Ctrl, Alt or Meta stay available.
function keydown(event: KeyboardEvent) {
  if (event.defaultPrevented || event.metaKey || event.altKey || event.ctrlKey ||
      overlay.value || document.querySelector('dialog[open]')) return
  if (event.key === 'Escape') {
    if (run.value) stopSlides()
    else back()
    return
  }
  wake()
  const target = event.target as Element
  if (target.closest('a,button,select,input,textarea,video,[contenteditable]')) return
  // A movement key can arrive while the next scene is still waiting to
  // send its purchase. No frame is mounted yet, but the run is still live.
  if (run.value && ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'PageUp', 'PageDown',
    'Home', 'End', ' ', '+', '=', '-', '0'].includes(event.key)) cancelAdvance()
  if (!content.value || event.repeat) return
  switch (event.key) {
    case 'PageDown':
    case 'PageUp':
      stage.value?.pageKey(event.key === 'PageDown' ? 1 : -1, event)
      break
    case 'ArrowRight':
    case 'ArrowLeft':
      stage.value?.turn((event.key === 'ArrowRight') !== rtl.value ? 1 : -1, event)
      break
    case 'Home':
    case 'End':
      if (stage.value?.canSeekText()) {
        if (event.shiftKey || event.isComposing || document.getSelection()?.isCollapsed === false) return
        stage.value.seekText(event.key)
      } else choose(event.key === 'Home' ? 0 : pages.value.length - 1)
      break
    case '+':
    case '=': scale(zoom.value + .25); break
    case '-': scale(zoom.value - .25); break
    case '0': scale(1); break
    case 'f':
    case 'F': void fullscreen(!full.value); break
    default: return
  }
  event.preventDefault()
}

watch(item, page => {
  slideReady.value = false
  // A new scene can already contain an error before its first action mounts.
  // There will be no presentation event to advance or stop the slideshow.
  if (page && (page.problem || videoAction(page))) stopSlides()
}, { flush: 'post' })
watch(receiptFailed, failed => { if (failed) { stopSlides(); wake() } })
watch(overlay, value => { if (value) pause(); wake() })
watch([accountRevision, sourceCatalogRevision, pendingPolicy], ([owner, catalog], [priorOwner, priorCatalog]) => {
  pause()
  overlay.value = undefined
  // The route can stay mounted when a different account takes over. Carry
  // reading direction across chapters only inside the same account and catalog.
  if (owner !== priorOwner || catalog !== priorCatalog) {
    initial.value = undefined
    direction.value = 'auto'
  }
}, { flush: 'sync' })
watch(() => props.scene, next => {
  if (next !== run.value?.next) stopSlides()
  overlay.value = undefined
  wake()
})
watch(phase, status => {
  if (status !== 'loading') void nextTick(() => { if (phase.value === status) browseControlsReady() })
  if (status !== 'ready' && status !== 'loading') stopSlides()
  if (status !== 'ready') hideTools.value = false
})
watch(content, async (data, previous) => {
  if (!data || previous) return
  // End the slideshow before choosing a file. Its first frame would
  // otherwise replace the saved position in a video or attachment.
  if (run.value && !slideLayout.value) stopSlides()
  // Content already has its own grant. A position can select a decoded
  // action, never a scene, a purchase or a file to load.
  const last = track.value
    ? resumeViewport(position.value, reader.savedViewport())
    : recall(position.value, props.visits?.positions)
  const target = last && !run.value ? data.actions.findIndex(page => {
    if (page.id !== last.action) return false
    // Keep an unavailable file selected until the reader chooses another.
    return !!page.problem || !('x' in last) || videoAction(page) === !!last.video
  }) : -1
  initial.value = target >= 0 ? last : undefined
  index.value = Math.max(0, target)
  zoom.value = initial.value?.zoom ?? 1
  if (initial.value) direction.value = initial.value.direction
  await nextTick()
  if (!document.querySelector('dialog[open]')) focus()
  wake()
})
const lifetime = new AbortController()
let releaseBackLayer: (() => void) | undefined
onMounted(() => {
  const { signal } = lifetime
  releaseBackLayer = registerReaderBackLayer(() => {
    if (full.value) {
      void fullscreen(false)
      return true
    }
    const host = fullscreenHost()
    return host && nativeExit?.host === host && !pendingPolicy.value ? host : false
  })
  onReadingPause(pause, signal)
  window.addEventListener('blur', cancelAdvance, { signal })
  window.addEventListener('resize', interruptSlides, { signal })
  document.addEventListener('visibilitychange', () => { hidden.value = document.hidden }, { signal })
  document.addEventListener('fullscreenchange', () => {
    if (nativeExit && document.fullscreenElement !== nativeExit.host) nativeExit = undefined
    if (!document.fullscreenElement) { full.value = false; hideTools.value = false }
  }, { signal })
  window.addEventListener('online', () => { online.value = true }, { signal })
  window.addEventListener('offline', () => { online.value = false; cancelAdvance() }, { signal })
  wide.addEventListener('change', () => {
    const focused = document.activeElement
    const restoreListFocus = !wide.matches && listAside.value?.contains(focused)
    desktop.value = wide.matches
    if (restoreListFocus) void nextTick(() => {
      const active = document.activeElement
      if (!desktop.value && !hideTools.value && !focused?.isConnected && (!active || active === document.body))
        listCounter.value?.focus({ preventScroll: true })
    })
  }, { signal })
  focus()
})
onBeforeUnmount(() => {
  nativeExit = undefined
  releaseBackLayer?.()
  lifetime.abort()
  pause()
  clearTimeout(toolbarTimer)
})
</script>

<template>
  <section ref="root" class="scene-reader" :class="{ full, 'tools-hidden': hideTools, 'overlay-tools': full && content && !receiptFailed && !recoveryNote && (!video || hideTools) }"
           tabindex="-1" @pointerup.capture="revealTools" @touchend.capture.passive="revealTools"
           :aria-label="sceneName" :aria-describedby="recoveryNote ? noteId : undefined" @keydown="keydown" @pointermove="$event.pointerType === 'mouse' && wake()">
    <header class="reader-toolbar" :inert="hideTools">
      <button class="icon-button" :aria-label="backLabel" :title="backLabel" @click="back"><Icon name="back" /></button>
      <div class="reader-title">
        <h1 class="ellipsis">{{ sceneName }}</h1>
        <p v-if="visits" class="muted">
          <span class="scene-position">{{ t.history }} {{ sceneCounter }} · </span>
          <RouterLink class="ellipsis" :to="albumLink" :title="labels.viewAlbum">{{ view.album.name }}</RouterLink>
        </p>
        <p v-else class="muted"><span class="ellipsis" :title="view.album.name">{{ view.album.name }}</span><span class="scene-position"> · {{ sceneCounter }}</span></p>
      </div>
      <RouterLink class="reader-balance" :to="accountLink(route, '/account')" :title="t.account"
                  :aria-label="account?.coin === undefined ? t.account : t.account + ' ' + account.coin + ' ' + t.coins" @click="pause">
        <Icon :name="account?.coin === undefined ? 'account' : 'coin'" :size="21" />
        <span v-if="account?.coin !== undefined" class="ellipsis" aria-live="polite">{{ account.coin }}</span>
      </RouterLink>
      <FollowButton :entry="favorite" :signed-path="view.source.signedPath" compact />
      <ShareButton :target="share" compact />
      <button v-if="account" class="icon-button gift-enter" :aria-label="t.gifts" :title="t.gifts"
              aria-haspopup="dialog" @click="overlay = 'gift'"><Icon name="gift" :size="22" /></button>
      <button class="icon-button reader-options" :aria-label="t.more" :title="t.more" aria-haspopup="dialog"
              @click="overlay = 'options'"><Icon name="more" /></button>
    </header>

    <div class="reader-body">
      <div class="reader-surface" :class="{ suspended: pendingPolicy }" :inert="pendingPolicy"
           @pointerdown.capture="interruptSlides" @wheel.capture.passive="interruptSlides">
        <div v-if="receiptFailed && allowed" role="alert" class="receipt-warning row">
          <span>{{ labels.receiptFailed }}</span>
          <button class="button tonal" type="button" data-intent="retry-receipt" :disabled="savingReceipt"
                  @click="reader.retryReceipt">
            <span v-if="savingReceipt" class="spinner" />{{ labels.retryReceipt }}
          </button>
        </div>
        <p v-else-if="recoveryNote" :id="noteId" class="receipt-warning" role="status">{{ recoveryNote }}</p>
        <ReaderStage v-if="content" :key="position" ref="stage" :content="content" :record-key="position" :positions="visits?.positions"
                     :index="index" :direction="direction" :mode="mode" :rtl="rtl" :zoom="zoom"
                     :initial="initial" :track="track" :visit-token="reader.visitToken.value" @progress="reader.progress"
                     :app-url="appUrl" :blocked="blocked" :hide-tools="hideTools" :repairing="repairing"
                     @select="choose" @zoom="zoom = $event; stopSlides()" @move="gesture" @visible="presented"
                     @error="slideReady = false; stopSlides()" @toggle="tap" @repair="repair" />
        <AccessPanel v-else :key="position" :view="view" :scene="scene" :phase="phase" :online="online"
                     :attachment-check="reader.attachmentCheck.value"
                     :notice="notice" :awaiting-display="reader.awaitingDisplay.value" :scene-only="reader.sceneOnly.value"
                     :app-url="appUrl" @confirm="reader.confirm" @retry="reader.retry" />
      </div>
      <p v-if="pendingPolicy" class="reader-policy" role="status"><span class="spinner" /> {{ t.loading }}</p>
    </div>

    <footer class="reader-controls" :inert="hideTools">
      <div class="reader-adjust">
        <button ref="listButton" class="icon-button" :aria-label="detailTitle" :title="detailTitle" :aria-expanded="showList" @click="toggleList">
          <Icon name="list" />
        </button>
        <ZoomControls v-if="content && !video" :zoom="zoom" @scale="scale" />
      </div>
      <div class="reader-navigation">
        <button class="icon-button" :disabled="indexOfScene < 1 || !allowed" :aria-label="labels.previous" :title="labels.previous"
                data-intent="previous-scene" :data-browse-entry="possibleOrdinary(indexOfScene - 1) || undefined" @click="changeScene(indexOfScene - 1, $event)"><Icon name="previous" :size="21" /></button>
        <button v-if="pages.length > 1" class="icon-button" :disabled="index === 0"
                :aria-label="files ? labels.previousFile : labels.previousImage" :title="files ? labels.previousFile : labels.previousImage"
                data-intent="previous-page" @click="choose(index - 1)"><Icon name="left" /></button>
        <PageSlider v-if="desktop && navigation" :key="position + navigation.kind" v-bind="navigation"
                    :compact="false" @navigate="cancelAdvance" @preview="preview" @commit="jump" />
        <button ref="listCounter" class="reader-counter" :aria-label="counterLabel" :title="detailTitle"
                :aria-haspopup="!desktop || full ? 'dialog' : undefined" @click="toggleList">
          <span v-if="compactNavigation?.kind === 'percent'">{{ compactNavigation.value }}%</span>
          <span v-else-if="pages.length > 1" class="reader-progress" :aria-live="previewPage === undefined ? 'polite' : 'off'">{{
            desktop && navigation?.kind === 'page' ? previewPage ?? index + 1 : index + 1
          }} / {{ pages.length }}</span>
          <span v-else>{{ sceneCounter }}</span>
          <Icon name="up" :size="15" />
        </button>
        <button v-if="pages.length > 1" class="icon-button" :disabled="index + 1 >= pages.length"
                :aria-label="files ? labels.nextFile : labels.nextImage" :title="files ? labels.nextFile : labels.nextImage"
                data-intent="next-page" @click="choose(index + 1)"><Icon name="right" /></button>
        <button class="icon-button" :disabled="!remaining || !allowed" :aria-label="labels.next" :title="labels.next"
                data-intent="next-scene" :data-browse-entry="possibleOrdinary(indexOfScene + 1) || undefined" @click="changeScene(indexOfScene + 1, $event)"><Icon name="next" :size="21" /></button>
      </div>
      <div class="reader-end">
        <button v-if="canSlide || run" class="icon-button" :disabled="!slideReady && !run" :aria-pressed="!!run" :aria-label="run ? labels.stopSlides : labels.slides"
                :title="run ? labels.stopSlides : labels.slides" @click="toggleSlides"><Icon :name="run ? 'pause' : 'play'" :size="21" /></button>
        <button v-if="content || full" class="icon-button" :title="full ? labels.exitFull : labels.full" :aria-label="full ? labels.exitFull : labels.full"
                @click="fullscreen(!full)"><Icon :name="full ? 'exitFull' : 'full'" :size="21" /></button>
      </div>
    </footer>

    <aside v-if="showList && allowed" ref="listAside" class="reader-aside">
      <div class="spread">
        <h2>{{ detailTitle }}</h2>
        <button class="icon-button" :aria-label="t.close" @click="toggleList"><Icon name="close" :size="20" /></button>
      </div>
      <ReaderList :scenes="view.scenes" :visits="visits?.entries" :scene-index="indexOfScene" :content="content" :index="index"
                  @scene="changeScene" @select="choose" />
    </aside>

    <Sheet v-if="overlay" :title="overlayTitle" @close="overlay = undefined">
      <GiftPanel v-if="overlay === 'gift'" :source="view.source.sourceName" @close="overlay = undefined" />
      <ReaderList v-else-if="overlay === 'list'" :scenes="view.scenes" :visits="visits?.entries" :scene-index="indexOfScene" :content="content"
                  :index="index" @scene="changeScene" @select="choose">
        <PageSlider v-if="navigation" :key="position + navigation.kind" v-bind="navigation" compact
                    @navigate="cancelAdvance" @preview="preview" @commit="jump" />
      </ReaderList>
      <div v-else-if="overlay === 'slides'" class="stack">
        <label>{{ labels.duration }}
          <select v-model.number="duration" class="field">
            <option v-for="n of [2, 4, 6, 10, 15, 30]" :key="n" :value="n">{{ labels.seconds.replace('{n}', String(n)) }}</option>
          </select>
        </label>
        <label v-if="slideScenes" class="row slide-approval">
          <input v-model="paid" type="checkbox">
          {{ labels.allowSlides.replace('{n}', String(slideScenes)) }}
        </label>
        <p v-if="paid">{{ view.source.name || view.source.sourceName }} · {{ view.album.name }} · {{ labels.balance }} {{ account?.coin ?? '—' }} {{ t.coins }}</p>
        <p class="muted">{{ paid ? labels.slideCost : labels.slideScope }}</p>
        <button class="button primary" :disabled="!online || (paid && account?.coin === undefined)" data-intent="start-slides"
                @click="startSlides">{{ labels.start }}</button>
      </div>
      <div v-else class="reader-actions">
        <div class="reader-compact-menu">
          <FollowButton :entry="favorite" :signed-path="view.source.signedPath" />
          <ShareButton :target="share" />
        </div>
        <div v-if="content && !video" class="reader-scale-menu spread">
          <ZoomControls :zoom="zoom" @scale="scale" />
        </div>
        <div v-if="allowed && !hidden && stage?.canSeekText()" class="spread">
          <button class="button" type="button" @click="jumpText('Home')">{{ labels.textStart }}</button>
          <button class="button" type="button" @click="jumpText('End')">{{ labels.textEnd }}</button>
        </div>
        <details v-if="allowed && sceneFacts.length" :key="position" class="scene-facts">
          <summary>{{ labels.sceneDetails }}</summary>
          <dl>
            <template v-for="[label, value] in sceneFacts" :key="label">
              <dt>{{ label }}</dt><dd>{{ value }}</dd>
            </template>
          </dl>
        </details>
        <label v-if="canTurn" class="list-row">
          <Icon name="swap" :size="21" />{{ labels.direction }}
          <select v-model="direction" class="field">
            <option v-for="d in readingDirections" :key="d" :value="d">{{ labels[d] }}</option>
          </select>
        </label>
        <label class="language list-row"><Icon name="language" :size="21" />{{ appearance.language }}
          <select v-model="locale" class="field">
            <option v-for="(label, code) in localeOptions" :key="code" :value="code">{{ label }}</option>
          </select>
        </label>
        <a class="list-row" href="/settings" @click="openSettings"><Icon name="settings" :size="21" />{{ t.settings }}</a>
        <RouterLink class="list-row" :to="accountLink(route, '/account')">
          <Icon name="account" :size="21" />{{ t.account }}
          <small v-if="account?.lastCost !== undefined" class="muted">{{ labels.cost }} {{ account.lastCost }} {{ t.coins }}</small>
        </RouterLink>
        <RouterLink v-if="account" class="list-row" :to="accountLink(route, '/gifts')"><Icon name="gift" :size="21" />{{ t.gifts }}</RouterLink>
        <RouterLink v-if="visits" class="list-row" :to="albumLink"><Icon name="book" :size="21" />{{ labels.viewAlbum }}</RouterLink>
        <RouterLink v-else class="list-row" to="/history"><Icon name="history" :size="21" />{{ t.history }}</RouterLink>
        <a v-if="appUrl" class="list-row" :href="appUrl" target="_blank" rel="noreferrer noopener"><Icon name="external" :size="21" />{{ labels.app }}</a>
      </div>
    </Sheet>
  </section>
</template>

<style scoped>
.scene-facts summary { min-height: 48px; padding-inline: 12px; align-content: center }
.scene-facts dl {
  display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 8px 12px;
  padding: 8px 12px 12px; font-size: 14px; font-variant-numeric: tabular-nums;
}
.scene-facts dt { color: var(--muted) }
.scene-facts dd { text-align: end }
</style>
