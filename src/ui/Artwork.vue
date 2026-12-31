<script lang="ts">
// Cap both transfer and decode work. A departing card must also leave the queue.
const queue = new Set<() => Promise<void>>()
let running = 0
function pump() {
  for (const job of queue) {
    if (running >= 4) break
    queue.delete(job)
    running++
    void job().finally(() => { running--; pump() })
  }
}
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'
import { discardArtwork, offlineImageUrl } from '../catalog/artwork'
import { loadAlbumCover, loadSceneThumbnail, loadSourceIcon, type PublicAlbum, type PublicationSource, type PublicScene } from '../app/runtime'
import { abortScope, waitFor } from '../network/abort-scope'
import { t, useLabels } from '../locales'
import Icon from './Icon.vue'

const props = defineProps<{
  album?: PublicAlbum
  source?: PublicationSource
  scene?: PublicScene
  alt?: string
  fit?: 'contain' | 'cover'
  fill?: boolean
  demand?: 'visible' | 'paused'
}>()
const labels = useLabels({
  missing: ['暂无预览', '暫無預覽', 'No public preview', 'プレビューなし'],
  invalid: ['图片无效', '圖片無效', 'Invalid image', '無効な画像です'],
  failed: ['图片加载失败', '圖片載入失敗', 'Image unavailable', '画像の読込に失敗'],
  offline: ['等待网络连接', '等待網路連線', 'Waiting for network', '接続待ち'],
})
type State = 'queued' | 'loading' | 'missing' | 'failed' | 'offline' | 'invalid' | 'ready'
const state = ref<State>('queued')
const busy = computed(() => state.value === 'queued' || state.value === 'loading')
const el = ref<HTMLElement>()
const retry = ref<HTMLButtonElement>()
const url = ref('')
const caption = useId()
const manual = ref(false)
const name = computed(() => props.alt || props.scene?.bookmark || props.album?.name || props.source?.name)
const initial = computed(() => Array.from(props.source?.name || props.source?.sourceName || '?')[0])
const hue = computed(() => {
  let value = 0
  for (const c of props.source?.sourceName ?? '') value = (value * 31 + c.charCodeAt(0)) % 360
  return value
})

let observer: IntersectionObserver | undefined
let current: AbortController | undefined
let near = false
let timer: ReturnType<typeof setTimeout> | undefined
let attempted = false
let release: ReturnType<typeof setTimeout> | undefined

function onBlur() { queueMicrotask(retire) }

function retire() {
  clearTimeout(release)
  if (near || el.value?.contains(document.activeElement)) return
  if (busy.value && !manual.value) {
    stop()
    state.value = 'queued'
  }
  if (url.value) release = setTimeout(() => {
    if (!near && !el.value?.contains(document.activeElement)) {
      free()
      state.value = 'queued'
    }
  }, 400)
}

function free() {
  if (url.value.startsWith('blob:')) URL.revokeObjectURL(url.value)
  url.value = ''
}
function stop() {
  queue.delete(read)
  clearTimeout(timer)
  current?.abort()
  current = undefined
}

function schedule() {
  if ((!near && !manual.value) || queue.has(read) || current || url.value) return
  state.value = 'queued'
  if (props.demand === 'paused') return
  queue.add(read)
  pump()
}

function request(signal: AbortSignal) {
  if (props.album) return loadAlbumCover(props.album, signal)
  if (props.scene) return loadSceneThumbnail(props.scene, signal)
  if (props.source) return loadSourceIcon(props.source, signal)
  return Promise.resolve(undefined)
}

async function read() {
  state.value = 'loading'
  const here = new AbortController()
  current = here
  const { signal, dispose } = abortScope(35_000, here.signal)
  let src: string | undefined
  try {
    const blob = await waitFor(request(signal), signal)
    signal.throwIfAborted()
    if (!blob) {
      state.value = 'missing'
      return
    }
    src = URL.createObjectURL(blob)
    const probe = new Image()
    probe.src = src
    try {
      try {
        await waitFor(probe.decode(), signal)
      } catch (error) {
        signal.throwIfAborted()
        const fallback = !navigator.onLine && offlineImageUrl(blob)
        if (!fallback) throw error
        URL.revokeObjectURL(src)
        src = fallback
        probe.src = src
        await waitFor(probe.decode(), signal)
      }
      signal.throwIfAborted()
      if (!probe.naturalWidth || !probe.naturalHeight) throw Error('No pixels.')
    } catch {
      signal.throwIfAborted()
      if (!navigator.onLine) {
        state.value = 'offline'
        return
      }
      discardArtwork(blob)
      state.value = 'invalid'
      return
    }
    url.value = src
    src = undefined
    state.value = 'ready'
  } catch {
    if (here.signal.aborted) return
    if (!navigator.onLine) state.value = 'offline'
    else if (manual.value || attempted) state.value = 'failed'
    else {
      attempted = true
      timer = setTimeout(schedule, 550)
    }
  } finally {
    if (src?.startsWith('blob:')) URL.revokeObjectURL(src)
    dispose()
    if (current === here) {
      current = undefined
      if (manual.value && document.activeElement === retry.value && ['ready', 'missing'].includes(state.value)) {
        el.value?.focus({ preventScroll: true })
      }
      manual.value = false
    }
  }
}

function reconnect() {
  if (state.value === 'offline') {
    state.value = 'queued'
    attempted = false
    schedule()
  }
}

function offline() {
  // A retired card has no in-flight transfer. When it re-enters the
  // viewport, the catalog can serve its verified Blob entirely offline.
  if (state.value !== 'loading') return
  stop()
  manual.value = false
  state.value = 'offline'
}

// Retry just this image. Activating the surrounding scene link could spend coins.
function retryImage() {
  if (manual.value || busy.value) return
  manual.value = true
  schedule()
}

watch(() => props.scene ?? props.album ?? props.source, () => {
  stop()
  free()
  attempted = manual.value = false
  state.value = 'queued'
  schedule()
})

// Reordering subscriptions can bring many icons near the viewport while
// a dialog covers them. Keep decoded images but postpone new reads.
if (props.demand) watch(() => props.demand, demand => {
  if (demand === 'paused') queue.delete(read)
  else if (state.value === 'queued') schedule()
}, { flush: 'post' })

onMounted(() => {
  window.addEventListener('offline', offline)
  window.addEventListener('online', reconnect)
  observer = new IntersectionObserver(([entry]) => {
    near = entry.isIntersecting && (!props.demand || entry.intersectionRatio > 0)
    clearTimeout(release)
    if (!near) return retire()
    if (state.value === 'queued') schedule()
  }, props.demand ? { threshold: 0.0001 } : { rootMargin: '140px 0px 290px' })
  observer.observe(el.value!)
})
onBeforeUnmount(() => {
  clearTimeout(release)
  observer?.disconnect()
  window.removeEventListener('offline', offline)
  window.removeEventListener('online', reconnect)
  stop()
  free()
})
</script>

<template>
  <div ref="el" class="card-artwork" tabindex="-1" :aria-busy="busy" @focusout="onBlur"
       :class="{ source, album, scene, fill, skeleton: busy }">
    <img v-if="url" :src="url" :alt="alt ?? ''" :style="{ objectFit: fit || 'cover' }" decoding="async" draggable="false">
    <span v-else-if="state === 'missing' && source" class="initial" :style="{ '--hue': hue }" aria-hidden="true">{{ initial }}</span>
    <template v-else>
      <Icon v-if="!manual" :name="state === 'failed' || state === 'invalid' ? 'alert' : 'image'" :size="22" />
      <span v-if="state !== 'ready' && state !== 'queued' && state !== 'loading'" :id="caption">{{ labels[state] }}</span>
      <button v-if="manual || state === 'failed' || state === 'invalid'" ref="retry" class="thumbnail-retry icon-button"
              type="button" :aria-label="name ? t.retry + ' · ' + name : t.retry" :aria-disabled="manual"
              :aria-describedby="caption" @click.stop.prevent="retryImage">
        <span v-if="manual" class="spinner" /><Icon v-else name="retry" :size="18" />
      </button>
    </template>
  </div>
</template>

<style scoped>
.card-artwork {
  overflow-anchor: none;
  width: 100%;
  height: 100%;
  display: flex;
  isolation: isolate;
  align-items: center;
  justify-content: center;
  flex-direction: column;
  position: relative;
  overflow: hidden;
  font-size: 12px;
  text-align: center;
  background-color: var(--soft);
  color: var(--muted);
  container-type: size;
  border-radius: inherit;
}
/* Fit the existing aspect-ratio box, including its fractional row height. */
.card-artwork.fill { position: absolute; inset: 0; height: auto }
.card-artwork:focus-visible { outline-offset: -3px }
img, .initial { width: 100%; height: 100% }
:root[data-blur-cover] .card-artwork.album > img {
  filter: blur(var(--cover-blur));
  pointer-events: none;
  -webkit-touch-callout: none;
}
.initial {
  display: grid;
  place-items: center;
  font: 650 48cqmin/1 system-ui, sans-serif;
  background: hsl(var(--hue) 60% 90%);
  color: hsl(var(--hue) 55% 32%);
}
.thumbnail-retry { position: relative; z-index: 3; background: var(--surface); color: var(--primary) }
@container (height < 92px) {
  .card-artwork:has(button) > :is(svg, span) { position: absolute; clip-path: inset(50%) }
}
</style>
