import { generateKeyPair, privateKeyFromProtobuf, privateKeyToProtobuf } from '@libp2p/crypto/keys'

const databaseName = 'otakuroom-network-v1'

// A local, origin-scoped key is the authenticated device identity. The UUID sent
// by the app is not an identity proof. Never serialize this key outside IndexedDB.
export async function loadPeerIdentity() {
  if (!globalThis.indexedDB) throw new Error('Persistent network identity unavailable.')
  // Generate outside the transaction: IDB transactions can close across async crypto.
  const candidate = privateKeyToProtobuf(await generateKeyPair('Ed25519'))
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const open = indexedDB.open(databaseName, 1)
    open.onupgradeneeded = () => { open.result.createObjectStore('keys') }
    open.onsuccess = () => resolve(open.result)
    open.onerror = () => reject(new Error('Persistent network identity unavailable.'))
    open.onblocked = () => reject(new Error('Persistent network identity unavailable.'))
  })
  try {
    const bytes = await new Promise<Uint8Array>((resolve, reject) => {
      // Readwrite transactions on the same store are serialized across tabs.
      // Resolve only after commit, so no connection can use an uncommitted key.
      const transaction = db.transaction('keys', 'readwrite', { durability: 'strict' })
      const store = transaction.objectStore('keys')
      const get = store.get('self')
      let stored: Uint8Array
      get.onsuccess = () => {
        if (get.result === undefined) {
          stored = candidate
          store.add(stored, 'self')
        } else if (get.result instanceof Uint8Array) {
          stored = get.result
        } else {
          transaction.abort()
        }
      }
      transaction.oncomplete = () => resolve(stored)
      transaction.onabort = () => reject(new Error('Persistent network identity unavailable.'))
    })
    const key = privateKeyFromProtobuf(bytes)
    if (key.type !== 'Ed25519') throw new Error('Invalid persistent network identity.')
    return key
  } finally {
    db.close()
  }
}
