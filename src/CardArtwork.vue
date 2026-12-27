<script lang="ts">
// Album manifests have no pixel dimensions. Keep only decoded ratios, never
// image data or URLs, and let the existing artwork queue own every read.
const coverRatios = new Map<string, number>()
const maxCoverRatios = 1024

const jobs = new Set<() => Promise<void>>()
let active = 0
function runArtworkQueue() {
  for (const job of jobs) {
    if (active >= 4) break
    jobs.delete(job)
    active++
    void job().finally(() => { active--; runArtworkQueue() })
  }
}
</script>

<script setup lang="ts">
import { computed, ref, useId, watch } from 'vue'
import { t } from './i18n'
import { abortScope } from './network/abort-scope'

const props = defineProps<{
  kind: 'source' | 'album' | 'scene'
  label: string
  coverCid?: string
  load?: (signal: AbortSignal) => Promise<Blob | undefined>
}>()
// A card already in view keeps its original footprint for this visit.
const ratio = ref(props.coverCid ? coverRatios.get(props.coverCid) : undefined)
const artwork = ref<HTMLElement>()
const retryButton = ref<HTMLButtonElement>()
const messageId = useId()
const retrying = ref(false)
const url = ref('')
type Status = 'queued' | 'loading' | 'ready' | 'missing' | 'offline' | 'failed' | 'invalid'
const status = ref<Status>(props.load ? 'queued' : 'missing')
const loading = computed(() => status.value === 'queued' || status.value === 'loading')
const message = computed(() => {
  switch (status.value) {
    case 'failed': return t.value.artworkFailed
    case 'invalid': return t.value.artworkInvalid
    case 'offline': return t.value.artworkOffline
    case 'missing': return props.kind === 'source' ? '' : t.value.noThumbnail
  }
})
let controller: AbortController
let observer: IntersectionObserver | undefined
let near = false
let automaticRetry = true
let timer: number | undefined

function enqueue() {
  status.value = 'queued'
  if (!near) return
  jobs.add(loadArtwork)
  runArtworkQueue()
}

function retry() {
  if (status.value !== 'failed' && status.value !== 'invalid') return
  automaticRetry = false
  retrying.value = true
  enqueue()
}

// Keep the keyboard on Retry through repeated failures. After success,
// leave focus on the artwork, not a link that could start a paid read.
watch(status, value => {
  if (!retrying.value || loading.value) return
  retrying.value = false
  if (value !== 'failed' && value !== 'invalid' && retryButton.value === document.activeElement) {
    artwork.value?.focus({ preventScroll: true })
  }
})

// Backoff and offline waits never occupy one of the four read slots.
function recover(canRead: boolean) {
  if (!navigator.onLine) {
    status.value = 'offline'
    window.addEventListener('online', () => recover(canRead), { once: true, signal: controller.signal })
  } else if (canRead) {
    status.value = 'loading'
    timer = window.setTimeout(enqueue, 350 + Math.random() * 450)
  } else {
    status.value = 'failed'
  }
}

async function loadArtwork() {
  const lifetime = controller.signal
  if (lifetime.aborted || !props.load) return
  if (!navigator.onLine && props.kind !== 'source') return recover(true)
  status.value = 'loading'
  const attempt = new AbortController()
  const offline = () => attempt.abort()
  window.addEventListener('offline', offline)
  const scope = abortScope(35_000, lifetime, attempt.signal)
  try {
    const signal = scope.signal
    const blob = await props.load(signal)
    signal.throwIfAborted()
    if (blob) url.value = URL.createObjectURL(blob)
    else {
      status.value = 'missing'
      observer?.disconnect()
    }
  } catch {
    if (lifetime.aborted) return
    recover(automaticRetry)
    automaticRetry = false
  } finally {
    scope.dispose()
    window.removeEventListener('offline', offline)
  }
}

// Parent keys identify the publication. Inline load closures change on every render.
watch([artwork, () => !!props.load], ([element, enabled], _, cleanup) => {
  if (!element || !enabled) return
  controller = new AbortController()
  const lifetime = controller.signal
  automaticRetry = true
  near = false
  status.value = 'queued'
  cleanup(() => {
    observer?.disconnect()
    jobs.delete(loadArtwork)
    window.clearTimeout(timer)
    controller.abort()
    if (url.value) URL.revokeObjectURL(url.value)
    url.value = ''
    status.value = 'missing'
  })
  if (!('IntersectionObserver' in window)) { near = true; enqueue(); return }
  observer = new IntersectionObserver(entries => {
    if (lifetime.aborted) return
    near = entries[entries.length - 1].isIntersecting
    if (!near) jobs.delete(loadArtwork)
    else if (status.value === 'queued') enqueue()
  }, { rootMargin: props.kind === 'album' && matchMedia('(max-width: 620px)').matches ? '100px 0px 360px' : '100px' })
  observer.observe(element)
}, { flush: 'post' })

function imageLoaded(event: Event) {
  const image = event.currentTarget as HTMLImageElement
  if (!url.value || image.src !== url.value) return
  const cid = props.coverCid
  if (cid && image.naturalWidth > 0 && image.naturalHeight > 0) {
    coverRatios.delete(cid)
    const measured = Math.max(.4, Math.min(2.3, image.naturalWidth / image.naturalHeight))
    coverRatios.set(cid, measured)
    // Preloaded rows below the viewport can use their natural height now.
    // Packing proceeds in order so earlier links cannot move.
    if (!ratio.value && artwork.value && artwork.value.getBoundingClientRect().top >= innerHeight) ratio.value = measured
    if (coverRatios.size > maxCoverRatios) coverRatios.delete(coverRatios.keys().next().value!)
  }
  status.value = 'ready'
  observer?.disconnect()
}
function imageFailed() {
  if (!url.value) return
  URL.revokeObjectURL(url.value)
  url.value = ''
  status.value = 'invalid'
}
</script>

<template>
  <div ref="artwork" class="card-artwork" tabindex="-1" :class="[kind, { loading }]" :aria-busy="loading"
    :style="ratio ? { '--art-ratio': ratio } : undefined">
    <img v-if="url" :src="url" :alt="label" decoding="async" @load="imageLoaded" @error="imageFailed" />
    <div v-else class="artwork-placeholder">
      <svg v-if="kind === 'source'" width="42" height="42" viewBox="0 0 48 48" fill="none" aria-hidden="true">
        <rect x="9" y="9" width="30" height="30" rx="8" stroke="currentColor" stroke-width="2" />
        <path d="M9 24h30M24 9v30" stroke="currentColor" stroke-width="2" />
        <circle cx="24" cy="24" r="7" fill="currentColor" />
      </svg>
      <svg v-else width="42" height="42" viewBox="0 0 48 48" fill="none" aria-hidden="true">
        <rect x="6" y="8" width="36" height="32" rx="6" stroke="currentColor" stroke-width="2" />
        <circle cx="17" cy="18" r="4" fill="currentColor" />
        <path d="m7 35 11-10 8 7 7-10 8 12" stroke="currentColor" stroke-width="2" stroke-linejoin="round" />
      </svg>
      <span v-if="message" :id="messageId">{{ message }}</span>
    </div>
    <button v-if="retrying || status === 'failed' || status === 'invalid'" ref="retryButton" type="button" class="thumbnail-retry"
      :aria-disabled="retrying || undefined" :aria-describedby="message ? messageId : undefined"
      :aria-label="(retrying ? t.loadingContent : t.retry) + ' · ' + label" @click.stop.prevent="retry">
      <span v-if="retrying" class="spinner" aria-hidden="true"></span>
      <template v-else>{{ t.retry }}</template>
    </button>
    <slot />
  </div>
</template>

<style scoped>
.artwork-placeholder span { color: var(--muted); overflow-wrap: anywhere; line-height: 1.2; }
.thumbnail-retry { min-width: 44px; min-height: 44px; }
.thumbnail-retry[aria-disabled] { cursor: wait; }
.card-artwork:focus-visible { outline: 2px solid var(--accent); outline-offset: -3px; }
@media (max-width: 620px) {
  .card-artwork.album { width: 100%; min-height: 88px; }
  .card-artwork.album img { object-fit: contain; }
}
@media (prefers-reduced-motion: reduce) {
  .card-artwork.loading .artwork-placeholder svg, .thumbnail-retry .spinner { animation: none; }
}
</style>
