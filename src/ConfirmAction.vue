<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, useId } from 'vue'
import { t } from './account-ui'

defineProps<{ title:string; confirm:string }>()
const emit = defineEmits<{ confirm:[]; cancel:[] }>()
const panel = ref<HTMLDialogElement>()
const id = useId()
onMounted(() => {
  const dialog = panel.value!
  dialog.classList.toggle('keep-gutter', innerWidth > document.documentElement.clientWidth)
  dialog.showModal()
})
onBeforeUnmount(() => panel.value?.close())
function accept() {
  panel.value?.close()
  emit('confirm')
}
</script>

<template>
  <dialog ref="panel" :aria-labelledby="id" :aria-describedby="id+'-body'" @cancel.prevent="emit('cancel')" @click.self="emit('cancel')">
    <section>
      <h2 :id="id">{{ title }}</h2>
      <div :id="id+'-body'"><slot /></div>
      <div class="actions">
        <button class="secondary" autofocus @click="emit('cancel')">{{ t.cancel }}</button>
        <button @click="accept">{{ confirm }}</button>
      </div>
    </section>
  </dialog>
</template>

<style scoped>
dialog { width:min(25rem,92vw); max-height:90dvh; padding:0; color:inherit; background:var(--surface); border:1px solid var(--line); border-radius:16px; overscroll-behavior:contain; }
dialog::backdrop { background:#090716ab; }
section { padding:1.25rem; overflow-wrap:anywhere; }
h2 { margin-bottom:.75rem; }
:deep(p) { margin-block:.7rem 1.1rem; color:var(--muted); line-height:1.6; }
.actions { justify-content:flex-end; }
</style>
