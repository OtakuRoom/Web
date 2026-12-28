<script setup lang="ts">
import { computed, nextTick, ref, shallowRef, watch } from 'vue'
import { t } from '../locales'
import { checkDimensions } from '../media/images'
import { mediaIssue, waitForNativeAsset } from '../media/native-assets'
import Icon from '../ui/Icon.vue'
import { labels } from './labels'
import { videoAction } from './session'
import { canRetryPage, visualMedia, type MediaProblem, type ReaderAction, type ReadingPosition } from './state'
import VideoPlayer from './VideoPlayer.vue'
import { hasDisplayableText, hasPixels } from './visibility'

const props = defineProps<{
  item: ReaderAction
  index: number
  near: boolean
  appUrl?: string
  initial?: ReadingPosition['video']
  initialRatio?: number
  blocked: boolean
  hideTools: boolean
  repairing: boolean
  zoom: number
}>()
const emit = defineEmits<{
  layout: []
  ready: [element: Element]
  lost: []
  error: [retryable: boolean]
  repair: []
  position: [value: NonNullable<ReadingPosition['video']>]
}>()
const player = ref<InstanceType<typeof VideoPlayer>>()
const layer = shallowRef<typeof import('./CanvasLayer.vue')['default']>()
const textElement = ref<HTMLElement>()
const body = ref('')
const rich = ref(false)
const uri = ref('')
const issue = ref<MediaProblem | 'blank'>()
const retryable = computed(() => canRetryPage(issue.value))
const decoded = ref(false)
const title = computed(() => props.item.label || labels.value.page.replace('{n}', String(props.index + 1)))
const shape = ref(props.initialRatio ?? 0)
let deadline: ReturnType<typeof setTimeout> | undefined

function watchDecode(signal: AbortSignal) {
  deadline = setTimeout(() => {
    if (!document.hidden) fail('decode')
    else document.addEventListener('visibilitychange', () => {
      if (!decoded.value && !issue.value) watchDecode(signal)
    }, { once: true, signal })
  }, 15_000)
}
const hint = computed(() => {
  const ratio = shape.value || 1
  return { '--ratio': ratio, '--height': (100 / ratio) + 'cqw' }
})

watch([shape, issue], () => emit('layout'), { flush: 'post' })

function fail(reason: MediaProblem | 'blank') {
  clearTimeout(deadline)
  issue.value = reason
  decoded.value = false
  emit('lost')
  emit('error', retryable.value)
}

function ready(element: Element) {
  if (issue.value || !props.near || !element.isConnected) return
  clearTimeout(deadline)
  decoded.value = true
  emit('ready', element)
}

async function imageLoaded(event: Event) {
  const el = event.currentTarget as HTMLImageElement
  if (el.src !== uri.value) return
  try {
    checkDimensions(el.naturalWidth, el.naturalHeight)
    shape.value = el.naturalWidth / el.naturalHeight
    if (el.naturalWidth === 1 && el.naturalHeight === 1) return fail('blank')
    await el.decode()
    if (!el.isConnected || el.src !== uri.value) return
    if (!hasPixels(el)) return fail('blank')
    ready(el)
  } catch { if (el.isConnected && el.src === uri.value) fail('decode') }
}

watch([() => props.item, () => props.near], async ([item, near], _, cleanup) => {
  issue.value = item.problem
  decoded.value = false
  body.value = uri.value = ''
  emit('lost')
  if (!near) return
  if (item.problem) return fail(item.problem)
  if (videoAction(item)) return

  const task = new AbortController()
  const { signal } = task
  cleanup(() => {
    clearTimeout(deadline)
    task.abort()
    if (uri.value) URL.revokeObjectURL(uri.value)
  })
  try {
    if (item.canvas) {
      const size = item.canvas.config.canvasSize
      if (size) shape.value = size.width / size.height
      const loaded = await waitForNativeAsset(import('./CanvasLayer.vue'), signal)
      if (!signal.aborted) {
        layer.value = loaded.default
        watchDecode(signal)
      }
      return
    }
    const blob = item.media
    if (!blob) return fail('unsupported')
    const kind = visualMedia(blob.type)
    if (kind === 'image') {
      uri.value = URL.createObjectURL(blob)
      watchDecode(signal)
      return
    }
    if (kind !== 'text') return fail('unsupported')
    if (blob.size > 2 * 1024 * 1024) return fail('corrupt')
    const text = new TextDecoder('utf-8', { fatal: true }).decode(await blob.arrayBuffer())
    if (signal.aborted) return
    rich.value = !/^text\/plain\b/i.test(blob.type)
    if (rich.value) {
      const { sanitizeReadingText } = await waitForNativeAsset(import('./text'), signal)
      if (signal.aborted) return
      body.value = sanitizeReadingText(text, blob.type)
    } else body.value = text
    await nextTick()
    if (signal.aborted) return
    const el = textElement.value
    // A valid document can open on blank lines. The stage verifies the visible
    // text after layout and on subsequent scrolling before recording delivery.
    if (!el || !hasDisplayableText(el.textContent)) return fail('blank')
    ready(el)
  } catch (error) {
    if (!signal.aborted) fail(mediaIssue(error) === 'assets' ? 'assets' : 'decode')
  }
}, { immediate: true })

defineExpose({ shape, pause: () => player.value?.pause(), snapshot: () => player.value?.snapshot() })
</script>

<template>
  <div class="reader-action" :class="{ failed: issue, distant: !near }" :style="hint" :data-page="index">
    <div v-if="issue && near" class="reader-message">
      <p role="status">{{ labels[issue] }}</p>
      <button v-if="retryable" class="button tonal"
              :aria-disabled="repairing" @click="!repairing && emit('repair')">
        <span v-if="repairing" class="spinner" /><Icon v-else name="retry" :size="17" />{{ labels.reload }}
      </button>
      <a v-else-if="appUrl && issue !== 'assets'" :href="appUrl" tabindex="0" class="button" target="_blank" rel="noopener noreferrer">{{ labels.app }}</a>
    </div>
    <template v-else-if="near">
      <VideoPlayer v-if="videoAction(item)" ref="player" :item="item" :title="title" :app-url="appUrl"
                   :blocked="blocked" :initial="initial" :hide-tools="hideTools"
                   @ready="ready" @position="emit('position', $event)" @error="emit('error', $event)" @lost="emit('lost')" />
      <template v-else>
        <img v-if="uri" :key="uri" :src="uri" :alt="title" decoding="async" draggable="false"
             @load="imageLoaded" @error="fail('decode')">
        <component :is="layer" v-else-if="item.canvas && layer" :scene="item.canvas" :label="title"
                   :zoom="zoom" @ready="ready" @error="fail('decode')" />
        <article v-else-if="body && rich" ref="textElement" class="reader-rich" v-html="body" />
        <article v-else-if="body" ref="textElement" class="reader-text">{{ body }}</article>
        <span v-if="!decoded" class="spinner" role="status" :aria-label="t.loading" />
      </template>
    </template>
  </div>
</template>

<style scoped>
.reader-action {
  display: grid;
  place-items: center;
  position: relative;
  min-width: 0;
  flex: 1 1 0;
  grid-template-columns: minmax(0, 1fr);
}
.multiply .reader-action { flex-grow: calc(var(--ratio) * 100); }
.reader-action > img {
  width: 100%;
  height: auto;
  max-height: calc(100cqh * var(--zoom));
  object-fit: contain;
  user-select: none;
  -webkit-user-drag: none;
}
.reader-action > .shared-canvas { width: min(100%, calc(100cqh * var(--zoom) * var(--ratio))); }
.cascade .reader-action > img { max-height: none; }
.cascade .reader-action > .shared-canvas { width: 100%; }
.cascade .reader-action:not(.failed) { min-height: calc(var(--height) * var(--zoom)); }
.reader-action > .spinner { position: absolute; }
.reader-action:has(.reader-text, .reader-rich) { align-items: start; background: var(--bg); }
.reader-text, .reader-rich {
  width: min(100%, 46em);
  color: var(--ink);
  margin: auto;
  padding: 1.4em clamp(14px, 4vw, 38px) 3em;
  font-size: calc(1.1rem * var(--zoom));
  line-height: 1.85;
  overflow-wrap: anywhere;
}
.reader-text { white-space: pre-wrap; }
.reader-rich :deep(p) { margin-block-end: 1em; }
.reader-rich :deep(pre) { white-space: pre-wrap; }
.reader-rich :deep(blockquote) { border-inline-start: .2em solid var(--primary); margin-inline: 0; padding-inline-start: 1em; }
.reader-rich :deep(table) { display: block; overflow: auto; border-collapse: collapse; max-width: 100%; }
.reader-rich :deep(:is(td, th)) { border: 1px solid var(--line); padding: .35em; }
.reader-rich :deep(:is(h1,h2,h3,h4,h5,h6)) { margin: 1em 0 .5em; font-size: 1.18em; }
.reader-rich :deep(h1) { font-size: 1.4em; }
.reader-message {
  background: var(--surface);
  color: var(--ink);
  border-radius: 12px;
  display: grid;
  justify-items: center;
  max-width: min(100%, 90cqw);
  text-align: center;
  padding: 12px;
  gap: 8px;
  font-size: .95rem;
}
.reader-message > * { min-width: 0; }
.cascade .reader-message { position: sticky; inset-inline: 6px; }
.multiply .reader-message { position: sticky; inset-block: 6px; }
.reader-message .button { padding: 6px 10px; }
</style>
