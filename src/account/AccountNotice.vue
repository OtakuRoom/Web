<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute } from 'vue-router'
import { initializeConfiguredAccount } from '../app/runtime'
import { t } from '../locales'
import Icon from '../ui/Icon.vue'
import { accountState } from './browser'
import { labels } from './labels'
import { accountLink } from './links'
import { canSignIn } from './view'

const route = useRoute()
const retrying = ref(false)
const status = computed(() => accountState.value.status)
const loading = computed(() => retrying.value || status.value === 'connecting' || status.value === 'idle')
const retryable = computed(() => status.value === 'error' || status.value === 'creation-uncertain' ||
  (status.value === 'signed-out' && !canSignIn.value))
const message = computed(() => {
  if (loading.value) return labels.value.connecting
  switch (status.value) {
    case 'error': return labels.value.unavailable
    case 'creation-uncertain': return labels.value.uncertain
    case 'sign-in-failed': return labels.value.failedLogin
    default: return labels.value.signedOut
  }
})

async function retry() {
  if (loading.value || !retryable.value) return
  retrying.value = true
  try { await initializeConfiguredAccount(true) }
  finally { retrying.value = false }
}
</script>

<template>
  <div class="card account-notice">
    <div class="row" role="status" :aria-busy="loading">
      <span v-if="loading" class="spinner" aria-hidden="true" />
      <Icon v-else name="account" />
      <p>{{ message }}</p>
    </div>
    <template v-if="!loading">
      <button v-if="retryable" class="button tonal"
              type="button" data-intent="retry-account" @click="retry">
        <Icon name="retry" :size="20" />{{ t.retry }}
      </button>
      <RouterLink v-else-if="route.name !== 'security'" :to="accountLink(route, '/account/security') + '#switch'"
                  class="button primary" data-place="sign-in">{{ labels.useToken }}</RouterLink>
    </template>
  </div>
</template>

<style scoped>
.account-notice { display: grid; gap: 16px; padding: 20px; justify-items: start }
.account-notice .spinner { flex: none }
</style>
