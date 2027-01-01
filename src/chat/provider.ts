import { computed, onBeforeUnmount, shallowRef, watch } from 'vue'
import { accountRevision, accountState } from '../account/browser'
import { personalScope } from '../account/personalScope'
import { decodeChatPolicy, dispatchChat } from './transport'
import { currentChatCapability, type ChatCapability } from './entry'

const policy = shallowRef<ReturnType<typeof decodeChatPolicy>>()

// A newer signed head suspends the old capability before the body is read.
// Equal-head refreshes need not interrupt a reply or discard local history.
export function observeChatPolicy(body?: Uint8Array) {
  const next = body && decodeChatPolicy(body)
  if (next?.url !== policy.value?.url || next?.cost !== policy.value?.cost) policy.value = next
}

// A confirmed owner may disappear and return before the displayed account
// changes. Never let an old grant revive with that same user ID and revision.
export function useChatCapability(source: () => ChatCapability | undefined) {
  const current = shallowRef<ChatCapability>()
  const retired = new WeakSet<ChatCapability>()
  const hidden = shallowRef(false)

  function retire() {
    const grant = current.value
    if (!grant) return
    retired.add(grant)
    grant.signal.removeEventListener('abort', retire)
    current.value = undefined
  }

  const available = computed<ChatCapability | undefined>(() => {
    const injected = source()
    if (injected) return injected
    const terms = policy.value
    const owner = personalScope.value
    if (!terms || owner?.kind !== 'account' || hidden.value) return
    return {
      owner, accountRevision: accountRevision.value, signal: new AbortController().signal,
      dispatch: (request, observer, signal) => dispatchChat(terms, owner.key, request, observer, signal),
    }
  })

  watch([available, personalScope, accountState, accountRevision, hidden],
    ([grant, owner, account, revision, suspended]) => {
      const user = account.status === 'signed-in' ? account.userId : undefined
      if (grant && suspended) retired.add(grant)
      const next = !suspended && grant && !retired.has(grant)
        ? currentChatCapability(grant, owner, user, revision) : undefined
      if (next === current.value) return
      retire()
      if (!next) return
      next.signal.addEventListener('abort', retire, { once: true })
      current.value = next
    }, { immediate: true, flush: 'sync' })

  function hide() { hidden.value = true }
  function show() { hidden.value = false }
  window.addEventListener('pagehide', hide)
  window.addEventListener('pageshow', show)
  onBeforeUnmount(() => {
    window.removeEventListener('pagehide', hide)
    window.removeEventListener('pageshow', show)
    retire()
  })
  return current
}
