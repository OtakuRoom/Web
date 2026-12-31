<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, useId } from 'vue'
import type { PublicAlbum, PublicationSource } from '../catalog/publications'
import { locale, t } from '../locales'
import { gallery } from './galleryLabels'
import { fileSize, publicationDate } from './metadataFormat'
import { sourceLabels } from './sourceLabels'
import { albumTagOptions } from './tags'

// Hint content comes from the displayed, verified row. Hover must never read
// a manifest, open a scene, request a grant or change browser history.
defineOptions({ inheritAttrs: false })
const props = defineProps<{ to: string; source: PublicationSource; album?: PublicAlbum }>()
const id = useId()
const metadata = computed(() => {
  const { source, album } = props
  const item = album ?? source
  const publisher = album ? source.publisherName?.trim() : source.publisherName
  const tags = album ? [...albumTagOptions([{ source, album }], locale.value).values()].slice(0, 5) : []
  return [
    album && source.name,
    publisher && (album ? gallery.value.sourcePublisher : sourceLabels.value.publisher) + ' · ' + publisher,
    tags.join(' · '),
    [publicationDate(item.publishedTimestamp), fileSize(item.sizeBytes),
      !album && source.albumCount !== undefined && t.value.album + ' ' + source.albumCount,
      album ? t.value.scene + ' ' + album.sceneNum : source.sceneCount !== undefined && t.value.scene + ' ' + source.sceneCount,
    ].filter(Boolean).join(' · '),
  ].filter(Boolean)
})
const hint = ref<HTMLElement>()
const host = ref<HTMLElement>()
let timer: ReturnType<typeof setTimeout> | undefined
let active: AbortController | undefined
let finger: { x: number; y: number } | undefined

function close() {
  clearTimeout(timer)
  active?.abort()
  active = undefined
  host.value = undefined
  finger = undefined
}

function start(event: MouseEvent | FocusEvent) {
  const link = event.currentTarget as HTMLElement
  const keyboard = event.type === 'focus'
  if (keyboard && !link.matches(':focus-visible')) return
  // Touch-capable Firefox may emit mouseenter without pointerenter. Ignore
  // the compatibility mouse event between a long press and its click.
  if (event.type === 'mouseenter' && finger) return
  const touch = event instanceof PointerEvent && event.pointerType === 'touch'
  if (touch !== (event.type === 'pointerdown')) return
  close()
  if (touch) finger = { x: event.clientX, y: event.clientY }
  const { signal } = active = new AbortController()
  window.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      if (host.value) e.preventDefault()
      close()
    }
  }, { signal })
  for (const type of ['resize', 'pointerdown', 'blur', 'wheel']) {
    window.addEventListener(type, close, { capture: true, passive: true, signal })
  }
  // WebKit can scroll a newly focused card across several frames. Let it
  // settle while the keyboard hint is pending. Explicit input still cancels.
  const dismissOnScroll = () => window.addEventListener('scroll', close, { capture: true, signal })
  if (!keyboard) dismissOnScroll()
  timer = setTimeout(async () => {
    if (keyboard) {
      const { top, right, bottom, left } = link.getBoundingClientRect()
      if (document.activeElement !== link || bottom <= 0 || top >= innerHeight ||
          right <= 0 || left >= innerWidth) return close()
      dismissOnScroll()
    }
    host.value = link.closest('dialog') ?? document.body
    await nextTick()
    const el = hint.value
    if (!el || signal.aborted) return
    const box = (link.parentElement ?? link).getBoundingClientRect()
    const width = document.documentElement.clientWidth
    const x = box.right + el.offsetWidth + 12 < width ? box.right + 6 :
      box.left > el.offsetWidth + 12 ? box.left - el.offsetWidth - 6 : (width - el.offsetWidth) / 2
    const y = x >= box.right || x < box.left - el.offsetWidth ? box.y + (box.height - el.offsetHeight) / 2 :
      box.top > el.offsetHeight + 12 ? box.top - el.offsetHeight - 6 : box.bottom + 6
    el.style.left = x + 'px'
    el.style.top = Math.max(6, Math.min(y, innerHeight - el.offsetHeight - 6)) + 'px'
    el.style.visibility = 'visible'
  }, 500)
}

function hold() { clearTimeout(timer) }
function release() { if (finger && !host.value) close() }

function leave() {
  if (finger) return
  clearTimeout(timer)
  if (!host.value) close()
  else timer = setTimeout(close, 150)
}

function move(event: PointerEvent) {
  if (finger && Math.hypot(finger.x - event.clientX, finger.y - event.clientY) > 10) close()
}

function click(event: MouseEvent) {
  // A press-and-hold previews the item. A normal tap still follows the link
  // and the browser retains its native context menu and modified clicks.
  if (finger && host.value && event.detail) {
    event.preventDefault()
    event.stopImmediatePropagation()
    finger = undefined
  } else close()
}
onBeforeUnmount(close)
</script>

<template>
  <RouterLink :to="to" v-bind="$attrs" :aria-describedby="host ? id : undefined"
              @mouseenter="start" @pointerdown="start" @pointermove="move" @mouseleave="leave"
              @pointercancel="close" @pointerup="release" @focus="start" @blur="close"
              @click.capture="click">
    <slot />
    <Teleport v-if="host" :to="host">
      <div :id="id" ref="hint" role="tooltip" class="publication-tip"
           @mouseenter="hold" @mouseleave="leave">
        <strong>{{ album ? album.name || album.ipfsHash : source.name || source.sourceName }}</strong>
        <p v-for="(line, i) in metadata" :key="i" class="muted">{{ line }}</p>
        <p v-if="!album && source.description" class="description">{{ source.description }}</p>
      </div>
    </Teleport>
  </RouterLink>
</template>

<style scoped>
.publication-tip {
  position: fixed;
  visibility: hidden;
  z-index: 30;
  width: min(300px, 100% - 16px);
  max-height: calc(100dvh - 12px);
  overflow: hidden;
  background: var(--surface);
  color: var(--ink);
  border: 1px solid var(--line);
  border-radius: 12px;
  padding: 12px 14px;
  box-shadow: var(--shadow);
  font-size: 13px;
  overflow-wrap: anywhere;
}
strong, p { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow: hidden }
strong { font-size: 15px; -webkit-line-clamp: unset }
p { margin-top: 3px }
.description { white-space: pre-line; -webkit-line-clamp: 4 }
</style>
