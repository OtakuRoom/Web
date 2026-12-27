<script setup lang="ts">
import { computed, onMounted, ref, shallowRef, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import AccountSecurity from './AccountSecurity.vue'
import GiftPanel from './GiftPanel.vue'
import InvitationPanel from './InvitationPanel.vue'
import { accountSession, accountState } from './account/browser'
import { accountLink, balance, coinUnit, issueText, statusText, t } from './account-ui'
import { initializeConfiguredAccount } from './browse-content'
import { t as common } from './i18n'

const route = useRoute()
const router = useRouter()
const heading = ref<HTMLElement>()
const pending = ref(false)
const failedRefresh = shallowRef<typeof accountState.value>()
const signedIn = computed(() => accountState.value.status === 'signed-in')
const menu = [
  { name: 'account', path: '/account', icon: 'M4 7h16v13H4zM4 7V5l13-2v4m3 5h-5v3h5' },
  { name: 'security', path: '/account/security', icon: 'M6 10h12v11H6zM8 10V7a4 4 0 0 1 8 0v3m-4 5v2' },
  { name: 'invitations', path: '/account/invitations', icon: 'M3 5h18v14H3zM3 6l9 7 9-7' },
  { name: 'gifts', path: '/gifts', icon: 'M3 8h18v4H3zM5 12v9h14v-9m-7-4v13M12 8C0 8 8-3 12 8c4-11 12 0 0 0Z' },
] as const
const current = computed(() => menu.find(item => item.name === route.name)!)
const links = computed(() => menu.filter(item => signedIn.value || item.name === 'account' || item.name === 'security'))

function goBack() {
  if (window.history.state?.back) router.back()
  else void router.replace(route.name === 'account' ? '/' : accountLink(route, '/account'))
}
function focusTitle() { heading.value?.focus({preventScroll:true}) }
onMounted(focusTitle)
watch(() => route.fullPath, focusTitle, {flush:'post'})

async function refreshBalance(signal?: AbortSignal) {
  if (pending.value || accountState.value.status !== 'signed-in') return
  const userId = accountState.value.userId
  pending.value = true
  failedRefresh.value = undefined
  try {
    await accountSession.refreshBalance(signal)
    // A failed wallet read can resolve with a published issue instead of rejecting.
    if (accountState.value.issue === undefined && accountState.value.coin !== undefined) return
  } catch { /* An interrupted session can reject before publishing a wallet. */ }
  finally { pending.value = false }
  if (!signal?.aborted && accountState.value.status === 'signed-in' && accountState.value.userId === userId)
    failedRefresh.value = accountState.value
}
async function retry() {
  if (pending.value) return
  pending.value = true
  try { await initializeConfiguredAccount(true) } finally { pending.value = false }
}
</script>

<template>
  <div class="account-page" :class="{ overview: route.name === 'account' }">
    <div class="page-title">
      <button type="button" class="back" :aria-label="t.back" @click="goBack">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 5l-7 7 7 7" /></svg>
      </button>
      <h1 ref="heading" tabindex="-1">{{ t[current.name] }}</h1>
    </div>
    <div class="account-card">
      <template v-if="!signedIn">
        <p role="status">{{ statusText }}</p>
        <button v-if="accountState.status === 'error' || accountState.status === 'creation-uncertain'"
          class="secondary" type="button" :disabled="pending" @click="retry">{{ t.retry }}</button>
        <RouterLink v-if="route.name === 'invitations' || route.name === 'gifts'"
          :to="accountLink(route, '/account/security')" class="button secondary">{{ t.security }}</RouterLink>
      </template>
      <div v-else-if="route.name === 'account' && accountState.status === 'signed-in'" class="account-wallet">
        <p>{{ t.userId }}: <code>{{ accountState.userId }}</code></p>
        <strong aria-live="polite">{{ balance || t.balanceUnknown }}</strong>
        <p v-if="accountState.lastCost !== undefined">{{ t.lastCost }}: {{ accountState.lastCost }} {{ coinUnit(accountState.lastCost) }}</p>
        <button type="button" class="secondary" :disabled="pending" @click="refreshBalance()">{{ t.refresh }}</button>
      </div>
      <p v-if="failedRefresh === accountState" class="error" role="status">{{ t.refreshFailed }}</p>
      <p v-else-if="issueText" role="status">{{ issueText }}</p>
      <AccountSecurity v-if="route.name === 'security'" :key="route.fullPath" />
      <InvitationPanel v-else-if="route.name === 'invitations' && signedIn"
        :disabled="pending" :refresh-label="t.refresh" :refresh-balance="refreshBalance" />
      <div v-else-if="route.name === 'gifts' && signedIn" class="gifts">
        <svg viewBox="0 0 144 110" aria-hidden="true">
          <circle cx="72" cy="55" r="53" fill="#6f547e" opacity=".35" />
          <path fill="#ffe1b3" d="m22 18 3 8 8 3-8 3-3 8-3-8-8-3 8-3Zm101 35 3 8 8 3-8 3-3 8-3-8-8-3 8-3Zm-9-39 2 5 5 2-5 2-2 5-2-5-5-2 5-2Z" />
          <rect x="40" y="50" width="64" height="42" rx="5" fill="#dcaad5" />
          <rect x="36" y="38" width="72" height="16" rx="4" fill="#ffe4f4" />
          <path stroke="#ffcb8f" fill="none" stroke-width="6" d="M72 92V38C24 34 59 0 72 38c13-38 48-4 0 0Z" />
        </svg>
        <p>{{ common.giftAdNoReward }}</p>
        <GiftPanel :action-label="t.ad" />
      </div>
    </div>
    <nav :aria-label="t.account" class="account-links">
      <RouterLink v-for="item in links" :key="item.name" :to="accountLink(route, item.path)">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path :d="item.icon" /></svg>
        {{ t[item.name] }}
        <svg class="chevron" viewBox="0 0 24 24" aria-hidden="true"><path d="m10 6 6 6-6 6" /></svg>
      </RouterLink>
    </nav>
  </div>
</template>

<style scoped>
.account-page {
  display: grid; width: min(100%, 55rem); margin-inline: auto; align-items: start; gap: 1.25rem;
  grid-template: "title title" auto "menu card" auto / minmax(13rem, 30%) minmax(0, 1fr);
  overflow-wrap: anywhere;
}
.page-title { grid-area: title; display: flex; align-items: center; gap: .35rem; margin-inline-start: -.55rem; }
.page-title h1 { font-size: clamp(1.35rem, 3vw, 2rem); outline: 0; }
.back { flex: none; width: 44px; height: 44px; padding: 0; color: inherit; background: transparent; }
.back:hover, .account-links a:hover { background: var(--surface-raised); text-decoration: none; }
.back svg, .account-links svg { width: 22px; height: 22px; flex: none; fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }
.account-links { grid-area: menu; display: grid; gap: .25rem; }
.account-links a { display: flex; align-items: center; gap: .75rem; min-height: 52px; padding: .5rem .8rem; border-radius: 12px; color: inherit; }
.account-links a[aria-current] { color: var(--accent); font-weight: 650; background: var(--surface-raised); box-shadow: inset 3px 0 var(--accent); }
.account-links .chevron { display: none; }
.account-card {
  grid-area: card; display: grid; gap: 1rem; grid-template-columns: minmax(0, 1fr);
  background: var(--surface); border-radius: 18px; padding: clamp(1rem, 3vw, 2rem);
}
.account-card :deep(:is(button,input)), .account-card .button { min-height: 44px; min-width: 0; max-width: 100%; }
.account-card :deep(button) { font-size: .925rem; overflow-wrap: anywhere; }
.account-page :deep(:is(a,button,input,summary,[tabindex])) { scroll-margin-top: calc(var(--header-height) + 1rem); }
.account-wallet { display: grid; grid-template-columns: minmax(0, 1fr); gap: .6rem; justify-items: start; }
.account-wallet strong { color: var(--accent); font-size: clamp(1.65rem, 4vw, 2.5rem); font-variant-numeric: tabular-nums; }
.account-wallet button { margin-top: .5rem; }
.gifts { display: grid; justify-items: center; text-align: center; gap: 1.25rem; padding-block: .75rem; }
.gifts > svg { width: min(100%, 10rem); }
.gifts p { max-width: 32ch; text-wrap: balance; }
@media (max-width: 840px) {
  .account-page { width: min(100%, 36rem); grid-template: "title" auto "card" auto "menu" auto / minmax(0, 1fr); gap: .85rem; }
  .account-links { background: var(--surface); border-radius: 16px; padding: .35rem; gap: 0; }
  .account-links .chevron { display: block; margin-inline-start: auto; color: var(--muted); }
  .account-links a[aria-current], .account-page:not(.overview) .account-links { display: none; }
}
@media (max-width: 620px) {
  .account-page :deep(:is(a,button,input,summary)) { scroll-margin-bottom: calc(var(--bottom-nav-height) + 1rem); }
}
@media (forced-colors: active) {
  .account-links a[aria-current] { outline: 2px solid Highlight; }
}
</style>
