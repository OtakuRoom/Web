import { test, expect } from '@playwright/test'
import { createServer } from 'vite'

test('the origin commits a single peer identity before browser connections', async ({ browser }) => {
  const server = await createServer({ server: { host: '127.0.0.1', port: 0, strictPort: false } })
  await server.listen()
  const url = server.resolvedUrls!.local[0]! + 'tests/network/browser.html'
  const firstContext = await browser.newContext()
  const otherContext = await browser.newContext()
  try {
    const first = await firstContext.newPage()
    const second = await firstContext.newPage()
    const other = await otherContext.newPage()
    await Promise.all([first, second, other].map(page => page.goto(url)))
    const peerId = async (page: typeof first) => page.evaluate(async () => {
      const clientPath = '/src/network/client.ts'
      const accountPath = '/src/network/user-account.ts'
      const { NetworkClient } = await import(clientPath)
      const { UserAccountClient } = await import(accountPath)
      const network = new NetworkClient({ isolated: true })
      const peer = await new UserAccountClient(network).peerIdentity()
      if (network.connectedPeers !== 0) throw Error('Unexpected network connection')
      return peer
    })
    const [a,b,c] = await Promise.all([peerId(first), peerId(second), peerId(other)])
    expect(a).toBe(b)
    expect(a).not.toBe(c)
    await first.reload()
    expect(await peerId(first)).toBe(a)
    // Storage failures must not silently issue another identity.
    await first.evaluate(() => Object.defineProperty(globalThis, 'indexedDB', { value: undefined }))
    await expect(peerId(first)).rejects.toThrow('User service: unavailable')
    const unavailable = await first.evaluate(async () => {
      const clientPath = '/src/network/client.ts'
      const accountPath = '/src/network/user-account.ts'
      const { NetworkClient } = await import(clientPath)
      const { UserAccountClient } = await import(accountPath)
      const network = new NetworkClient({ isolated: true })
      const account = new UserAccountClient(network)
      try { await account.peerIdentity(); return false }
      catch (error) {
        return (error as { beforeSignIn?: boolean }).beforeSignIn === true
      } finally { await network.stop() }
    })
    expect(unavailable).toBe(true)
    await second.reload()
    expect(await peerId(second)).toBe(a)
  } finally {
    await firstContext.close()
    await otherContext.close()
    await server.close()
  }
})
