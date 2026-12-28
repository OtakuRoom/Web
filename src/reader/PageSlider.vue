<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { labels } from './labels'

const props = defineProps<{ kind: 'page' | 'percent'; value: number; total: number; compact: boolean }>()
const emit = defineEmits<{ navigate: []; preview: [value: number | undefined]; commit: [value: number] }>()
const draft = ref<number>()
const current = computed(() => draft.value ?? props.value)
const page = computed(() => props.kind === 'page')
const readout = computed(() => page.value ? current.value + '/' + props.total : current.value + '%')
const valueText = computed(() => page.value
  ? labels.value.pageOf.replace('{n}', String(current.value)).replace('{total}', String(props.total))
  : readout.value)
let drag: 'active' | 'cancelled' | undefined

function preview(value: number | undefined) {
  if (draft.value === value) return
  draft.value = value
  emit('preview', value)
}

function cancel() {
  if (drag) drag = 'cancelled'
  preview(undefined)
}

function commit() {
  const target = draft.value
  cancel()
  if (target !== undefined && target !== props.value) emit('commit', target)
}

// A native range can fire change before blur or omit it on a touch release.
function begin(event: MouseEvent | PointerEvent) {
  if ('isPrimary' in event && !event.isPrimary) return
  drag = 'active'
  preview(current.value)
  const slider = event.currentTarget as HTMLInputElement
  slider.focus({ preventScroll: true })
}

function input(event: Event) {
  const slider = event.currentTarget as HTMLInputElement
  // Firefox can send one last input after mouseup, even on a cancelled drag.
  if (drag === 'cancelled') {
    slider.valueAsNumber = props.value
    return
  }
  preview(slider.valueAsNumber)
  if (!drag && !props.compact) commit()
}

function release(event: MouseEvent | PointerEvent) {
  if (drag !== 'active' || ('isPrimary' in event && !event.isPrimary)) return
  drag = undefined
  if (!props.compact) commit()
}

function keydown(event: KeyboardEvent) {
  if (event.key === 'Escape' && draft.value !== undefined) {
    if (!props.compact) event.stopPropagation()
    cancel()
  } else if (/^(Arrow(Up|Down|Left|Right)|Home|End|PageUp|PageDown)$/.test(event.key)) {
    // At the end of a range the browser may send no input event. A manual
    // navigation key still withdraws permission for automatic progression.
    emit('navigate')
    if (drag === 'cancelled') drag = undefined
  } else if (!drag && props.compact && event.key === 'Enter') {
    // Closing the sheet returns focus to the directory button. Do not let
    // the same Enter press activate it again.
    event.preventDefault()
    commit()
  }
}

function leave(event: FocusEvent) {
  if (!(event.relatedTarget instanceof Node && (event.currentTarget as HTMLElement).contains(event.relatedTarget))) cancel()
}

onMounted(() => window.addEventListener('blur', cancel))
onBeforeUnmount(() => {
  window.removeEventListener('blur', cancel)
  cancel()
})
</script>

<template>
  <div class="page-slider row" @focusout="leave">
    <input type="range" :min="page ? 1 : 0" :max="total" step="1" :value="current"
           :aria-label="page ? labels.pageNumber : labels.readingProgress" :aria-valuetext="valueText"
           @pointerdown.left="begin" @mousedown.left="begin" @input="input" @keydown="keydown"
           @pointerup.left="release" @mouseup.left="release" @pointercancel="cancel">
    <span v-if="compact || !page" aria-hidden="true" :style="{ minWidth: page ? (2 * String(total).length + 1) + 'ch' : '5ch' }">{{ readout }}</span>
    <button v-if="compact" type="button" class="button tonal" :disabled="current === value"
            @pointerdown="($event.currentTarget as HTMLButtonElement).focus({ preventScroll: true })" @click="commit">
      {{ labels.jump }}
    </button>
  </div>
</template>

<style scoped>
.page-slider { min-width: 0; font-variant-numeric: tabular-nums }
input { flex: 1; min-width: 0; accent-color: var(--primary); height: 44px; cursor: pointer; touch-action: pan-y }
input:focus-visible { border-radius: 12px; outline-offset: -2px }
span, button { flex: none; text-align: center; white-space: nowrap }
</style>
