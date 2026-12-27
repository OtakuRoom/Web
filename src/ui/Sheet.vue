<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, useId } from 'vue'
import { t } from '../locales'
import Icon from './Icon.vue'

defineOptions({ inheritAttrs: false })
const props = defineProps<{ title: string; wide?: boolean; anchor?: HTMLElement }>()
const target = globalThis.document?.fullscreenElement ?? 'body'
let observer: ResizeObserver | undefined

function position() {
  const dialog = panel.value
  if (!dialog || !props.anchor) return
  if (matchMedia('(max-width: 860px), (max-height: 560px)').matches) {
    dialog.style.removeProperty('left')
    dialog.style.removeProperty('top')
    return
  }
  const box = props.anchor.getBoundingClientRect()
  const width = document.documentElement.clientWidth
  const left = Math.min(width - dialog.offsetWidth - 12, Math.max(12, box.right - dialog.offsetWidth))
  const below = box.bottom + 8
  const above = box.top - dialog.offsetHeight - 8
  const top = below + dialog.offsetHeight + 12 <= innerHeight ? below : Math.max(12, above)
  dialog.style.left = left + 'px'
  dialog.style.top = top + 'px'
}
const emit = defineEmits<{ close: [] }>()
const panel = ref<HTMLDialogElement>()
const heading = useId()
let owner: HTMLElement | null
const onBackdrop = ref(false)

onMounted(() => {
  owner = props.anchor ?? (document.activeElement instanceof HTMLElement ? document.activeElement : null)
  panel.value?.showModal()
  if (props.anchor && panel.value) {
    observer = new ResizeObserver(position)
    observer.observe(panel.value)
    window.addEventListener('resize', position)
    position()
  }
})
onBeforeUnmount(() => {
  observer?.disconnect()
  window.removeEventListener('resize', position)
  panel.value?.close()
  if (owner?.isConnected) owner.focus({ preventScroll: true })
})
</script>

<template>
  <Teleport :to="target">
    <dialog ref="panel" class="sheet" v-bind="$attrs" :class="{ wide, anchored: anchor }" :aria-labelledby="heading"
            @cancel.prevent="emit('close')" @pointerdown="onBackdrop = $event.target === panel"
            @click.self="onBackdrop && emit('close')">
      <div class="sheet-body">
        <header class="spread">
          <h2 :id="heading">{{ title }}</h2>
          <button type="button" class="icon-button" :aria-label="t.close" @click="emit('close')"><Icon name="close" /></button>
        </header>
        <div class="sheet-content"><slot /></div>
        <footer v-if="$slots.actions"><slot name="actions" /></footer>
      </div>
    </dialog>
  </Teleport>
</template>

<style scoped>
.sheet {
  border: 0;
  padding: 0;
  width: min(440px, calc(100% - 32px));
  max-width: 100%;
  max-height: none;
  border-radius: 22px;
  overflow: visible;
  color: var(--ink);
  background: var(--surface);
  box-shadow: var(--shadow);
}
.sheet::backdrop { background: #16111e66 }
.sheet.wide { width: min(680px, calc(100% - 32px)) }
.sheet-body {
  display: flex;
  flex-direction: column;
  max-height: calc(100dvh - 40px);
  padding: 8px 0 16px;
}
header { padding: 0 10px 6px 20px }
header h2 { font-size: 1.2rem }
.sheet-content { overflow: auto; padding: 6px 20px; overscroll-behavior: contain }
footer { display: flex; align-items: center; justify-content: flex-end; flex-wrap: wrap; gap: 8px; padding: 12px 16px 0 }
@media (min-width: 861px) and (min-height: 561px) {
  .anchored { margin: 0; width: 336px; border-radius: 16px }
}
@media (max-width: 860px), (max-height: 560px) {
  .anchored { margin: auto auto 0; border-radius: 20px 20px 0 0 }
}
@media (max-width: 580px) and (orientation: portrait) {
  .sheet, .sheet.wide { width: 100%; border-radius: 22px 22px 0 0; margin: auto 0 0 }
  .sheet-body { max-height: calc(100dvh - env(safe-area-inset-top) - 32px); padding-bottom: calc(16px + env(safe-area-inset-bottom)) }
}
</style>
