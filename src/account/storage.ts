export const accountStorageKey = 'otakuroom-account-v1'
const store = 'records'

export interface AccountStorage {
  getItem(key: string): Promise<string | null>
  setItem(key: string, value: string): Promise<void>
}

export type SavedAccount = { userId: string; signInId: string }
export type AccountRecord = { installationId: string } & (
  | { phase: 'new' | 'signed-out' }
  | { phase: 'creating'; creationPeerId?: string }
  | { phase: 'saved'; account: SavedAccount }
)

export function validSignInId(id: unknown): id is string {
  return typeof id === 'string' && /^[A-Za-z0-9]{32}$/.test(id)
}

export function validPeer(id: unknown): id is string {
  return typeof id === 'string' && id.length > 0 && id.length <= 256
}

/** An unreadable record must never be interpreted as a first visit. */
export async function readAccount(storage: AccountStorage): Promise<AccountRecord | undefined> {
  const raw = await storage.getItem(accountStorageKey)
  if (raw === null) return
  const invalid = new Error('Invalid local account record.')
  const { installationId, phase, creationPeerId, account } = JSON.parse(raw) ?? {}
  if (!installationId || typeof installationId !== 'string') throw invalid
  if (creationPeerId !== undefined && !validPeer(creationPeerId)) throw invalid
  if (account !== undefined && (!account?.userId || typeof account.userId !== 'string' ||
      !validSignInId(account.signInId) || (phase !== 'saved' && phase !== 'signed-out'))) throw invalid

  switch (phase) {
    case 'new':
    case 'signed-out':
      return { installationId, phase }
    case 'creating':
      // Older markers without a peer must stay uncertain.
      return { installationId, phase, creationPeerId }
    case 'saved':
      if (!account) throw invalid
      return { installationId, phase, account: { userId: account.userId, signInId: account.signInId } }
    default:
      throw invalid
  }
}

function unavailable() {
  return new Error('Persistent account storage unavailable.')
}

function openRecords(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (!globalThis.indexedDB) return reject(unavailable())
    const request = indexedDB.open(accountStorageKey, 1)
    let abandoned = false
    request.onblocked = () => {
      abandoned = true
      reject(unavailable())
    }
    request.onerror = () => reject(unavailable())
    request.onupgradeneeded = () => {
      if (abandoned) request.transaction?.abort()
      else request.result.createObjectStore(store)
    }
    request.onsuccess = () => {
      if (abandoned) request.result.close()
      else resolve(request.result)
    }
  })
}

// Each operation owns its connection. A request's success can still be
// followed by a transaction abort. Only a committed write permits a debit.
async function record(key: string, write?: string): Promise<string | null> {
  const db = await openRecords()
  try {
    return await new Promise((resolve, reject) => {
      const tx = write === undefined
        ? db.transaction(store, 'readonly')
        : db.transaction(store, 'readwrite', { durability: 'strict' })
      const records = tx.objectStore(store)
      let value: string | null = null
      tx.onabort = () => reject(unavailable())
      tx.oncomplete = () => resolve(value)
      if (write !== undefined) {
        // An engine that ignores the durability option cannot safely reserve a debit.
        if (tx.durability !== 'strict') return tx.abort()
        records.put(write, key)
        return
      }
      const read = records.get(key)
      read.onsuccess = () => {
        if (read.result === undefined) return
        if (typeof read.result !== 'string') tx.abort()
        else value = read.result
      }
    })
  } finally {
    db.close()
  }
}

export const accountStorage: AccountStorage = {
  getItem: key => record(key),
  async setItem(key, value) { await record(key, value) },
}
