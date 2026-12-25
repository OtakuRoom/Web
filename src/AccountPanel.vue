<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { locale } from './i18n'
import InvitationPanel from './InvitationPanel.vue'
import { accountRevision, accountSession, accountState } from './account/browser'
import { validSignInId } from './account/session'

const labels = {
  en: { userId: 'User ID', recovery: 'Recovery sign-in ID', recoveryHint: 'Keep this sign-in credential private. It restores your account on another device.', showRecovery: 'Show login ID', hideRecovery: 'Hide login ID', copyRecovery: 'Copy login ID', recoveryUnavailable: 'Login ID unavailable.', copied: 'Copied.', copyFailed: 'Could not copy. Select the displayed ID to copy it manually.', account: 'Account', coin: 'Coins', balanceUnknown: 'Balance unavailable', lastCost: 'Last purchase', refresh: 'Refresh balance', serviceError: 'Server error', uncertainPurchase: 'A purchase result is unknown; it will not be repeated.', lowBalance: 'Not enough coins.', switch: 'Sign in with an existing ID', id: 'Sign-in ID', submit: 'Sign in', signOut: 'Sign out', cancel: 'Cancel', retry: 'Retry', connecting: 'Signing in…', signedOut: 'Not signed in', unavailable: 'Account service unavailable. No new account was created.', uncertain: 'Account creation is unconfirmed. Recovery is only possible with the same authenticated device.' },
  cn: { userId: '用户 ID', recovery: '恢复登录 ID', recoveryHint: '请妥善保管此登录凭证，可在其他设备上恢复账户。', showRecovery: '查看登录 ID', hideRecovery: '隐藏登录 ID', copyRecovery: '复制登录 ID', recoveryUnavailable: '暂无法查看登录 ID。', copied: '已复制。', copyFailed: '无法复制，请选中显示的 ID 手动复制。', account: '账户', coin: '金币', balanceUnknown: '余额暂不可查', lastCost: '最近消费', refresh: '刷新余额', serviceError: '服务端错误', uncertainPurchase: '有一笔消费结果未知，不会自动重复扣币。', lowBalance: '金币不足。', switch: '使用已有 ID 登录', id: '登录 ID', submit: '登录', signOut: '退出登录', cancel: '取消', retry: '重试', connecting: '正在登录…', signedOut: '尚未登录', unavailable: '账户服务暂不可用，不会因此另建账户。', uncertain: '账户创建结果未确认，仅同一认证设备可恢复。' },
  tw: { userId: '使用者 ID', recovery: '復原登入 ID', recoveryHint: '請妥善保管此登入憑證，可在其他裝置上復原帳戶。', showRecovery: '查看登入 ID', hideRecovery: '隱藏登入 ID', copyRecovery: '複製登入 ID', recoveryUnavailable: '暫無法查看登入 ID。', copied: '已複製。', copyFailed: '無法複製，請選取顯示的 ID 手動複製。', account: '帳戶', coin: '金幣', balanceUnknown: '餘額暫不可查', lastCost: '最近消費', refresh: '重新整理餘額', serviceError: '伺服器錯誤', uncertainPurchase: '有一筆消費結果未知，不會自動重複扣幣。', lowBalance: '金幣不足。', switch: '使用已有 ID 登入', id: '登入 ID', submit: '登入', signOut: '登出', cancel: '取消', retry: '重試', connecting: '正在登入…', signedOut: '尚未登入', unavailable: '帳戶服務暫不可用，不會因此另建帳戶。', uncertain: '帳戶建立結果未確認，僅同一認證裝置可恢復。' },
  ja: { userId: 'ユーザー ID', recovery: '復旧用ログイン ID', recoveryHint: 'ログイン資格情報は他人と共有しないでください。別の端末でアカウントを復旧できます。', showRecovery: 'ログイン ID を表示', hideRecovery: 'ログイン ID を非表示', copyRecovery: 'ログイン ID をコピー', recoveryUnavailable: 'ログイン ID を取得できません。', copied: 'コピーしました。', copyFailed: 'コピーできませんでした。表示された ID を選択して手動でコピーしてください。', account: 'アカウント', coin: 'コイン', balanceUnknown: '残高を確認できません', lastCost: '直近の購入', refresh: '残高を更新する', serviceError: 'サーバーエラー', uncertainPurchase: '購入結果を確認できません。自動で再購入しません。', lowBalance: 'コインが不足しています。', switch: '既存の ID でログイン', id: 'ログイン ID', submit: 'ログイン', signOut: 'ログアウト', cancel: 'キャンセル', retry: '再試行', connecting: 'ログイン中…', signedOut: '未ログイン', unavailable: 'アカウントサービスを利用できません。新しいアカウントは作成しません。', uncertain: '作成結果を確認できません。同じ認証済み端末でのみ復旧できます。' },
}
const t = computed(() => labels[locale.value])
const open = ref(false)
const input = ref('')
const switching = ref(false)
const pending = ref(false)
const route = useRoute()
const trigger = ref<HTMLButtonElement>()
const popoverTop=ref(72)
let headerResize:ResizeObserver|undefined
function positionPopover() {
  const anchor=trigger.value
  if (anchor) popoverTop.value=Math.ceil((anchor.closest('header')??anchor).getBoundingClientRect().bottom)+8
}
function togglePanel() {
  if (!open.value) positionPopover()
  open.value=!open.value
  closeSwitch()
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
function closePanel() { open.value = false; closeSwitch() }
function clearWhenHidden() { if (document.hidden) clearRecovery() }
function closeOnEscape(event:KeyboardEvent) {
  if (event.key==='Escape' && open.value) { closePanel(); trigger.value?.focus() }
}
watch([open, switching, accountRevision], clearRecovery, { flush: 'sync' })
watch(() => route.fullPath, closePanel, { flush: 'sync' })
onMounted(() => {
  const header=trigger.value?.closest('header')
  if (header) {
    headerResize=new ResizeObserver(positionPopover)
    headerResize.observe(header)
  }
  document.addEventListener('visibilitychange', clearWhenHidden)
  document.addEventListener('keydown', closeOnEscape)
  window.addEventListener('pagehide', clearRecovery)
})
onBeforeUnmount(() => {
  headerResize?.disconnect()
  clearRecovery()
  document.removeEventListener('visibilitychange', clearWhenHidden)
  document.removeEventListener('keydown', closeOnEscape)
  window.removeEventListener('pagehide', clearRecovery)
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
function closeSwitch() { switching.value = false; input.value = '' }
async function signIn() {
  if (busy.value || !validSignInId(input.value)) return
  const id = input.value
  closeSwitch()
  pending.value = true
  try { await accountSession.signIn(id) } finally { pending.value = false }
}
async function retry() {
  if (busy.value) return
  pending.value = true
  try { await accountSession.start() } finally { pending.value = false }
}
async function refreshBalance(signal?:AbortSignal) {
  if (busy.value) return
  pending.value=true
  try { await accountSession.refreshBalance(signal) } catch { /* Account may have changed. */ } finally { pending.value=false }
}
async function signOut() {
  if (busy.value) return
  clearRecovery()
  pending.value = true
  try { await accountSession.signOut() } finally { pending.value = false }
}
</script>

<template>
  <div class="account-panel" :style="{'--account-popover-top':popoverTop+'px'}">
    <button ref="trigger" class="secondary compact" type="button" :aria-expanded="open" @click="togglePanel">
      {{ t.account }}<template v-if="accountState.status === 'signed-in' && accountState.coin !== undefined"> · {{ accountState.coin }} {{ t.coin }}</template>
    </button>
    <section v-if="open" class="account-popover" :aria-label="t.account">
      <template v-if="accountState.status === 'signed-in'">
        <div class="account-wallet">
          <strong>{{ accountState.coin === undefined ? t.balanceUnknown : `${accountState.coin} ${t.coin}` }}</strong>
          <button v-if="switching || !accountState.invitationUncertain" type="button" class="secondary" :disabled="busy" @click="refreshBalance()">{{ t.refresh }}</button>
          <p v-if="accountState.lastCost !== undefined">{{ t.lastCost }}: {{ accountState.lastCost }} {{ t.coin }}</p>
        </div>
        <p>{{ t.userId }}: <code>{{ accountState.userId }}</code></p>
        <div v-if="!switching" class="account-recovery">
          <p>{{ t.recovery }}</p>
          <code class="recovery-value">{{ recoveryId ?? '••••••••' }}</code>
          <p class="recovery-hint">{{ t.recoveryHint }}</p>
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
        <input id="private-sign-in-id" v-model="input" type="password" maxlength="32" autocomplete="off" spellcheck="false" :disabled="busy" />
        <button type="submit" :disabled="busy || !validSignInId(input)">{{ t.submit }}</button>
        <button type="button" class="secondary" @click="closeSwitch">{{ t.cancel }}</button>
      </form>
      <div v-else class="account-actions">
        <button type="button" class="secondary" :disabled="busy" @click="switching = true">{{ t.switch }}</button>
        <button v-if="(accountState.status === 'error' || accountState.status === 'creation-uncertain')" type="button" class="secondary" :disabled="busy" @click="retry">{{ t.retry }}</button>
        <button v-if="accountState.status === 'signed-in'" type="button" class="secondary" :disabled="busy" @click="signOut">{{ t.signOut }}</button>
      </div>
      <InvitationPanel v-if="!switching && accountState.status==='signed-in'" :disabled="busy || recoveryPending" :refresh-label="t.refresh" :refresh-balance="refreshBalance" />
    </section>
  </div>
</template>

<style scoped>
.account-panel { position: relative; }
.account-popover { position: absolute; z-index: 15; top: calc(100% + .5rem); right: 0; width: min(380px, 90vw); padding: 1rem; background: var(--surface-raised); border: 1px solid var(--line); border-radius: 12px; display: grid; gap: .65rem; box-shadow: 0 8px 28px #0005; }
.account-popover form, .account-recovery { display: grid; gap: .5rem; }
.account-popover { max-height: calc(100dvh - 5.5rem); overflow: auto; overflow-wrap: anywhere; }
.account-wallet { display:flex; flex-wrap:wrap; gap:.5rem; align-items:center; padding-block-end:.6rem; border-block-end:1px solid var(--line); }
.account-wallet strong { font-size:1.2rem; flex:1 1 auto; }
.account-wallet p { flex-basis:100%; font-size:.85rem; }
.account-actions { display:flex; flex-wrap:wrap; gap:.45rem; }
.account-popover :deep(button), .account-popover :deep(input), .account-panel > button { min-height:44px; }
.account-recovery { display:grid; gap:.35rem; }
.recovery-value { user-select: all; }
.recovery-hint { font-size: .82rem; }
@media(max-width: 900px) {
  .account-popover { position: fixed; inset-inline: 1rem; top: var(--account-popover-top); width: auto; max-height: calc(100dvh - var(--account-popover-top) - 1rem); }
}
</style>
