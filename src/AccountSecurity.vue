<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'
import { accountRevision, accountSession, accountState } from './account/browser'
import { validSignInId } from './account/session'
import { t } from './account-ui'

const input = ref('')
const multilinePaste = ref(false)
const switching = ref(accountState.value.status === 'sign-in-failed')
const signingOut = ref(false)
const pending = ref(false)
const id = useId()
const security = ref<HTMLElement>()
const revealButton = ref<HTMLButtonElement>()
const switchButton = ref<HTMLButtonElement>()
const signOutButton = ref<HTMLButtonElement>()
const cancelSignOut = ref<HTMLButtonElement>()
const login = ref<HTMLInputElement>()
const invalidId = computed(() => multilinePaste.value || (input.value !== '' && !validSignInId(input.value)))
// A single-line password input silently removes line breaks before the input event.
function rejectMultiline(event: ClipboardEvent) {
  if (!/[\r\n]/.test(event.clipboardData?.getData('text/plain') ?? '')) return
  event.preventDefault()
  input.value = ''
  multilinePaste.value = true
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
watch(() => accountState.value.status, (_, previous) => {
  if (previous === 'sign-in-failed') resetActions()
}, {flush:'sync'})
onMounted(() => {
  document.addEventListener('visibilitychange', clearWhenHidden)
  document.addEventListener('keydown', escape)
  window.addEventListener('pagehide', resetActions)
})
onBeforeUnmount(() => {
  resetActions()
  document.removeEventListener('visibilitychange', clearWhenHidden)
  document.removeEventListener('keydown', escape)
  window.removeEventListener('pagehide', resetActions)
})
function currentRecovery(request:AbortController,userId:string) {
  return recoveryRequest===request && !request.signal.aborted && !document.hidden && !switching.value &&
    accountState.value.status==='signed-in' && accountState.value.userId===userId
}
async function showRecovery() {
  if (busy.value || recoveryPending.value || accountState.value.status!=='signed-in') return
  if (recoveryId.value) { clearRecovery(); return }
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
async function signIn(resume = false) {
  if (busy.value || (!resume && !validSignInId(input.value))) return
  const id = input.value
  resetActions()
  security.value?.focus()
  pending.value = true
  try {
    if (resume) await accountSession.resumeSaved()
    else await accountSession.signIn(id)
  } finally { pending.value = false }
  if (accountState.value.status === 'sign-in-failed') await switchAccount(true)
}
async function signOut() {
  if (busy.value || !signingOut.value || accountState.value.status !== 'signed-in') return
  resetActions()
  security.value?.focus()
  pending.value = true
  try { await accountSession.signOut() } finally { pending.value = false }
}
// Escape also masks the ID if focus has moved outside the security card.
function escape(event: KeyboardEvent) {
  if (event.key !== 'Escape' || event.defaultPrevented) return
  if (switching.value) void switchAccount(false)
  else if (signingOut.value) void confirmSignOut(false)
  else if (recoveryRequest) {
    clearRecovery()
    if (security.value?.contains(document.activeElement)) revealButton.value?.focus({preventScroll:true})
  }
}
</script>

<template>
  <section v-if="accountState.status !== 'error' || accountSession.canSignIn" ref="security" class="account-security" tabindex="-1" :aria-label="t.security">
    <template v-if="accountState.status === 'signed-in'">
      <p>{{ t.userId }}: <code>{{ accountState.userId }}</code></p>
      <div v-if="!switching" class="account-recovery">
        <p>{{ t.recovery }}</p>
        <code class="recovery-value">{{ recoveryId ?? '••••••••' }}</code>
        <p class="recovery-hint">{{ t.save }}</p>
        <div class="account-actions">
          <button type="button" class="secondary" ref="revealButton" :disabled="busy" :aria-disabled="busy || recoveryPending" @click="showRecovery">{{ recoveryId ? t.hideRecovery : t.showRecovery }}</button>
          <button v-if="recoveryId" type="button" class="secondary" :disabled="busy" :aria-disabled="busy || recoveryPending" @click="copyRecovery">{{ t.copyRecovery }}</button>
        </div>
        <p v-if="recoveryStatus" role="status">{{ t[recoveryStatus] }}</p>
      </div>
    </template>
    <form v-if="switching" @submit.prevent="signIn()">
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
      <button v-if="accountState.status === 'signed-in'" ref="signOutButton" type="button" class="secondary" :disabled="busy" @click="confirmSignOut(true)">{{ t.signOut }}</button>
    </div>
    <div v-if="accountState.status === 'sign-in-failed' && accountState.previousUserId" class="account-actions">
      <button type="button" class="secondary" :aria-describedby="id+'-resume'" :disabled="busy" @click="signIn(true)">{{ t.resume }}</button>
      <p :id="id+'-resume'" class="recovery-hint">{{ t.resumeHint }}</p>
    </div>
  </section>
</template>

<style scoped>
.account-security { display: grid; grid-template-columns: minmax(0, 1fr); gap: 1.25rem; }
.account-security form,.account-recovery { display: grid; grid-template-columns: minmax(0, 1fr); gap: .65rem; }
.account-recovery { padding-bottom: 1.25rem; border-bottom: 1px solid var(--line); }
.account-actions { display: flex; flex-wrap: wrap; gap: .5rem; }
.account-actions p { color: inherit; flex-basis: 100%; }
.recovery-value { user-select: all; color: var(--accent); }
.recovery-hint { font-size: .9rem; }
</style>
