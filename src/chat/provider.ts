import { onBeforeUnmount, shallowRef, watch } from 'vue'
import { accountRevision, accountState } from '../account/browser'
import { personalScope } from '../account/personalScope'
import { currentChatCapability, type ChatCapability } from './entry'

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

  watch([source, personalScope, accountState, accountRevision, hidden],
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
