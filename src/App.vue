<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { useRoute } from 'vue-router'
import { locale, localeOptions, t } from './i18n'
import AccountPanel from './AccountPanel.vue'
import { initializeConfiguredAccount } from './browse-content'
const route = useRoute()
const browsingDetail = computed(() => ['source', 'album', 'scene'].includes(String(route.name)))
onMounted(() => { void initializeConfiguredAccount() })
</script>

<template>
  <header class="site-header">
    <RouterLink class="brand" to="/" aria-label="OtakuRoom">御宅室 <span>OTAKUROOM</span></RouterLink>
    <div class="site-tools">
      <label class="language"><span class="sr-only">{{ t.language }}</span>
        <select v-model="locale" :aria-label="t.language">
          <option v-for="(name, code) in localeOptions" :key="code" :value="code">{{ name }}</option>
        </select>
      </label>
      <AccountPanel />
    </div>
  </header>
  <nav class="site-nav" :aria-label="t.browse">
    <RouterLink to="/" custom v-slot="{ href, navigate, isExactActive }">
      <a :href="href" @click="navigate" :aria-current="isExactActive ? 'page' : browsingDetail ? 'location' : undefined">
      <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="3" /><path d="M3 10h18M10 10v11" /></svg>
      <span>{{ t.browse }}</span>
      </a>
    </RouterLink>
    <RouterLink to="/search">
      <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.8" cy="10.8" r="6.8" /><path d="m16 16 5 5" /></svg>
      <span>{{ t.searchAlbums }}</span>
    </RouterLink>
    <RouterLink to="/favorites">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 4h12v17l-6-4-6 4z" /></svg>
      <span>{{ t.favorites }}</span>
    </RouterLink>
    <RouterLink to="/history">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12a9 9 0 1 1 3 6.7M3 5v7h7M12 7v5l3 2" /></svg>
      <span>{{ t.history }}</span>
    </RouterLink>
  </nav>
  <main><RouterView /></main>
  <footer class="site-footer">{{ t.noGateway }} <span>·</span> {{ t.publicOnly }}</footer>
</template>
