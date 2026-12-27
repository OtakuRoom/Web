<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId } from 'vue'
import { useRoute } from 'vue-router'
import { t } from '../locales'
import Icon from '../ui/Icon.vue'
import Sheet from '../ui/Sheet.vue'
import AccountNotice from './AccountNotice.vue'
import { accountSession, accountState } from './browser'
import { labels } from './labels'
import { validSignInId } from './storage'
import { canSignIn, onAccountExit, signedIn } from './view'

const route = useRoute()
const id = useId()
const token = ref('')
const feedback = ref<'copied' | 'copyFailed' | 'tokenFailed'>()
const changing = ref(false)
const reading = ref(false)
const form = ref(false)
const signingOut = ref(false)
const input = ref<HTMLInputElement>()
const showButton = ref<HTMLButtonElement>()
const switchButton = ref<HTMLButtonElement>()
const section = ref<HTMLElement>()
const valid = ref<boolean>()
let task: AbortController | undefined

const canEnter = computed(() => !changing.value && canSignIn.value)
const hasSaved = computed(() => accountState.value.status === 'sign-in-failed' && !!accountState.value.previousUserId)

function mask() {
  task?.abort()
  task = undefined
  reading.value = false
  token.value = ''
  feedback.value = undefined
}
function clear() {
  mask()
  signingOut.value = false
  if (input.value) input.value.value = ''
  valid.value = undefined
  form.value = false
}
onAccountExit(clear)

async function reveal() {
  if (token.value || reading.value) return mask()
  if (!signedIn.value || changing.value || document.hidden) return
  mask()
  const owner = signedIn.value.userId
  const { signal } = task = new AbortController()
  reading.value = true
  try {
    const value = await accountSession.revealSignInId(owner, signal)
    if (!signal.aborted && signedIn.value?.userId === owner && !document.hidden) token.value = value
  } catch {
    if (!signal.aborted) feedback.value = 'tokenFailed'
  } finally {
    if (!signal.aborted) reading.value = false
  }
}

async function copy(kind: 'token' | 'user') {
  if (reading.value || changing.value || !signedIn.value || document.hidden) return
  if (kind === 'token' && !token.value) return
  const owner = signedIn.value.userId
  const { signal } = task = new AbortController()
  feedback.value = undefined
  reading.value = true
  try {
    if (kind === 'user') await navigator.clipboard.writeText(owner)
    else await accountSession.copySignInId(owner, token.value, value => {
      signal.throwIfAborted()
      if (document.hidden || token.value !== value || signedIn.value?.userId !== owner) throw Error('Copy cancelled.')
      return navigator.clipboard.writeText(value)
    }, signal)
    if (!signal.aborted) feedback.value = 'copied'
  } catch {
    if (!signal.aborted) feedback.value = 'copyFailed'
  } finally {
    if (!signal.aborted) reading.value = false
  }
}

async function toggleForm(open: boolean) {
  clear()
  form.value = open
  await nextTick()
  if (open) input.value?.focus()
  else switchButton.value?.focus()
}

// Let the password field own the draft. Neither a reactive store nor the URL
// should receive this value. A single-line input strips pasted line breaks.
function preventMultiline(event: ClipboardEvent) {
  if (!/[\r\n]/.test(event.clipboardData?.getData('text/plain') ?? '')) return
  event.preventDefault()
  if (input.value) input.value.value = ''
  valid.value = false
}
function validate() {
  const value = input.value?.value
  valid.value = value ? validSignInId(value) : undefined
}

async function change(action: 'login' | 'logout' | 'resume') {
  if (changing.value || document.hidden) return
  if (action === 'logout' && (!signingOut.value || !signedIn.value)) return
  if (action === 'resume' && !hasSaved.value) return
  if (action === 'login' && (!form.value || !canEnter.value || !validSignInId(input.value?.value))) return
  const credential = input.value?.value
  changing.value = true
  clear()
  try {
    if (action === 'logout') await accountSession.signOut()
    else if (action === 'resume') await accountSession.resumeSaved()
    else if (credential) await accountSession.signIn(credential)
  } finally {
    changing.value = false
  }
  if (document.hidden || !section.value) return
  if (accountState.value.status === 'sign-in-failed') await toggleForm(true)
  else {
    await nextTick()
    section.value?.focus()
  }
}

function escape(event: KeyboardEvent) {
  if (event.key !== 'Escape' || event.defaultPrevented || signingOut.value) return
  if (form.value) void toggleForm(false)
  else if (task) {
    mask()
    if (section.value?.contains(document.activeElement)) showButton.value?.focus({ preventScroll: true })
  }
}
onMounted(() => {
  document.addEventListener('keydown', escape)
  if (canEnter.value && (route.hash === '#switch' || accountState.value.status === 'sign-in-failed')) {
    void toggleForm(true)
  }
})
onBeforeUnmount(() => document.removeEventListener('keydown', escape))
</script>

<template>
  <section ref="section" tabindex="-1" :aria-label="t.security" class="narrow stack account-card account-security">
    <AccountNotice v-if="!signedIn" />
    <div v-else class="stack card identity">
      <h2>{{ labels.identity }}</h2>
      <div class="spread">
        <div>
          <p class="muted">{{ labels.userId }}</p>
          <bdi class="value">{{ signedIn.userId }}</bdi>
        </div>
        <button type="button" class="icon-button" :aria-label="labels.copyUser" :title="labels.copyUser"
                :disabled="changing || reading" data-intent="copy-user" @click="copy('user')">
          <Icon name="copy" :size="21" />
        </button>
      </div>
      <div v-if="!form" class="secret">
        <p class="muted">{{ labels.token }}</p>
        <code class="value recovery-value" dir="ltr">{{ token || '••••••••' }}</code>
        <div class="row">
          <button ref="showButton" type="button" class="button tonal" :disabled="changing"
                  :data-intent="token ? 'hide-token' : 'show-token'" @click="reveal">
            <Icon :name="token ? 'eyeOff' : 'eye'" :size="20" />
            {{ token ? labels.hide : reading && !token ? t.loading : labels.show }}
          </button>
          <button v-if="token" type="button" class="icon-button" :aria-label="labels.copyToken" :title="labels.copyToken"
                  :aria-disabled="reading" data-intent="copy-token" @click="copy('token')">
            <Icon name="copy" :size="21" />
          </button>
        </div>
      </div>
      <p v-if="feedback" role="status">{{ labels[feedback] }}</p>
      <p class="muted">{{ labels.keepSafe }}</p>
    </div>
    <form v-if="form && canEnter" class="stack card login" autocomplete="off" @submit.prevent="change('login')">
      <label for="private-sign-in-id">{{ labels.useToken }}</label>
      <input id="private-sign-in-id" ref="input" class="field" type="password"
             :aria-invalid="valid === false" :aria-describedby="id + '-hint'" :placeholder="labels.enterToken"
             autocapitalize="none" autocorrect="off" autocomplete="off" spellcheck="false"
             @input="validate" @paste="preventMultiline" @drop.prevent />
      <p :id="id + '-hint'" :class="valid === false ? 'danger' : 'muted'">{{ labels.tokenFormat }}</p>
      <div class="row">
        <button class="button primary" type="submit" data-intent="sign-in" :disabled="!valid">{{ labels.signIn }}</button>
        <button class="button" type="button" @click="toggleForm(false)">{{ t.cancel }}</button>
      </div>
    </form>
    <div v-else-if="canEnter || signedIn" class="card">
      <button v-if="canEnter" ref="switchButton" type="button" data-intent="open-switch" class="list-row" @click="toggleForm(true)">
        <Icon name="swap" />{{ signedIn ? t.switchUser : labels.useToken }}
      </button>
      <button v-if="signedIn" type="button" data-intent="open-sign-out" class="list-row danger" :disabled="changing"
              aria-haspopup="dialog" @click="clear(); signingOut = true">
        <Icon name="external" />{{ labels.signOut }}
      </button>
    </div>
    <div v-if="hasSaved" class="stack card login">
      <p class="muted">{{ labels.previous }}</p>
      <button type="button" class="button tonal" data-intent="resume-saved" :disabled="changing" @click="change('resume')">
        {{ labels.resumeSaved }}
      </button>
    </div>
    <Sheet v-if="signingOut && signedIn" :title="labels.signOut" @close="signingOut = false">
      <p :id="id + '-warning'">{{ labels.forget }}</p>
      <template #actions>
        <button type="button" class="button" :aria-describedby="id + '-warning'" autofocus @click="signingOut = false">
          {{ t.cancel }}
        </button>
        <button type="button" class="button primary danger" data-intent="sign-out" @click="change('logout')">
          {{ labels.confirmSignOut }}
        </button>
      </template>
    </Sheet>
  </section>
</template>

<style scoped>
.identity, .login { padding: 16px }
.identity h2 { font-size: 1rem; color: var(--primary) }
.value { display: block; font-size: 1rem; user-select: all; overflow-wrap: anywhere }
.muted, .login p { font-size: .93rem }
.secret { padding-top: 14px; border-top: 1px solid var(--line) }
.secret .row { margin-top: 10px }
.row { flex-wrap: wrap }
.login { gap: 10px }
.login label { font-weight: 600 }
.login input[aria-invalid="true"] { border-color: var(--danger) }
</style>
