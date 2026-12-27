<script setup lang="ts">
import { computed, defineAsyncComponent, nextTick, onMounted, onUnmounted, ref, shallowRef, watch, type Component } from "vue"
import { t } from "./i18n"
import ReaderVideo from "./ReaderVideo.vue"
import { attachmentParentKeys, attachmentRows, frameInView, hasDisplayableText, moveAction, onReadingPause, readingPaused, presentation, rightToLeft, visualMedia, type ReaderAction, type MediaProblem, type ReadingDirection, type SceneLayout, type ReadingPosition } from "./reader-state"

const props = defineProps<{
  actions: readonly ReaderAction[]
  layout: SceneLayout
  sceneIndex: number
  sceneCount: number
  title: string
  position?: ReadingPosition
  initialDirection?: ReadingDirection
  initialAction?: "first" | "last"
  resumeSlides?: boolean
  reloading?: boolean
  clientLink?: string
}>()
// Authorized native builds can mount the shared renderer. Public directory builds
// never import its WebGL runtime.
const emit = defineEmits<{
  navigateScene: [offset: -1 | 1, initialAction?: "first" | "last", automatic?: boolean]
  direction: [value: ReadingDirection]
  reload: [id: string]; back: []; assetsUnavailable: []; ready: [frame?: Element]
}>()
const SharedCanvasReadOnly = import.meta.env.VITE_NATIVE_CODEC_TEST === 'true' || import.meta.env.VITE_NATIVE_CODEC_PRODUCTION === 'true'
  ? defineAsyncComponent<Component>(() => import('./SharedCanvasReadOnly.vue').then(module=>module.default).catch(() => {
    emit('assetsUnavailable')
    return {render:()=>null}
  }))
  : undefined
const life = new AbortController()
const root = ref<HTMLElement>()
const stage = ref<HTMLElement>()
const thumbnails = ref<HTMLElement>()
const isTiled = computed(() => props.layout === "tileLeft" || props.layout === "tileRight")
const direction = ref<ReadingDirection>(isTiled.value ? props.position?.direction ?? props.initialDirection ?? "auto" : "auto")
watch(direction, choice => emit("direction", choice))
function capturePosition(): ReadingPosition {
  const player = stage.value?.querySelector('video')
  return {
    action: props.actions[focus.value].id, direction:direction.value, zoom:zoom.value,
    left:stage.value?.scrollLeft ?? 0, top:stage.value?.scrollTop ?? 0,
    video:player && !player.ended ? {time:player.currentTime, rate:player.playbackRate} : undefined,
  }
}
defineExpose({capturePosition})
const focus = ref(0)
const zoom = ref(1)
const full = ref(false)
const controls = ref(true)
const options = ref<HTMLDetailsElement>()
function openOptions() {
  if (!options.value?.open) return
  stopSlides()
  stage.value?.querySelector('video')?.pause()
}
function closeOptions(event: KeyboardEvent) {
  if (!options.value?.open) return
  event.stopPropagation()
  event.preventDefault()
  options.value.open = false
  options.value.querySelector('summary')?.focus()
}
const playingSlides = ref(false)
const expandedFolders = ref(new Set<string>())
const files = computed(() => attachmentRows(props.actions, expandedFolders.value))
function toggleFolder(key: string) {
  const next = new Set(expandedFolders.value)
  if (next.has(key)) next.delete(key); else next.add(key)
  expandedFolders.value = next
}
const errors = ref(new Map<string, MediaProblem>())
const mode = computed(() => presentation(props.layout, direction.value))
const rtl = computed(() => rightToLeft(props.layout, direction.value))
const isImageLayout = computed(() => ["stack", "tileLeft", "tileRight", "tileTop"].includes(props.layout))
const maxZoom = computed(() => mode.value === "single" ? 3 : 4)
let hideTimer: ReturnType<typeof setTimeout> | undefined
let slideshowTimer: ReturnType<typeof setTimeout> | undefined
const readyMedia = new Set<string>()
let observed: Element | undefined
// With threshold 0 alone, touching a clipped edge counts as intersecting.
// Recheck also when resizing the stage without moving the page off screen.
const visibility = new IntersectionObserver(updateVisibility, { threshold: [0, 1e-7] })
// Pausing removes the notice and changes stage height. Defer that write
// beyond the resize observation phase to avoid a notification loop.
const stageSize = new ResizeObserver(() => requestAnimationFrame(updateVisibility))
function updateVisibility() {
  if (!observed) return
  const visible = frameInView(observed)
  // Keep a decoded but covered frame available for the owner to recheck when
  // the covering UI closes; visibility is not itself a decode event.
  emit('ready', observed)
  if (visible) scheduleSlide()
  else stopSlides()
}
let lastPan: { id: string; left: number; top: number; zoom: number } | undefined
const paged = computed(() => props.actions.length > 1 && props.layout !== "attachment")
type DisplayAction = ReaderAction & { url?: string; thumb?: string; kind: ReturnType<typeof visualMedia> | "canvas"; text?: string; html?: string; empty?: boolean }
const displayed = shallowRef<DisplayAction[]>([])
function release(entry: DisplayAction) {
  if (entry.url) URL.revokeObjectURL(entry.url)
  if (entry.thumb) URL.revokeObjectURL(entry.thumb)
  errors.value.delete(entry.id)
  readyMedia.delete(entry.id)
}
async function readText(entry: DisplayAction, index: number) {
  const media = entry.media
  if (!media || media.size > 2 * 1024 * 1024) return
  try {
    const text = await media.text()
    if (displayed.value[index] !== entry) return
    const mime = media.type.split(";")[0].trim().toLowerCase()
    const html = mime === "text/plain" ? undefined : (await import("./reader-text")).sanitizeReadingText(text, mime)
    if (displayed.value[index] !== entry) return
    const empty = !hasDisplayableText(html === undefined ? text : new DOMParser().parseFromString(html,'text/html').body.textContent)
    const ready = { ...entry, text, html, empty }
    displayed.value = displayed.value.map(item => item === entry ? ready : item)
    await nextTick()
    if (displayed.value[index] === ready) (empty ? mediaUnavailable : mediaReady)(entry.id)
  } catch { if (displayed.value[index] === entry) markError(entry.id) }
}
watch(() => props.actions, (actions, previous) => {
  // Move focus only if this update will remove the focused Retry button.
  const focused = root.value?.querySelector('.reader-message button:focus')
  const index = Number(focused?.closest<HTMLElement>('[data-reader-action]')?.dataset.readerAction)
  if (focused && previous?.[index] !== actions[index]) root.value?.focus({preventScroll:true})
  // A page repair preserves its siblings' object URLs, decoded frames and focus.
  displayed.value.forEach((item, index) => {
    if (previous?.[index] !== actions[index]) release(item)
  })
  displayed.value = actions.map((action, index) => {
    if (previous?.[index] === action) return displayed.value[index]
    if (action.problem === 'read' || action.problem === 'decode') markError(action.id, action.problem)
    const kind = action.canvas ? "canvas" : action.video ? "video" : action.media ? visualMedia(action.media.type) : "unsupported"
    const entry: DisplayAction = {
      ...action, kind,
      url: action.media && (kind === "image" || kind === "video") ? URL.createObjectURL(action.media) : undefined,
      thumb: action.thumbnail && visualMedia(action.thumbnail.type) === "image" ? URL.createObjectURL(action.thumbnail) : undefined,
    }
    if (kind === "text") void readText(entry, index)
    return entry
  })
}, { immediate: true })
const slideBlocked = computed(() => {
  const page = displayed.value[focus.value]
  return !page || page.empty || page.kind === 'unsupported' || page.kind === 'video' || errors.value.size > 0
})
const canNext = computed(() => moveAction(focus.value, props.actions.length, 1, props.sceneIndex, props.sceneCount) !== undefined)
const canNextPage = computed(() => focus.value + 1 < props.actions.length)
watch(() => props.sceneIndex, () => {
  lastPan = undefined
  stopSlides()
  const restored = props.actions.findIndex(action => action.id === props.position?.action)
  focus.value = restored >= 0 ? restored : props.initialAction === "last" ? Math.max(0, props.actions.length - 1) : 0
  expandedFolders.value = props.layout === "attachment" ? attachmentParentKeys(props.actions[focus.value]) : new Set()
  zoom.value = restored >= 0 ? props.position!.zoom : 1
  if (props.resumeSlides && canNext.value && isImageLayout.value && mode.value !== "cascade" && !slideBlocked.value && !readingPaused()) {
    playingSlides.value = true
  }
  if (stage.value) { stage.value.scrollLeft = 0; stage.value.scrollTop = 0 }
}, { immediate: true })
watch(mode, () => { stopSlides(); zoom.value = 1; if (mode.value === "cascade") void select(focus.value) })
const entries = computed(() => mode.value === "single" ? displayed.value.slice(focus.value, focus.value + 1) : displayed.value)
// Keep the user's magnification for the repaired page, never for its recovery prompt.
const viewZoom = computed(() => {
  const page = entries.value[0]
  if (mode.value === 'single' && page && (page.empty || errors.value.has(page.id) || page.kind === 'unsupported')) return 1
  return zoom.value
})
const canPreviousPage = computed(() => focus.value > 0)
const playButton = ref<HTMLButtonElement>()
const disableSlides = computed(() => (!playingSlides.value && !canNext.value) || slideBlocked.value)
watch(disableSlides, disabled => {
  if (disabled && document.activeElement === playButton.value) root.value?.focus({preventScroll:true})
})
watch(focus, async index => {
  lastPan = undefined
  await nextTick()
  checkVisibleMedia()
  const list = thumbnails.value
  const selected = list?.children[index] as HTMLElement | undefined
  if (list && selected) list.scrollLeft += selected.getBoundingClientRect().left - list.getBoundingClientRect().left - (list.clientWidth - selected.offsetWidth) / 2
})
let lastScrollTop = 0
function followScroll() {
  const el = stage.value
  if (!el) return
  const current = displayed.value[focus.value]
  if (mode.value === 'single' && current && readyMedia.has(current.id)) {
    const image = el.querySelector('img')
    if (!image || image.naturalWidth) lastPan = { id: current.id, left: el.scrollLeft, top: el.scrollTop, zoom: zoom.value }
  }
  // A horizontal pan must not select and acknowledge the next page.
  if (el.scrollTop === lastScrollTop) return
  lastScrollTop = el.scrollTop
  if (mode.value !== "cascade") return
  const center = el.getBoundingClientRect().top + el.clientHeight / 2
  for (const child of Array.from(el.querySelectorAll<HTMLElement>("[data-reader-action]"))) {
    const rect = child.getBoundingClientRect()
    if (rect.top <= center && rect.bottom > center) { focus.value = Number(child.dataset.readerAction); break }
  }
}
let restore = props.position
function mediaReady(id: string) {
  const el = stage.value
  if (el && restore?.action === id && displayed.value[focus.value]?.id === id) {
    el.scrollLeft = restore.left
    el.scrollTop = restore.top
    restore = undefined
  } else if (el && mode.value === 'single' && zoom.value > 1 && !readyMedia.has(id) && displayed.value[focus.value]?.id === id) {
    // The prompt fits the screen. Restore the previous crop only after decoding.
    const saved = lastPan?.id === id && lastPan.zoom === zoom.value ? lastPan : undefined
    el.scrollLeft = saved?.left ?? (el.scrollWidth - el.clientWidth) / 2
    el.scrollTop = saved?.top ?? (el.scrollHeight - el.clientHeight) / 2
  }
  readyMedia.add(id)
  if (displayed.value[focus.value]?.id === id) checkVisibleMedia()
}
function checkVisibleMedia() {
  if (slideBlocked.value) stopSlides()
  const current = displayed.value[focus.value]
  const entry = current && readyMedia.has(current.id)
    ? stage.value?.querySelector(`[data-reader-action="${focus.value}"]`) : undefined
  const page = current?.kind === 'video' ? entry?.querySelector('video')
    : props.layout === 'video' ? undefined : entry?.firstElementChild
  if (observed === page) return updateVisibility()
  visibility.disconnect()
  if (observed) stageSize.unobserve(observed)
  emit('ready')
  observed = page ?? undefined
  if (observed) { visibility.observe(observed); stageSize.observe(observed) }
}
function scheduleSlide() {
  if (!playingSlides.value || slideshowTimer !== undefined) return
  if (!canNext.value || readingPaused() || errors.value.size) return stopSlides()
  slideshowTimer = setTimeout(() => {
    slideshowTimer = undefined
    if (readingPaused() || options.value?.open || !frameInView(observed)) return stopSlides()
    step(1, true)
  }, 4000)
}
function mediaUnavailable(id: string) {
  stopSlides()
  readyMedia.delete(id)
  if (id === displayed.value[focus.value]?.id) checkVisibleMedia()
}
function problemFor(action: DisplayAction) { return errors.value.get(action.id) ?? action.problem }
function markError(id: string, problem: MediaProblem = 'decode') {
  errors.value.set(id, problem)
  mediaUnavailable(id)
}
async function select(index: number, automatic = false) {
  if (!automatic) stopSlides()
  if (index < 0 || index >= props.actions.length) return
  restore = undefined
  focus.value = index
  if (mode.value === "single") { zoom.value = 1; if (stage.value) { stage.value.scrollTop = 0; stage.value.scrollLeft = 0 } }
  else {
    await nextTick()
    stage.value?.querySelector(`[data-reader-action="${index}"]`)?.scrollIntoView({ block: "nearest", inline: "nearest" })
  }
}
function navigateScene(offset: -1 | 1, boundary?: "first" | "last", automatic = false) {
  stopSlides()
  if (props.sceneIndex + offset >= 0 && props.sceneIndex + offset < props.sceneCount) {
    emit("navigateScene", offset, boundary, automatic)
  }
}
// A gesture on a loading or failed page is not consent to buy the next scene.
// Keep the explicit scene buttons available for skipping a broken asset.
function readableFrame() {
  const current = displayed.value[focus.value]
  return current && !problemFor(current) && readyMedia.has(current.id) && frameInView(observed) ? observed : undefined
}
function readableImage(page: DisplayAction | undefined) {
  return page && (page.kind === 'image' || page.kind === 'canvas') && !problemFor(page) && readyMedia.has(page.id)
}
function turnScene(offset: -1 | 1, boundary?: "first" | "last", automatic = false) {
  // Turning a page can spend coins. Playback, document and zoom gestures
  // stay in this scene. Explicit scene buttons and slideshow use their own intent.
  const viewport = stage.value
  if (!automatic && (!isImageLayout.value || mode.value === "cascade" || zoom.value > 1 ||
      !viewport || viewport.scrollHeight > viewport.clientHeight + 1 ||
      !readableImage(displayed.value[focus.value]) || (swipeStart && !readableImage(swipeStart.origin)))) return stopSlides()
  const frame = readableFrame()
  if (!frame || (swipeStart && swipeStart.frame !== frame)) return stopSlides()
  navigateScene(offset, boundary, automatic)
}
function step(offset: -1 | 1, automatic = false) {
  const next = moveAction(focus.value, props.actions.length, offset, props.sceneIndex, props.sceneCount)
  if (!next) return stopSlides()
  if ("action" in next) void select(next.action, automatic)
  else turnScene(next.scene, next.scene === -1 ? "last" : "first", automatic)
}
function stepPage(offset: -1 | 1) { void select(focus.value + offset) }
function setZoom(value: number, point?: { x: number; y: number }) {
  stopSlides()
  const el = stage.value
  const next = Math.min(maxZoom.value, Math.max(1, value))
  if (!el || next === zoom.value) return
  // Keep the location under the pointer, or the middle of the visible page.
  const rect = el.getBoundingClientRect()
  const x = point ? point.x - rect.left : el.clientWidth / 2
  const y = point ? point.y - rect.top : mode.value === 'cascade' ? 0 : el.clientHeight / 2
  // Browsers round scroll offsets to pixels. Keep repeated center zooms centered.
  const centered = Math.abs(el.scrollWidth - el.clientWidth - 2 * el.scrollLeft) <= 1
  let across = !point && centered ? .5 : (el.scrollLeft + x) / el.scrollWidth
  const down = (el.scrollTop + y) / el.scrollHeight
  if (!point && mode.value === 'multiply' && entries.value.length) {
    const page = (focus.value + .5) / entries.value.length
    across = rtl.value ? 1 - page : page
  }
  zoom.value = next
  void nextTick(() => {
    if (el !== stage.value || zoom.value !== next) return
    el.scrollLeft = across * el.scrollWidth - x
    el.scrollTop = down * el.scrollHeight - y
  })
}
function stopSlides() {
  clearTimeout(slideshowTimer)
  playingSlides.value = false
  slideshowTimer = undefined
}
function toggleSlides() {
  if (playingSlides.value) return stopSlides()
  playingSlides.value = true
  checkVisibleMedia()
}
function reveal() {
  controls.value = true
  clearTimeout(hideTimer)
  if (full.value) hideTimer = setTimeout(() => {
    // Keep keyboard-focused controls in the DOM; pointer use still auto-hides.
    if (!options.value?.open && !root.value?.querySelector('.reader-head :focus-visible, .reader-footer :focus-visible, .video-extra :focus-visible')) controls.value = false
  }, 2500)
}
function fullscreenChanged() {
  full.value = document.fullscreenElement === root.value
  reveal()
}
async function toggleFull() {
  if (full.value) {
    if (document.fullscreenElement === root.value) await document.exitFullscreen().catch(() => {})
    full.value = false
  } else {
    try { if (root.value?.requestFullscreen) await root.value.requestFullscreen() } catch { /* CSS full view when OS fullscreen is unavailable. */ }
    full.value = true
  }
  reveal()
}
function keydown(event: KeyboardEvent) {
  if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || event.isComposing ||
      (event.target as HTMLElement | null)?.isContentEditable || document.querySelector('dialog[open]')) return
  const key = event.key
  if (key !== "Escape" && (options.value?.open || (event.target as Element | null)?.closest(".reader-options"))) return
  if (key !== "Escape" && (event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement || event.target instanceof HTMLVideoElement)) return
  const pageKey = key === "PageUp" || key === "PageDown"
  const navigationKey = pageKey || key === "ArrowRight" || key === "ArrowLeft"
  if (navigationKey && event.target !== root.value && event.target !== stage.value) return
  // Page keys scroll a document even at its edges. Reaching the bottom
  // must not turn the next keystroke into a paid scene transition.
  const viewport = stage.value
  if (pageKey && viewport &&
      (props.layout === "text" || entries.value.some(action => action.kind === "text") ||
       mode.value === "cascade" || zoom.value > 1 || viewport.scrollHeight > viewport.clientHeight + 1)) {
    event.preventDefault()
    stopSlides()
    viewport.scrollTop += (key === "PageDown" ? .88 : -.88) * viewport.clientHeight
    reveal()
    return
  }
  // Focus follows a newly mounted scene. A held key from the previous
  // scene is not another request to unlock a page.
  if (event.repeat && (navigationKey || ['Enter','f','F'].includes(key))) {
    event.preventDefault()
    return
  }
  if (key === "Escape" && full.value) void toggleFull()
  else if (key === "ArrowRight" && props.layout !== "attachment") (paged.value ? stepPage : step)(rtl.value ? -1 : 1)
  else if (key === "ArrowLeft" && props.layout !== "attachment") (paged.value ? stepPage : step)(rtl.value ? 1 : -1)
  else if (key === "PageUp") turnScene(-1)
  else if (key === "PageDown") turnScene(1)
  else if (key === "+" || key === "=") setZoom(zoom.value + .25)
  else if (key === "-") setZoom(zoom.value - .25)
  else if (key.toLowerCase() === "f") void toggleFull()
  else return
  event.preventDefault(); reveal()
}
const pointers = new Map<number, { x: number; y: number }>()
let swipeStart: { x: number; y: number; frame?: Element; origin?: DisplayAction } | undefined
let pinchDistance = 0
let pinched = false
function distance() { const [a, b] = [...pointers.values()]; return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0 }
function pointerDown(event: PointerEvent) {
  if (!isImageLayout.value || mode.value === "cascade" || event.button !== 0 || (event.target as Element).closest("button,input,select,.reader-video,a[href]")) return
  pointers.set(event.pointerId, { x: event.clientX, y: event.clientY })
  stage.value?.setPointerCapture(event.pointerId)
  if (pointers.size === 1) {
    stopSlides()
    // In a spread the finger can land on a different page from the focused one.
    const index = (event.target as Element).closest<HTMLElement>('[data-reader-action]')?.dataset.readerAction
    const page = displayed.value[index === undefined ? focus.value : Number(index)]
    swipeStart = { x: event.clientX, y: event.clientY, frame: readableFrame(), origin: readableImage(page) ? page : undefined }
    pinched = false
  } else { pinchDistance = distance(); pinched = true }
}
function pointerMove(event: PointerEvent) {
  const previous = pointers.get(event.pointerId)
  if (!previous) return
  pointers.set(event.pointerId, { x: event.clientX, y: event.clientY })
  if (pointers.size === 2) {
    const current = distance()
    if (pinchDistance > 0) {
      const [a, b] = pointers.values()
      setZoom(zoom.value * current / pinchDistance, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })
    }
    pinchDistance = current
  } else if (stage.value && zoom.value > 1) {
    stage.value.scrollLeft -= event.clientX - previous.x
    stage.value.scrollTop -= event.clientY - previous.y
  } else if (stage.value && stage.value.scrollHeight > stage.value.clientHeight + 1) {
    // Lock a vertical gesture to the scrollable page, including at 100%.
    if (swipeStart && Math.abs(event.clientY - swipeStart.y) <= Math.max(6, Math.abs(event.clientX - swipeStart.x))) return
    swipeStart = undefined
    stage.value.scrollTop -= event.clientY - previous.y
  }
}
function pointerEnd(event: PointerEvent) {
  pointers.delete(event.pointerId)
  if (pointers.size) return
  if (event.type !== "pointercancel" && swipeStart && !pinched && zoom.value === 1) {
    const dx = event.clientX - swipeStart.x, dy = event.clientY - swipeStart.y
    if (Math.abs(dx) > 65 && Math.abs(dx) > Math.abs(dy) * 1.4) step((dx < 0) !== rtl.value ? 1 : -1)
  }
  swipeStart = undefined; pinchDistance = 0
}
function onWheel(event: WheelEvent) {
  if (isImageLayout.value && (event.ctrlKey || event.metaKey)) { event.preventDefault(); setZoom(zoom.value + (event.deltaY < 0 ? .25 : -.25), event) }
}
if (typeof document !== "undefined") document.addEventListener("fullscreenchange", fullscreenChanged)
// The reader mounts only after an explicit read succeeds. Do not steal focus
// if the user has already moved to another control while content loads.
onMounted(() => {
  if (stage.value) stageSize.observe(stage.value)
  onReadingPause(stopSlides, life.signal)
  // Hiding a pointer-focused toolbar moves focus to the body. Keep Escape
  // available there, including in browsers using CSS fullscreen.
  document.addEventListener('keydown', event => {
    if (full.value && event.target === document.body && event.key === 'Escape') keydown(event)
  }, {signal: life.signal})
  if (document.activeElement === document.body) root.value?.focus({ preventScroll: true })
})
onUnmounted(() => {
  visibility.disconnect()
  stageSize.disconnect()
  observed = undefined
  life.abort()
  displayed.value.forEach(release)
  displayed.value = []
  stopSlides(); clearTimeout(hideTimer)
  document.removeEventListener("fullscreenchange", fullscreenChanged)
  if (document.fullscreenElement === root.value) void document.exitFullscreen().catch(() => {})
})
</script>

<template>
  <section ref="root" class="scene-reader" :class="{ full, 'tools-hidden': full && !controls }" tabindex="0" :aria-label="title" @keydown="keydown" @pointermove="reveal" @focusin="reveal">
    <header class="reader-head">
      <button type="button" class="reader-button" @click="emit('back')" :title="t.back" :aria-label="t.back">
        <span aria-hidden="true">‹</span><span class="reader-head-label">{{ t.back }}</span>
      </button>
      <div class="reader-title"><h1>{{ title }}</h1><span>{{ sceneIndex + 1 }} / {{ sceneCount }} · {{ t.scene }}</span></div>
      <details v-if="$slots.options" ref="options" class="reader-options" @toggle="openOptions" @keydown.esc="closeOptions">
        <summary class="reader-button" :aria-label="t.readerOptions" :title="t.readerOptions">⋯</summary>
        <div class="reader-options-panel"><slot name="options" /></div>
      </details>
      <button type="button" class="reader-button" @click="toggleFull" :title="full ? t.exitFullscreen : t.fullscreen" :aria-label="full ? t.exitFullscreen : t.fullscreen">
        <span aria-hidden="true">{{ full ? '↙' : '↗' }}</span><span class="reader-head-label">{{ full ? t.exitFullscreen : t.fullscreen }}</span>
      </button>
    </header>
    <div class="reader-frame" :class="{ attachments: layout === 'attachment' }">
      <aside v-if="layout === 'attachment'" class="attachment-list" :aria-label="t.attachmentFiles">
        <strong>{{ t.attachmentFiles }}</strong>
        <button v-for="file in files" :key="file.key" type="button" class="attachment-row" :style="{ paddingInlineStart: `${.5 + Math.min(file.depth, 12) * .75}rem` }" :aria-expanded="file.folder ? expandedFolders.has(file.key) : undefined" :aria-current="!file.folder && file.action === focus ? true : undefined" @click="file.folder ? toggleFolder(file.key) : select(file.action!)">
          <span aria-hidden="true">{{ file.folder ? expandedFolders.has(file.key) ? '▾' : '▸' : '▱' }}</span>
          <span>{{ file.name }}</span>
        </button>
      </aside>
    <div ref="stage" class="reader-stage" :class="{ interactive: isImageLayout && mode !== 'cascade', cascade: mode === 'cascade' }" @pointerdown="pointerDown" @pointermove="pointerMove" @pointerup="pointerEnd" @pointercancel="pointerEnd" @wheel="onWheel" @scroll="followScroll">
      <div class="reader-actions-view" :class="[mode, { rtl, document: entries.some(action => action.kind === 'text') }]" :style="{ width: `${viewZoom * 100}%`, '--zoom': viewZoom }">
        <article v-for="(action, localIndex) in entries" :key="action.id" class="reader-action" :data-reader-action="mode === 'single' ? focus : localIndex">
          <div v-if="problemFor(action)" class="reader-message" role="status">
            <p>{{ problemFor(action) === 'read' ? t.readFailed : problemFor(action) === 'decode' ? t.decodeFailed :
              problemFor(action) === 'corrupt' ? t.corruptMedia : problemFor(action) === 'assets' ? t.readerAssetsUnavailable : t.unsupportedMedia }}</p>
            <button v-if="problemFor(action) === 'read' || problemFor(action) === 'decode'" class="reader-button" type="button" :aria-disabled="!!reloading" @click="!reloading && emit('reload', action.id)">{{ reloading ? t.loadingContent : t.reloadContent }}</button>
            <a v-else-if="clientLink" class="reader-button" :href="clientLink">{{ t.openClient }}</a>
          </div>
          <div v-else-if="action.empty" class="reader-message" role="status">{{ t.emptyPageContent }}</div>
          <div v-else-if="action.kind === 'unsupported'" class="reader-message" role="status">
            <p>{{ t.unsupportedMedia }}</p><a v-if="clientLink" class="reader-button" :href="clientLink">{{ t.openClient }}</a>
          </div>
          <component v-else-if="action.kind === 'canvas' && action.canvas && SharedCanvasReadOnly"
            :is="SharedCanvasReadOnly" :scene="action.canvas" :zoom="zoom" :cascade="mode === 'cascade'" :label="action.label || t.actions"
            @ready="mediaReady(action.id)" @error="markError(action.id)" />
          <img v-else-if="action.kind === 'image'" :src="action.url" :alt="action.label || `${t.page} ${mode === 'single' ? focus + 1 : localIndex + 1}`" draggable="false" @load="mediaReady(action.id)" @error="markError(action.id)" />
          <ReaderVideo v-else-if="action.kind === 'video'" :src="action.url" :file="action.video" :position="position?.action === action.id ? position.video : undefined" :label="action.label" :poster="action.thumb" :client-link="clientLink"
            @ready="mediaReady(action.id)" @error="mediaUnavailable(action.id)" />
          <!-- The only HTML sink receives the strict passive-document sanitizer output. -->
          <div v-else-if="action.html !== undefined" class="reader-rich" v-html="action.html"></div>
          <pre v-else-if="action.text !== undefined" class="reader-text">{{ action.text }}</pre>
          <div v-else class="reader-message" role="status">{{ !action.media || action.media.size > 2 * 1024 * 1024 ? t.unsupportedMedia : t.loadingContent }}</div>
        </article>
      </div>
      <button v-if="full && !controls" type="button" class="restore-tools" @click="reveal" :aria-label="t.restoreControls">⋯</button>
    </div>
    </div>
    <div class="reader-slideshow-notice" role="status">{{ playingSlides ? t.slideshowCoinNotice : '' }}</div>
    <footer v-if="sceneCount > 1 || paged || isImageLayout" class="reader-footer">
      <div v-if="paged" ref="thumbnails" class="reader-thumbnails">
        <button v-for="(action, index) in displayed" :key="action.id" type="button" class="reader-thumb" :aria-pressed="focus === index" :aria-label="`${t.page} ${index + 1}`" @click="select(index)">
          <img v-if="action.thumb || action.kind === 'image'" :key="action.thumb || action.url" :src="action.thumb || action.url" alt="" loading="lazy" @error="($event.target as HTMLImageElement).hidden = true" />
          <span>{{ index + 1 }}</span>
        </button>
      </div>
      <div class="reader-controls">
        <div v-if="paged || sceneCount > 1" class="reader-navigation">
          <button v-if="sceneCount > 1" type="button" class="reader-button" :disabled="sceneIndex <= 0" data-intent="previous-scene" @click="navigateScene(-1)" :title="t.previous" :aria-label="t.previous">{{ paged ? '«' : '‹' }}<span v-if="!paged && !isImageLayout">{{ t.previous }}</span></button>
          <button type="button" v-if="paged" class="reader-button" :disabled="!canPreviousPage" @click="stepPage(-1)" :aria-label="t.previousAction">‹</button>
          <input v-if="paged" type="range" min="0" :max="actions.length - 1" :value="focus" :aria-label="t.actions" @input="select(Number(($event.target as HTMLInputElement).value))" />
          <span v-if="paged" class="reader-progress">{{ actions.length ? focus + 1 : 0 }} / {{ actions.length }}</span>
          <button type="button" v-if="paged" class="reader-button" :disabled="!canNextPage" @click="stepPage(1)" :aria-label="t.nextAction">›</button>
          <button v-if="sceneCount > 1" type="button" class="reader-button" :disabled="sceneIndex + 1 >= sceneCount" data-intent="next-scene" @click="navigateScene(1)" :title="t.next" :aria-label="t.next"><span v-if="!paged && !isImageLayout">{{ t.next }}</span>{{ paged ? '»' : '›' }}</button>
        </div>
        <select v-if="isTiled" v-model="direction" :aria-label="t.readingDirection">
          <option value="auto">{{ t.automaticDirection }}</option><option value="left">{{ t.leftToRight }}</option><option value="right">{{ t.rightToLeft }}</option><option value="single">{{ t.singlePage }}</option><option value="cascade">{{ t.verticalReading }}</option>
        </select>
        <div v-if="isImageLayout" class="reader-zoom">
          <button type="button" class="reader-button" @click="setZoom(zoom - .25)" :disabled="zoom <= 1" :aria-label="t.zoomOut">−</button>
          <button type="button" class="reader-button" @click="setZoom(1)" :aria-label="t.resetZoom">{{ Math.round(zoom * 100) }}%</button>
          <button type="button" class="reader-button" @click="setZoom(zoom + .25)" :disabled="zoom >= maxZoom" :aria-label="t.zoomIn">+</button>
          <button v-if="mode !== 'cascade' && (actions.length > 1 || canNext)" ref="playButton" type="button" :disabled="disableSlides" class="reader-button" :aria-pressed="playingSlides" :aria-label="t.slideshow" data-intent="slideshow" @click="toggleSlides">{{ playingSlides ? '⏸' : '▷' }}</button>
        </div>
      </div>
    </footer>
  </section>
</template>

<style scoped>
.scene-reader { position: relative; display: flex; flex-direction: column; background: #0c0a10; color: #f2edf5; border: 1px solid #39323e; border-radius: 14px; overflow: hidden; min-height: 380px; height: min(82dvh, 950px); }
.scene-reader:focus-visible { outline: 2px solid #f2b5dd; outline-offset: -2px; }
.scene-reader.full { position: fixed; inset: 0; min-height: 0; height: 100dvh; z-index: 1000; border: 0; border-radius: 0; background: #000; }
.scene-reader:fullscreen { min-height: 0; height: 100dvh; }
.reader-head, .reader-footer { background: #201b25ee; padding: .6rem .75rem; flex-shrink: 0; z-index: 1; }
.reader-head { display: flex; align-items: center; gap: .6rem; justify-content: space-between; }
.reader-head .reader-button { flex: 0 1 auto; min-width: 0; max-width: 43%; overflow-wrap: anywhere; gap: .25rem; }
.scene-reader.full .reader-head { padding-top: max(.6rem, env(safe-area-inset-top)); }
.scene-reader.full .reader-footer { padding-bottom: max(.6rem, env(safe-area-inset-bottom)); }
.reader-title { min-width: 0; display: flex; flex-direction: column; flex: 1; text-align: center; overflow: hidden; }
.reader-title h1 { font-size: 1rem; font-weight: 650; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.reader-title span { opacity: .65; font-size: .75rem; }
.reader-button, select { border: 1px solid #554b5c; background: #2d2633; color: inherit; border-radius: 7px; padding: .45rem .6rem; font: inherit; cursor: pointer; }
.reader-button:disabled, .reader-button[aria-disabled=true] { opacity: .32; cursor: default; }
.reader-options { position: relative; flex: 0 0 auto; }
.reader-head .reader-options > summary { display: flex; align-items: center; justify-content: center; list-style: none; width: 44px; min-height: 44px; max-width: none; }
.reader-options > summary::-webkit-details-marker { display: none; }
.reader-options > summary:focus-visible { outline: 2px solid #f2b5dd; outline-offset: 2px; }
.reader-options-panel { position: absolute; top: calc(100% + .35rem); inset-inline-end: 0; z-index: 3; width: min(240px, 75vw); max-height: min(55dvh, 360px); overflow: auto; padding: .65rem; border: 1px solid #554b5c; border-radius: 9px; background: #201b25; box-shadow: 0 4px 18px #0006; }
.reader-options-panel :deep(.reader-account-links) { display: grid; gap: .5rem; margin-top: .5rem; }
.reader-options-panel :deep(.actions) { flex-direction: column; align-items: stretch; }
.reader-options-panel :deep(.actions > button), .reader-options-panel :deep(.actions > a) { min-height: 44px; }

.reader-frame { flex: 1; min-width: 0; min-height: 0; display: flex; }
.reader-frame.attachments { gap: 1px; background: #39323e; }
.attachment-list { flex: 0 0 min(32%, 230px); min-width: 0; overflow: auto; padding: .55rem; background: #201b25; }
.attachment-list strong { display: block; font-size: .85rem; margin: .35rem .4rem .55rem; }
.attachment-row { display: flex; align-items: start; gap: .45rem; width: 100%; padding: .45rem; border: 1px solid transparent; background: transparent; color: inherit; text-align: start; font: inherit; cursor: pointer; overflow-wrap: anywhere; }
.attachment-row[aria-current="true"] { background: #342a3c; border-color: #9d7795; border-radius: 5px; }
.reader-stage { container-type: size; background: #0c0a10; flex: 1; min-width: 0; min-height: 0; overflow: auto; overscroll-behavior: contain; position: relative; }
.reader-stage.interactive { touch-action: none; }
.reader-actions-view { display: flex; margin: 0 auto; justify-content: center; align-items: center; }
.reader-actions-view:not(.cascade) { min-height: 100%; }
.reader-actions-view.multiply { gap: 2px; }
.reader-actions-view.multiply .reader-action:has(.reader-message) { align-self: stretch; }
.reader-actions-view.multiply .reader-message { inset-block: 0; }
.reader-actions-view.rtl.multiply { flex-direction: row-reverse; }
.reader-actions-view.cascade { flex-direction: column; align-items: center; }
.reader-actions-view.document { align-items: flex-start; }
.reader-actions-view.document .reader-action { place-items: start center; }
.reader-action { flex: 0 1 auto; min-width: 0; width: 100%; display: grid; place-items: center; }
.reader-action img { display: block; width: 100%; height: auto; max-height: calc(100cqh * var(--zoom, 1)); object-fit: contain; user-select: none; }
.reader-actions-view.cascade .reader-action img { max-height: none; width: 100%; }
.reader-text { text-align: left; white-space: pre-wrap; overflow-wrap: anywhere; font: inherit; line-height: 1.8; width: min(100%, 75ch); padding: 1.25rem; margin: 0; }
.reader-rich { text-align: left; overflow-wrap: anywhere; width: min(100%, 75ch); padding: 1.25rem; line-height: 1.75; }
.reader-rich :deep(pre) { white-space: pre-wrap; background: #201b25; border-radius: 6px; padding: .8rem; }
.reader-rich :deep(table) { border-collapse: collapse; max-width: 100%; }
.reader-rich :deep(th), .reader-rich :deep(td) { padding: .4rem; border: 1px solid #554b5c; }
.reader-rich :deep(blockquote) { border-inline-start: 3px solid #a485b0; margin-inline: 0; padding-inline: 1rem; color: #c6b6d1; }
.reader-message {
  position: sticky; inset-inline-start: 0; justify-self: start;
  width: min(100%, 100cqw); min-width: 0; padding: clamp(.6rem, 5cqw, 2rem);
  color: #baafc4; text-align: center; overflow-wrap: anywhere; text-wrap: balance;
}
.reader-message .reader-button { margin-top: .8rem; max-width: 100%; }
@container (max-height: 260px) {
  .reader-message { padding: .375rem; font-size: .875rem; line-height: 1.35; }
  .reader-message p { line-height: inherit; }
  .reader-message .reader-button { margin-top: .375rem; }
}
.reader-thumbnails { display: flex; gap: .5rem; overflow-x: auto; margin-bottom: .5rem; }
.reader-thumb { position: relative; display: grid; place-items: center; flex: 0 0 66px; height: 46px; border: 1px solid #554b5c; border-radius: 5px; background: #2d2633; color: inherit; cursor: pointer; padding: 0; overflow: hidden; }
.reader-thumb[aria-pressed="true"] { border: 2px solid #e1a9ed; }
.reader-thumb img { width: 100%; height: 100%; min-height: 0; object-fit: contain; }
.reader-thumb span { position: absolute; bottom: 0; right: 0; padding: 0 .3rem; font-size: .7rem; background: #000b; }
.reader-slideshow-notice:not(:empty) { flex-shrink: 0; padding: .45rem .75rem; background: #201b25ee; color: #eed8a3; font-size: .85rem; text-align: center; }
.reader-controls { display: flex; align-items: center; justify-content: center; flex-wrap: wrap; gap: .4rem; }
.reader-navigation, .reader-zoom { display: flex; align-items: center; gap: inherit; max-width: 100%; }
.reader-controls input { margin: 0; width: min(20vw, 160px); min-width: 44px; }
.reader-controls select { max-width: min(100%, 15rem); }
.reader-progress { white-space: nowrap; font-variant-numeric: tabular-nums; font-size: .85rem; }
.reader-controls button { gap: .4rem; }
.tools-hidden .reader-head, .tools-hidden .reader-footer, .tools-hidden :deep(.video-extra) { display: none; }
.restore-tools { min-width: 44px; min-height: 44px; position: fixed; top: max(1rem, env(safe-area-inset-top)); right: max(1rem, env(safe-area-inset-right)); background: #312c37aa; color: white; border: 1px solid #fff5; border-radius: 12px; padding: .4rem .8rem; }
@media (max-width: 600px) {
  .reader-frame.attachments { flex-direction: column; }
  .attachment-list { flex: 0 0 min(32%, 160px); min-height: 0; }
  .scene-reader { height: 76dvh; }
  .reader-head { padding: .4rem; gap: .35rem; }
  .reader-head .reader-button { flex: 0 0 44px; min-height: 44px; font-size: 1.3rem; }
  .reader-head-label { display: none; }
  .reader-title h1 { white-space: normal; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; }
  .reader-title span { white-space: nowrap; }
  .reader-footer { padding: .4rem; }
  .reader-button, select { padding: .38rem .46rem; min-height: 40px; }
  .reader-controls { gap: .25rem; }
}
@media (max-width: 620px) and (orientation: portrait), (max-height: 480px) {
  .scene-reader:not(.full) { flex: 1 1 0; height: auto; min-height: 0; }
}
@media (max-width: 620px), (pointer: coarse), (max-height: 480px) {
  .reader-button, .reader-controls select, .reader-controls input { min-width: 44px; min-height: 44px; }
}
@media (max-height: 480px) {
  .scene-reader { min-height: 0; }
  .reader-head, .reader-footer { padding: .4rem; }
  .reader-controls { gap: .25rem; }
  .reader-controls input { width: clamp(55px, 10vw, 85px); }
  .reader-thumbnails { margin-bottom: .25rem; }
  .reader-thumb { height: 44px; flex-basis: 52px; }
  .reader-frame.attachments { flex-direction: row; }
}
@media (max-width: 360px) {
  .reader-navigation { column-gap: 2px; }
  .reader-progress { font-size: .8rem; word-spacing: -.12em; }
}
@media (max-height: 360px) and (min-width: 500px) {
  .reader-footer { display: flex; align-items: center; gap: .5rem; }
  .reader-thumbnails { flex: 0 0 112px; margin-bottom: 0; }
  .reader-controls { flex: 1; min-width: 0; }
  .reader-controls select { max-width: 37%; }
}
</style>
