<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { loadSourceNames, pendingPolicy } from '../app/runtime'
import { t } from '../locales'
import { abortScope, waitFor } from '../network/abort-scope'
import { labels } from './labels'

const props = defineProps<{ online: boolean }>()
const fetching = ref(false)
const checking = computed(() => props.online && (pendingPolicy.value || fetching.value))
let request: AbortController | undefined

// Join the shell's initial read. A newer signed head already being verified
// will publish its own result, so do not start a second lookup in that case.
async function check() {
  if (!props.online || checking.value) return
  const active = request = new AbortController()
  const { signal, dispose } = abortScope(35_000, active.signal)
  fetching.value = true
  try {
    await waitFor(loadSourceNames(signal), signal)
  } catch {
    // No records are visible until the policy observer publishes a verified list.
  } finally {
    dispose()
    if (active === request) fetching.value = false
  }
}

watch(() => props.online, online => {
  if (online) void check()
  else {
    request?.abort()
    request = undefined
    fetching.value = false
  }
}, { immediate: true })
onBeforeUnmount(() => request?.abort())
</script>

<template>
  <span v-if="checking" data-loading="true">{{ labels.waiting }}</span>
  <span v-else-if="!online">{{ t.offline }}</span>
  <template v-else>
    <span>{{ labels.permissionFailure }}</span>
    <button class="button" @click="check">{{ t.retry }}</button>
  </template>
</template>
