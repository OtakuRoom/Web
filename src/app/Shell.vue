<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch, watchEffect } from 'vue'
import { useRoute } from 'vue-router'
import { accountRevision, accountState } from '../account/browser'
import { accountLink } from '../account/links'
import { loadSiteConfig } from '../catalog/config'
import { clearMatches, clearSnapshots, resetPublications } from '../catalog/snapshots'
import { configureSite, fixedSources } from '../catalog/subscriptions'
import { ChatAction, type ChatCapability, type ChatDraft, type ChatNotice, type ChatReceipt } from '../chat/entry'
import { useChatCapability } from '../chat/provider'
import type { ChatMessage } from '../chat/history'
import { locale, localeOptions, languageUnsaved, t, useLabels } from '../locales'
import { retryRead } from '../network/read-retry'
import { restoreLibrary } from '../records/storage'
import Icon from '../ui/Icon.vue'
import { currentPolicy, initializeConfiguredAccount, isProductionReading, loadSourceNames, sourceCatalogRevision } from './runtime'
import { activeTab, failedPage, guardIntent, goBack, openPage, pageWait, resetVisits, switchTab, viewRevision } from './navigation'
import { retainedPublications, retainedSubscriptions } from './connection'
import { appearance, rail, railUnsaved } from './preferences'
import WorkshopTabs from './WorkshopTabs.vue'
import OpenLink from './OpenLink.vue'
import RouteNotice from './RouteNotice.vue'

const props = defineProps<{ chat?: ChatCapability }>()
const ChatDialog = shallowRef<typeof import('../chat/ChatDialog.vue')['default']>()
const labels = useLabels({
  assistant: ['布莱克', '布萊克', 'Blake', 'ブレイク'],
  chatFailed: ['无法打开 AI 对话。', '無法開啟 AI 對話。', 'Could not open AI Chat.', 'AI チャットを開けませんでした。'],
  chatUnavailable: [
    '仍无法打开 AI 对话。请在新标签页打开首页，若有对话入口，请重新打开。',
    '仍無法開啟 AI 對話。請在新分頁開啟首頁，若有對話入口，請重新開啟。',
    'AI Chat still could not open. Open home in a new tab and try Chat again if available.',
    'AI チャットを開けませんでした。新しいタブでホームを開き、チャットが利用できる場合はもう一度お試しください。',
  ],
  newHome: ['在新标签页打开首页', '在新分頁開啟首頁', 'Open home in a new tab', '新しいタブでホームを開く'],
  config: ['无法加载站点配置', '無法載入網站設定', 'The site configuration could not be loaded.', 'サイト設定を読み込めませんでした'],
  hint: ['请重试，或联系站点管理员检查 /config.json。', '請重試，或聯絡網站管理員檢查 /config.json。', 'Try again or ask the site owner to check /config.json.', '再試行するか、管理者に /config.json の確認を依頼してください。'],
  accountStatus: ['正在连接', '正在連線', 'Connecting', '接続中'],
  app: ['御宅室', '御宅室', 'OtakuRoom', '御宅室'],
})
const route = useRoute()
const stage = ref<'config' | 'ready' | 'offline' | 'error'>()
const reading = computed(() => route.name === 'scene')
const inWorkshop = computed(() => ['home', 'explore', 'categories', 'search', 'favorites', 'history'].includes(String(route.name)))
const viewKey = computed(() => {
  // Keep the history reader's fullscreen host mounted across album changes.
  // The directory and media still change with the verified route.
  if (reading.value && window.history.state?.sceneHistory) return 'scene-history'
  if (route.name === 'album' || reading.value) return 'publication/' + route.params.cid
  if (inWorkshop.value || route.name === 'source') return viewRevision.value + route.path
  // Both tabs can open the same account URL. Never carry a form between them.
  return activeTab.value + route.path
})
const settingsRoot = computed(() => route.name === 'settings')
const account = computed(() => accountState.value.status === 'signed-in' ? accountState.value : undefined)
const chat = useChatCapability(() => props.chat)
const chatEntry = ref<HTMLButtonElement>()
const chatView = shallowRef<{
  visible: boolean; openFailed: boolean; busy: boolean; messages: ChatMessage[]; notice?: ChatNotice; restore?: ChatDraft; receipt?: ChatReceipt
}>({
  visible: false, openFailed: false, busy: false, messages: [],
})
let chatAction: ChatAction | undefined
let chatFrame: number | undefined
function publishChat() {
  chatFrame = undefined
  chatView.value = {
    openFailed: chatAction?.openFailed ?? false,
    visible: chatAction?.visible ?? false, busy: chatAction?.busy ?? false,
    messages: chatAction?.messages ?? [], notice: chatAction?.notice, restore: chatAction?.restore, receipt: chatAction?.receipt,
  }
}
function refreshChat() {
  if (chatAction?.busy && chatView.value.busy) {
    chatFrame ??= requestAnimationFrame(publishChat)
    return
  }
  if (chatFrame !== undefined) cancelAnimationFrame(chatFrame)
  publishChat()
}
// A failed module fetch can stay rejected in this document. Give an explicit
// retry one distinct bundled URL. Share only the component load across grants.
const retryPanel = import.meta.glob<typeof import('../chat/ChatDialog.vue')>(
  '../chat/ChatDialog.vue', { query: '?retry' },
)['../chat/ChatDialog.vue']
const panelLoads = [() => import('../chat/ChatDialog.vue'), retryPanel]
let pendingPanel: Promise<void> | undefined
function loadPanel() {
  if (pendingPanel) return pendingPanel
  const load = panelLoads.shift()
  if (!load) return Promise.reject(new Error('Chat panel unavailable'))
  pendingPanel = load().then(module => { ChatDialog.value = module.default }, error => {
    pendingPanel = undefined
    throw error
  })
  return pendingPanel
}
function openChat() {
  const capability = chat.value
  if (!capability) return
  if (chatAction?.openFailed) chatEntry.value?.focus({ preventScroll: true })
  chatAction ??= new ChatAction(capability, refreshChat)
  void chatAction.open(loadPanel)
}
function sendChat(text: string, price?: number) { void chatAction?.send(text, price) }
watch(chat, () => {
  chatAction?.dispose()
  chatAction = undefined
  refreshChat()
}, { flush: 'sync' })
const balance = computed(() => account.value?.coin === undefined ? '' : String(account.value.coin) + ' ' + t.value.coins)
const titles = computed<Record<string, string>>(() => ({
  home: t.value.subscribed, explore: t.value.explore, categories: t.value.categories,
  search: t.value.globalSearch, favorites: t.value.watchlist, history: t.value.history,
  account: t.value.account, security: t.value.security, invitations: t.value.invitation,
  gifts: t.value.gifts, settings: t.value.settings, source: t.value.source, album: t.value.album, scene: t.value.scene,
}))
const title = computed(() => titles.value[String(route.name)] ?? labels.value.app)
const fallback = computed(() => {
  if (['security', 'invitations', 'gifts'].includes(String(route.name))) return accountLink(route, '/account')
  return activeTab.value === 'settings' ? '/settings' : '/'
})
const lifetime = new AbortController()
const { signal } = lifetime
let timer: ReturnType<typeof setInterval> | undefined

watchEffect(() => { document.title = title.value + ' · ' + labels.value.app })
function checkPolicy(allowHidden = false) {
  if (stage.value !== 'ready' || !isProductionReading() || !navigator.onLine || (!allowHidden && document.hidden)) return
  void loadSourceNames(signal, true).catch(() => { /* Invalidations reach the active page through the policy observer. */ })
}
function limitRoutes() {
  if (fixedSources.value && route.name === 'explore') openPage('/', true)
}
watch(() => route.path, () => {
  limitRoutes()
  if (!reading.value) checkPolicy()
})

// Updates arrive with the site. Load its current settings before opening a
// saved link because a deployment can narrow the available catalog.
async function start() {
  if (stage.value === 'config' || stage.value === 'ready') return
  stage.value = 'config'
  try {
    const config = await retryRead(() => loadSiteConfig(signal), signal)
    signal.throwIfAborted()
    configureSite(config)
  } catch {
    if (!signal.aborted) stage.value = navigator.onLine ? 'error' : 'offline'
    return
  }
  restoreLibrary(signal)
  limitRoutes()
  stage.value = 'ready'
  checkPolicy()
  void initializeConfiguredAccount()
  if (isProductionReading()) timer = setInterval(checkPolicy, 60_000)
}

// Publication evidence spans routes, including links that bypass the gallery.
watch(sourceCatalogRevision, revision => {
  const subscriptions = retainedSubscriptions(revision)
  const publications = retainedPublications(revision)
  resetPublications(publications && subscriptions ? new Map([...subscriptions, ...publications]) : publications ?? subscriptions)
}, { flush: 'sync' })
watch([accountRevision, fixedSources], () => {
  clearMatches()
  clearSnapshots()
  if (stage.value === 'ready') resetVisits()
}, { flush: 'sync' })
watch(currentPolicy, (next, previous) => { if (previous && !next) clearSnapshots() }, { flush: 'sync' })

onMounted(() => {
  window.addEventListener('pagehide', clearSnapshots, { signal })
  document.addEventListener('click', guardIntent, { capture: true, signal })
  // A suspended tab can miss policy changes while its refresh timer is paused.
  document.addEventListener('visibilitychange', () => checkPolicy(), { signal })
  window.addEventListener('online', () => {
    if (stage.value === 'offline') void start()
    else checkPolicy(true)
  }, { signal })
  window.addEventListener('pageshow', e => { if (e.persisted) checkPolicy() }, { signal })
  void start()
})
onBeforeUnmount(() => {
  chatAction?.dispose()
  clearInterval(timer)
  lifetime.abort()
})
</script>

<template>
  <main v-if="stage !== 'ready'" class="site-start">
    <section v-if="stage === 'offline' || stage === 'error'" class="site-config-error stack" role="alert">
      <h1>{{ stage === 'offline' ? t.offline : labels.config }}</h1>
      <p v-if="stage === 'error'">{{ labels.hint }}</p>
      <button class="button primary" @click="start"><Icon name="retry" :size="20" />{{ t.retry }}</button>
    </section>
    <p v-else class="row" role="status"><span class="spinner" />{{ t.loading }}</p>
  </main>
  <div v-else class="shell" :class="{ reading, detail: !inWorkshop }">
    <a class="skip" href="#main" @click.prevent="($el as HTMLElement).querySelector<HTMLElement>('#main')?.focus()">{{ appearance.skip }}</a>
    <nav class="site-nav" :aria-label="labels.app">
      <button class="icon-button rail-toggle" :title="rail === 'expanded' ? appearance.collapse : appearance.expand"
              :aria-label="rail === 'expanded' ? appearance.collapse : appearance.expand"
              @click="rail = rail === 'expanded' ? 'collapsed' : 'expanded'">
        <Icon :name="rail === 'expanded' ? 'collapse' : 'expand'" :size="21" />
      </button>
      <a href="/" :aria-current="activeTab === 'workshop' ? (route.name === 'home' ? 'page' : 'location') : undefined"
         @click="switchTab($event, 'workshop')">
        <i><Icon name="globe" /></i><span>{{ t.workshop }}</span>
      </a>
      <a href="/settings" :aria-current="activeTab === 'settings' ? (settingsRoot ? 'page' : 'location') : undefined"
         @click="switchTab($event, 'settings')">
        <i><Icon name="settings" /></i><span>{{ t.settings }}</span>
      </a>
      <button v-if="chat" ref="chatEntry" class="chat-nav" type="button" aria-haspopup="dialog" @click="openChat">
        <i><Icon name="assistant" /></i><span>{{ labels.assistant }}</span>
      </button>
    </nav>
    <header class="site-header">
      <div class="app-bar">
        <template v-if="!inWorkshop">
          <button v-if="!settingsRoot" class="icon-button" :aria-label="t.back" @click="goBack(fallback)"><Icon name="back" /></button>
          <h1>{{ title }}</h1>
        </template>
        <h1 v-else class="workshop-title">{{ t.workshop }}</h1>
        <div class="app-tools">
          <button class="account-enter" data-place="account-enter" type="button" :aria-label="t.account" :aria-description="balance || undefined"
                  :title="account?.userId || t.account" @click="openPage(accountLink(route, '/account'))">
            <span class="avatar"><Icon name="account" :size="20" /></span>
            <template v-if="account?.coin !== undefined">
              <Icon class="coin" name="coin" :size="20" /><span class="balance ellipsis" :title="balance">{{ account.coin }}</span>
            </template>
            <span v-else class="account-word">{{ accountState.status === 'connecting' ? labels.accountStatus : t.account }}</span>
          </button>
          <OpenLink />
          <label v-if="!settingsRoot" class="language" :title="appearance.language">
            <Icon name="language" :size="21" />
            <select v-model="locale" :aria-label="appearance.language">
              <option v-for="(label, code) of localeOptions" :key="code" :value="code">{{ label }}</option>
            </select>
          </label>
          <RouterLink v-if="account && route.name !== 'gifts'" class="icon-button gift-enter" :aria-label="t.gifts"
                      :title="t.gifts" :to="accountLink(route, '/gifts')"><Icon name="gift" /></RouterLink>
        </div>
      </div>
      <p v-if="!settingsRoot && languageUnsaved" class="danger language-status" role="status">{{ t.languageUnsaved }}</p>
      <p v-if="railUnsaved" class="danger rail-status" role="status">{{ appearance.railUnsaved }}</p>
      <div v-if="chat && chatView.openFailed" class="row chat-failure">
        <span id="chat-failure" class="danger" role="alert">{{ panelLoads.length ? labels.chatFailed : labels.chatUnavailable }}</span>
        <button v-if="panelLoads.length" class="button" type="button" aria-describedby="chat-failure" @click="openChat">{{ t.retry }}</button>
        <a v-else class="button" href="/" target="_blank" rel="noopener noreferrer" aria-describedby="chat-failure">{{ labels.newHome }}</a>
      </div>
      <WorkshopTabs v-if="inWorkshop" />
    </header>
    <main id="main" tabindex="-1">
      <RouterView :key="viewKey" v-if="!(fixedSources && route.name === 'explore')" />
    </main>
    <ChatDialog v-if="chatView.visible && ChatDialog" :messages="chatView.messages" :busy="chatView.busy"
                :notice="chatView.notice" :restore="chatView.restore" :receipt="chatView.receipt"
                @send="sendChat" @stop="chatAction?.stop()"
                @reset="chatAction?.reset()" @close="chatAction?.close()" />
    <RouteNotice v-if="failedPage || pageWait" />
  </div>
</template>

<style scoped>
.site-start { min-height: 100dvh; display: grid; place-items: center; padding: 24px; color: var(--primary) }
.site-config-error { justify-items: center; color: var(--ink); text-align: center }
/* Use browser zoom for the whole page to avoid applying a second scale. */
.shell {
  min-height: 100dvh;
  padding-inline: calc(var(--rail) + env(safe-area-inset-left)) env(safe-area-inset-right);
  padding-bottom: var(--bottom-height);
}
.shell.detail { --scroll-inset: calc(var(--header) + 8px) }
.shell.reading:has(.scene-reader) { padding: 0 }
.shell.reading:has(.scene-reader) > :is(.site-nav,.site-header,.skip) { display: none }
@media (forced-colors: active) {
  .site-nav [aria-current] i { outline: 2px solid Highlight }
}
#main:focus { outline: none }
.skip { position: fixed; inset: 4px auto auto 4px; z-index: 100; padding: 12px; border-radius: 8px; background: var(--surface) }
/* Keep the keyboard shortcut reachable without using screen space until focused. */
.skip:not(:focus) { transform: translateY(-160%) }
.site-nav {
  position: fixed;
  z-index: 8;
  display: flex;
  top: 0;
  bottom: 0;
  left: 0;
  padding: max(12px, env(safe-area-inset-top)) 0 max(12px, env(safe-area-inset-bottom)) env(safe-area-inset-left);
  width: calc(var(--rail) + env(safe-area-inset-left));
  align-items: center;
  flex-direction: column;
  gap: 8px;
  background: var(--soft);
}
.site-nav :is(a, .chat-nav) {
  min-height: 64px;
  width: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
  color: var(--muted);
  font-weight: 500;
  font-size: 12px;
  line-height: 1.25;
  gap: 4px;
}
.site-nav i { width: 56px; height: 32px; border-radius: 28px; display: grid; place-items: center }
.site-nav :is(a, .chat-nav):hover i { background: var(--pressed) }
.site-nav a[aria-current] { color: var(--ink); font-weight: 700 }
.site-nav [aria-current] i { background: var(--tonal); color: var(--on-tonal) }
.site-nav :is(a, .chat-nav):focus-visible { outline-offset: -3px }
.rail-toggle { display: none }
.site-header {
  position: sticky;
  top: 0;
  background: var(--bg);
  padding-top: env(safe-area-inset-top);
  z-index: 10;
  box-shadow: 0 1px 0 var(--line);
}
.app-bar { display: flex; align-items: center; height: var(--bar-height); padding-inline: var(--gutter) }
h1 { white-space: nowrap; overflow: hidden; text-overflow: ellipsis }
.app-tools { display: flex; align-items: center; margin-inline-start: auto; gap: 4px }
.account-enter { order: 1; min-width: 44px; height: 44px; padding-inline: 6px 8px; font-weight: 550; border-radius: 24px }
.account-enter:hover { background: var(--pressed) }
.avatar { background: var(--tonal); color: var(--on-tonal); width: 32px; height: 32px; border-radius: 50%; display: grid; place-items: center }
.coin { color: #a56509 }
html[data-theme=dark] .coin { color: #ffcc6b }
.balance { font-variant-numeric: tabular-nums; max-width: min(24vw, 160px) }
.account-enter .avatar, .account-enter .coin { flex: none }
.language { overflow: hidden; display: grid; place-items: center; position: relative; height: 44px; width: 44px; border-radius: 50% }
.language:hover { background: var(--pressed) }
.language select { position: absolute; inset: 0; width: 44px; opacity: 0 }
.language:focus-within { outline: 3px solid var(--primary) }
.chat-failure { padding-inline: var(--gutter); flex-wrap: wrap }
.language-status, .rail-status { padding: 0 var(--gutter) 8px; flex-basis: 100% }
.rail-status { display: none }
.gift-enter { color: var(--primary) }
@media (min-width: 1080px) {
  .rail-toggle { display: inline-flex; margin: 0 0 16px }
  .rail-status { display: block }
  html[data-rail=expanded] .site-nav :is(a, .chat-nav) { font-size: 14px; gap: 6px; min-height: 72px }
}
@media (max-width: 1079px) {
  .site-nav span { font-size: 11px; max-width: 68px }
}
@media (max-width: 719px) and (orientation: portrait), (max-width: 719px) and (min-height: 561px) {
  .site-nav {
    width: 100%;
    height: var(--bottom-height);
    top: auto;
    flex-direction: row;
    padding: 0 env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left);
    gap: 0;
  }
  .site-nav span { font-size: 12px; max-width: none }
  .workshop-title { position: absolute; clip-path: inset(50%); width: 1px; height: 1px; overflow: hidden }
  .shell:not(.detail) .app-tools { width: 100%; margin: 0; gap: 0 }
  .shell:not(.detail) .account-enter { order: -1; margin-inline-end: auto; padding-left: 4px }
  .detail .account-enter { order: 0; padding-inline: 0 }
  .detail .account-enter :is(.account-word, .balance, .coin) { display: none }
  .detail .app-bar { padding-inline: 4px }
  .detail .app-tools { gap: 0 }
  .detail h1 { font-size: 16px }
}
@media (max-width: 460px) {
  .detail .app-tools :deep(> button:not(.account-enter)) { display: none }
}
@media (orientation: landscape) and (max-height: 560px) {
  .shell:not(.detail) .site-header { display: flex; flex-flow: row-reverse wrap; align-items: center }
  .shell:not(.detail) .app-bar { padding: 0 4px }
  .shell:not(.detail) .app-bar :is(.workshop-title,.account-word,.balance,.coin) { display: none }
  .shell:not(.detail) .app-tools :deep(> button:not(.account-enter)) { display: none }
  .shell:not(.detail) .app-tools { gap: 0 }
  .shell:not(.detail) .workshop-tabs { flex: 1 0 auto }
  .shell:not(.detail) .account-enter { padding: 0; width: 44px }
}
</style>
