import { computed } from 'vue'
import type { RouteLocationNormalizedLoaded } from 'vue-router'
import { locale } from './i18n'
import { accountState } from './account/browser'
import { canonicalSource } from './content/source-identity'

const labels = {
  en: { userId: 'User ID', recovery: 'Recovery sign-in ID', showRecovery: 'Show login ID', hideRecovery: 'Hide login ID', copyRecovery: 'Copy login ID', recoveryUnavailable: 'Login ID unavailable.', copied: 'Copied.', copyFailed: 'Could not copy. Select the displayed ID to copy it manually.', account: 'Account', coin: 'Coins', balanceUnknown: 'Balance unavailable', lastCost: 'Last purchase', refresh: 'Refresh balance', serviceError: 'Server error', uncertainPurchase: 'A purchase result is unknown; it will not be repeated.', lowBalance: 'Not enough coins.', switch: 'Sign in with an existing ID', id: 'Sign-in ID', submit: 'Sign in', signOut: 'Sign out', cancel: 'Cancel', retry: 'Retry', connecting: 'Signing in…', signedOut: 'Not signed in', unavailable: 'Account service unavailable. No new account was created.', uncertain: 'Account creation is unconfirmed. Recovery is only possible with the same authenticated device.' },
  cn: { userId: '用户 ID', recovery: '恢复登录 ID', showRecovery: '查看登录 ID', hideRecovery: '隐藏登录 ID', copyRecovery: '复制登录 ID', recoveryUnavailable: '暂无法查看登录 ID。', copied: '已复制。', copyFailed: '无法复制，请选中显示的 ID 手动复制。', account: '账户', coin: '金币', balanceUnknown: '余额暂不可查', lastCost: '最近消费', refresh: '刷新余额', serviceError: '服务端错误', uncertainPurchase: '有一笔消费结果未知，不会自动重复扣币。', lowBalance: '金币不足。', switch: '使用已有 ID 登录', id: '登录 ID', submit: '登录', signOut: '退出登录', cancel: '取消', retry: '重试', connecting: '正在登录…', signedOut: '尚未登录', unavailable: '账户服务暂不可用，不会因此另建账户。', uncertain: '账户创建结果未确认，仅同一认证设备可恢复。' },
  tw: { userId: '使用者 ID', recovery: '復原登入 ID', showRecovery: '查看登入 ID', hideRecovery: '隱藏登入 ID', copyRecovery: '複製登入 ID', recoveryUnavailable: '暫無法查看登入 ID。', copied: '已複製。', copyFailed: '無法複製，請選取顯示的 ID 手動複製。', account: '帳戶', coin: '金幣', balanceUnknown: '餘額暫不可查', lastCost: '最近消費', refresh: '重新整理餘額', serviceError: '伺服器錯誤', uncertainPurchase: '有一筆消費結果未知，不會自動重複扣幣。', lowBalance: '金幣不足。', switch: '使用已有 ID 登入', id: '登入 ID', submit: '登入', signOut: '登出', cancel: '取消', retry: '重試', connecting: '正在登入…', signedOut: '尚未登入', unavailable: '帳戶服務暫不可用，不會因此另建帳戶。', uncertain: '帳戶建立結果未確認，僅同一認證裝置可恢復。' },
  ja: { userId: 'ユーザー ID', recovery: '復旧用ログイン ID', showRecovery: 'ログイン ID を表示', hideRecovery: 'ログイン ID を非表示', copyRecovery: 'ログイン ID をコピー', recoveryUnavailable: 'ログイン ID を取得できません。', copied: 'コピーしました。', copyFailed: 'コピーできませんでした。表示された ID を選択して手動でコピーしてください。', account: 'アカウント', coin: 'コイン', balanceUnknown: '残高を確認できません', lastCost: '直近の購入', refresh: '残高を更新する', serviceError: 'サーバーエラー', uncertainPurchase: '購入結果を確認できません。自動で再購入しません。', lowBalance: 'コインが不足しています。', switch: '既存の ID でログイン', id: 'ログイン ID', submit: 'ログイン', signOut: 'ログアウト', cancel: 'キャンセル', retry: '再試行', connecting: 'ログイン中…', signedOut: '未ログイン', unavailable: 'アカウントサービスを利用できません。新しいアカウントは作成しません。', uncertain: '作成結果を確認できません。同じ認証済み端末でのみ復旧できます。' },
}
const help = {
  en: {
    back: 'Back', security: 'Sign-in & security', invitations: 'Invitation code', gifts: 'Gifts', ad: 'View ad',
    signInFailed: 'Sign-in failed. Enter the sign-in ID again.',
    resume: 'Return to previous account',
    resumeHint: 'Reloading signs you back into your previous account if it’s still saved.',
    refreshFailed: 'Couldn’t refresh the balance. Please try again.',
    format: 'Use exactly 32 letters (A–Z, a–z) or digits (0–9), with no spaces.',
    save: 'Save your login ID privately before switching accounts or signing out. You’ll need it to sign back in.',
    forget: 'Signing out removes your login ID from this browser. Have you saved it?',
    confirm: 'Sign out now',
  },
  cn: {
    back: '返回', security: '登录与安全', invitations: '推荐码', gifts: '礼物', ad: '查看广告',
    signInFailed: '登录失败，请重新输入登录 ID。',
    resume: '返回原账户',
    resumeHint: '若原账户仍保存在此浏览器中，刷新页面会重新登录原账户。',
    refreshFailed: '余额刷新失败，请重试。',
    format: '登录 ID 须为 32 位英文字母或数字，不能包含空格。',
    save: '切换账户或退出前，请妥善保存登录 ID。再次登录时需要用到它，请勿分享。',
    forget: '退出后，此浏览器将移除登录 ID。你保存好了吗？',
    confirm: '确认退出',
  },
  tw: {
    back: '返回', security: '登入與安全', invitations: '推薦碼', gifts: '禮物', ad: '查看廣告',
    signInFailed: '登入失敗，請重新輸入登入 ID。',
    resume: '返回原帳戶',
    resumeHint: '若原帳戶仍儲存在此瀏覽器中，重新整理頁面會重新登入原帳戶。',
    refreshFailed: '餘額更新失敗，請重試。',
    format: '登入 ID 須為 32 個英文字母或數字，不能包含空格。',
    save: '切換帳戶或登出前，請妥善保存登入 ID。再次登入時需要用到它，請勿分享。',
    forget: '登出後，此瀏覽器將移除登入 ID。你已儲存了嗎？',
    confirm: '確認登出',
  },
  ja: {
    back: '戻る', security: 'ログインとセキュリティ', invitations: '招待コード', gifts: 'ギフト', ad: '広告を見る',
    signInFailed: 'ログインできません。ID を再入力してください。',
    resume: '前のアカウントに戻る',
    resumeHint: '再読み込みすると、保存された前のアカウントでログインします。',
    refreshFailed: '残高を更新できません。もう一度お試しください。',
    format: 'ログイン ID は半角英数字 32 文字です。空白は使えません。',
    save: 'アカウントの切り替えやログアウトの前に、ログイン ID を安全な場所に保存してください。再ログインに必要です。他の人と共有しないでください。',
    forget: 'ログアウトすると、このブラウザからログイン ID が削除されます。保存しましたか？',
    confirm: 'ログアウトする',
  },
}
export const t = computed(() => ({ ...labels[locale.value], ...help[locale.value] }))

export const amount = computed(() => accountState.value.status === 'signed-in' && accountState.value.coin !== undefined
  ? String(accountState.value.coin) : '')
export const coinUnit = (value: string | number) => locale.value === 'en' && Number(value) === 1 ? 'Coin' : t.value.coin
export const balance = computed(() => amount.value ? `${amount.value} ${coinUnit(amount.value)}` : '')
export const triggerLabel = computed(() => balance.value ? `${t.value.account} · ${balance.value}` : t.value.account)

export const issueText = computed(()=>{
  if (accountState.value.status==='sign-in-failed') return
  const issue=accountState.value.issue
  if (typeof issue==='number') return `${t.value.serviceError} ${issue}`
  if (issue==='unknown-outcome' && accountState.value.status==='signed-in') return t.value.uncertainPurchase
  if (issue==='not-enough-coin') return t.value.lowBalance
  return undefined
})
export const statusText = computed(() => {
  switch (accountState.value.status) {
    case 'connecting': return t.value.connecting
    case 'error': return t.value.unavailable
    case 'sign-in-failed': return t.value.signInFailed
    case 'creation-uncertain': return t.value.uncertain
    default: return t.value.signedOut
  }
})

// Carry only the publication identity across user pages, never arbitrary query data.
// A missing/invalid scene hint remains explicit so Gifts cannot pick a different source.
export function accountLink(route: RouteLocationNormalizedLoaded, path: string) {
  const hint = route.name === 'source' ? route.params.name : route.query.source
  if (hint === undefined && !['source','album','scene'].includes(String(route.name))) return { path }
  let source = ''
  if (typeof hint === 'string') {
    try { source = canonicalSource(hint) } catch { /* Invalid hint stays untrusted. */ }
  }
  return { path, query: { source } }
}
