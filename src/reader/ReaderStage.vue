<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowReactive, watch } from 'vue'
import type { SceneContent } from '../app/runtime'
import type { ViewportHint } from '../records/storage'
import ActionPage from './ActionPage.vue'
import { anchoredOffset, keep, keepSound, type StartingPosition, type Viewports } from './position'
import { centerPoint, followImage, followPage, observeViewport, restoreViewport, revealImage, viewportAt } from './viewport'
import { videoAction } from './session'
import { paintedBox } from './visibility'
import { frameInView, visualMedia, type ReaderAction, type ReaderPresentation, type ReadingDirection, type ReadingPosition } from './state'

const props = defineProps<{
  content: SceneContent
  index: number
  zoom: number
  mode: ReaderPresentation
  direction: ReadingDirection
  rtl: boolean
  recordKey: string
  positions?: Viewports
  initial?: StartingPosition
  track: boolean
  visitToken?: string
  appUrl?: string
  blocked: boolean
  hideTools: boolean
  repairing?: string
}>()
const emit = defineEmits<{
  select: [index: number]
  zoom: [value: number]
  move: [step: 1 | -1, event?: Event]
  visible: [item: ReaderAction, element: Element, hint?: ViewportHint]
  progress: [item: ReaderAction, element: Element, hint: ViewportHint]
  repair: [item: ReaderAction]
  toggle: []
  error: []
}>()

const { recordKey: key, positions } = props
const el = ref<HTMLElement>()
const pages = computed(() => props.content.actions)
const current = computed(() => pages.value[props.index])
const rows = computed(() => props.mode === 'single'
  ? [{ item: current.value, index: props.index }]
  : pages.value.map((item, index) => ({ item, index })))
const text = computed(() => current.value?.media && visualMedia(current.value.media.type) === 'text')
const video = computed(() => current.value && videoAction(current.value))
// A swipe can enter a paid scene. Leave room for scrolling, panning a
// zoomed image, selecting text and using the video controls.
const gestureAvailable = computed(() => !text.value && !video.value && props.zoom === 1 &&
  props.content.layout !== 'attachment' && props.mode !== 'cascade' &&
  (props.mode === 'single' || pages.value.length <= 3) && !props.repairing && !props.blocked)
const frames = shallowReactive(new Map<number, Element>())
const errors = shallowReactive(new Map<number, { retryable: boolean }>())
const failure = computed(() => errors.get(props.index))
const near = shallowReactive(new Set<number>())
const children = new Map<number, InstanceType<typeof ActionPage>>()
const playback = new Map<string, NonNullable<ReadingPosition['video']>>()
const frame = computed(() => frames.get(props.index))
const presentedZoom = computed(() => video.value || (props.mode === 'single' && errors.has(props.index)) ? 1 : props.zoom)
const width = computed(() => {
  // Large spreads remain inspectable instead of producing unreadable slivers.
  const panels = props.mode === 'multiply' ? Math.max(pages.value.length / 3, 1) : 1
  return text.value ? '100%' : (panels * presentedZoom.value * 100) + '%'
})
let restore = props.initial
const priorRatios = restore && 'spread' in restore ? restore.spread?.ratios : undefined
let checkpoint: (() => void) | undefined
let alignment: ReturnType<typeof followPage> | undefined
function releaseAnchor() {
  alignment?.stop()
  alignment = undefined
  if (restore && 'x' in restore) restore = undefined
}
if (restore?.video) playback.set(restore.action, restore.video)
let observer: IntersectionObserver | undefined
let gesture: { id: number; x: number; y: number; page: number; frame: Element; start: number } | undefined
let pendingScroll = 0
let pannedTo: number | undefined
let spreadLeft = 0
let spreadX = .5
let moving = false
let savedPan: { left: number; top: number } | undefined
let lastImagePan: typeof savedPan

function observePages() {
  observer?.disconnect()
  near.clear()
  if (!el.value || props.mode === 'single') return
  observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      const index = Number((entry.target as HTMLElement).dataset.page)
      if (entry.isIntersecting) near.add(index)
      else near.delete(index)
    }
  }, { root: el.value, rootMargin: '100% 100%' })
  for (const node of el.value.querySelectorAll('.reader-action')) observer.observe(node)
}

// Two neighbors can trade height or width in one frame without resizing
// the selected picture or its container. Follow the reader's chosen point.
function layoutChanged() {
  if (props.mode === 'single') return
  if (alignment) alignment.align()
  else if (props.mode === 'multiply' && el.value?.scrollLeft === spreadLeft) scrollToPage(true, spreadX)
}

function onReady(index: number, node: Element) {
  errors.delete(index)
  frames.set(index, node)
}
function failed(index: number, retryable: boolean) {
  if (index === props.index && el.value) {
    if (!errors.has(index)) savedPan = lastImagePan ?? { left: el.value.scrollLeft, top: el.value.scrollTop }
    emit('error')
  }
  errors.set(index, { retryable })
}
function visible() {
  return !props.blocked && !errors.has(props.index) && frameInView(frame.value)
}

watch([frame, () => props.mode], async ([node, mode], _, cleanup) => {
  const stage = el.value
  if (!stage || mode === 'cascade' || !(node instanceof HTMLImageElement || node instanceof HTMLCanvasElement)) return
  // A neighbor can already be decoded when the selection changes. Sample
  // after scrollToPage, before even a very quick turn of the device.
  await nextTick()
  if (stage.isConnected && node === frame.value && mode === props.mode) {
    cleanup(followImage(stage, node, () => { spreadLeft = stage.scrollLeft }))
  }
}, { flush: 'post' })

// A frame may arrive before paint, behind another surface, or outside the
// viewport. Observe only while waiting for this specific frame to be usable.
watch([frame, () => props.blocked, () => props.index], async ([node, blocked, index], _, cleanup) => {
  const stage = el.value
  if (!node || blocked || !stage) return
  const lifetime = new AbortController()
  const { signal } = lifetime
  let ticket = 0
  const mutation = new MutationObserver(schedule)
  const size = new ResizeObserver(schedule)
  function stop() {
    lifetime.abort()
    cancelAnimationFrame(ticket)
    mutation.disconnect()
    size.disconnect()
  }
  const sampling = new AbortController()
  cleanup(() => {
    stop()
    sampling.abort()
    checkpoint = undefined
  })
  const target = restore?.action === current.value.id ? restore : undefined
  if (target && 'x' in target) {
    alignment ??= restoreViewport(stage, node, target)
    restore = savedPan = undefined
  } else if (savedPan && props.mode === 'multiply') {
    // A failed cell and its neighbors can all change width during Retry.
    // Restore the chosen page in the new spread, never the old column offset.
    stage.scrollTop = savedPan.top
    savedPan = restore = undefined
    scrollToPage(true)
  } else if (target || savedPan) {
    const pan = savedPan ?? target!
    moving = true
    const width = !savedPan && target?.spread?.width
    const scale = width ? stage.clientWidth / width : 1
    stage.scrollTo(pan.left * scale, pan.top * scale)
    if (props.mode === 'cascade') scrollToPage(true)
    savedPan = restore = undefined
    await nextTick()
    moving = false
    if (signal.aborted) return
  }
  // A first decode at normal scale must stay where it was rendered.
  // Check for empty margins inherited from a magnified page.
  if (props.mode !== 'cascade' && props.zoom > 1) revealImage(stage, node)
  if (props.mode === 'multiply') spreadLeft = stage.scrollLeft
  function schedule() {
    if (signal.aborted || ticket) return
    ticket = requestAnimationFrame(() => {
      ticket = 0
      if (signal.aborted || frame.value !== node || index !== props.index || !visible()) return
      stop()
      alignment?.displayed()
      const sample = () => viewportAt(stage!, node!, current.value.id, props.direction, props.zoom)
      // A pan can cross several already decoded pages. Confirm the first
      // visible scene at once and coalesce subsequent page checkpoints.
      const settling = !!props.visitToken && pannedTo === index
      pannedTo = undefined
      emit('visible', current.value, node!, props.track && !settling ? sample() : undefined)
      if (!props.track) return
      checkpoint = observeViewport(stage!, node!, () => {
        if (props.blocked || frame.value !== node || index !== props.index || errors.has(index)) return
        const point = sample()
        if (point) emit('progress', current.value, node!, point)
      }, sampling.signal, settling)
    })
  }
  // Decoding or seeking may replace a blank video frame without a DOM change.
  if (node instanceof HTMLVideoElement) {
    for (const event of ['loadeddata', 'seeked', 'playing', 'timeupdate']) {
      node.addEventListener(event, schedule, { signal })
    }
  }
  window.addEventListener('scroll', schedule, { capture: true, passive: true, signal })
  window.visualViewport?.addEventListener('resize', schedule, { signal })
  window.visualViewport?.addEventListener('scroll', schedule, { signal })
  document.addEventListener('visibilitychange', schedule, { signal })
  mutation.observe(document.body, { subtree: true, childList: true, attributeFilter: ['style', 'class', 'open', 'hidden', 'aria-modal'] })
  size.observe(node)
  size.observe(stage)
  ticket = requestAnimationFrame(() => { ticket = 0; schedule() })
}, { flush: 'post' })

function pause() {
  gesture = undefined
  checkpoint?.()
  children.get(props.index)?.pause()
}
function snapshot() {
  const stage = el.value
  const item = current.value
  const action = item?.id
  if (!stage || !item || !action) return
  // A selected frame can already be painted before its normal observer
  // installs the checkpoint. The session still verifies actual visibility.
  const node = frame.value
  if (props.track && node && !props.blocked && !errors.has(props.index)) {
    const hint = viewportAt(stage, node, action, props.direction, props.zoom)
    if (hint) emit('progress', item, node, hint)
  }
  const video = children.get(props.index)?.snapshot() ?? playback.get(action)
  if (props.track) {
    if (props.visitToken) keepSound(key, props.visitToken, action, video)
    return
  }
  // Preserve placeholder geometry above a distant page without keeping decoded images.
  const spread = props.mode === 'single' ? undefined : {
    width: stage.clientWidth,
    ratios: pages.value.map((_, n) => children.get(n)?.shape || 1),
  }
  keep(key, {
    action, video, spread, direction: props.direction, zoom: props.zoom,
    top: stage.scrollTop, left: stage.scrollLeft,
  }, positions)
}

function discardScrollSample() {
  if (pendingScroll) cancelAnimationFrame(pendingScroll)
  pendingScroll = 0
}

function scrollToPage(keepPoint = false, x = .5) {
  // A pan sampled on the next animation frame must not overwrite a newer
  // explicit selection while its page still has placeholder geometry.
  if (!keepPoint) discardScrollSample()
  seek = undefined
  const stage = el.value
  if (!stage) return
  if (props.mode === 'single') { stage.scrollTo(0, 0); return }
  const page = stage.querySelector<HTMLElement>('[data-page="' + props.index + '"]')
  if (!page) return
  if (props.mode === 'cascade') {
    alignment?.stop()
    const hint = restore && 'x' in restore ? restore : undefined
    alignment = followPage(stage, page, keepPoint ? 'current' : hint)
    return
  }
  spreadX = x
  const box = paintedBox(frame.value ?? page)
  const clip = stage.getBoundingClientRect()
  const left = box.left + box.width * x - clip.left - clip.width / 2
  const top = box.top - clip.top - Math.max(0, (clip.height - box.height) / 2)
  // A no-op scrollBy during a native wheel animation can cancel its inertia.
  if (Math.abs(left) >= 1 || (!keepPoint && Math.abs(top) >= 1)) stage.scrollBy(left, keepPoint ? 0 : top)
  spreadLeft = stage.scrollLeft
}

// Percentage is based on the rendered scroll distance. Late page dimensions
// can change it without input, including for a scene with just one long page.
const percent = ref<number>()
let seek: { value: number; top: number } | undefined
function measureProgress() {
  const stage = el.value
  if (!stage || props.mode !== 'cascade') return
  const distance = stage.scrollHeight - stage.clientHeight
  const top = stage.scrollTop
  // Keep Home and End available when a long page would round to an endpoint.
  if (distance <= 1) percent.value = undefined
  else if (top <= 1) percent.value = 0
  else if (distance - top <= 1) percent.value = 100
  else percent.value = Math.min(99, Math.max(1, Math.round(top * 100 / distance)))
}
watch([el, () => props.mode], ([stage, mode], _, cleanup) => {
  percent.value = seek = undefined
  if (!stage || mode !== 'cascade') return
  const size = new ResizeObserver(() => {
    if (seek) applySeek(stage, seek.value)
    measureProgress()
  })
  size.observe(stage)
  if (stage.firstElementChild) size.observe(stage.firstElementChild)
  cleanup(() => size.disconnect())
  measureProgress()
}, { flush: 'post' })

// While new pages acquire their real sizes the requested percentage stays
// pinned. Return control to ordinary page tracking on the first manual scroll.
function applySeek(stage: HTMLElement, value: number) {
  stage.scrollTop = (stage.scrollHeight - stage.clientHeight) * value / 100
  seek = { value, top: stage.scrollTop }
}
function seekPercent(value: number) {
  const stage = el.value
  if (!stage || props.mode !== 'cascade' || props.blocked || !Number.isFinite(value)) return
  discardScrollSample()
  releaseAnchor()
  applySeek(stage, value)
  measureProgress()
}

function onScroll() {
  const root = el.value
  if (root && seek && Math.abs(root.scrollTop - Math.min(seek.top, root.scrollHeight - root.clientHeight)) > 1) {
    seek = undefined
  }
  measureProgress()
  const image = frame.value
  // A decode error can collapse the image before its error event. Remember
  // the last usable offsets instead of measuring the replacement message.
  if (el.value && image instanceof HTMLImageElement && image.naturalWidth && !errors.has(props.index)) {
    lastImagePan = { left: el.value.scrollLeft, top: el.value.scrollTop }
  }
  if (alignment && !alignment.scrolled()) {
    if (el.value) spreadLeft = el.value.scrollLeft
    return
  }
  if (moving || props.mode === 'single' || pendingScroll || props.blocked) return
  pendingScroll = requestAnimationFrame(() => {
    pendingScroll = 0
    const stage = el.value
    if (!stage || moving || props.blocked) return
    // At either end the selected page cannot be centered. Only a new
    // horizontal pan should let its neighbor take over the page number.
    if (props.mode === 'multiply') {
      if (stage.scrollLeft === spreadLeft) return
      releaseAnchor()
      spreadLeft = stage.scrollLeft
    }
    const box = stage.getBoundingClientRect()
    const center = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2)
    const page = center?.closest<HTMLElement>('[data-page]')
    if (!page || !stage.contains(page)) return
    const index = Number(page.dataset.page)
    if (props.mode === 'multiply') spreadX = centerPoint(stage, frames.get(index) ?? page)?.x ?? .5
    if (props.index !== index && (props.mode === 'cascade' || stage.scrollWidth > stage.clientWidth + 1)) {
      moving = true
      pannedTo = index
      emit('select', index)
      void nextTick(() => { moving = false })
    } else if (props.mode === 'cascade' && !seek && !alignment) {
      scrollToPage(true)
    }
  })
}

watch(() => props.index, () => {
  if (!moving) pannedTo = undefined
  releaseAnchor()
  gesture = restore = savedPan = lastImagePan = undefined
  if (!moving || (props.mode === 'cascade' && !seek)) scrollToPage(moving)
  if (errors.has(props.index)) emit('error')
}, { flush: 'post' })
watch([() => props.zoom, () => props.direction], async ([zoom], [priorZoom]) => {
  if (zoom !== priorZoom) releaseAnchor()
  await nextTick()
  if (props.mode === 'cascade' && !alignment) scrollToPage(true)
  checkpoint?.()
}, { flush: 'post' })
watch([() => props.mode, () => props.rtl], ([mode], [previous]) => {
  if (mode === previous && mode !== 'multiply') return
  releaseAnchor()
  if (mode !== previous) observePages()
  scrollToPage(mode === previous)
}, { flush: 'post' })

async function zoomTo(value: number, event?: WheelEvent) {
  const stage = el.value
  if (!stage || video.value || (props.blocked && event)) return
  const zoom = Math.min(4, Math.max(1, value))
  if (zoom === props.zoom) return
  const node = frame.value
  const before = node && paintedBox(node)
  const clip = stage.getBoundingClientRect()
  const x = event?.clientX ?? clip.left + clip.width / 2
  const y = event?.clientY ?? clip.top + clip.height / 2
  moving = true
  gesture = undefined
  emit('zoom', zoom)
  await nextTick()
  if (errors.has(props.index)) scrollToPage()
  else if (node?.isConnected && before) {
    const after = paintedBox(node)
    // The center of a two-page spread can lie in the gutter. In that
    // case zoom into the selected image, not a point in its margins.
    const left = props.mode === 'multiply' && (x < before.left || x > before.left + before.width)
      ? after.left + after.width / 2 - clip.left - clip.width / 2
      : anchoredOffset(x, before.left, before.width, after.left, after.width)
    stage.scrollBy(left, anchoredOffset(y, before.top, before.height, after.top, after.height))
    if (props.mode !== 'cascade' && zoom > 1) revealImage(stage, node)
  }
  if (props.mode === 'multiply') {
    spreadLeft = stage.scrollLeft
    spreadX = node ? centerPoint(stage, node)?.x ?? .5 : .5
  }
  moving = false
}

function wheel(event: WheelEvent) {
  if (!event.ctrlKey || video.value || !event.deltaY) return
  event.preventDefault()
  void zoomTo(props.zoom - Math.sign(event.deltaY) * .25, event)
}

function turn(step: 1 | -1, event?: Event) {
  if (props.blocked || props.zoom !== 1 || video.value) return
  if (pages.value[props.index + step]) emit('select', props.index + step)
  else if (gestureAvailable.value && visible() && el.value &&
           el.value.scrollWidth <= el.value.clientWidth + 1 && el.value.scrollHeight <= el.value.clientHeight + 1) {
    emit('move', step, event)
  }
}

function pageKey(step: 1 | -1, event?: Event) {
  const stage = el.value
  if (!stage || video.value) return
  const distance = step > 0 ? stage.scrollHeight - stage.clientHeight - stage.scrollTop : stage.scrollTop
  if (distance <= 1) return turn(step, event)
  if (props.mode !== 'cascade') releaseAnchor()
  stage.scrollBy(0, step * stage.clientHeight * .9)
}

// Keep file navigation for attachments. Home and End scroll within a single long text page.
function canSeekText() {
  const stage = el.value
  const node = frame.value
  return props.mode === 'single' && props.content.layout === 'text' && pages.value.length === 1 &&
    !props.repairing && !failure.value && node?.matches('.reader-text') && stage?.isConnected &&
    stage.contains(node) && stage.clientHeight > 0 && stage.scrollHeight > stage.clientHeight
}

function seekText(edge: 'Home' | 'End') {
  const stage = el.value
  if (!stage || props.blocked || !canSeekText() || document.querySelector('dialog[open], [aria-modal="true"]')) return
  // A loaded document can start with blank screens. Only the existing
  // visibility observer can confirm delivery after the reader scrolls.
  releaseAnchor()
  stage.scrollTop = edge === 'Home' ? 0 : stage.scrollHeight
  return true
}

function pointerDown(event: PointerEvent) {
  gesture = undefined
  const target = event.target as Element
  const stage = el.value
  if (!event.isPrimary || event.button !== 0 || !gestureAvailable.value || !stage || !frame.value ||
      !visible() || target.closest('button,a,input,select,video,.reader-message,.reader-video') ||
      stage.scrollWidth > stage.clientWidth + 1 || stage.scrollHeight > stage.clientHeight + 1) return
  gesture = { id: event.pointerId, x: event.clientX, y: event.clientY, page: props.index, frame: frame.value, start: event.timeStamp }
}

function pointerMove(event: PointerEvent) {
  if (!gesture || gesture.id !== event.pointerId) return
  const dx = Math.abs(event.clientX - gesture.x)
  const dy = Math.abs(event.clientY - gesture.y)
  if (dy > 12 && dy > dx * 0.55) gesture = undefined
}

function pointerUp(event: PointerEvent) {
  pointerMove(event)
  const start = gesture
  gesture = undefined
  if (!start || start.id !== event.pointerId || start.frame !== frame.value || start.page !== props.index ||
      !gestureAvailable.value || !visible() || event.timeStamp - start.start > 800) return
  const dx = event.clientX - start.x
  if (Math.abs(dx) >= 48) emit('move', (dx < 0) !== props.rtl ? 1 : -1, event)
}

function tap(event: MouseEvent) {
  const target = event.target as Element
  if (target.closest('a,button,video,.reader-message,.reader-video,.reader-text,.reader-rich')) return
  emit('toggle')
}

onMounted(() => {
  observePages()
  if (!restore || 'x' in restore) scrollToPage()
})
onBeforeUnmount(() => {
  releaseAnchor()
  snapshot()
  observer?.disconnect()
  discardScrollSample()
})
defineExpose({ pause, visible, failure, zoomTo, pageKey, canSeekText, seekText, turn, snapshot, scrollToPage, percent, seekPercent })
</script>

<template>
  <div ref="el" class="reader-stage" :class="{ swipe: gestureAvailable, paper: text }" @scroll.passive="onScroll"
       @pointerdown="pointerDown" @pointermove="pointerMove" @pointerup="pointerUp" @pointercancel="gesture = undefined"
       @wheel="wheel" @click="tap">
    <div class="reader-actions-view" :class="[mode, { rtl }]" :style="{ width, '--zoom': presentedZoom }">
      <ActionPage v-for="{ item, index: n } in rows" :key="item.id"
                  :ref="value => { if (value) children.set(n, value as InstanceType<typeof ActionPage>); else { children.delete(n); frames.delete(n) } }"
                  :item="item" :index="n" :near="Math.abs(n - index) <= 1 || near.has(n)" :zoom="zoom"
                  :app-url="appUrl" :initial="playback.get(item.id)" :initial-ratio="priorRatios?.[n]" :repairing="!!repairing"
                  :blocked="blocked || index !== n" :hide-tools="hideTools"
                  @layout="layoutChanged" @ready="onReady(n, $event)" @lost="frames.delete(n)" @error="failed(n, $event)"
                  @position="playback.set(item.id, $event)" @repair="emit('repair', item)" />
    </div>
  </div>
</template>

<style scoped>
.reader-stage {
  container-type: size;
  position: relative;
  width: 100%;
  height: 100%;
  min-height: 0;
  min-width: 0;
  overflow: auto;
  overscroll-behavior: contain;
  overflow-anchor: none;
  background: #131216;
  color: #f9f7fc;
}
.reader-stage.paper { color: var(--ink); background: var(--bg); }
.reader-stage.swipe { touch-action: pan-y pinch-zoom; }
.reader-actions-view { display: flex; min-width: 100%; min-height: 100%; align-items: stretch; }
.reader-actions-view.multiply { gap: 3px; }
.reader-actions-view.multiply.rtl { flex-direction: row-reverse; }
.reader-actions-view.cascade { display: block; }
.reader-actions-view.cascade :deep(.reader-action.failed) { min-height: min(100cqh, 320px); }
.reader-actions-view.multiply :deep(.reader-action.failed) { min-width: min(44cqw, 196px); }
</style>
