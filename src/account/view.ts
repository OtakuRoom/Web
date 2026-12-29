import { computed, onBeforeUnmount, onMounted, watch } from 'vue'
import { useRoute } from 'vue-router'
import { accountRevision, accountSession, accountState } from './browser'

export const signedIn = computed(() => accountState.value.status === 'signed-in' ? accountState.value : undefined)

// Startup may install the adapter after the security page first renders.
// Observe status even while the session's non-reactive adapter is unavailable.
export const canSignIn = computed(() => !['idle', 'connecting'].includes(accountState.value.status) &&
  accountSession.canSignIn)

// A tab may be suspended with its rendered document intact. Clear sensitive
// fields immediately and abort any pending reads before they can repopulate it.
// This only hides fields in one tab. Use device or browser profile protection
// on shared devices because a page lock cannot cover every tab.
export function onAccountExit(clear: () => void) {
  const route = useRoute()
  const hidden = () => { if (document.hidden) clear() }
  // A wallet refresh replaces the signed-in object without changing its owner.
  // Use primitive getters so a shallowRef update cannot clear an in-flight form.
  watch([() => accountRevision.value, () => signedIn.value?.userId, () => route.fullPath], clear, { flush: 'sync' })
  onMounted(() => {
    document.addEventListener('visibilitychange', hidden)
    window.addEventListener('pagehide', clear)
  })
  onBeforeUnmount(() => {
    document.removeEventListener('visibilitychange', hidden)
    window.removeEventListener('pagehide', clear)
    clear()
  })
}
