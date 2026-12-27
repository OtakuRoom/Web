<script setup lang="ts">
import { computed, shallowRef } from 'vue'
import { useRoute } from 'vue-router'
import { previewSourceNames } from '../app/runtime'
import { t } from '../locales'
import ResumeLink from '../records/ResumeLink.vue'
import Icon from '../ui/Icon.vue'
import AccountNotice from './AccountNotice.vue'
import { accountSession } from './browser'
import { coins, labels } from './labels'
import { accountLink } from './links'
import { onAccountExit, signedIn } from './view'

const route = useRoute()
const request = shallowRef<AbortController>()
const failed = shallowRef<typeof signedIn.value>()
const issue = computed(() => {
  const account = signedIn.value
  if (!account || request.value) return
  if (failed.value === account) return labels.value.balanceFailed
  if (typeof account.issue === 'number') return labels.value.serviceError + ' ' + account.issue
  if (account.issue === 'unknown-outcome') return labels.value.purchaseUncertain
  if (account.issue === 'not-enough-coin') return labels.value.lowBalance
})

onAccountExit(() => {
  request.value?.abort()
  request.value = undefined
  failed.value = undefined
})

async function refreshBalance() {
  if (request.value || !signedIn.value) return
  const operation = new AbortController()
  request.value = operation
  failed.value = undefined
  try {
    await accountSession.refreshBalance(operation.signal)
    if (signedIn.value?.coin !== undefined && signedIn.value.issue === undefined) return
  } catch { /* Lock or storage failure may preclude a wallet update. */ }
  finally { if (request.value === operation) request.value = undefined }
  if (!operation.signal.aborted) failed.value = signedIn.value
}
</script>

<template>
  <div class="narrow stack account-card">
    <AccountNotice v-if="!signedIn" />
    <template v-else>
      <nav class="stack account-links" :aria-label="t.account">
        <section>
          <h2>{{ t.personal }}</h2>
          <div class="card">
            <div class="list-row profile">
              <span class="avatar"><Icon name="account" :size="34" /></span>
              <div>
                <div class="muted">{{ labels.userId }}</div>
                <bdi>{{ signedIn.userId }}</bdi>
              </div>
            </div>
            <RouterLink class="list-row" :to="accountLink(route, '/account/security')" data-place="security">
              <Icon name="shield" />{{ t.security }}<Icon class="muted" name="right" />
            </RouterLink>
          </div>
        </section>
        <section>
          <h2>{{ t.wallet }}</h2>
          <div class="card">
            <div class="account-wallet list-row" :aria-busy="!!request">
              <Icon name="coin" />
              <div class="balance">
                <strong aria-live="polite">{{ signedIn.coin === undefined ? labels.balanceMissing : coins(signedIn.coin) }}</strong>
                <p v-if="signedIn.lastCost !== undefined" class="muted">{{ labels.lastCost }} · {{ coins(signedIn.lastCost) }}</p>
                <p v-if="issue" role="status" class="danger">{{ issue }}</p>
              </div>
              <button type="button" class="icon-button" :disabled="!!request" :aria-label="labels.refreshBalance"
                      :title="labels.refreshBalance" @click="refreshBalance">
                <span v-if="request" class="spinner" />
                <Icon v-else name="refresh" />
              </button>
            </div>
            <RouterLink class="list-row" :to="accountLink(route, '/account/invitations')" data-place="invitations">
              <Icon name="key" />{{ t.invitation }}<Icon class="muted" name="right" />
            </RouterLink>
            <RouterLink class="list-row" :to="accountLink(route, '/gifts')" data-place="gifts">
              <Icon name="gift" />{{ t.gifts }}<Icon class="muted" name="right" />
            </RouterLink>
          </div>
        </section>
        <section>
          <h2>{{ labels.other }}</h2>
          <RouterLink class="card list-row" :to="accountLink(route, '/account/security') + '#switch'"
                      data-intent="switch-user" data-place="switch-user">
            <Icon name="swap" />{{ t.switchUser }}<Icon class="muted" name="right" />
          </RouterLink>
        </section>
      </nav>
      <ResumeLink :names="previewSourceNames()" />
    </template>
  </div>
</template>

<style scoped>
h2 { color: var(--primary); margin: 0 0 7px 12px; font-size: .97rem }
.list-row { padding-inline: 16px }
.list-row + .list-row { border-top: 1px solid var(--line); border-top-left-radius: 0; border-top-right-radius: 0 }
a.list-row > :last-child { margin-inline-start: auto }
.profile, .balance { font-variant-numeric: tabular-nums }
.profile { gap: 16px; padding-block: 16px }
.profile > div, .balance { flex: 1; min-width: 0 }
.avatar { display: grid; place-items: center; flex: none; width: 56px; aspect-ratio: 1; background: var(--tonal); color: var(--on-tonal); border-radius: 50% }
.account-wallet { padding-block: 8px; padding-inline-end: 8px }
.balance strong { font-weight: 600; font-size: 1.13rem }
.balance p, .profile .muted { font-size: .91rem }
.account-card > :deep(.resume-link) { max-width: none }
</style>
