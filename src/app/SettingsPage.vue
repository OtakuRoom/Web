<script setup lang="ts">
import { t, locale, localeOptions } from '../locales'
import Icon from '../ui/Icon.vue'
import CoverControls from './CoverControls.vue'
import { appearance, theme, themes } from './preferences'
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
      <CoverControls />
    </section>
  </div>
</template>

<style scoped>
span { flex: 1 }
select { min-height: 44px; max-width: 60%; text-align: right; color: var(--primary); background: var(--surface) }
.list-row { padding: 8px 16px }
.list-row + .list-row { border-top: 1px solid var(--line); border-radius: 0 }
h2 { padding: 14px 16px 0; color: var(--primary) }
</style>
