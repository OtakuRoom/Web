import { expect, test } from '@playwright/test'
import { createServer } from 'vite'

test('a damaged stored peer never silently becomes a new authenticated device', async ({page}) => {
  const server = await createServer({server: {host: '127.0.0.1', port: 0, strictPort: false}})
  await server.listen()
  try {
    await page.goto(server.resolvedUrls!.local[0]! + 'tests/network/browser.html')
    const result = await page.evaluate(async () => {
      const module = '/src/network/client.ts'
      const { NetworkClient } = await import(module)
      const create = () => new NetworkClient({isolated: true})
      // The fresh browser context owns this disposable identity. All material
      // stays inside the page's temporary IndexedDB.
      await create().peerIdentity()
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const request = indexedDB.open('otakuroom-network-v1', 1)
        request.onsuccess = () => resolve(request.result)
        request.onerror = () => reject(request.error)
      })
      try {
        const lastByte = await new Promise<number>((resolve, reject) => {
          const tx = db.transaction('keys', 'readwrite')
          const store = tx.objectStore('keys')
          const read = store.get('self')
          read.onsuccess = () => {
            const damaged: Uint8Array = read.result
            damaged[damaged.length - 1] ^= 1
            store.put(damaged, 'self')
          }
          tx.onabort = () => reject(tx.error)
          tx.oncomplete = () => resolve(read.result.at(-1))
        })
        const network = create()
        const rejected = () => network.peerIdentity().then(() => false, () => true)
        const denied = await rejected() && await rejected()
        const preserved = await new Promise<boolean>((resolve, reject) => {
          const read = db.transaction('keys').objectStore('keys').get('self')
          read.onsuccess = () => resolve(read.result?.at(-1) === lastByte)
          read.onerror = () => reject(read.error)
        })
        return {denied, preserved, peers: network.connectedPeers}
      } finally {
        db.close()
      }
    })
    expect(result).toEqual({denied: true, preserved: true, peers: 0})
  } finally {
    await server.close()
  }
})
