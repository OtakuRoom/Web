import { generateKeyPair, privateKeyFromProtobuf, privateKeyToProtobuf } from '@libp2p/crypto/keys'

const unavailable = () => new Error('Persistent network identity unavailable.')

function openStore() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('otakuroom-network-v1', 1)
    let cancelled = false
    function fail() {
      cancelled = true
      clearTimeout(deadline)
      reject(unavailable())
    }
    const deadline = setTimeout(fail, 10_000)
    request.onblocked = request.onerror = fail
    request.onupgradeneeded = () => {
      if (cancelled) request.transaction?.abort()
      else request.result.createObjectStore('keys')
    }
    request.onsuccess = () => {
      clearTimeout(deadline)
      const db = request.result
      if (cancelled) db.close()
      else resolve(db)
    }
  })
}

function committedKey(db: IDBDatabase, candidate: Uint8Array) {
  return new Promise<Uint8Array>((resolve, reject) => {
    // One strict read/write transaction serializes first use across tabs.
    // Only its completion acknowledges a usable authenticated peer.
    const tx = db.transaction('keys', 'readwrite', {durability: 'strict'})
    const store = tx.objectStore('keys')
    const lookup = store.get('self')
    const deadline = setTimeout(() => {
      reject(unavailable())
      try {
        tx.abort()
      } catch {
        // A commit may already be finishing. A later read will see its result.
      }
    }, 10_000)
    tx.onabort = () => {
      clearTimeout(deadline)
      reject(unavailable())
    }
    tx.oncomplete = () => {
      clearTimeout(deadline)
      resolve(lookup.result ?? candidate)
    }
    lookup.onsuccess = () => {
      if (lookup.result === undefined) store.add(candidate, 'self')
      else if (!(lookup.result instanceof Uint8Array)) tx.abort()
    }
  })
}

/** Load the one origin-scoped key. Never replace unreadable state with a fresh identity. */
export async function loadPeerIdentity() {
  if (!globalThis.indexedDB) throw unavailable()
  // Crypto can yield long enough for an otherwise idle IDB transaction to close.
  const candidate = privateKeyToProtobuf(await generateKeyPair('Ed25519'))
  const db = await openStore()
  try {
    const saved = await committedKey(db, candidate)
    const key = privateKeyFromProtobuf(saved)
    // A structurally valid record can still contain a mismatched public half.
    const check = new TextEncoder().encode('OtakuRoom Web local peer check')
    if (key.type !== 'Ed25519' || !await key.publicKey.verify(check, await key.sign(check))) {
      throw new Error('Invalid persistent network identity.')
    }
    return key
  } finally {
    db.close()
  }
}
