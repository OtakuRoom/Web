<script setup lang="ts">
import { computed, nextTick, ref, useId, watch } from 'vue'
import { t } from '../locales'
import Icon from '../ui/Icon.vue'
import Sheet from '../ui/Sheet.vue'
import AccountNotice from './AccountNotice.vue'
import { accountSession, invitationRules } from './browser'
import { validInvitationCode, type InvitationResult } from './invitation'
import { invitationFromLink, invitationLink, mayContainSignInId } from './invitation-link'
import { coins, labels, rewardText } from './labels'
import { onAccountExit, signedIn } from './view'

const id = useId()
const info = computed(() => signedIn.value?.invitation)
const uncertain = computed(() => !!signedIn.value?.invitationUncertain)
const retryAllowed = computed(() => !!signedIn.value?.invitationRetryAllowed)
// Missing reward details do not determine whether this account can redeem a code.
const rules = computed(() => info.value && invitationRules.value && rewardText(invitationRules.value))
const code = ref('')
const warning = ref<'privateToken' | 'codeFormat' | 'invalidLink'>()
const pending = ref<'exchange' | 'check' | 'copy'>()
const confirmation = ref('')
const result = ref<InvitationResult>()
const copyStatus = ref<{ label: 'copied' | 'copyFailed' | 'codesMissing'; link?: string }>()
const receipt = ref<number>()
const message = ref<HTMLElement>()
const field = ref<HTMLInputElement>()
const manualLink = ref<HTMLTextAreaElement>()
let operation: AbortController | undefined
let termsVersion = 0

const blocked = computed(() => !!pending.value || (uncertain.value && !retryAllowed.value))
const valid = computed(() => validInvitationCode(code.value) && code.value !== info.value?.code)
const invalid = computed(() => !!warning.value || (!!code.value && !valid.value))
const hint = computed(() => {
  if (warning.value) return labels.value[warning.value]
  if (code.value === info.value?.code) return labels.value.enterCode
  return labels.value.codeFormat
})

const status = computed(() => {
  const text = labels.value
  if (pending.value === 'check') return text.checking
  if (pending.value === 'exchange') return text.exchanging
  if (info.value?.bound) return result.value === 'redeemed' ? text.redeemed : text.bound
  if (uncertain.value) return retryAllowed.value ? text.retrySame : text.exchangeUnknown
  if (!info.value || result.value === 'unavailable') return text.codesMissing
  if (result.value === 'terms-changed') return text.termsChanged
  if (result.value === 'invalid') return text.invalid
  if (result.value === 'unknown-outcome') return text.exchangeUnknown
})

function clearField() {
  if (field.value) field.value.value = ''
  code.value = ''
  confirmation.value = ''
  warning.value = undefined
}

onAccountExit(() => {
  operation?.abort()
  operation = undefined
  pending.value = undefined
  clearField()
  result.value = undefined
  receipt.value = undefined
  copyStatus.value = undefined
})
watch(() => info.value?.code, () => {
  clearField()
  copyStatus.value = undefined
  receipt.value = undefined
  result.value = undefined
}, { flush: 'sync' })
// The same consent covers the dialog and the wait for the account lock and wire.
watch([() => info.value?.code, () => invitationRules.value?.inviteeCoin,
  () => invitationRules.value?.inviterCoin, () => invitationRules.value?.feedbackDuration], () => {
  termsVersion++
  confirmation.value = ''
}, { flush: 'sync' })
watch([() => info.value?.bound, uncertain, retryAllowed], () => {
  confirmation.value = ''
}, { flush: 'sync' })

// Only accept a complete validated invitation. Never keep a pasted URL as a draft.
function intercept(value: string) {
  if (blocked.value || confirmation.value || document.hidden) {
    if (field.value) field.value.value = code.value
    return true
  }
  const extracted = invitationFromLink(value)
  const secret = !extracted && mayContainSignInId(value)
  const link = /[:/?&=#%\\]/.test(value)
  if (!extracted && !secret && !link && !/[\r\n]/.test(value)) return false
  result.value = undefined
  code.value = extracted ?? ''
  if (field.value) field.value.value = code.value
  warning.value = extracted ? undefined : secret ? 'privateToken' : link ? 'invalidLink' : 'codeFormat'
  return true
}

function edit(event: Event) {
  const value = (event.target as HTMLInputElement).value
  if (intercept(value)) return
  result.value = undefined
  warning.value = undefined
  code.value = value
}

function paste(event: ClipboardEvent) {
  if (intercept(event.clipboardData?.getData('text/plain') ?? '')) event.preventDefault()
}

function review() {
  if (!blocked.value && info.value && !info.value.bound && valid.value && !document.hidden) {
    confirmation.value = code.value
  }
}

async function copyCode(format: 'code' | 'link') {
  if (pending.value || !info.value || !signedIn.value || document.hidden) return
  const { signal } = operation = new AbortController()
  pending.value = 'copy'
  copyStatus.value = undefined
  const owner = signedIn.value.userId
  const expected = info.value.code
  const active = () => !signal.aborted && !document.hidden &&
    signedIn.value?.userId === owner && info.value?.code === expected
  const origin = document.activeElement
  try {
    const copied = await accountSession.copyInvitationCode(owner, expected, async current => {
      if (!active() || current !== expected) throw Error('Copy cancelled.')
      const text = format === 'link' ? invitationLink(current) : current
      await navigator.clipboard.writeText(text)
    }, signal)
    if (!active()) return
    if (!copied && format === 'link') {
      copyStatus.value = { label: 'copyFailed', link: invitationLink(expected) }
      await nextTick()
      if (!active() || !manualLink.value) return
      if (document.activeElement !== origin && document.activeElement !== document.body) return
      manualLink.value.focus({ preventScroll: true })
      manualLink.value.select()
      manualLink.value.scrollIntoView({ block: 'center', inline: 'nearest' })
    } else {
      copyStatus.value = { label: copied ? 'copied' : 'copyFailed' }
    }
  } catch {
    if (active()) copyStatus.value = { label: 'codesMissing' }
  } finally {
    if (!signal.aborted) pending.value = undefined
  }
}

async function submit(action: 'exchange' | 'check') {
  if (!signedIn.value || pending.value || document.hidden) return
  if (action === 'exchange' && (blocked.value || !info.value || info.value.bound ||
       !valid.value || confirmation.value !== code.value)) return
  const owner = signedIn.value.userId
  const candidate = confirmation.value
  const { signal } = operation = new AbortController()
  const origin = document.activeElement
  pending.value = action
  result.value = undefined
  receipt.value = undefined
  confirmation.value = ''
  copyStatus.value = undefined
  try {
    if (action === 'check') {
      await accountSession.checkInvitation(owner, signal)
    } else {
      const version = termsVersion
      const outcome = await accountSession.redeemInvitation(owner, candidate, signal, () => version === termsVersion)
      if (signal.aborted || signedIn.value?.userId !== owner) return
      result.value = outcome
      // Only an authenticated exchange receipt can announce success. A later
      // status check can establish binding, not the award from this request.
      if (outcome === 'redeemed' && info.value?.bound) receipt.value = signedIn.value.coin
      if (outcome === 'redeemed' || outcome === 'already-bound') clearField()
    }
  } catch {
    if (!signal.aborted) result.value = 'unavailable'
  } finally {
    if (!signal.aborted) {
      pending.value = undefined
      await nextTick()
      if (!signal.aborted && !document.hidden && (document.activeElement === document.body ||
          document.activeElement === origin || document.activeElement === field.value)) {
        if (status.value) message.value?.focus()
        else field.value?.focus()
      }
    }
  }
}
</script>

<template>
  <section class="narrow account-card invitation-panel stack" :aria-label="t.invitation">
    <AccountNotice v-if="!signedIn" />
    <template v-else>
      <details v-if="rules" class="card" open>
        <summary>{{ labels.rules }}</summary>
        <div class="muted">
          <p>{{ rules.invitee }}</p>
          <p>{{ rules.inviter }}</p>
        </div>
      </details>
      <p v-else-if="info" class="muted">{{ labels.rulesMissing }}</p>

      <div class="card exchange stack">
        <h2 v-if="info">{{ labels.reward }}</h2>
        <div v-if="status" ref="message" role="status" tabindex="-1" class="outcome">
          <p>{{ status }}</p>
          <p v-if="info?.bound && receipt !== undefined">{{ t.wallet }} · {{ coins(receipt) }}</p>
        </div>
        <button v-if="!info || uncertain || result === 'unavailable'" type="button" class="button tonal"
                :disabled="!!pending" data-intent="check-invitation" @click="submit('check')">
          <Icon name="refresh" :size="20" />{{ labels.check }}
        </button>
        <form v-if="info && !info.bound" class="stack" autocomplete="off" @submit.prevent="review">
          <label :for="id + '-code'">{{ labels.enterCode }}</label>
          <input :id="id + '-code'" ref="field" type="text" class="field" :value="code" :disabled="blocked"
                 :aria-invalid="invalid" :aria-describedby="id + '-format'" autocomplete="off" autocapitalize="none"
                 autocorrect="off" spellcheck="false" @input="edit" @paste="paste" @drop.prevent />
          <p :id="id + '-format'" aria-live="polite" :class="invalid ? 'danger' : 'muted'">{{ hint }}</p>
          <p :id="id + '-limit'" class="muted">{{ labels.once }}</p>
          <button type="submit" class="button primary" :disabled="blocked || !valid" :aria-describedby="id + '-limit'"
                  aria-haspopup="dialog" data-intent="review-invitation">{{ labels.exchange }}</button>
        </form>
      </div>

      <div v-if="info" class="card stack basics">
        <h2>{{ labels.basics }}</h2>
        <div>
          <div class="spread">
            <span>{{ labels.selfCode }}</span>
            <button class="icon-button" type="button" :aria-label="labels.copyCode" :title="labels.copyCode"
                    :disabled="!!pending" data-intent="copy-invitation" @click="copyCode('code')"><Icon name="copy" :size="21" /></button>
          </div>
          <code class="invitation-code" dir="ltr">{{ info.code }}</code>
          <button class="button" type="button" :disabled="!!pending" data-intent="copy-invitation-link" @click="copyCode('link')">
            <Icon name="link" :size="20" />{{ labels.copyLink }}
          </button>
          <p :id="id + '-copy-note'" aria-live="polite">{{ copyStatus ? labels[copyStatus.label] : '' }}</p>
          <label v-if="copyStatus?.link" class="stack manual-link">
            {{ labels.inviteLink }}
            <textarea ref="manualLink" class="field" rows="4" dir="ltr" readonly :value="copyStatus.link"
                      :aria-describedby="id + '-copy-note'" autocomplete="off" spellcheck="false" />
          </label>
        </div>
        <div class="spread"><span>{{ labels.invitedCount }}</span><b>{{ info.invitedCount }}</b></div>
      </div>

      <Sheet v-if="confirmation" :title="labels.exchange" @close="confirmation = ''">
        <div class="stack">
          <code class="invitation-code" dir="ltr">{{ confirmation }}</code>
          <p>{{ labels.userId }} · <bdi>{{ signedIn.userId }}</bdi></p>
          <p v-if="rules">{{ rules.invitee }}</p>
          <p :id="id + '-confirm'">{{ labels.once }}</p>
        </div>
        <template #actions>
          <button class="button" type="button" autofocus @click="confirmation = ''">{{ t.cancel }}</button>
          <button class="button primary" type="button" :aria-describedby="id + '-confirm'" data-intent="confirm-invitation"
                  :disabled="blocked" @click="submit('exchange')">{{ t.confirm }}</button>
        </template>
      </Sheet>
    </template>
  </section>
</template>

<style scoped>
.card { padding: 16px }
.exchange, .basics, form { gap: 10px }
h2 { color: var(--primary); font-size: 1rem }
details.card { padding-block: 6px }
details[open] div { padding-bottom: 10px }
summary { min-height: 44px; align-content: center; font-weight: 600 }
p + p { margin-top: 6px }
.muted, form p { font-size: .93rem }
form .button, .exchange > button { justify-self: start }
input[aria-invalid=true] { border-color: var(--danger) }
.outcome { padding: 10px; border-radius: 8px; background: var(--soft); scroll-margin-bottom: 74px }
.manual-link { gap: 4px; margin-top: 8px }
.manual-link textarea { resize: vertical }
.invitation-code { display: block; width: fit-content; max-width: 100%; user-select: all; color: var(--primary); overflow-wrap: anywhere; font-size: clamp(.84rem, 4.25vw, 1.1rem) }
</style>
