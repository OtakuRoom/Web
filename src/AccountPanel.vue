<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'
import { useRoute } from 'vue-router'
import { locale, t as common } from './i18n'
import InvitationPanel from './InvitationPanel.vue'
import { accountRevision, accountSession, accountState } from './account/browser'
import { validSignInId } from './account/session'
import { initializeConfiguredAccount } from './browse-content'

const labels = {
  en: { userId: 'User ID', recovery: 'Recovery sign-in ID', showRecovery: 'Show login ID', hideRecovery: 'Hide login ID', copyRecovery: 'Copy login ID', recoveryUnavailable: 'Login ID unavailable.', copied: 'Copied.', copyFailed: 'Could not copy. Select the displayed ID to copy it manually.', account: 'Account', coin: 'Coins', balanceUnknown: 'Balance unavailable', lastCost: 'Last purchase', refresh: 'Refresh balance', serviceError: 'Server error', uncertainPurchase: 'A purchase result is unknown; it will not be repeated.', lowBalance: 'Not enough coins.', switch: 'Sign in with an existing ID', id: 'Sign-in ID', submit: 'Sign in', signOut: 'Sign out', cancel: 'Cancel', retry: 'Retry', connecting: 'Signing in…', signedOut: 'Not signed in', unavailable: 'Account service unavailable. No new account was created.', uncertain: 'Account creation is unconfirmed. Recovery is only possible with the same authenticated device.' },
  cn: { userId: '用户 ID', recovery: '恢复登录 ID', showRecovery: '查看登录 ID', hideRecovery: '隐藏登录 ID', copyRecovery: '复制登录 ID', recoveryUnavailable: '暂无法查看登录 ID。', copied: '已复制。', copyFailed: '无法复制，请选中显示的 ID 手动复制。', account: '账户', coin: '金币', balanceUnknown: '余额暂不可查', lastCost: '最近消费', refresh: '刷新余额', serviceError: '服务端错误', uncertainPurchase: '有一笔消费结果未知，不会自动重复扣币。', lowBalance: '金币不足。', switch: '使用已有 ID 登录', id: '登录 ID', submit: '登录', signOut: '退出登录', cancel: '取消', retry: '重试', connecting: '正在登录…', signedOut: '尚未登录', unavailable: '账户服务暂不可用，不会因此另建账户。', uncertain: '账户创建结果未确认，仅同一认证设备可恢复。' },
  tw: { userId: '使用者 ID', recovery: '復原登入 ID', showRecovery: '查看登入 ID', hideRecovery: '隱藏登入 ID', copyRecovery: '複製登入 ID', recoveryUnavailable: '暫無法查看登入 ID。', copied: '已複製。', copyFailed: '無法複製，請選取顯示的 ID 手動複製。', account: '帳戶', coin: '金幣', balanceUnknown: '餘額暫不可查', lastCost: '最近消費', refresh: '重新整理餘額', serviceError: '伺服器錯誤', uncertainPurchase: '有一筆消費結果未知，不會自動重複扣幣。', lowBalance: '金幣不足。', switch: '使用已有 ID 登入', id: '登入 ID', submit: '登入', signOut: '登出', cancel: '取消', retry: '重試', connecting: '正在登入…', signedOut: '尚未登入', unavailable: '帳戶服務暫不可用，不會因此另建帳戶。', uncertain: '帳戶建立結果未確認，僅同一認證裝置可恢復。' },
  ja: { userId: 'ユーザー ID', recovery: '復旧用ログイン ID', showRecovery: 'ログイン ID を表示', hideRecovery: 'ログイン ID を非表示', copyRecovery: 'ログイン ID をコピー', recoveryUnavailable: 'ログイン ID を取得できません。', copied: 'コピーしました。', copyFailed: 'コピーできませんでした。表示された ID を選択して手動でコピーしてください。', account: 'アカウント', coin: 'コイン', balanceUnknown: '残高を確認できません', lastCost: '直近の購入', refresh: '残高を更新する', serviceError: 'サーバーエラー', uncertainPurchase: '購入結果を確認できません。自動で再購入しません。', lowBalance: 'コインが不足しています。', switch: '既存の ID でログイン', id: 'ログイン ID', submit: 'ログイン', signOut: 'ログアウト', cancel: 'キャンセル', retry: '再試行', connecting: 'ログイン中…', signedOut: '未ログイン', unavailable: 'アカウントサービスを利用できません。新しいアカウントは作成しません。', uncertain: '作成結果を確認できません。同じ認証済み端末でのみ復旧できます。' },
}
const help = {
  en: {
    format: 'Use exactly 32 letters (A–Z, a–z) or digits (0–9), with no spaces.',
    save: 'Save your login ID privately before switching accounts or signing out. You’ll need it to sign back in.',
    forget: 'Signing out removes your login ID from this browser. Have you saved it?',
    confirm: 'Sign out now',
  },
  cn: {
    format: '登录 ID 须为 32 位英文字母或数字，不能包含空格。',
    save: '切换账户或退出前，请妥善保存登录 ID。再次登录时需要用到它，请勿分享。',
    forget: '退出后，此浏览器将移除登录 ID。你保存好了吗？',
    confirm: '确认退出',
  },
  tw: {
    format: '登入 ID 須為 32 個英文字母或數字，不能包含空格。',
    save: '切換帳戶或登出前，請妥善保存登入 ID。再次登入時需要用到它，請勿分享。',
    forget: '登出後，此瀏覽器將移除登入 ID。你已儲存了嗎？',
    confirm: '確認登出',
  },
  ja: {
    format: 'ログイン ID は半角英数字 32 文字です。空白は使えません。',
    save: 'アカウントの切り替えやログアウトの前に、ログイン ID を安全な場所に保存してください。再ログインに必要です。他の人と共有しないでください。',
    forget: 'ログアウトすると、このブラウザからログイン ID が削除されます。保存しましたか？',
    confirm: 'ログアウトする',
  },
}
const t = computed(() => ({ ...labels[locale.value], ...help[locale.value] }))
const open = ref(false)
const input = ref('')
const multilinePaste = ref(false)
const switching = ref(false)
const signingOut = ref(false)
const pending = ref(false)
const route = useRoute()
const id = useId()
const root = ref<HTMLElement>()
const panel = ref<HTMLElement>()
const trigger = ref<HTMLButtonElement>()
const closeButton = ref<HTMLButtonElement>()
const switchButton = ref<HTMLButtonElement>()
const signOutButton = ref<HTMLButtonElement>()
const cancelSignOut = ref<HTMLButtonElement>()
const login = ref<HTMLInputElement>()
const amount = computed(() => accountState.value.status === 'signed-in' && accountState.value.coin !== undefined
  ? String(accountState.value.coin) : '')
const coinUnit = (value: string | number) => locale.value === 'en' && Number(value) === 1 ? 'Coin' : t.value.coin
const balance = computed(() => amount.value ? `${amount.value} ${coinUnit(amount.value)}` : '')
const triggerLabel = computed(() => balance.value ? `${t.value.account} · ${balance.value}` : t.value.account)
const invalidId = computed(() => multilinePaste.value || (input.value !== '' && !validSignInId(input.value)))
// A single-line password input silently removes line breaks before the input event.
function rejectMultiline(event: ClipboardEvent) {
  if (!/[\r\n]/.test(event.clipboardData?.getData('text/plain') ?? '')) return
  event.preventDefault()
  input.value = ''
  multilinePaste.value = true
}
const nativePopover = typeof HTMLElement.prototype.showPopover === 'function'
let headerResize: ResizeObserver | undefined
function positionPopover() {
  const anchor = trigger.value
  if (!anchor || !open.value) return
  const top = (anchor.closest('header') ?? anchor).getBoundingClientRect().bottom
  const right = document.documentElement.clientWidth - anchor.getBoundingClientRect().right
  panel.value?.style.setProperty('--panel-top', Math.ceil(top) + 8 + 'px')
  panel.value?.style.setProperty('--panel-right', Math.max(12, right) + 'px')
}
function setOpen(value: boolean) {
  open.value = value
  resetActions()
  if (!value) return
  positionPopover()
  void nextTick(() => {
    if (!open.value || !panel.value) return
    panel.value.scrollTop = 0
    closeButton.value?.focus({ preventScroll: true })
  })
}
function closePanel(returnFocus = true) {
  if (!open.value) return
  if (nativePopover) panel.value?.hidePopover()
  else setOpen(false)
  if (returnFocus) trigger.value?.focus({ preventScroll: true })
}
function leavePanel(event: Event) {
  if (open.value && !event.composedPath().includes(root.value!)) closePanel(false)
}
const recoveryId = ref<string>()
const recoveryPending = ref(false)
const recoveryStatus = ref<'recoveryUnavailable' | 'copied' | 'copyFailed'>()
let recoveryRequest: AbortController | undefined
function clearRecovery() {
  recoveryRequest?.abort()
  recoveryRequest = undefined
  recoveryId.value = undefined
  recoveryStatus.value = undefined
  recoveryPending.value = false
}
function resetActions() {
  clearRecovery()
  input.value = ''
  multilinePaste.value = false
  switching.value = false
  signingOut.value = false
}
function clearWhenHidden() {
  if (!document.hidden) return
  clearRecovery()
  input.value = ''
  multilinePaste.value = false
}
watch(accountRevision, resetActions, { flush: 'sync' })
watch(() => route.fullPath, () => closePanel(false), { flush: 'sync' })
onMounted(() => {
  const header=trigger.value?.closest('header')
  if (header) {
    headerResize=new ResizeObserver(positionPopover)
    headerResize.observe(header)
  }
  document.addEventListener('visibilitychange', clearWhenHidden)
  document.addEventListener('focusin', leavePanel)
  if (!nativePopover) document.addEventListener('pointerdown', leavePanel)
  window.addEventListener('pagehide', resetActions)
})
onBeforeUnmount(() => {
  headerResize?.disconnect()
  resetActions()
  document.removeEventListener('visibilitychange', clearWhenHidden)
  document.removeEventListener('focusin', leavePanel)
  document.removeEventListener('pointerdown', leavePanel)
  window.removeEventListener('pagehide', resetActions)
})
function currentRecovery(request:AbortController,userId:string) {
  return recoveryRequest===request && !request.signal.aborted && !document.hidden && open.value && !switching.value &&
    accountState.value.status==='signed-in' && accountState.value.userId===userId
}
async function showRecovery() {
  if (recoveryId.value) { clearRecovery(); return }
  if (busy.value || recoveryPending.value || accountState.value.status!=='signed-in') return
  const userId=accountState.value.userId
  clearRecovery()
  const request=recoveryRequest=new AbortController()
  recoveryPending.value=true
  try {
    const id=await accountSession.revealSignInId(userId,request.signal)
    if (currentRecovery(request,userId)) recoveryId.value=id
  } catch {
    if (currentRecovery(request,userId)) recoveryStatus.value='recoveryUnavailable'
  } finally {
    if (currentRecovery(request,userId)) recoveryPending.value=false
  }
}
async function copyRecovery() {
  if (!recoveryId.value || busy.value || recoveryPending.value || !recoveryRequest || accountState.value.status!=='signed-in') return
  const request=recoveryRequest, userId=accountState.value.userId
  recoveryPending.value=true
  recoveryStatus.value=undefined
  try {
    await accountSession.copySignInId(userId,recoveryId.value,id=>{
      if (!currentRecovery(request,userId) || id!==recoveryId.value) throw new Error('Copy cancelled.')
      return navigator.clipboard.writeText(id)
    },request.signal)
    if (currentRecovery(request,userId)) recoveryStatus.value='copied'
  } catch {
    if (currentRecovery(request,userId)) recoveryStatus.value='copyFailed'
  } finally {
    if (currentRecovery(request,userId)) recoveryPending.value=false
  }
}

const busy = computed(() => pending.value || accountState.value.status === 'connecting')
const issueText = computed(()=>{
  const issue=accountState.value.issue
  if (typeof issue==='number') return `${t.value.serviceError} ${issue}`
  if (issue==='unknown-outcome' && accountState.value.status==='signed-in') return t.value.uncertainPurchase
  if (issue==='not-enough-coin') return t.value.lowBalance
  return undefined
})
const statusText = computed(() => {
  switch (accountState.value.status) {
    case 'connecting': return t.value.connecting
    case 'error': return t.value.unavailable
    case 'creation-uncertain': return t.value.uncertain
    default: return t.value.signedOut
  }
})
async function switchAccount(show: boolean) {
  resetActions()
  switching.value = show
  await nextTick()
  if (show) login.value?.focus()
  else switchButton.value?.focus()
}
async function confirmSignOut(show: boolean) {
  resetActions()
  signingOut.value = show
  await nextTick()
  if (show) cancelSignOut.value?.focus()
  else signOutButton.value?.focus()
}
async function signIn() {
  if (busy.value || !validSignInId(input.value)) return
  const id = input.value
  resetActions()
  closeButton.value?.focus()
  pending.value = true
  try { await accountSession.signIn(id) } finally { pending.value = false }
}
async function retry() {
  if (busy.value) return
  pending.value = true
  try { await initializeConfiguredAccount(true) } finally { pending.value = false }
}
async function refreshBalance(signal?:AbortSignal) {
  if (busy.value) return
  pending.value=true
  try { await accountSession.refreshBalance(signal) } catch { /* Account may have changed. */ } finally { pending.value=false }
}
async function signOut() {
  if (busy.value || !signingOut.value || accountState.value.status !== 'signed-in') return
  resetActions()
  closeButton.value?.focus()
  pending.value = true
  try { await accountSession.signOut() } finally { pending.value = false }
}
</script>

<template>
  <div ref="root" class="account-panel" @keydown.esc.stop.prevent="closePanel()">
    <button ref="trigger" class="secondary compact" type="button" :aria-expanded="open"
      :aria-controls="id" aria-haspopup="dialog" :aria-label="triggerLabel" :title="triggerLabel"
      :popovertarget="id" @click="!nativePopover && setOpen(!open)">
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="8" r="4" /><path d="M4 21v-1a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v1" />
      </svg>
      <span class="account-label">
        <span :class="{ 'account-prefix': balance }">{{ balance ? t.account + ' · ' : t.account }}</span>{{ amount }}<span v-if="balance" :class="{ 'account-unit': amount.length > 2 }">{{ ' ' + coinUnit(amount) }}</span>
      </span>
    </button>
    <section ref="panel" :id="id" popover="auto" role="dialog" :aria-label="t.account"
      :class="{ 'account-popover': open }" :hidden="!open"
      @beforetoggle="setOpen(($event as ToggleEvent).newState === 'open')" @keydown.stop @keydown.esc.prevent="closePanel()">
      <template v-if="open">
        <div class="account-heading">
          <h2>{{ t.account }}</h2>
          <button ref="closeButton" class="account-close" type="button" :aria-label="common.close" @click="closePanel()">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>
          </button>
        </div>
        <template v-if="accountState.status === 'signed-in'">
          <div class="account-wallet">
            <strong>{{ balance || t.balanceUnknown }}</strong>
            <button v-if="switching || signingOut || !accountState.invitationUncertain" type="button" class="secondary" :disabled="busy" @click="refreshBalance()">{{ t.refresh }}</button>
            <p v-if="accountState.lastCost !== undefined">{{ t.lastCost }}: {{ accountState.lastCost }} {{ coinUnit(accountState.lastCost) }}</p>
          </div>
          <p>{{ t.userId }}: <code>{{ accountState.userId }}</code></p>
          <div v-if="!switching" class="account-recovery">
            <p>{{ t.recovery }}</p>
            <code class="recovery-value">{{ recoveryId ?? '••••••••' }}</code>
            <p class="recovery-hint">{{ t.save }}</p>
            <div class="account-actions">
              <button type="button" class="secondary" :disabled="busy || recoveryPending" @click="showRecovery">{{ recoveryId ? t.hideRecovery : t.showRecovery }}</button>
              <button v-if="recoveryId" type="button" class="secondary" :disabled="busy || recoveryPending" @click="copyRecovery">{{ t.copyRecovery }}</button>
            </div>
            <p v-if="recoveryStatus" role="status">{{ t[recoveryStatus] }}</p>
          </div>
        </template>
        <p v-else role="status">{{ statusText }}</p>
        <p v-if="issueText" role="status">{{ issueText }}</p>
        <form v-if="switching" @submit.prevent="signIn">
          <label for="private-sign-in-id">{{ t.id }}</label>
          <input id="private-sign-in-id" ref="login" v-model="input" type="password"
            @paste="rejectMultiline" @input="multilinePaste = false"
            :aria-invalid="invalidId" :aria-describedby="id+'-format'" autocomplete="off" autocapitalize="off"
            spellcheck="false" :disabled="busy" />
          <p :id="id+'-format'" class="recovery-hint" :class="{ error: invalidId }">{{ t.format }}</p>
          <div class="account-actions">
            <button type="submit" :disabled="busy || !validSignInId(input)">{{ t.submit }}</button>
            <button type="button" class="secondary" @click="switchAccount(false)">{{ t.cancel }}</button>
          </div>
        </form>
        <div v-else-if="signingOut" class="account-actions">
          <p :id="id+'-warning'">{{ t.forget }}</p>
          <button ref="cancelSignOut" type="button" class="secondary" :aria-describedby="id+'-warning'" @click="confirmSignOut(false)">{{ t.cancel }}</button>
          <button type="button" :disabled="busy || recoveryPending" :aria-describedby="id+'-warning'" @click="signOut">{{ t.confirm }}</button>
        </div>
        <div v-else class="account-actions">
          <button ref="switchButton" type="button" class="secondary" :disabled="busy" @click="switchAccount(true)">{{ t.switch }}</button>
          <button v-if="accountState.status === 'error' || accountState.status === 'creation-uncertain'" type="button" class="secondary" :disabled="busy" @click="retry">{{ t.retry }}</button>
          <button v-if="accountState.status === 'signed-in'" ref="signOutButton" type="button" class="secondary" :disabled="busy" @click="confirmSignOut(true)">{{ t.signOut }}</button>
        </div>
        <InvitationPanel v-if="!switching && !signingOut && accountState.status === 'signed-in'"
          :disabled="busy || recoveryPending" :refresh-label="t.refresh" :refresh-balance="refreshBalance" @focusin="clearRecovery" />
      </template>
    </section>
  </div>
</template>

<style scoped>
.account-panel { min-width: 0; max-width: 20rem; }
.account-panel > button {
  position: relative; gap: .4rem; max-width: 100%; min-height: 44px; white-space: nowrap;
}
.account-label { min-width: 0; overflow: hidden; text-overflow: ellipsis; }
.account-panel svg { width: 20px; height: 20px; flex: none; stroke: currentColor; fill: none; stroke-width: 1.8; stroke-linecap: round; }
.account-popover {
  position: fixed; inset: var(--panel-top) var(--panel-right) auto auto; margin: 0; z-index: 15;
  width: min(26rem, 100% - 1.5rem); max-height: calc(100dvh - var(--panel-top) - max(.75rem, env(safe-area-inset-bottom)));
  display: grid; grid-template-columns: minmax(0, 1fr); gap: .75rem; padding: 0 1rem 1rem;
  color: inherit; background: var(--surface); border: 1px solid var(--line); border-radius: 16px;
  overflow: auto; overflow-wrap: anywhere; overscroll-behavior: contain; scroll-padding-top: 3.5rem;
  box-shadow: 0 14px 40px #0006;
}
.account-heading { display: flex; align-items: center; justify-content: space-between; padding-top: .35rem; margin-right: -.5rem; }
.account-close { width: 44px; padding: 0; color: inherit; background: transparent; }
.account-close:hover { background: var(--surface-raised); }
.account-wallet { display: flex; flex-wrap: wrap; gap: .5rem; align-items: center; padding-bottom: .75rem; border-bottom: 1px solid var(--line); }
.account-wallet strong { font-size: 1.2rem; color: var(--accent); flex: 1 1 auto; }
.account-wallet p { flex-basis: 100%; font-size: .85rem; }
.account-actions { display: flex; flex-wrap: wrap; gap: .5rem; }
.account-actions p { color: inherit; flex-basis: 100%; }
.account-popover :deep(button), .account-popover :deep(input) { min-height: 44px; min-width: 0; max-width: 100%; }
.account-popover :deep(button) { font-size: .9rem; padding: .5rem .75rem; overflow-wrap: anywhere; }
.account-popover form, .account-recovery { display: grid; gap: .5rem; }
.recovery-value { user-select: all; color: inherit; }
.recovery-hint { font-size: .86rem; }
@media (min-height: 360px) {
  .account-heading { position: sticky; top: 0; background: var(--surface); z-index: 1; }
}
@media (max-width: 620px) {
  .account-panel { max-width: clamp(100px, 100vw - 220px, 12rem); }
  .account-panel > button { gap: .2rem; font-size: .82rem; padding: .45rem .3rem; }
  .account-panel > button svg { width: 18px; height: 18px; }
  .account-prefix { position: absolute; inset: 0; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
  .account-popover { inset-inline: .75rem; width: auto; }
}
@media (max-width: 370px) {
  .account-unit { position: absolute; inset: 0; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
}
</style>
