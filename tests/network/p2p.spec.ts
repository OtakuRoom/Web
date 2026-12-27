import { test, expect } from '@playwright/test'
import { CID } from 'multiformats/cid'
import { sha256 } from 'multiformats/hashes/sha2'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { createFixtureNetwork } from './fixture'
import { createServer, type ViteDevServer } from 'vite'
import { p2p } from '../../src/content/schema/user.static.js'

const text = 'isolated OtakuRoom browser Bitswap fixture\n'

for (const missingAny of [false,true]) test(
  `real browser reads and discovers blocks from ordinary isolated Kubo peers, without HTTP blocks (${missingAny?'missing AbortSignal.any':'native signals'})`,
  async ({ page }) => {
  test.setTimeout(150_000)
  const network = await createFixtureNetwork()
  const root = network.root
  let server: ViteDevServer | undefined
  try {
    const fixture = join(root, 'fixture')
    await mkdir(fixture)
    await writeFile(join(fixture, 'sample.txt'), text)
    const large = new Uint8Array(700_000).map((_, n) => n % 251)
    await writeFile(join(fixture, 'range.bin'), large)
    const cid = await network.addPath(fixture)
    const name = await network.publishName(cid)
    const operationName = await network.generateKey('operation-fixture')
    const operationFile = join(root, 'operation.pb')
    const publishOperation = async (source:p2p.ISourceConfig) => {
      await writeFile(operationFile,p2p.Operation.encode({source}).finish())
      await network.publishName(await network.addFile(operationFile),'operation-fixture')
    }
    await publishOperation({official:[network.sourceName]})
    server = await createServer({
      cacheDir: join(root, 'vite-cache'),
      optimizeDeps: { entries: ['tests/network/browser.html'] },
      server: { host: '127.0.0.1', port: 0, strictPort: false },
    })
    await server.listen()
    const base = server.resolvedUrls!.local[0]!
    const unexpectedRequests: string[] = []
    await page.route('**/*', route => {
      if (route.request().url().startsWith(base)) return route.continue()
      unexpectedRequests.push(route.request().url())
      return route.abort('blockedbyclient')
    })
    page.on('console', message => { if (message.type() === 'error') console.error('browser:', message.text()) })
    if (missingAny) await page.addInitScript(()=>Object.defineProperty(AbortSignal,'any',{value:undefined,configurable:true}))
    await page.goto(base + 'tests/network/browser.html')
    await page.waitForFunction(() => 'NetworkClient' in window)
    expect(await page.evaluate(()=>typeof AbortSignal.any==='undefined')).toBe(missingAny)
    const nextText = 'updated isolated fixture\n'
    await page.exposeFunction('publishUpdatedFixture', async () => {
      await writeFile(join(fixture, 'sample.txt'), nextText)
      const next = await network.addPath(fixture)
      await network.publishName(next)
      return '/ipfs/' + next
    })
    await page.exposeFunction('revokeOperationSource', async () => {
      await publishOperation({official:[network.sourceName],blockedViewAndAdd:[network.sourceName]})
    })
    await page.exposeFunction('verifyRemoteIdentity', async (peer: string) => {
      const response = await fetch(network.providerApiUrl + '/api/v0/swarm/peers', {
        method: 'POST', signal: AbortSignal.timeout(5000),
      })
      if (!response.ok) throw Error('Local Kubo peer observation failed.')
      const { Peers } = await response.json() as { Peers: { Peer: string }[] }
      return Peers.some(item => item.Peer === peer)
    })
    const unavailable = CID.createV1(0x55, await sha256.digest(new TextEncoder().encode('unpublished fixture'))).toString()
    const result = await page.evaluate(async ({ bootstrapAddress, cid, name, unavailable, operationName }) => {
      const NetworkClient = (window as unknown as {NetworkClient: typeof import('../../src/network/client').NetworkClient}).NetworkClient
      const client = new NetworkClient({ isolated: true, bootstrapAddresses: [bootstrapAddress], isolatedOperationName:operationName })
      try {
        const publicPeer = await client.peerIdentity()
        if (client.connectedPeers !== 0) throw Error('Identity read unexpectedly connected to a peer.')
        await client.start()
        const before = client.connectedPeers
        const operationCatalog = (window as unknown as {operationCatalog:(bytes:Uint8Array)=>readonly string[]}).operationCatalog
        // Replay a previously validated signed record to model a stale routing view.
        type Resolved = { record: { data?: Uint8Array }; value: string }
        type Resolver = (name:string,options:unknown)=>AsyncGenerator<Resolved>
        const names = (client as unknown as {names:{resolve:Resolver}}).names
        const resolve = names.resolve.bind(names)
        const records: Resolved[] = []
        names.resolve = async function*(name,options) {
          for await (const result of resolve(name,options)) { records.push(result); yield result }
        }
        const sourceBefore=operationCatalog(await client.readOperation())
        await (window as unknown as {revokeOperationSource():Promise<void>}).revokeOperationSource()
        const sourceAfter=operationCatalog(await client.readOperation())
        const [older] = records
        if (records.length !== 2 || !older?.record.data || older.value===records[1].value) throw Error('Missing distinct signed records')
        names.resolve = async function*(){yield older}
        const rollbackRejected = await client.readOperation().then(()=>false, error=>String(error).includes('previously verified'))
        names.resolve = resolve
        const currentAfterReplay=operationCatalog(await client.readOperation())
        const bytes = await client.readFile('/ipfs/' + cid + '/sample.txt', { maxBytes: 1024 })
        // A local remote observes the authenticated peer; not merely the key in storage.
        const peerObserved = await (window as unknown as {verifyRemoteIdentity(peer:string):Promise<boolean>}).verifyRemoteIdentity(publicPeer)
        const entries = await client.listDirectory(cid)
        const target = await client.resolveName(name)
        const range = await client.readFileRange(cid + '/range.bin', { offset: 262_140, length: 16 })
        const info = await client.statFile(cid + '/range.bin', {offline: true})
        const slice = {offset: 262_140, length: 16}
        const replay = await client.readFileRange(info.cid, {...slice, offline: true})
        client.clearMediaCache()
        const cacheMiss = await client.readFileRange(info.cid, {...slice, offline: true})
          .then(() => false, error => error.name === 'BlockNotFoundWhileOfflineError')
        const refetched = await client.readFileRange(info.cid, slice)
        const short = await client.readFileRange(cid + '/range.bin', { offset: 699_995, length: 16 })
        const atEnd = await client.readFileRange(cid + '/range.bin', { offset: 700_000, length: 1 })
        const beyond = await client.readFileRange(cid + '/range.bin', { offset: 710_000, length: 1 })
        const invalidRange = await client.readFileRange(cid + '/range.bin', { offset: -1, length: 1 }).then(() => false, () => true)
        const oversizedRange = await client.readFileRange(cid + '/range.bin', { offset: 0, length: 9 * 1024 * 1024 }).then(() => false, () => true)
        const updatedExpected = await (window as unknown as {publishUpdatedFixture(): Promise<string>}).publishUpdatedFixture()
        const updatedTarget = await client.resolveName(name)
        const updatedBytes = await client.readFile(updatedTarget + '/sample.txt', { maxBytes: 1024 })
        const limitRejected = await client.readFile(cid + '/sample.txt', { maxBytes: 1 }).then(() => false, () => true)
        const cancelled = new AbortController()
        cancelled.abort()
        const abortRejected = await client.readFile(cid + '/sample.txt', { maxBytes: 1024, signal: cancelled.signal }).then(() => false, () => true)
        const missingRejected = await client.readFile(cid + '/missing.txt', { maxBytes: 1024 }).then(() => false, () => true)
        // A CID for a deterministic unprovided raw block keeps an actual network request in flight.
        const inFlight = new AbortController()
        const pending = client.readFile(unavailable, { maxBytes: 1024, signal: inFlight.signal })
        setTimeout(() => inFlight.abort(), 100)
        const inFlightAbort = await pending.then(() => false, () => inFlight.signal.aborted)
        const rangedAbort = new AbortController()
        const pendingRange = client.readFileRange(unavailable, { offset: 0, length: 16, signal: rangedAbort.signal })
        setTimeout(() => rangedAbort.abort(), 100)
        const rangeAbort = await pendingRange.then(() => false, () => rangedAbort.signal.aborted)
        return { sourceBefore, sourceAfter, rollbackRejected, currentAfterReplay, peerObserved, text: new TextDecoder().decode(bytes), entries: entries.map((e: {name: string}) => e.name),
          target, updatedExpected, updatedTarget, updatedText: new TextDecoder().decode(updatedBytes), before, after: client.connectedPeers, limitRejected, abortRejected, missingRejected, inFlightAbort,
          fileSize: Number(info.size), replay: Array.from(replay), cacheMiss, refetched: Array.from(refetched),
          range: Array.from(range), short: Array.from(short), atEnd: atEnd.length, beyond: beyond.length, invalidRange, oversizedRange, rangeAbort }
      } finally {
        await client.stop()
      }
    }, { bootstrapAddress: network.bootstrapAddress, cid, name, unavailable, operationName })
    expect(result.sourceBefore).toEqual([network.sourceName])
    expect(result.sourceAfter).toEqual([])
    expect(result.rollbackRejected).toBe(true)
    expect(result.currentAfterReplay).toEqual([])
    expect(result.peerObserved).toBe(true)
    expect(result.text).toBe(text)
    expect(result.entries.sort()).toEqual(['range.bin', 'sample.txt'])
    expect(result.range).toEqual(Array.from(large.slice(262_140, 262_156)))
    expect(result.fileSize).toBe(large.length)
    expect(result.replay).toEqual(result.range)
    expect(result.cacheMiss).toBe(true)
    expect(result.refetched).toEqual(result.range)
    expect(result.short).toEqual(Array.from(large.slice(699_995)))
    expect(result.atEnd).toBe(0)
    expect(result.beyond).toBe(0)
    expect(result.invalidRange).toBe(true)
    expect(result.oversizedRange).toBe(true)
    expect(result.rangeAbort).toBe(true)
    expect(result.target).toBe('/ipfs/' + cid)
    expect(result.updatedTarget).toBe(result.updatedExpected)
    expect(result.updatedText).toBe(nextText)
    expect(result.before).toBe(1)
    expect(result.after).toBeGreaterThanOrEqual(2)
    expect(result.limitRejected).toBe(true)
    expect(result.abortRejected).toBe(true)
    expect(result.missingRejected).toBe(true)
    expect(result.inFlightAbort).toBe(true)
    const workerResult = await page.evaluate(({ bootstrapAddress, cid }) =>
      (window as unknown as {runNetworkWorker(data: {bootstrapAddress: string; cid: string}): Promise<string>}).runNetworkWorker({ bootstrapAddress, cid }),
    { bootstrapAddress: network.bootstrapAddress, cid })
    expect(workerResult).toBe(text)
    expect(unexpectedRequests).toEqual([])
  } finally {
    await server?.close()
    await network.close()
  }
})
