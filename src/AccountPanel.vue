<script setup lang="ts">
import { computed, ref } from 'vue'
import { locale } from './i18n'
import { accountSession, accountState } from './account/browser'
import { validSignInId } from './account/session'

const labels = {
  en: { account: 'Account', coin: 'Coins', balanceUnknown: 'Balance unavailable', lastCost: 'Last purchase', refresh: 'Refresh balance', serviceError: 'Server error', uncertainPurchase: 'A purchase result is unknown; it will not be repeated.', lowBalance: 'Not enough coins.', switch: 'Sign in with an existing ID', id: 'Sign-in ID', submit: 'Sign in', signOut: 'Sign out', cancel: 'Cancel', retry: 'Retry', connecting: 'Signing in…', signedOut: 'Not signed in', unavailable: 'Account service unavailable. No new account was created.', uncertain: 'Account creation is unconfirmed. Recovery is only possible with the same authenticated device.' },
  cn: { account: '账户', coin: '金币', balanceUnknown: '余额暂不可查', lastCost: '最近消费', refresh: '刷新余额', serviceError: '服务端错误', uncertainPurchase: '有一笔消费结果未知，不会自动重复扣币。', lowBalance: '金币不足。', switch: '使用已有 ID 登录', id: '登录 ID', submit: '登录', signOut: '退出登录', cancel: '取消', retry: '重试', connecting: '正在登录…', signedOut: '尚未登录', unavailable: '账户服务暂不可用，不会因此另建账户。', uncertain: '账户创建结果未确认，仅同一认证设备可恢复。' },
  tw: { account: '帳戶', coin: '金幣', balanceUnknown: '餘額暫不可查', lastCost: '最近消費', refresh: '重新整理餘額', serviceError: '伺服器錯誤', uncertainPurchase: '有一筆消費結果未知，不會自動重複扣幣。', lowBalance: '金幣不足。', switch: '使用已有 ID 登入', id: '登入 ID', submit: '登入', signOut: '登出', cancel: '取消', retry: '重試', connecting: '正在登入…', signedOut: '尚未登入', unavailable: '帳戶服務暫不可用，不會因此另建帳戶。', uncertain: '帳戶建立結果未確認，僅同一認證裝置可恢復。' },
  ja: { account: 'アカウント', coin: 'コイン', balanceUnknown: '残高を確認できません', lastCost: '直近の購入', refresh: '残高を更新する', serviceError: 'サーバーエラー', uncertainPurchase: '購入結果を確認できません。自動で再購入しません。', lowBalance: 'コインが不足しています。', switch: '既存の ID でログイン', id: 'ログイン ID', submit: 'ログイン', signOut: 'ログアウト', cancel: 'キャンセル', retry: '再試行', connecting: 'ログイン中…', signedOut: '未ログイン', unavailable: 'アカウントサービスを利用できません。新しいアカウントは作成しません。', uncertain: '作成結果を確認できません。同じ認証済み端末でのみ復旧できます。' },
}
const t = computed(() => labels[locale.value])
const open = ref(false)
const input = ref('')
const switching = ref(false)
const pending = ref(false)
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
async function refreshBalance() {
  if (busy.value) return
  pending.value=true
  try { await accountSession.refreshBalance() } catch { /* Account may have changed. */ } finally { pending.value=false }
}
async function signOut() {
  if (busy.value) return
  pending.value = true
  try { await accountSession.signOut() } finally { pending.value = false }
}
</script>

<template>
  <div class="account-panel">
    <button class="secondary compact" type="button" :aria-expanded="open" @click="open = !open; closeSwitch()">
      {{ t.account }}<template v-if="accountState.status === 'signed-in' && accountState.coin !== undefined"> · {{ accountState.coin }} {{ t.coin }}</template>
    </button>
    <section v-if="open" class="account-popover" :aria-label="t.account">
      <template v-if="accountState.status === 'signed-in'">
        <p>{{ accountState.coin === undefined ? t.balanceUnknown : `${accountState.coin} ${t.coin}` }}</p>
        <p v-if="accountState.lastCost !== undefined">{{ t.lastCost }}: {{ accountState.lastCost }} {{ t.coin }}</p>
        <button type="button" class="secondary" :disabled="busy" @click="refreshBalance">{{ t.refresh }}</button>
      </template>
      <p v-else role="status">{{ statusText }}</p>
      <p v-if="issueText" role="status">{{ issueText }}</p>
      <form v-if="switching" @submit.prevent="signIn">
        <label for="private-sign-in-id">{{ t.id }}</label>
        <input id="private-sign-in-id" v-model="input" type="password" maxlength="32" autocomplete="off" spellcheck="false" :disabled="busy" />
        <button type="submit" :disabled="busy || !validSignInId(input)">{{ t.submit }}</button>
        <button type="button" class="secondary" @click="closeSwitch">{{ t.cancel }}</button>
      </form>
      <template v-else>
        <button type="button" class="secondary" :disabled="busy" @click="switching = true">{{ t.switch }}</button>
        <button v-if="(accountState.status === 'error' || accountState.status === 'creation-uncertain')" type="button" class="secondary" :disabled="busy" @click="retry">{{ t.retry }}</button>
        <button v-if="accountState.status === 'signed-in'" type="button" class="secondary" :disabled="busy" @click="signOut">{{ t.signOut }}</button>
      </template>
    </section>
  </div>
</template>

<style scoped>
.account-panel { position: relative; }
.account-popover { position: absolute; z-index: 15; top: calc(100% + .5rem); right: 0; width: min(300px, 90vw); padding: 1rem; background: var(--surface-raised); border: 1px solid var(--line); border-radius: 12px; display: grid; gap: .65rem; box-shadow: 0 8px 28px #0005; }
.account-popover form { display: grid; gap: .5rem; }
</style>
