import { shallowRef } from 'vue'
import { waitFor } from '../network/abort-scope'
import { decodeInvitationRules, type InvitationRules } from './invitation'
import { AccountSession, type AccountAdapter, type AccountState } from './session'
import { accountStorage, accountStorageKey } from './storage'

import { retirePersonalScope, setPersonalScope } from './personalScope'

export const accountState = shallowRef<AccountState>({ status: 'idle' })
export const accountRevision = shallowRef(0)
export const receiptRevision = shallowRef(0)
export const invitationRules = shallowRef<InvitationRules>()

export function observeInvitationRules(body: Uint8Array | 'pending' | undefined) {
  invitationRules.value = body && body !== 'pending' ? decodeInvitationRules(body) : undefined
}

let transport: AccountAdapter | undefined
export function installAccountAdapter(adapter: AccountAdapter) {
  transport = adapter
}

function coordination() {
  if (typeof window === 'undefined' || typeof BroadcastChannel === 'undefined') return
  try {
    return new BroadcastChannel('otakuroom-account-changed-v1')
  } catch {
    // Browsing can still start, but no account operation may bypass coordination.
    return
  }
}

const channel = coordination()

async function exclusive<T>(run: () => Promise<T>, parent?: AbortSignal, lockWaitMs = 5_000): Promise<T> {
  if (!channel || !navigator.locks) throw Error('Account coordination unavailable.')
  parent?.throwIfAborted()
  const waiting = new AbortController()
  const cancel = () => waiting.abort()
  const deadline = performance.now() + lockWaitMs
  const timer = window.setTimeout(cancel, lockWaitMs)
  parent?.addEventListener('abort', cancel)
  window.addEventListener('pagehide', cancel)
  function stopWaiting() {
    clearTimeout(timer)
    parent?.removeEventListener('abort', cancel)
    window.removeEventListener('pagehide', cancel)
  }
  try {
    const request = navigator.locks.request(accountStorageKey, { signal: waiting.signal }, lock => {
      // A suspended tab can receive the grant before its overdue timer fires.
      stopWaiting()
      waiting.signal.throwIfAborted()
      if (!lock || performance.now() >= deadline) throw Error('Account coordination unavailable.')
      // From here the caller owns cancellation. The lock covers the entire
      // settlement even if the reader leaves after sending a purchase.
      return run()
    })
    return await waitFor(request, waiting.signal)
  } finally { stopWaiting() }
}

// Messages are invalidation hints only. Never send an account, credential or balance.
function notify(event: 'changed' | 'wallet' | 'displayed') {
  try {
    channel?.postMessage(event)
  } catch {
    // No notification failure can roll back an already committed record or server debit.
  }
}

let personalAccountEnabled = true

export function configurePersonalAccount(enabled: boolean) {
  personalAccountEnabled = enabled
  if (!enabled) setPersonalScope('anonymous')
}

function render(next: AccountState) {
  const old = accountState.value
  if (old.status === 'signed-in' && (next.status !== 'signed-in' || next.userId !== old.userId)) {
    if (personalAccountEnabled) retirePersonalScope()
    accountRevision.value++
  }
  accountState.value = next
}

export const accountSession = new AccountSession({
  adapter: () => transport,
  newInstallationId: () => crypto.randomUUID(),
  exclusive,
  storage: {
    getItem: key => accountStorage.getItem(key),
    async setItem(key, value) {
      await accountStorage.setItem(key, value)
      if (key === accountStorageKey) notify('changed')
    },
  },
  onAccountChange: () => {
    if (personalAccountEnabled) retirePersonalScope()
    accountRevision.value++
  },
  onPersonalOwner: owner => {
    if (!personalAccountEnabled || owner === null) setPersonalScope('anonymous')
    else if (owner !== undefined) setPersonalScope('account', owner)
    else retirePersonalScope()
  },
  onWalletChange: () => notify('wallet'),
  onDisplayChange() {
    receiptRevision.value++
    notify('displayed')
  },
  onState: render,
})

if (channel) {
  let stale = false
  function refreshVisibleWallet() {
    if (!stale || document.hidden) return
    stale = false
    if (accountState.value.status !== 'signed-in') return
    // Session owns error states. A failed lock request must leave the balance hidden.
    void accountSession.syncWallet().catch(() => { stale = true })
  }

  channel.onmessage = ({ data }) => {
    // An idle tab hasn't passed configuration checks. Startup will read the record.
    if (data === 'changed' && accountState.value.status !== 'idle') void accountSession.storageChanged()
    if (data === 'displayed') receiptRevision.value++
    if (data !== 'wallet' || accountState.value.status !== 'signed-in') return
    accountSession.invalidateWallet()
    stale = true
    refreshVisibleWallet()
  }
  document.addEventListener('visibilitychange', refreshVisibleWallet)
  window.addEventListener('pageshow', event => {
    // A restored document may have missed both identity and wallet notifications.
    if (!event.persisted) return
    if (accountState.value.status === 'signed-in') {
      accountSession.invalidateWallet()
      stale = true
    } else if (!personalAccountEnabled || accountState.value.status === 'idle') return
    void accountSession.storageChanged().then(refreshVisibleWallet)
  })
}
