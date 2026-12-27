<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import { t } from './i18n'

const props = defineProps<{ kind: 'source' | 'album' | 'scene' | 'reader' | 'progress'; offline: boolean }>()
const slow = ref(false)
const timer = setTimeout(() => { slow.value = true }, 6000)
onBeforeUnmount(() => clearTimeout(timer))
const message = computed(() => {
  if (props.offline) return t.value.offline
  if (props.kind === 'reader') return slow.value ? t.value.readingSlow : t.value.loadingContent
  return slow.value ? t.value.stillLoading : t.value.loading
})
</script>

<template>
  <div class="loading-panel" :class="'loading-' + kind">
    <div v-if="kind !== 'reader' && kind !== 'progress'" aria-hidden="true"
      :class="['gallery-grid', kind + '-grid']">
      <div v-for="i in 8" :key="i" class="placeholder">
        <div class="card-artwork" :class="kind" />
      </div>
    </div>
    <div role="status" class="load-message">
      <span v-if="!offline" class="spinner" aria-hidden="true"></span>{{ message }}
    </div>
  </div>
</template>

<style scoped>
.loading-panel { position: relative; margin-block: .75rem; }
.placeholder .card-artwork { border-radius: 8px; background: linear-gradient(145deg, #2e2935, #211f2a); }
.placeholder::after {
  content: ''; display: block; margin: .7rem 0 1rem; width: 65%; height: .8rem; border-radius: .4rem; background: var(--surface-raised);
}
.load-message {
  display: flex; align-items: center; gap: .65rem; width: max-content; max-width: 90%; min-width: 0; overflow-wrap: anywhere;
  position: absolute; top: min(15dvh, 8rem); left: 50%; transform: translateX(-50%);
  padding: .75rem 1rem; border-radius: 1rem; box-shadow: 0 6px 24px #100d1c44;
  font-size: .9rem; color: #f3eef5; background: #201f2af5; border: 1px solid var(--line);
}
.spinner { flex: none; }
.loading-panel.loading-progress {
  position: fixed; left: var(--rail-width); right: 0; bottom: 1rem; z-index: 5; margin: 0; pointer-events: none;
}
.loading-progress .load-message { position: static; transform: none; margin: auto; }
.loading-panel.loading-reader {
  display: grid; grid-template-columns: minmax(0, 1fr); place-items: center; background: #100f17; min-height: clamp(11rem, 52dvh, 46rem); border-radius: 12px;
}
.loading-reader .load-message { position: static; transform: none; }
@media (max-width: 620px) {
  .loading-panel.loading-progress { left: 0; bottom: calc(var(--bottom-nav-height) + .75rem); }
}
</style>
