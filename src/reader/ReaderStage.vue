<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowReactive, watch } from 'vue'
import type { SceneContent } from '../app/runtime'
import ActionPage from './ActionPage.vue'
import { anchoredOffset, keep, recall, type Viewports } from './position'
import { videoAction } from './session'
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
  appUrl?: string
  blocked: boolean
  hideTools: boolean
  repairing?: string
}>()
const emit = defineEmits<{
  select: [index: number]
  zoom: [value: number]
  move: [step: 1 | -1]
  visible: [item: ReaderAction, element: Element]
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
let restore = recall(key, positions)
const priorRatios = restore?.spread?.ratios
if (restore?.video) playback.set(restore.action, restore.video)
let observer: IntersectionObserver | undefined
let gesture: { id: number; x: number; y: number; page: number; frame: Element; start: number } | undefined
let pendingScroll = 0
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
  cleanup(stop)
  if ((restore && current.value.id === restore.action) || savedPan) {
    const pan = savedPan ?? restore!
    moving = true
    const width = !savedPan && restore?.spread?.width
    const scale = width ? stage.clientWidth / width : 1
    stage.scrollTo(pan.left * scale, pan.top * scale)
    savedPan = restore = undefined
    await nextTick()
    moving = false
    if (signal.aborted) return
  }
  function schedule() {
    if (signal.aborted || ticket) return
    ticket = requestAnimationFrame(() => {
      ticket = 0
      if (signal.aborted || frame.value !== node || index !== props.index || !visible()) return
      stop()
      emit('visible', current.value, node!)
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
  children.get(props.index)?.pause()
}
function snapshot() {
  const stage = el.value
  const action = current.value?.id
  if (!stage || !action) return
  const video = children.get(props.index)?.snapshot() ?? playback.get(action)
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

function scrollToPage() {
  const stage = el.value
  if (!stage) return
  if (props.mode === 'single') { stage.scrollTo(0, 0); return }
  const page = stage.querySelector<HTMLElement>('[data-page="' + props.index + '"]')
  if (!page) return
  const box = page.getBoundingClientRect()
  const clip = stage.getBoundingClientRect()
  const left = box.left - clip.left - (clip.width - box.width) / 2
  const top = box.top - clip.top - Math.max(0, (clip.height - box.height) / 2)
  stage.scrollBy(left, top)
}

function onScroll() {
  const image = frame.value
  // A decode error can collapse the image before its error event. Remember
  // the last usable offsets instead of measuring the replacement message.
  if (el.value && image instanceof HTMLImageElement && image.naturalWidth && !errors.has(props.index)) {
    lastImagePan = { left: el.value.scrollLeft, top: el.value.scrollTop }
  }
  if (moving || props.mode === 'single' || pendingScroll || props.blocked) return
  pendingScroll = requestAnimationFrame(() => {
    pendingScroll = 0
    const stage = el.value
    if (!stage || moving || props.blocked) return
    const box = stage.getBoundingClientRect()
    const center = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2)
    const page = center?.closest<HTMLElement>('[data-page]')
    if (!page || !stage.contains(page)) return
    const index = Number(page.dataset.page)
    if (props.index !== index && (props.mode === 'cascade' || stage.scrollWidth > stage.clientWidth + 1)) {
      moving = true
      emit('select', index)
      void nextTick(() => { moving = false })
    }
  })
}

watch(() => props.index, () => {
  gesture = restore = savedPan = lastImagePan = undefined
  if (!moving) scrollToPage()
  if (errors.has(props.index)) emit('error')
}, { flush: 'post' })
watch(() => props.mode, () => {
  observePages()
  scrollToPage()
}, { flush: 'post' })

async function zoomTo(value: number, event?: WheelEvent) {
  const stage = el.value
  if (!stage || video.value || (props.blocked && event)) return
  const zoom = Math.min(4, Math.max(1, value))
  if (zoom === props.zoom) return
  const node = frame.value
  const before = node?.getBoundingClientRect()
  const clip = stage.getBoundingClientRect()
  const x = event?.clientX ?? clip.left + clip.width / 2
  const y = event?.clientY ?? clip.top + clip.height / 2
  moving = true
  gesture = undefined
  emit('zoom', zoom)
  await nextTick()
  if (errors.has(props.index)) scrollToPage()
  else if (node?.isConnected && before) {
    const after = node.getBoundingClientRect()
    stage.scrollBy(anchoredOffset(x, before.left, before.width, after.left, after.width),
      anchoredOffset(y, before.top, before.height, after.top, after.height))
  }
  moving = false
}

function wheel(event: WheelEvent) {
  if (!event.ctrlKey || video.value || !event.deltaY) return
  event.preventDefault()
  void zoomTo(props.zoom - Math.sign(event.deltaY) * .25, event)
}

function turn(step: 1 | -1) {
  if (props.blocked || props.zoom !== 1 || video.value) return
  if (pages.value[props.index + step]) emit('select', props.index + step)
  else if (gestureAvailable.value && visible() && el.value &&
           el.value.scrollWidth <= el.value.clientWidth + 1 && el.value.scrollHeight <= el.value.clientHeight + 1) {
    emit('move', step)
  }
}

function pageKey(step: 1 | -1) {
  const stage = el.value
  if (!stage || video.value) return
  const distance = step > 0 ? stage.scrollHeight - stage.clientHeight - stage.scrollTop : stage.scrollTop
  if (distance > 1) stage.scrollBy(0, step * stage.clientHeight * .9)
  else turn(step)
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
  if (Math.abs(dx) >= 48) emit('move', (dx < 0) !== props.rtl ? 1 : -1)
}

function tap(event: MouseEvent) {
  const target = event.target as Element
  if (target.closest('a,button,video,.reader-message,.reader-video,.reader-text,.reader-rich')) return
  emit('toggle')
}

onMounted(() => {
  observePages()
  if (!restore) scrollToPage()
  window.addEventListener('pagehide', snapshot)
})
onBeforeUnmount(() => {
  snapshot()
  observer?.disconnect()
  cancelAnimationFrame(pendingScroll)
  window.removeEventListener('pagehide', snapshot)
})
defineExpose({ pause, visible, failure, zoomTo, pageKey, turn, snapshot })
</script>

<template>
  <div ref="el" class="reader-stage" :class="{ swipe: gestureAvailable, paper: text }" @scroll.passive="onScroll"
       @pointerdown="pointerDown" @pointermove="pointerMove" @pointerup="pointerUp" @pointercancel="gesture = undefined"
       @wheel="wheel" @click="tap">
    <div class="reader-actions-view" :class="[mode, { rtl }]" :style="{ width, '--zoom': presentedZoom }">
      <ActionPage v-for="{ item, index: n } in rows" :key="item.id"
                  :ref="value => { if (value) children.set(n, value as InstanceType<typeof ActionPage>); else children.delete(n) }"
                  :item="item" :index="n" :near="Math.abs(n - index) <= 1 || near.has(n)" :zoom="zoom"
                  :app-url="appUrl" :initial="playback.get(item.id)" :initial-ratio="priorRatios?.[n]" :repairing="!!repairing"
                  :blocked="blocked || index !== n" :hide-tools="hideTools"
                  @ready="onReady(n, $event)" @lost="frames.delete(n)" @error="failed(n, $event)"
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
