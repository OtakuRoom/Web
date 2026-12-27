<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import { locale, localeOptions, t } from './i18n'
import GiftPanel from './GiftPanel.vue'
import AccountPanel from './AccountPanel.vue'
import { restoreLibrary } from './library'
import { createPressGuard } from './press-guard'
import { retryRead } from './network/read-retry'
import { loadSiteConfig } from './site-config'
import { configureSite, fixedSources } from './source-preferences'
import { initializeConfiguredAccount, isProductionReading, loadSourceNames } from './browse-content'
const route = useRoute()
// Retain a tap across route changes, but only block a new, marked action.
const guard = createPressGuard()
function guardIntent(event: MouseEvent) {
  const action = event.target instanceof Element && event.target.closest<HTMLElement>('[data-intent]')?.dataset.intent
  guard(event, action ? route.fullPath + ' ' + action : undefined)
}
const accountPage = computed(() => ['account','security','invitations','gifts'].includes(String(route.name)))
const singleSource = computed(() => fixedSources.value?.length === 1)
const browsingDetail = computed(() => ['explore', 'source', 'album', 'scene'].includes(String(route.name)) || (singleSource.value && route.name === 'search'))
const startup = ref<'loading' | 'ready' | 'error' | 'offline'>()
const lifetime = new AbortController()
let policyTimer: ReturnType<typeof setInterval> | undefined

// Account and gift pages need the same verified policy as the reader. Don't
// invalidate already authorized local media with a known-offline background poll.
function refreshPolicy() {
  if (navigator.onLine !== false) void loadSourceNames(lifetime.signal, true).catch(() => {})
}
function refreshVisiblePolicy() {
  if (!document.hidden) refreshPolicy()
}

async function start() {
  if (startup.value === 'loading' || startup.value === 'ready') return
  startup.value = 'loading'
  try {
    // Site scope is required even for stored favorites and direct scene links.
    const config = await retryRead(() => loadSiteConfig(lifetime.signal), lifetime.signal)
    if (lifetime.signal.aborted) return
    configureSite(config)
  } catch {
    startup.value = navigator.onLine ? 'error' : 'offline'
    return
  }
  restoreLibrary(lifetime.signal)
  startup.value = 'ready'
  if (isProductionReading()) {
    document.addEventListener('visibilitychange', refreshVisiblePolicy, {signal:lifetime.signal})
    window.addEventListener('online', refreshPolicy, {signal:lifetime.signal})
    policyTimer = setInterval(refreshVisiblePolicy, 60_000)
    // Direct user-page links have no Browse component to read the signed catalog.
    if (accountPage.value) refreshPolicy()
  }
  void initializeConfiguredAccount()
}
onMounted(() => {
  // The gift dialog is teleported outside the app. Its backdrop can cover a paid scene.
  document.addEventListener('click', guardIntent, {capture:true, signal:lifetime.signal})
  window.addEventListener('online', () => {
    if (startup.value === 'offline') void start()
  }, {signal: lifetime.signal})
  void start()
})
onBeforeUnmount(() => {
  lifetime.abort()
  clearInterval(policyTimer)
})
</script>

<template>
  <main v-if="startup !== 'ready'" class="site-start">
    <strong>御宅室<small>OTAKUROOM</small></strong>
    <section v-if="startup === 'error' || startup === 'offline'" class="site-config-error" role="alert">
      <h1>{{ startup === 'offline' ? t.offline : t.configProblem }}</h1>
      <p v-if="startup === 'error'">{{ t.configHint }}</p>
      <button type="button" @click="start">{{ t.retry }}</button>
    </section>
    <p v-else role="status">{{ t.settingUp }}</p>
  </main>
  <template v-else>
  <header class="site-header">
    <RouterLink class="brand" to="/" aria-label="OtakuRoom">
      <svg class="brand-mark" viewBox="0 0 36 36" aria-hidden="true">
        <rect width="36" height="36" rx="10" fill="currentColor" />
        <path d="m8 15 10-7 10 7v12l-10-4-10 4zm0 0 10 4 10-4m-10 4v4"
          fill="none" stroke="#271d2e" stroke-width="2.2" stroke-linejoin="round" />
      </svg>
      <span>御宅室<small>OTAKUROOM</small></span>
    </RouterLink>
    <div class="site-tools">
      <label class="language" :title="t.language">
        <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" />
          <path d="M3 12h18M12 3a15 15 0 0 0 0 18m0-18a15 15 0 0 1 0 18"/>
        </svg>
        <select v-model="locale" :aria-label="t.language">
          <option v-for="(name, code) in localeOptions" :key="code" :value="code">{{ name }}</option>
        </select>
      </label>
      <GiftPanel :navigate="accountPage" />
      <AccountPanel />
    </div>
  </header>
  <nav class="site-nav" :aria-label="t.browse">
    <RouterLink to="/" custom v-slot="{ href, navigate, isExactActive }">
      <a :href="href" @click="navigate" :aria-current="isExactActive ? 'page' : browsingDetail ? 'location' : undefined">
      <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="3" /><path d="M3 10h18M10 10v11" /></svg>
      <span>{{ singleSource ? t.albums : t.browse }}</span>
      </a>
    </RouterLink>
    <RouterLink v-if="!singleSource" to="/search" :aria-label="t.searchAlbums">
      <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.8" cy="10.8" r="6.8" /><path d="m16 16 5 5" /></svg>
      <span>{{ t.searchShort }}</span>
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
  </template>
</template>
