<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { accountRevision, accountSession, accountState, invitationRules } from './account/browser'
import { validInvitationCode } from './account/invitation'
import { validSignInId, type InvitationResult } from './account/session'
import { locale } from './i18n'

const props=defineProps<{disabled:boolean;refreshLabel:string;refreshBalance:(signal?:AbortSignal)=>Promise<void>}>()
const coins=(amount:number)=>`${amount} ${amount===1?'coin':'coins'}`
const labels={
  en:{
    title:'Invitation code',rules:'Reward rules',own:'Your code',copy:'Copy invitation code',copied:'Copied.',
    copyFailed:'Could not copy. Select the code to copy it manually.',invited:'Invited users',
    placeholder:'Enter an invitation code',submit:'Link code',once:'You can link an invitation code only once per account.',
    invitee:(amount:number)=>`The invitee gets ${coins(amount)} when they link the code.`,
    inviter:(amount:number,time:string)=>`The inviter qualifies for ${coins(amount)} only after the invitee spends more than ${time} online in total.`,
    rulesUnavailable:'Reward details are currently unavailable.',unavailable:'Invitation codes are unavailable. Please try again later.',
    redeemed:'Invitation code linked.',bound:'An invitation code is already linked.',invalid:'Invalid invitation code.',
    unknown:'We couldn’t confirm whether the code was linked. Refresh your balance to check. We won’t retry automatically.',
    retry:'No code is linked. To try again, submit the same code.',
  },
  cn:{
    title:'推荐码',rules:'奖励规则',own:'我的推荐码',copy:'复制推荐码',copied:'已复制。',
    copyFailed:'无法复制，请选中推荐码手动复制。',invited:'已邀请人数',
    placeholder:'输入推荐码',submit:'确认绑定',once:'每个账户只能绑定一次推荐码。',
    invitee:(amount:number)=>`受邀者绑定后可获得 ${amount} 金币。`,
    inviter:(amount:number,time:string)=>`受邀者累计在线超过 ${time}，邀请者才有资格获得 ${amount} 金币。`,
    rulesUnavailable:'暂时无法查看奖励详情。',unavailable:'推荐码暂不可用，请稍后再试。',
    redeemed:'推荐码绑定成功。',bound:'已绑定推荐码。',invalid:'推荐码无效。',
    unknown:'尚未确认是否绑定成功，请刷新余额核实。系统不会自动重试。',
    retry:'尚未绑定。如需重试，请提交上次的推荐码。',
  },
  tw:{
    title:'推薦碼',rules:'獎勵規則',own:'我的推薦碼',copy:'複製推薦碼',copied:'已複製。',
    copyFailed:'無法複製，請選取推薦碼手動複製。',invited:'已邀請人數',
    placeholder:'輸入推薦碼',submit:'確認綁定',once:'每個帳戶只能綁定一次推薦碼。',
    invitee:(amount:number)=>`受邀者綁定後可獲得 ${amount} 金幣。`,
    inviter:(amount:number,time:string)=>`受邀者累計上線時間超過 ${time}，邀請者才有資格獲得 ${amount} 金幣。`,
    rulesUnavailable:'暫時無法查看獎勵詳情。',unavailable:'推薦碼暫時無法使用，請稍後再試。',
    redeemed:'推薦碼綁定成功。',bound:'已綁定推薦碼。',invalid:'推薦碼無效。',
    unknown:'尚未確認是否綁定成功，請重新整理餘額確認。系統不會自動重試。',
    retry:'尚未綁定。如需重試，請提交上次的推薦碼。',
  },
  ja:{
    title:'招待コード',rules:'報酬ルール',own:'自分の招待コード',copy:'招待コードをコピー',copied:'コピーしました。',
    copyFailed:'コピーできませんでした。コードを選択して手動でコピーしてください。',invited:'招待人数',
    placeholder:'招待コードを入力',submit:'コードを登録',once:'招待コードを登録できるのは、1アカウントにつき1回だけです。',
    invitee:(amount:number)=>`招待された人は登録後に${amount}コインを受け取れます。`,
    inviter:(amount:number,time:string)=>`招待した人が${amount}コインの対象になるのは、招待された人の累計オンライン時間が${time}を超えた後です。`,
    rulesUnavailable:'現在、報酬の詳細を確認できません。',unavailable:'現在、招待コードは利用できません。しばらくしてからもう一度お試しください。',
    redeemed:'招待コードを登録しました。',bound:'招待コードは登録済みです。',invalid:'無効な招待コードです。',
    unknown:'登録結果を確認できません。残高を更新してご確認ください。自動では再試行しません。',
    retry:'まだ登録されていません。再試行するには同じコードを送信してください。',
  },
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
  return status.value==='already-bound'?t.value.bound:status.value==='unknown-outcome'?t.value.unknown:status.value?t.value[status.value]:undefined
})
const duration=computed(()=>{
  const seconds=invitationRules.value?.feedbackDuration
  if (seconds===undefined) return ''
  const [value,unit]=seconds===0?[0,'second']:seconds%3600===0?[seconds/3600,'hour']:seconds%60===0?[seconds/60,'minute']:[seconds,'second']
  return new Intl.NumberFormat({cn:'zh-Hans',tw:'zh-Hant',ja:'ja',en:'en'}[locale.value],{style:'unit',unit,unitDisplay:'long'})
    .format(value).replace(' ','\u00a0')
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
      <details v-if="invitationRules" class="invitation-hint" open>
        <summary>{{ t.rules }}</summary>
        <p>{{ t.invitee(invitationRules.inviteeCoin) }}</p>
        <p>{{ t.inviter(invitationRules.inviterCoin, duration) }}</p>
      </details>
      <p v-else-if="!statusText" class="invitation-hint">{{ t.rulesUnavailable }}</p>
    </template>
    <p v-show="statusText" ref="result" role="status" tabindex="-1" class="invitation-result">{{ statusText }}</p>
    <button v-if="state?.invitationUncertain" type="button" class="secondary" :disabled="disabled || pending" @click="refresh">{{ refreshLabel }}</button>
    <form v-if="info && !info.bound" @submit.prevent="redeem">
      <label for="invitation-input">{{ t.placeholder }}</label>
      <input id="invitation-input" :value="code" type="text" autocomplete="off" autocapitalize="off" spellcheck="false"
        aria-describedby="invitation-format" :aria-invalid="invalid" :disabled="blocked" @paste="guardPaste" @input="editCode" />
      <p id="invitation-format" class="invitation-hint" aria-live="polite" :class="{error:invalid}">{{ hint }}</p>
      <p id="invitation-once" class="invitation-hint">{{ t.once }}</p>
      <button type="submit" aria-describedby="invitation-once" :disabled="blocked || !canRedeem">{{ t.submit }}</button>
    </form>
  </section>
</template>

<style scoped>
.invitation-panel,.invitation-panel form { display:grid; grid-template-columns:minmax(0,1fr); gap:.5rem; }
.invitation-panel { border-block-start:1px solid var(--line); padding-block-start:.7rem; }
.invitation-panel h3 { font-size:1rem; }
.invitation-hint { font-size:.84rem; line-height:1.5; }
.invitation-hint p + p { margin-block-start:.35rem; }
.invitation-own { display:grid; grid-template-columns:minmax(0,1fr); gap:.35rem; }
.invitation-own button { justify-self:start; }
.invitation-result { border-inline-start:3px solid var(--line); padding:.35rem .6rem; }
.invitation-result:has(+ button) { scroll-margin-block-end:calc(44px + 1rem); }
.invitation-result:focus-visible,.invitation-panel summary:focus-visible { outline:2px solid var(--accent); outline-offset:2px; }
.invitation-panel summary { cursor:pointer; min-height:44px; align-content:center; }
.invitation-code { display:block; font-size:clamp(.8125rem,4.35vw,1rem); overflow-wrap:anywhere; user-select:all; color:var(--accent); }
</style>
