<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { mediaIssue } from '../media/native-assets'
import { openVideo, prepareVideo } from '../media/video-bridge'
import { bindVideoSeek, seekClock, type SeekPreview } from './video-seek'
import Icon from '../ui/Icon.vue'
import { labels } from './labels'
import { hasPixels } from './visibility'
import type { MediaProblem, ReaderAction, ReadingPosition } from './state'

type Playback = NonNullable<ReadingPosition['video']>
type Feedback = MediaProblem | 'waiting' | 'stalled' | 'seeking' | 'seekFailed' | 'videoOffline'

const props = defineProps<{
  item: ReaderAction
  initial?: Playback
  title: string
  appUrl?: string
  blocked: boolean
  hideTools: boolean
}>()
const emit = defineEmits<{
  ready: [video: HTMLVideoElement]
  lost: []
  position: [state: Playback]
  error: [retryable: boolean]
}>()
const player = ref<HTMLVideoElement>()
const revision = ref(0)
const feedback = ref<Feedback>()
const retrying = ref(false)
const rate = ref(props.initial?.rate ?? 1)
const elapsed = ref(props.initial?.time ?? 0)
const ready = ref(false)
const rates = [.25, .5, .75, .8, 1, 1.2, 1.25, 1.5, 1.75, 2]
const message = computed(() => {
  const time = Math.floor(elapsed.value / 60) + ':' + String(Math.floor(elapsed.value % 60)).padStart(2, '0')
  return feedback.value && labels.value[feedback.value].replace('{time}', time)
})
const canRetry = computed(() => retrying.value || ['read', 'stalled', 'seekFailed'].includes(feedback.value ?? ''))
const permanent = computed(() => ['unsupported', 'corrupt', 'decode', 'assets'].includes(feedback.value ?? ''))
let events: AbortController | undefined
let stream: { controller: AbortController; url: string } | undefined
let failedRead = false
let objectUrl: string | undefined
let timeout: ReturnType<typeof setTimeout> | undefined
let hint: ReturnType<typeof setTimeout> | undefined
let awaiting: 'start' | 'buffer' | 'seek' | undefined
let previousTime = 0
let displayed = false
let seek: ReturnType<typeof bindVideoSeek> | undefined
const preview = ref<SeekPreview>()
const canSeek = computed(() => ready.value && !props.blocked && !retrying.value &&
  (!feedback.value || feedback.value === 'seeking' || feedback.value === 'waiting'))
let muted = props.initial?.muted
let volume = props.initial?.volume

function snapshot() {
  const el = player.value
  if (el && events && !events.signal.aborted) {
    if (ready.value && Number.isFinite(el.currentTime) && !el.error) elapsed.value = el.currentTime
    muted = el.muted
    volume = el.volume
  }
  return { time: elapsed.value, rate: rate.value, muted, volume }
}

function clearTimers() {
  clearTimeout(hint)
  clearTimeout(timeout)
  timeout = hint = undefined
}

function fail(reason: Feedback) {
  seek?.reset()
  clearTimers()
  awaiting = undefined
  retrying.value = false
  feedback.value = reason
  displayed = false
  emit('lost')
  emit('error', canRetry.value)
}

function buffering(reason: 'start' | 'buffer' | 'seek') {
  if (permanent.value || feedback.value === 'read' || feedback.value === 'stalled' || feedback.value === 'seekFailed') return
  if (reason === 'seek' || awaiting !== 'seek') awaiting = reason
  if (!navigator.onLine) {
    clearTimers()
    feedback.value = 'videoOffline'
    return
  }
  const show = () => { feedback.value = awaiting === 'seek' ? 'seeking' : 'waiting' }
  if (awaiting === 'buffer') show()
  else if (hint === undefined) hint = setTimeout(show, 300)
  // A player may emit many seeking/waiting events for one drag. Keep a single
  // deadline and always retry its latest position, even while paused.
  timeout ??= setTimeout(() => fail(awaiting === 'seek' ? 'seekFailed' : 'stalled'), 15_000)
}

function pause() {
  seek?.reset()
  player.value?.pause()
  emit('position', snapshot())
}

function detach() {
  clearTimers()
  events?.abort()
  stream?.controller.abort()
  stream = undefined
  failedRead = false
  const el = player.value
  if (el) {
    el.pause()
    el.removeAttribute('src')
    el.load()
  }
  ready.value = displayed = false
  awaiting = undefined
}

async function attach() {
  const el = player.value
  if (!el) return
  events = new AbortController()
  const { signal } = events
  const listen = (name: string, fn: () => void) => el.addEventListener(name, fn, { signal })
  const item = props.item
  seek = bindVideoSeek(el, signal, () => player.value === el && item === props.item && canSeek.value,
    value => { preview.value = value })
  // Restore sound before the new stream can play. Some devices own their volume.
  if (volume !== undefined && volume !== el.volume) {
    try { el.volume = volume } catch { /* System volume only. */ }
  }
  if (muted !== undefined) el.muted = muted
  let lastRate = el.playbackRate
  // WebKit can unmute on playback at a non-default rate and on speed changes.
  // Leave explicit native mute/unmute events alone at a steady playback rate.
  function preserveMute() {
    if (muted && el && !el.muted) el.muted = true
  }
  listen('volumechange', () => {
    if (el.playbackRate !== lastRate) preserveMute()
    emit('position', snapshot())
  })
  let firstMetadata = true
  let resumingStream = false

  function decoded(composited = false) {
    if (signal.aborted || !el || failedRead || el.error || el.seeking || el.readyState < 2 ||
        !el.videoWidth || !el.videoHeight) return
    // Some browsers never notify video frame callbacks while paused.
    if (!displayed && !composited && !hasPixels(el)) return
    clearTimers()
    resumingStream = false
    awaiting = undefined
    feedback.value = undefined
    if (retrying.value) {
      retrying.value = false
      el.focus({ preventScroll: true })
    }
    if (!displayed) {
      displayed = true
      emit('ready', el)
    }
  }

  // WebKit may reject even a valid worker response on a disconnected decoder.
  // Replace only the element once, retaining the URL, grant and retry budget.
  async function reconnect() {
    if (!el || props.blocked || document.hidden) return fail('read')
    events?.abort()
    ready.value = displayed = false
    emit('lost')
    el.pause()
    el.removeAttribute('src')
    revision.value++
    await nextTick()
    if (!player.value || failedRead) return
    if (props.blocked || document.hidden) return fail('read')
    await attach()
  }

  listen('emptied', () => {
    // Ignore reset-to-zero time/rate events until metadata can restore them.
    ready.value = false
    firstMetadata = true
  })
  listen('loadedmetadata', () => {
    if (!firstMetadata || el.error) return
    firstMetadata = false
    ready.value = true
    el.playbackRate = rate.value
    const time = elapsed.value
    if (time > 0 && Number.isFinite(el.duration)) el.currentTime = Math.min(time, el.duration)
  })
  listen('play', () => {
    if (el.playbackRate !== 1) preserveMute()
    if (props.blocked || document.hidden || document.querySelector('dialog[open]')) pause()
  })
  listen('ratechange', () => {
    if (el.playbackRate !== lastRate) preserveMute()
    lastRate = el.playbackRate
    if (ready.value && el.playbackRate > 0 && Number.isFinite(el.playbackRate)) {
      rate.value = el.playbackRate
      emit('position', snapshot())
    }
  })
  listen('pause', () => { emit('position', snapshot()) })
  listen('seeking', () => {
    emit('position', snapshot())
    buffering('seek')
  })
  listen('waiting', () => buffering('buffer'))
  listen('timeupdate', () => {
    if (!ready.value || el.seeking || el.error) return
    const progress = el.currentTime
    if (progress !== previousTime) {
      previousTime = progress
      emit('position', snapshot())
      if (awaiting) decoded()
    }
  })
  for (const name of ['loadeddata', 'seeked', 'playing', 'canplay']) listen(name, () => decoded())
  listen('error', () => {
    if (failedRead) return
    const code = el.error?.code
    if (code === MediaError.MEDIA_ERR_NETWORK && !navigator.onLine) {
      pause()
      displayed = false
      emit('lost')
      buffering('buffer')
      return
    }
    if (code === MediaError.MEDIA_ERR_SRC_NOT_SUPPORTED && resumingStream && awaiting) return reconnect()
    fail(code === MediaError.MEDIA_ERR_NETWORK ? 'read' :
      code === MediaError.MEDIA_ERR_DECODE ? 'decode' : 'unsupported')
  })
  window.addEventListener('offline', () => { if (awaiting) buffering(awaiting) }, { signal })
  window.addEventListener('online', () => {
    if (awaiting && feedback.value === 'videoOffline') {
      feedback.value = undefined
      if (el.error?.code === MediaError.MEDIA_ERR_NETWORK) return reconnect()
      resumingStream = displayed && !!props.item.video
      buffering(awaiting)
    }
  }, { signal })
  navigator.serviceWorker?.addEventListener('controllerchange', () => {
    if (props.item.video) { failedRead = true; fail('read') }
  }, { signal })

  if (typeof el.requestVideoFrameCallback === 'function') {
    const ticket = el.requestVideoFrameCallback(() => decoded(true))
    signal.addEventListener('abort', () => el.cancelVideoFrameCallback(ticket), { once: true })
  }
  buffering('start')
  try {
    el.preload = 'metadata'
    if (stream) el.src = stream.url
    else if (props.item.video) {
      if (retrying.value) await prepareVideo(signal, props.item.video.type)
      signal.throwIfAborted()
      const controller = new AbortController()
      const url = openVideo(props.item.video, controller.signal, error => {
        if (controller.signal.aborted) return
        failedRead = true
        fail(mediaIssue(error))
      })
      stream = { controller, url }
      el.src = url
    } else if (props.item.media) {
      objectUrl ??= URL.createObjectURL(props.item.media)
      if (el.src === objectUrl) el.load()
      else el.src = objectUrl
    } else fail('unsupported')
  } catch (error) {
    if (!signal.aborted) fail(mediaIssue(error))
  }
}

async function reload() {
  if (!canRetry.value || retrying.value || props.blocked) return
  pause()
  emit('lost')
  retrying.value = true
  feedback.value = 'waiting'
  if (!props.item.video && player.value) {
    // A local Blob may reuse its own URL. Remote ranges always get a fresh
    // element and worker token so the decoder cannot reuse a revoked stream.
    events?.abort()
    clearTimers()
    ready.value = displayed = false
    awaiting = undefined
    await attach()
    return
  }
  detach()
  revision.value++
  await nextTick()
  await attach()
}

function nudge(event: MouseEvent, amount: number) {
  // WebKit does not always focus a clicked button.
  const button = event.currentTarget as HTMLButtonElement
  button.focus({ preventScroll: true })
  seek?.nudge(amount)
}

function changeSpeed() {
  if (player.value) player.value.playbackRate = rate.value
}

watch(() => props.blocked, blocked => { if (blocked) pause() }, { flush: 'sync' })
onMounted(attach)
onBeforeUnmount(() => {
  pause()
  detach()
  if (objectUrl) URL.revokeObjectURL(objectUrl)
})
defineExpose({ pause, snapshot })
</script>

<template>
  <div class="reader-video">
    <video :key="revision" ref="player" :aria-label="title" controls playsinline preload="metadata"
           controlslist="nodownload" disablepictureinpicture />
    <div v-if="message" class="video-feedback">
      <p role="status">{{ message }}</p>
      <button v-if="canRetry" class="button tonal" :aria-disabled="retrying" @click="reload">
        {{ labels.reloadVideo }}
      </button>
      <a v-else-if="permanent && appUrl && feedback !== 'assets'" class="button tonal" :href="appUrl" target="_blank" rel="noopener noreferrer">
        {{ labels.app }}
      </a>
    </div>
    <div v-if="preview && !message" class="video-feedback video-seek" aria-hidden="true">
      <p><strong>{{ preview.delta > 0 ? '+' : '' }}{{ preview.delta }} s</strong><br>
        {{ seekClock(preview.time) }} / {{ seekClock(preview.duration) }}</p>
    </div>
    <div v-show="!hideTools" class="video-extra">
      <button class="icon-button" :aria-label="labels.rewind" aria-keyshortcuts=", Control+,"
              :title="labels.rewind + ' (,) · ' + labels.rewind30 + ' (Ctrl+,)'"
              :disabled="!canSeek" @click="nudge($event, -5)">
        <Icon name="previous" :size="19" />5
      </button>
      <select v-model.number="rate" :aria-label="labels.speed" :title="labels.speed" @change="changeSpeed">
        <option v-for="choice of rates" :key="choice" :value="choice">{{ choice }}×</option>
      </select>
      <button class="icon-button" :aria-label="labels.forward" aria-keyshortcuts=". Control+."
              :title="labels.forward + ' (.) · ' + labels.forward30 + ' (Ctrl+.)'"
              :disabled="!canSeek" @click="nudge($event, 5)">
        5<Icon name="next" :size="19" />
      </button>
    </div>
  </div>
</template>

<style scoped>
.reader-video {
  position: relative;
  display: grid;
  grid-template-rows: minmax(0, 1fr) auto;
  width: 100%;
  height: 100cqh;
  min-width: 0;
  background: #09090b;
  color: #fff;
  color-scheme: dark;
}
video { display: block; width: 100%; height: 100%; min-height: 0; object-fit: contain; }
.single video, .cascade video { touch-action: pan-y pinch-zoom; }
.video-seek { font-variant-numeric: tabular-nums; }
.video-seek strong { font-size: 18px; }
.video-extra { display: flex; align-items: center; justify-content: center; gap: 20px; min-height: 44px; }
.video-extra .icon-button { width: 54px; gap: 0; font-variant-numeric: tabular-nums; font-size: 13px; }
select { padding-inline: 8px; min-height: 44px; border-radius: 8px; background: #2d2933; }
.video-feedback {
  position: absolute;
  inset: 0 8px 44px;
  display: flex;
  margin: auto;
  gap: 8px;
  align-items: center;
  justify-content: center;
  height: fit-content;
  max-height: 100%;
  flex-wrap: wrap;
  pointer-events: none;
}
.video-feedback p { background: #18171beb; padding: 8px 12px; font-size: 14px; border-radius: 9px; text-align: center; }
.video-feedback .button { pointer-events: auto; }
</style>
