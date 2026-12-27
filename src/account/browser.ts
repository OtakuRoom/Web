import { shallowRef } from 'vue'
import { AccountSession, accountStorageKey, type AccountAdapter, type AccountState } from './session'
import { accountStorage } from './storage'
import { decodeInvitationRules, type InvitationRules } from './invitation'

export const accountState = shallowRef<AccountState>({ status: 'idle' })
export const accountRevision=shallowRef(0)
export const invitationRules=shallowRef<InvitationRules>()
export function observeInvitationRules(body:Uint8Array|'pending'|undefined) {
  invitationRules.value=body && body!=='pending' ? decodeInvitationRules(body) : undefined
}
let adapter: AccountAdapter | undefined
export function installAccountAdapter(value: AccountAdapter) { adapter = value }

// The notification has no account contents, identifier, credential or wallet data.
let changes:BroadcastChannel|undefined
if (typeof window!=='undefined' && typeof BroadcastChannel!=='undefined') {
  try { changes=new BroadcastChannel('otakuroom-account-changed-v1') } catch { /* coordination unavailable */ }
}
function notifyPeers(event: 'changed' | 'wallet') {
  try { changes?.postMessage(event) } catch { /* Notification failure cannot invalidate a server receipt. */ }
}
const lock = async <T>(run: () => Promise<T>): Promise<T> => {
  if (!navigator.locks || !changes) return Promise.reject(new Error('Account coordination unavailable.'))
  return await navigator.locks.request(accountStorageKey, run)
}
export const accountSession = new AccountSession({
  storage: {
    getItem: key => accountStorage.getItem(key),
    setItem: async (key,value)=>{
      await accountStorage.setItem(key,value)
      if (key===accountStorageKey) notifyPeers('changed')
    },
  },
  exclusive: lock,
  newInstallationId: () => crypto.randomUUID(),
  adapter: () => adapter,
  onWalletChange: () => notifyPeers('wallet'),
  onAccountChangeRequested: () => { accountRevision.value++ },
  onState: value => {
    const previous=accountState.value
    if (previous.status==='signed-in' && (value.status!=='signed-in' || previous.userId!==value.userId)) accountRevision.value++
    accountState.value = value
  },
})
if (changes) {
  let stale = false
  function refreshIfVisible() {
    if (!stale || document.hidden) return
    stale = false
    if (accountState.value.status === 'signed-in') void accountSession.syncWallet().catch(() => {})
  }
  document.addEventListener('visibilitychange', refreshIfVisible)
  changes.onmessage = event => {
    // An idle tab may still be waiting for site settings. Startup reads the latest record.
    if (event.data === 'changed' && accountState.value.status !== 'idle') void accountSession.storageChanged()
    if (event.data === 'wallet' && accountState.value.status === 'signed-in') {
      accountSession.invalidateWallet()
      stale = true
      refreshIfVisible()
    }
  }
}
