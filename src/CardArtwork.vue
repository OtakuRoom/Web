<script lang="ts">
const jobs: (() => void)[] = []
let active = 0
function nextArtwork() {
  while (active < 4 && jobs.length) jobs.shift()!()
}
function scheduleArtwork(task: () => Promise<void>) {
  jobs.push(() => { active++; void task().finally(() => { active--; nextArtwork() }) })
  nextArtwork()
}
</script>

<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'
import { t } from './i18n'

const props = defineProps<{
  kind: 'source' | 'album' | 'scene'
  label: string
  load?: (signal: AbortSignal) => Promise<Blob | undefined>
}>()
const artwork = ref<HTMLElement>()
const url = ref('')
const loading = ref(!!props.load)
const controller = new AbortController()
let observer: IntersectionObserver | undefined
let started = false

function read() {
  if (started) return
  started = true
  observer?.disconnect()
  scheduleArtwork(loadArtwork)
}

function retry() {
  if (loading.value || !props.load || controller.signal.aborted) return
  loading.value = true
  scheduleArtwork(loadArtwork)
}

async function loadArtwork() {
  if (controller.signal.aborted) return
  try {
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(35_000)])
    const blob = await props.load?.(signal)
    if (blob && !signal.aborted) url.value = URL.createObjectURL(blob)
  } catch {
    // A missing public thumbnail must not block the rest of the directory.
  } finally {
    if (!controller.signal.aborted) loading.value = false
  }
}

onMounted(() => {
  if (!props.load || !artwork.value) return
  if (!('IntersectionObserver' in window)) { void read(); return }
  observer = new IntersectionObserver(entries => {
    if (entries.some(entry => entry.isIntersecting)) void read()
  }, { rootMargin: '100px' })
  observer.observe(artwork.value)
})
onUnmounted(() => {
  observer?.disconnect()
  controller.abort()
  if (url.value) URL.revokeObjectURL(url.value)
})
function imageFailed() {
  if (url.value) URL.revokeObjectURL(url.value)
  url.value = ''
}
</script>

<template>
  <div ref="artwork" class="card-artwork" :class="[kind, { loading }]" :aria-busy="loading">
    <img v-if="url" :src="url" :alt="label" decoding="async" @error="imageFailed" />
    <div v-else class="artwork-placeholder" aria-hidden="true">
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
      <span v-if="!loading && kind !== 'source'">{{ t.noThumbnail }}</span>
    </div>
    <button v-if="load && !loading && !url" type="button" class="thumbnail-retry" :aria-label="t.retry + ' · ' + label" @click.stop.prevent="retry">{{ t.retry }}</button>
    <slot />
  </div>
</template>
