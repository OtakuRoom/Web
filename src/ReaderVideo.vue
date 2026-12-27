<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { locale, t } from './i18n'
import { onReadingPause } from './reader-state'
import { openVideo } from './media/video-bridge'
import type { VideoFile } from './media/video-range'
import { CorruptMediaError } from './media/native-assets'

// The scene owns this object URL. A retry must never request access again.
const props = defineProps<{ src?: string; file?: VideoFile; position?: {time:number; rate:number}; label?: string; poster?: string; clientLink?: string }>()
const emit = defineEmits<{ ready: []; error: [] }>()
const messages = {
  en: { seeking: (at:string) => `Seeking to ${at}…`, stalled: (at:string) => `Couldn’t load the frame at ${at}.`, offline: 'Loading will resume when you’re online.', waiting: 'Buffering video…', timeout: 'The video is taking too long to load.', failed: 'This video could not be decoded.', retry: 'Reload video' },
  cn: { seeking: (at:string) => `正在定位到 ${at}…`, stalled: (at:string) => `未能加载 ${at} 的画面。`, offline: '联网后继续加载。', waiting: '正在缓冲视频…', timeout: '视频加载超时。', failed: '无法解码此视频。', retry: '重新加载视频' },
  tw: { seeking: (at:string) => `正在定位至 ${at}…`, stalled: (at:string) => `無法載入 ${at} 的畫面。`, offline: '連線後繼續載入。', waiting: '正在緩衝影片…', timeout: '影片載入逾時。', failed: '無法解碼此影片。', retry: '重新載入影片' },
  ja: { seeking: (at:string) => `${at} に移動中…`, stalled: (at:string) => `${at} の映像を読み込めませんでした。`, offline: 'オンラインに戻ると読み込みを再開します。', waiting: '動画をバッファリング中…', timeout: '動画の読み込みがタイムアウトしました。', failed: 'この動画をデコードできません。', retry: '動画を再読み込み' },
}
const text = computed(() => messages[locale.value])
const video = ref<HTMLVideoElement>()
const url = ref<string>()
let stream: AbortController | undefined
let readFailure: 'read' | 'corrupt' | undefined
function attach() {
  stream?.abort()
  readFailure = undefined
  stream = new AbortController()
  url.value = props.file ? openVideo(props.file, stream.signal, error => {
    readFailure = error instanceof CorruptMediaError ? 'corrupt' : 'read'
  }) : props.src
}
const retryButton = ref<HTMLButtonElement>()
const client = ref<HTMLAnchorElement>()
const retrying = ref(false)
const life = new AbortController()
const status = ref<'loading' | 'waiting' | 'timeout' | 'failed' | 'read' | 'corrupt' | 'unsupported' | 'ready'>('loading')
const failed = computed(() => status.value === 'corrupt' || status.value === 'failed' || status.value === 'read' || status.value === 'unsupported')
const controlsUnavailable = computed(() => failed.value || status.value === 'timeout')
const rates = [.5, .75, 1, 1.25, 1.5, 2]
const rate = ref(1)
let position = 0
let firstFrame = false
let stalledAt = 0
let timer: ReturnType<typeof setTimeout> | undefined
let reveal: ReturnType<typeof setTimeout> | undefined
const showSeek = ref(false)
const target = ref<number>()
const offline = ref(!navigator.onLine)
const progress = computed(() => {
  const state = status.value
  if (state === 'loading') return t.value.loadingContent
  if (state === 'unsupported') return t.value.unsupportedMedia
  if (state === 'read') return t.value.readFailed
  if (state === 'corrupt') return t.value.corruptMedia
  if (state === 'ready') return ''
  if (state === 'waiting' && offline.value && props.file) return text.value.offline
  if (target.value !== undefined && (state === 'waiting' || state === 'timeout')) {
    const seconds = Math.floor(target.value)
    const at = `${Math.floor(seconds/60)}:${String(seconds%60).padStart(2,'0')}`
    return state === 'waiting' ? text.value.seeking(at) : text.value.stalled(at)
  }
  return text.value[state]
})

function clearTimers() {
  clearTimeout(timer)
  clearTimeout(reveal)
  timer = reveal = undefined
  showSeek.value = false
}

function wait(state: 'loading' | 'waiting') {
  if (state === 'loading') {
    clearTimers()
    target.value = undefined
  }
  if (state === 'waiting' && status.value !== state) stalledAt = video.value?.currentTime ?? 0
  status.value = state
  // Repeated waiting / seeking events belong to one outstanding frame.
  if (timer !== undefined) return
  timer = setTimeout(() => {
    timer = undefined
    if (offline.value && props.file && status.value === 'waiting') return
    position = target.value ?? (video.value?.currentTime || position)
    status.value = 'timeout'
    pause()
    stream?.abort()
  }, 15_000)
}

function seeking() {
  const player = video.value
  if (!player || controlsUnavailable.value) return
  target.value = player.currentTime
  wait('waiting')
  reveal ??= setTimeout(() => { showSeek.value = true }, 300)
}

function connectionChanged() {
  offline.value = !navigator.onLine
  if (!offline.value && status.value === 'waiting') wait('waiting')
}

// Some WebKit players resume advancing without another playing/canplay.
function progressed() {
  const player = video.value
  if (status.value === 'waiting' && target.value === undefined && player &&
      !player.paused && player.currentTime > stalledAt) available()
}

function available() {
  const player = video.value
  if (!player || controlsUnavailable.value || player.seeking || player.error ||
      player.readyState < HTMLMediaElement.HAVE_CURRENT_DATA || !player.videoWidth) return
  clearTimers()
  target.value = undefined
  status.value = 'ready'
  if (!firstFrame) {
    firstFrame = true
    emit('ready')
  }
}

function error() {
  const cause = video.value?.error
  if (!cause || controlsUnavailable.value) return
  clearTimers()
  firstFrame = false
  status.value = readFailure ?? (cause.code === MediaError.MEDIA_ERR_SRC_NOT_SUPPORTED ? 'unsupported' :
    cause.code === MediaError.MEDIA_ERR_NETWORK ? 'read' : 'failed')
  emit('error')
}

function seek(seconds: number) {
  const player = video.value
  if (player && Number.isFinite(player.duration)) {
    player.currentTime = Math.max(0, Math.min(player.duration, player.currentTime + seconds))
  }
}

function restore() {
  const player = video.value
  if (!player || controlsUnavailable.value) return
  // Metadata alone is not a paid frame. A browser may wait for Play before
  // decoding one, especially on mobile or in data-saver mode.
  if (props.file && player.paused && !position && !player.seeking && target.value === undefined) {
    clearTimers()
    status.value = 'ready'
  }
  player.playbackRate = rate.value
  if (position && Number.isFinite(player.duration)) player.currentTime = Math.min(position, player.duration)
  position = 0
}

function retry() {
  const player = video.value
  if (!player || retrying.value) return
  retrying.value = true
  if (status.value !== 'timeout' && player.currentTime > 0) position = player.currentTime
  player.pause()
  readFailure = undefined
  player.defaultPlaybackRate = rate.value
  wait('loading')
  if (props.file) attach()
  else player.load()
}
// Keep Retry focused and unavailable during the read. Repeated failure leaves it
// in place; only replace its focus when it is actually removed.
watch(status, state => {
  if (!retrying.value || state === 'loading' || state === 'waiting') return
  const focused = retryButton.value === document.activeElement
  retrying.value = false
  if (focused && (state === 'ready' || state === 'unsupported')) {
    void nextTick(() => (state === 'ready' ? video.value : client.value)?.focus({ preventScroll: true }))
  }
})

function pause() { video.value?.pause() }
function pauseWhenCovered() {
  if (document.hidden || document.querySelector('dialog[open], .account-popover, .reader-options[open]')) pause()
}
watch([() => props.src, () => props.file], () => {
  attach()
  pause()
  retrying.value = false
  rate.value = props.position?.rate ?? 1
  position = props.position?.time ?? 0
  firstFrame = false
  wait('loading')
}, { immediate: true })
onMounted(() => {
  // Use the reader's existing overlay events without requiring a network for
  // playback of an already authorized, local object URL.
  onReadingPause(pauseWhenCovered, life.signal)
  pauseWhenCovered()
  window.addEventListener('pagehide', pause, { signal: life.signal })
  window.addEventListener('offline', connectionChanged, { signal: life.signal })
  window.addEventListener('online', connectionChanged, { signal: life.signal })
})
onBeforeUnmount(() => {
  life.abort()
  stream?.abort()
  clearTimers()
  pause()
  video.value?.removeAttribute('src')
  video.value?.load()
})
</script>

<template>
  <div class="reader-video" @keydown="$event.key !== 'Escape' && $event.stopPropagation()">
    <div class="video-frame">
      <video :key="url" ref="video" :src="url" :poster="status === 'loading' ? poster : undefined" :aria-label="label || t.video" :inert="controlsUnavailable" controls playsinline :preload="file ? 'metadata' : 'auto'"
        @loadedmetadata="restore" @loadeddata="available" @canplay="available" @playing="available" @timeupdate="progressed" @seeking="seeking" @seeked="available"
        @waiting="status === 'ready' && wait('waiting')" @error="error" @play="pauseWhenCovered"
        @ratechange="video && status !== 'loading' && !controlsUnavailable && (rate = video.playbackRate)" />
      <div v-if="status !== 'ready' && (status !== 'waiting' || target === undefined || showSeek || retrying)" class="video-feedback" :class="{ failed }">
        <span role="status">{{ progress }}</span>
        <a v-if="(status === 'unsupported' || status === 'corrupt') && clientLink" ref="client" class="reader-button" :href="clientLink">{{ t.openClient }}</a>
        <button v-else-if="retrying || status === 'failed' || status === 'read' || status === 'timeout'" ref="retryButton" type="button" :aria-disabled="retrying || undefined" :aria-busy="retrying" @click="retry">{{ text.retry }}</button>
      </div>
    </div>
    <div class="video-extra" :class="{ unavailable: controlsUnavailable }" :inert="controlsUnavailable">
      <button type="button" class="reader-button" :disabled="status === 'loading'" :aria-label="t.seekBack5" @click="seek(-5)">−5s</button>
      <button type="button" class="reader-button" :disabled="status === 'loading'" :aria-label="t.seekForward5" @click="seek(5)">+5s</button>
      <select v-model.number="rate" :aria-label="t.playbackSpeed" @change="video && (video.playbackRate = rate)">
        <option v-for="value in rates" :key="value" :value="value">{{ value }}×</option>
        <option v-if="!rates.includes(rate)" :value="rate">{{ rate }}×</option>
      </select>
    </div>
  </div>
</template>

<style scoped>
.reader-video {
  width: min(100%, 80rem); height: 100cqh; min-width: 0;
  display: grid; grid-template-rows: minmax(0, 1fr) auto; grid-template-columns: minmax(0, 1fr);
}
.video-frame { position: relative; min-height: 0; background: #000; }
video { display: block; width: 100%; height: 100%; object-fit: contain; }
.video-feedback {
  position: absolute; inset: 0 0 auto; padding: .5rem;
  display: flex; flex-wrap: wrap; justify-content: center; align-items: center; gap: .5rem;
  background: #0c0a10d9; color: #f2edf5; font-size: .9rem; text-align: center; pointer-events: none;
}
.video-feedback.failed { inset: 0; align-content: safe center; pointer-events: auto; overflow: auto; background: #0c0a10; }
.video-feedback :is(button, a) { pointer-events: auto; }
.video-feedback a { display: inline-flex; align-items: center; min-height: 44px; padding: .4rem .6rem; border: 1px solid #554b5c; border-radius: 8px; color: inherit; }
.video-extra { display: flex; flex-wrap: wrap; justify-content: center; align-items: center; gap: .5rem; padding: .25rem; }
button, select { min-width: 44px; min-height: 44px; padding: .4rem .6rem; }
.video-feedback button[aria-disabled] { cursor: wait; opacity: .65; }
.video-extra.unavailable { visibility: hidden; }
.video-extra > * { border: 1px solid #554b5c; background: #2d2633; color: inherit; border-radius: 8px; font: inherit; }
</style>
