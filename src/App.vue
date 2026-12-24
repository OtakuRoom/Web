<script setup lang="ts">
import { onMounted } from 'vue'
import { locale, localeOptions, t } from './i18n'
import AccountPanel from './AccountPanel.vue'
import { initializeConfiguredAccount } from './browse-content'
onMounted(() => { void initializeConfiguredAccount() })
</script>

<template>
  <header class="site-header">
    <RouterLink class="brand" to="/" aria-label="OtakuRoom">御宅室 <span>OTAKUROOM</span></RouterLink>
    <nav :aria-label="t.browse">
      <RouterLink to="/">{{ t.browse }}</RouterLink>
      <RouterLink to="/search">{{ t.searchAlbums }}</RouterLink>
      <RouterLink to="/favorites">{{ t.favorites }}</RouterLink>
      <RouterLink to="/history">{{ t.history }}</RouterLink>
    </nav>
    <AccountPanel />
    <label class="language"><span class="sr-only">{{ t.language }}</span>
      <select v-model="locale" :aria-label="t.language">
        <option v-for="(name, code) in localeOptions" :key="code" :value="code">{{ name }}</option>
      </select>
    </label>
  </header>
  <main><RouterView /></main>
  <footer>{{ t.noGateway }} <span>·</span> {{ t.publicOnly }}</footer>
</template>
