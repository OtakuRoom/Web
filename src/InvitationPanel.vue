<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { accountRevision, accountSession, accountState, invitationRules } from './account/browser'
import { validInvitationCode } from './account/invitation'
import { validSignInId, type InvitationResult } from './account/session'
import { locale } from './i18n'

const props=defineProps<{disabled:boolean;refreshLabel:string;refreshBalance:(signal?:AbortSignal)=>Promise<void>}>()
const labels={
  en:{title:'Invitation code',rules:'Reward rules',own:'Your code',copy:'Copy invitation code',copied:'Copied.',copyFailed:'Could not copy. Select the code to copy it manually.',invited:'Invited users',bound:'Invitation code already bound.',placeholder:'Enter an invitation code',submit:'Confirm redemption',explanation:'Each account can bind one code. The invitee gets the configured reward after binding; the inviter becomes eligible after the invitee exceeds the configured cumulative online time.',amounts:'Invitee / inviter coins',duration:'Inviter eligibility',rulesUnavailable:'Current signed reward amounts unavailable.',unavailable:'Invitation service unavailable.',redeemed:'Invitation code successfully bound.',alreadyBound:'This account has already bound an invitation code.',invalid:'Invalid invitation code.',unknown:'The last redemption result is unknown. Refresh balance to check; nothing is retried automatically.',retry:'The account is confirmed unbound. You may explicitly submit the same code again.'},
  cn:{title:'推荐码',rules:'奖励规则',own:'我的推荐码',copy:'复制推荐码',copied:'已复制。',copyFailed:'无法复制，请选中推荐码手动复制。',invited:'已邀请人数',bound:'已绑定推荐码。',placeholder:'输入推荐码',submit:'确认兑换',explanation:'每个账户只能绑定一个推荐码。受邀者绑定后获得配置的奖励，邀请者在受邀者累计在线时间超过配置要求后才有资格获得奖励。',amounts:'受邀者 / 邀请者金币',duration:'邀请者奖励条件',rulesUnavailable:'暂无当前已签名奖励数值。',unavailable:'推荐码服务暂不可用。',redeemed:'推荐码绑定成功。',alreadyBound:'此账户已绑定推荐码。',invalid:'推荐码无效。',unknown:'上次兑换结果未知，请刷新余额核实，不会自动重试。',retry:'已确认账户尚未绑定，可再次明确提交同一个推荐码。'},
  tw:{title:'推薦碼',rules:'獎勵規則',own:'我的推薦碼',copy:'複製推薦碼',copied:'已複製。',copyFailed:'無法複製，請選取推薦碼手動複製。',invited:'已邀請人數',bound:'已綁定推薦碼。',placeholder:'輸入推薦碼',submit:'確認兌換',explanation:'每個帳戶只能綁定一個推薦碼。受邀者綁定後獲得設定的獎勵，邀請者在受邀者累計上線時間超過設定要求後才有資格獲得獎勵。',amounts:'受邀者 / 邀請者金幣',duration:'邀請者獎勵條件',rulesUnavailable:'暫無目前已簽署的獎勵數值。',unavailable:'推薦碼服務暫不可用。',redeemed:'推薦碼綁定成功。',alreadyBound:'此帳戶已綁定推薦碼。',invalid:'推薦碼無效。',unknown:'上次兌換結果未知，請重新整理餘額核實，不會自動重試。',retry:'已確認帳戶尚未綁定，可再次明確提交同一個推薦碼。'},
  ja:{title:'招待コード',rules:'報酬ルール',own:'自分の招待コード',copy:'招待コードをコピー',copied:'コピーしました。',copyFailed:'コピーできませんでした。コードを選択して手動でコピーしてください。',invited:'招待人数',bound:'招待コードは登録済みです。',placeholder:'招待コードを入力',submit:'引き換えを確定',explanation:'1アカウントにつき1つのコードを登録できます。被招待者は登録後に設定された報酬を受け取り、招待者は被招待者の累計オンライン時間が設定値を超えた後に報酬を受け取る資格を得ます。',amounts:'被招待者 / 招待者のコイン',duration:'招待者の報酬条件',rulesUnavailable:'現在の署名済み報酬額は確認できません。',unavailable:'招待コードサービスを利用できません。',redeemed:'招待コードを登録しました。',alreadyBound:'このアカウントには招待コードが登録済みです。',invalid:'無効な招待コードです。',unknown:'前回の引き換え結果は不明です。残高を更新して確認してください。自動的に再試行しません。',retry:'未登録であることを確認しました。同じコードをもう一度明示的に送信できます。'},
}
const guide={
  en:{format:'Enter io2r followed by 26 lowercase letters or digits (30 characters in all).',ownCode:'Enter another person’s invitation code.',private:'This looks like a login ID. It was cleared to keep it private.'},
  cn:{format:'推荐码共 30 位，以 io2r 开头，后接 26 位小写英文字母或数字。',ownCode:'请输入他人的推荐码。',private:'输入的内容可能是登录 ID，已清除。请勿分享登录 ID。'},
  tw:{format:'推薦碼共 30 位，以 io2r 開頭，後接 26 位小寫英文字母或數字。',ownCode:'請輸入他人的推薦碼。',private:'輸入的內容可能是登入 ID，已清除。請勿分享登入 ID。'},
  ja:{format:'招待コードは io2r で始まり、半角英小文字または数字 26 文字が続く全 30 文字です。',ownCode:'他の人の招待コードを入力してください。',private:'ログイン ID の可能性があるため入力を消去しました。ログイン ID は共有しないでください。'},
}
const t=computed(()=>({...labels[locale.value],...guide[locale.value]}))
const state=computed(()=>accountState.value.status==='signed-in'?accountState.value:undefined)
const info=computed(()=>state.value?.invitation)
const code=ref('')
const pasteWarning=ref<'private'|'format'>()
const pending=ref(false)
const status=ref<InvitationResult|'copied'|'copyFailed'>()
const result=ref<HTMLElement>()
const blocked=computed(()=>props.disabled || pending.value || Boolean(state.value?.invitationUncertain && !state.value.invitationRetryAllowed))
const canRedeem=computed(()=>validInvitationCode(code.value) && code.value!==info.value?.code)
const invalid=computed(()=>Boolean(pasteWarning.value) || (code.value!=='' && !canRedeem.value))
const hint=computed(()=>pasteWarning.value ? t.value[pasteWarning.value] : code.value===info.value?.code ? t.value.ownCode : t.value.format)
// Reject a pasted credential even if the invitation field already has a prefix.
function guardPaste(event:ClipboardEvent) {
  const raw=event.clipboardData?.getData('text/plain') ?? ''
  if (validSignInId(raw.trim())) pasteWarning.value='private'
  else if (/[\r\n]/.test(raw)) pasteWarning.value='format'
  else return
  event.preventDefault()
  code.value=''
  status.value=undefined
}
function editCode(event:Event) {
  const field=event.target as HTMLInputElement
  pasteWarning.value=validSignInId(field.value.trim())?'private':undefined
  if (pasteWarning.value) field.value=''
  code.value=field.value
  status.value=undefined
}
const statusText=computed(()=>{
  if (info.value?.bound) {
    if (status.value==='redeemed') return t.value.redeemed
    return status.value==='copied' || status.value==='copyFailed' ? t.value.bound+' '+t.value[status.value] : t.value.bound
  }
  if (state.value?.invitationUncertain) {
    const outcome=state.value.invitationRetryAllowed ? t.value.retry : t.value.unknown
    return status.value==='copied' || status.value==='copyFailed' ? outcome+' '+t.value[status.value] : outcome
  }
  if (!info.value) return t.value.unavailable
  return status.value==='already-bound'?t.value.alreadyBound:status.value==='unknown-outcome'?t.value.unknown:status.value?t.value[status.value]:undefined
})
const duration=computed(()=>{
  const seconds=invitationRules.value?.feedbackDuration
  if (seconds===undefined) return ''
  const [value,unit]=seconds===0?[0,'second']:seconds%3600===0?[seconds/3600,'hour']:seconds%60===0?[seconds/60,'minute']:[seconds,'second']
  return new Intl.NumberFormat({cn:'zh-Hans',tw:'zh-Hant',ja:'ja',en:'en'}[locale.value],{style:'unit',unit}).format(value)
})
let request:AbortController|undefined
function reset() {
  request?.abort()
  request=undefined
  pending.value=false
  code.value=''
  pasteWarning.value=undefined
  status.value=undefined
}
watch(accountRevision,reset,{flush:'sync'})
onBeforeUnmount(reset)
function stillCurrent(controller:AbortController,userId:string) {
  return request===controller && !controller.signal.aborted && state.value?.userId===userId
}
async function copyOwnCode() {
  if (props.disabled || pending.value || !state.value || !info.value) return
  const controller=request=new AbortController(),userId=state.value.userId,ownCode=info.value.code
  pending.value=true
  status.value=undefined
  try {
    await accountSession.copyInvitationCode(userId,ownCode,value=>{
      if (!stillCurrent(controller,userId) || document.hidden) throw Error('Copy cancelled.')
      return navigator.clipboard.writeText(value)
    },controller.signal)
    if (stillCurrent(controller,userId)) status.value='copied'
  } catch { if (stillCurrent(controller,userId)) status.value='copyFailed' }
  finally { if (stillCurrent(controller,userId)) pending.value=false }
}
// The submit/refresh control can disappear or become disabled after a result.
async function focusResult(controller:AbortController,userId:string,previous:Element|null) {
  await nextTick()
  if (stillCurrent(controller,userId) && !document.hidden &&
    (document.activeElement===previous || document.activeElement===document.body)) result.value?.focus()
}
async function refresh() {
  if (props.disabled || pending.value || !state.value) return
  const controller=request=new AbortController(),userId=state.value.userId,previous=document.activeElement
  pending.value=true
  status.value=undefined
  try { await props.refreshBalance(controller.signal) }
  finally {
    if (stillCurrent(controller,userId)) {
      pending.value=false
      await focusResult(controller,userId,previous)
    }
  }
}
async function redeem() {
  if (blocked.value || !state.value || !info.value || info.value.bound || !canRedeem.value) return
  const controller=request=new AbortController(),userId=state.value.userId,previous=document.activeElement
  pending.value=true
  status.value=undefined
  try {
    const result=await accountSession.redeemInvitation(userId,code.value,controller.signal)
    if (stillCurrent(controller,userId)) {
      status.value=result
      if (result==='redeemed' || result==='already-bound') code.value=''
    }
  } catch { if (stillCurrent(controller,userId)) status.value='unavailable' }
  finally {
    if (stillCurrent(controller,userId)) {
      pending.value=false
      await focusResult(controller,userId,previous)
    }
  }
}
</script>

<template>
  <section class="invitation-panel" :aria-label="t.title">
    <h3>{{ t.title }}</h3>
    <template v-if="info">
      <div class="invitation-own">
        <p>{{ t.own }}: <code class="invitation-code">{{ info.code }}</code></p>
        <button type="button" class="secondary" :disabled="disabled || pending" @click="copyOwnCode">{{ t.copy }}</button>
      </div>
      <p>{{ t.invited }}: {{ info.invitedCount }}</p>
    </template>
    <p v-show="statusText" ref="result" role="status" tabindex="-1" class="invitation-result">{{ statusText }}</p>
    <button v-if="state?.invitationUncertain" type="button" class="secondary" :disabled="disabled || pending" @click="refresh">{{ refreshLabel }}</button>
    <form v-if="info && !info.bound" @submit.prevent="redeem">
      <label for="invitation-input">{{ t.placeholder }}</label>
      <input id="invitation-input" :value="code" type="text" autocomplete="off" autocapitalize="off" spellcheck="false"
        aria-describedby="invitation-format" :aria-invalid="invalid" :disabled="blocked" @paste="guardPaste" @input="editCode" />
      <p id="invitation-format" class="invitation-hint" aria-live="polite" :class="{error:invalid}">{{ hint }}</p>
      <button type="submit" :disabled="blocked || !canRedeem">{{ t.submit }}</button>
    </form>
    <div v-if="invitationRules" class="invitation-hint">
      <p>{{ t.amounts }}: {{ invitationRules.inviteeCoin }} / {{ invitationRules.inviterCoin }}</p>
      <p>{{ t.duration }}: {{ duration }}</p>
    </div>
    <p v-else class="invitation-hint">{{ t.rulesUnavailable }}</p>
    <details class="invitation-hint">
      <summary>{{ t.rules }}</summary>
      <p>{{ t.explanation }}</p>
    </details>
  </section>
</template>

<style scoped>
.invitation-panel,.invitation-panel form { display:grid; grid-template-columns:minmax(0,1fr); gap:.5rem; }
.invitation-panel { border-block-start:1px solid var(--line); padding-block-start:.7rem; }
.invitation-panel h3 { font-size:1rem; }
.invitation-hint { font-size:.82rem; }
.invitation-own { display:grid; grid-template-columns:minmax(0,1fr); gap:.35rem; }
.invitation-own button { justify-self:start; }
.invitation-result { border-inline-start:3px solid var(--line); padding:.35rem .6rem; }
.invitation-result:focus-visible,.invitation-panel summary:focus-visible { outline:2px solid var(--accent); outline-offset:2px; }
.invitation-panel summary { cursor:pointer; min-height:44px; align-content:center; }
.invitation-code { display:block; overflow-wrap:anywhere; user-select:all; color:var(--accent); }
</style>
