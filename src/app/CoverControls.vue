<script setup lang="ts">
import Icon from '../ui/Icon.vue'
import { useLabels } from '../locales'
import { appearance, blurCover, blurStrength, coverUnsaved } from './preferences'

// Blur only changes how album covers look. Turning it off cannot admit a
// restricted source or album because the catalog already excludes them.
defineProps<{ menu?: boolean }>()
const labels = useLabels({
  blur: ['封面毛玻璃', '封面毛玻璃', 'Blur Cover', 'カバーぼかし'],
  strength: ['毛玻璃强度', '毛玻璃強度', 'Blur Strength', 'ぼかし強度'],
})
</script>

<template>
  <label class="list-row" :class="{ menu }">
    <Icon v-if="!menu" name="image" /><span>{{ menu ? labels.blur : appearance.blurCover }}</span>
    <input v-model="blurCover" type="checkbox" role="switch">
  </label>
  <label class="list-row strength" :class="{ menu }">
    <span>{{ menu ? labels.strength : appearance.blurStrength }}</span>
    <b v-if="!menu" aria-hidden="true">{{ blurStrength }}</b>
    <input v-model.number="blurStrength" type="range" min="0" max="20" step="2" :disabled="!blurCover">
  </label>
  <p v-if="coverUnsaved" class="danger" role="status">{{ appearance.coverUnsaved }}</p>
</template>

<style scoped>
span { flex: 1 }
.list-row { padding: 8px 16px }
.strength:not(.menu) { border-top: 1px solid var(--line); border-radius: 0 }
[role="switch"] { width: 48px; height: 28px; cursor: pointer }
@media (forced-colors: none) {
  [role="switch"] {
    appearance: none;
    border-radius: 16px;
    border: 2px solid var(--muted);
    background: var(--soft);
  }
  [role="switch"]::before {
    content: '';
    display: block;
    width: 18px;
    height: 18px;
    margin: 3px;
    border-radius: 50%;
    background: var(--muted);
  }
  [role="switch"]:checked { background: var(--primary); border-color: var(--primary) }
  [role="switch"]:checked::before { transform: translateX(20px); background: var(--on-primary) }
}
.strength { display: grid; grid-template-columns: 1fr auto; row-gap: 0 }
.strength:has(:disabled) { color: var(--muted); cursor: default }
input[type="range"] { grid-column: 1 / -1; width: 100%; height: 44px }
input[type="range"]:enabled { cursor: pointer }
p { padding: 0 16px 12px }
.list-row.menu { display: flex; padding: 0 }
.menu input[type="range"] { width: min(58%, 180px) }
</style>
