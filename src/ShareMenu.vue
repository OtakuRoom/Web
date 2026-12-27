<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, useId, watch } from 'vue'
import { t } from './i18n'
import { socialShareLinks, type PublicShareTarget } from './share'

const props = defineProps<{
  target: PublicShareTarget
  allowedSources: readonly string[]
}>()
const links = computed(() => socialShareLinks(props.target, props.allowedSources))
const id = useId()
const trigger = ref<HTMLButtonElement>()
const panel = ref<HTMLDialogElement>()
const fallback = ref<HTMLInputElement>()
const status = ref<'copied' | 'fallback' | ''>('')
const pressedBackdrop = ref(false)
const nativeAvailable = typeof navigator.share === 'function'
let observer: ResizeObserver | undefined
let operation = 0

// A native modal stays above clipped menus and the fullscreen reader. The
// narrow-screen sheet ignores these offsets, including during rotation.
function position() {
  const dialog = panel.value
  const anchor = trigger.value?.getBoundingClientRect()
  if (!dialog?.open || !anchor) return
  const { width, height } = dialog.getBoundingClientRect()
  const right = document.documentElement.clientWidth - width - 12
  const bottom = window.innerHeight - height - 12
  const top = anchor.bottom + 8 <= bottom ? anchor.bottom + 8 : anchor.top - height - 8
  dialog.style.setProperty('--share-x', Math.max(12, Math.min(anchor.right - width, right)) + 'px')
  dialog.style.setProperty('--share-y', Math.max(12, Math.min(top, bottom)) + 'px')
}

function open() {
  const dialog = panel.value
  if (!dialog || dialog.open) return
  dialog.classList.toggle('keep-gutter', innerWidth > document.documentElement.clientWidth)
  dialog.showModal()
  dialog.scrollTop = 0
  position()
  observer = new ResizeObserver(position)
  observer.observe(dialog)
  window.addEventListener('resize', position)
}

function close() {
  operation++
  status.value = ''
  observer?.disconnect()
  window.removeEventListener('resize', position)
  if (panel.value?.open) {
    panel.value.close()
    trigger.value?.focus({ preventScroll: true })
  }
}
watch(() => links.value?.url, close)
onBeforeUnmount(close)

async function share(native: boolean) {
  const url = links.value?.url
  if (!url) return
  const request = ++operation
  status.value = ''
  try {
    if (native) {
      if (navigator.canShare && !navigator.canShare({ url })) return showFallback(request)
      await navigator.share({ url })
    } else {
      await navigator.clipboard.writeText(url)
      if (request === operation) status.value = 'copied'
    }
  } catch (error) {
    if (native && error instanceof DOMException && error.name === 'AbortError') return
    await showFallback(request)
  }
}

async function showFallback(request: number) {
  if (request !== operation) return
  status.value = 'fallback'
  await nextTick()
  if (request !== operation) return
  fallback.value?.focus()
  fallback.value?.select()
}
</script>

<template>
  <template v-if="links">
    <button ref="trigger" type="button" class="publication-share secondary"
      aria-haspopup="dialog" :aria-controls="id" :aria-label="t.share" :title="t.share" @click="open">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15V3m-5 5 5-5 5 5M5 12H4v9h16v-9h-1" /></svg>
      <span class="share-label">{{ t.share }}</span>
    </button>
    <dialog :id="id" ref="panel" class="share-dialog" :aria-labelledby="id+'-title'" :aria-describedby="id+'-hint'"
      @keydown.stop @keydown.esc.prevent="close" @cancel.prevent="close"
      @pointerdown="pressedBackdrop = $event.target === panel" @click.self="pressedBackdrop && close()">
      <div class="publication-share-options">
        <div class="share-title">
          <h2 :id="id+'-title'">{{ t.share }}</h2>
          <button type="button" class="share-close" :aria-label="t.close" @click="close">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>
          </button>
        </div>
        <p :id="id+'-hint'">{{ t.shareHint }}</p>
        <div class="share-methods">
          <button type="button" autofocus @click="share(false)">
            <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="8" width="12" height="13" rx="2" /><path d="M15 5V3H4v12h1" /></svg>
            {{ t.copyLink }}
          </button>
          <button v-if="nativeAvailable" type="button" class="secondary" @click="share(true)">{{ t.shareSystem }}</button>
        </div>
        <p v-if="status === 'copied'" role="status">{{ t.shareCopied }}</p>
        <label v-else-if="status === 'fallback'">
          <span role="status">{{ t.shareCopyUnavailable }}</span>
          <input ref="fallback" :value="links.url" readonly type="text" @focus="fallback?.select()" />
        </label>
        <div class="share-platforms">
          <a class="button secondary" :href="links.x" target="_blank" rel="noopener noreferrer">X</a>
          <a class="button secondary" :href="links.telegram" target="_blank" rel="noopener noreferrer">Telegram</a>
          <a class="button secondary" :href="links.facebook" target="_blank" rel="noopener noreferrer">Facebook</a>
        </div>
      </div>
    </dialog>
  </template>
</template>

<style scoped>
.publication-share, .share-dialog button, .share-platforms a { min-height: 44px; min-width: 44px; gap: .5rem; }
svg { flex: none; width: 1.2rem; height: 1.2rem; fill: none; stroke: currentColor; stroke-linecap: round; stroke-linejoin: round; stroke-width: 1.8; }
.share-dialog {
  position: fixed; inset: var(--share-y, 12px) auto auto var(--share-x, 12px); margin: 0; padding: 0;
  width: min(23rem, 100% - 24px); max-height: calc(100dvh - 24px); overflow: auto; overscroll-behavior: contain;
  background: var(--surface); color: inherit; border: 1px solid var(--line); border-radius: 16px;
  box-shadow: 0 16px 56px #0005; text-align: left;
}
.share-dialog::backdrop { background: #08061355; touch-action: none; }
.publication-share-options, .share-methods { display: grid; grid-template-columns: minmax(0,1fr); gap: .75rem; }
.publication-share-options { padding: .75rem 1rem 1rem; }
.share-title, .share-platforms { display: flex; align-items: center; justify-content: space-between; gap: .5rem; }
.share-close { color: inherit; background: transparent; padding: .5rem; }
.share-close:hover { background: var(--surface-raised); }
.share-dialog p, .share-dialog label { font-size: .88rem; line-height: 1.5; }
.share-dialog [role=status] { color: var(--accent); }
.share-dialog input { display: block; width: 100%; margin-top: .5rem; }
.share-platforms { flex-wrap: wrap; }
.share-platforms a { flex: 1 0 auto; padding-inline: .5rem; }
@media (max-width: 620px), (max-height: 480px) and (pointer: coarse) {
  .share-dialog {
    inset: auto 0 0; width: min(100%, 32rem); max-width: 100%; margin-inline: auto;
    border-radius: 20px 20px 0 0; max-height: calc(100dvh - max(8px, env(safe-area-inset-top)));
  }
  .publication-share-options { padding-bottom: max(1rem, env(safe-area-inset-bottom)); }
}
@media (min-width: 500px) and (max-height: 480px) {
  .publication-share-options { gap: .5rem; padding-block: .5rem max(.5rem, env(safe-area-inset-bottom)); }
  .share-methods { grid-template-columns: none; grid-auto-flow: column; grid-auto-columns: minmax(0,1fr); }
}
</style>
