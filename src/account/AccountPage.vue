<script setup lang="ts">
import { useRoute } from 'vue-router'
import { previewSourceNames } from '../app/runtime'
import { t } from '../locales'
import ResumeLink from '../records/ResumeLink.vue'
import Icon from '../ui/Icon.vue'
import AccountNotice from './AccountNotice.vue'
import { labels } from './labels'
import { accountLink } from './links'
import { signedIn } from './view'
import WalletRow from './WalletRow.vue'

const route = useRoute()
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
            <WalletRow />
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
.profile { gap: 16px; padding-block: 16px; font-variant-numeric: tabular-nums }
.profile > div { flex: 1; min-width: 0 }
.avatar { display: grid; place-items: center; flex: none; width: 56px; aspect-ratio: 1; background: var(--tonal); color: var(--on-tonal); border-radius: 50% }
.profile .muted { font-size: .91rem }
.account-card > :deep(.resume-link) { max-width: none }
</style>
