<script setup lang="ts">
import { t, locale, localeOptions } from '../locales'
import Icon from '../ui/Icon.vue'
import { appearance, blurCover, blurStrength, coverUnsaved, theme, themes } from './preferences'
</script>

<template>
  <div class="narrow stack">
    <section class="card">
      <RouterLink to="/account" class="list-row">
        <Icon name="account" /><span>{{ t.account }}</span><Icon name="right" :size="18" />
      </RouterLink>
      <label class="list-row language">
        <Icon name="language" /><span>{{ appearance.language }}</span>
        <select v-model="locale" :aria-label="appearance.language">
          <option v-for="(name, key) in localeOptions" :key="key" :value="key">{{ name }}</option>
        </select>
      </label>
      <label class="list-row">
        <Icon :name="theme === 'dark' ? 'moon' : 'sun'" /><span>{{ appearance.theme }}</span>
        <select v-model="theme" :aria-label="appearance.theme">
          <option v-for="mode in themes" :key="mode" :value="mode">{{ appearance[mode] }}</option>
        </select>
      </label>
    </section>
    <section class="card" :aria-label="appearance.coverDisplay">
      <h2>{{ appearance.content }}</h2>
      <label class="list-row">
        <Icon name="image" /><span>{{ appearance.blurCover }}</span>
        <input v-model="blurCover" type="checkbox" role="switch">
      </label>
      <label class="list-row strength">
        <span>{{ appearance.blurStrength }}</span>
        <b aria-hidden="true">{{ blurStrength }}</b>
        <input v-model.number="blurStrength" type="range" min="0" max="20" step="2" :disabled="!blurCover">
      </label>
      <p v-if="coverUnsaved" class="danger" role="status">{{ appearance.coverUnsaved }}</p>
    </section>
  </div>
</template>

<style scoped>
span { flex: 1 }
select { min-height: 44px; max-width: 60%; text-align: right; color: var(--primary); background: var(--surface) }
.list-row { padding: 8px 16px }
.list-row + .list-row { border-top: 1px solid var(--line); border-radius: 0 }
h2 { padding: 14px 16px 0; color: var(--primary) }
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
</style>
