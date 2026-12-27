import { withBitswap } from '@helia/bitswap'
import { ipns } from '@helia/ipns'
import { libp2pDefaults, withLibp2pLight } from '@helia/libp2p'
import { unixfs, type Stats } from '@helia/unixfs'
import { decode as decodeDagCbor } from '@ipld/dag-cbor'
import { identify, identifyPush } from '@libp2p/identify'
import { ping } from '@libp2p/ping'
import { kadDHT, passthroughMapper } from '@libp2p/kad-dht'
import { webSockets } from '@libp2p/websockets'
import { webTransport } from '@libp2p/webtransport'
import { multiaddr } from '@multiformats/multiaddr'
import { createHeliaLight } from 'helia/light'
import { CID } from 'multiformats/cid'
import { peerIdFromPrivateKey } from '@libp2p/peer-id'
import { PurchaseBlockedBeforeSend } from '../account/session'
import { startProjectPeering } from './project-peers'
import { abortScope } from './abort-scope'
import { MediaBlockstore } from './media-blockstore'
import { loadPeerIdentity } from './peer-identity'
import { denyPublicDial } from './browser-addresses'
import { officialOperation, operationEndpoint, frameRequest, readReply, userProtocol, type UserChannel } from './user-wire'

export interface NetworkOptions {
  bootstrapAddresses?: string[]
  /** Restricts test/intranet networking to explicitly supplied entry peers. */
  isolated?: boolean
  /** Local fixture publisher; ignored outside isolated loopback networking. */
  isolatedOperationName?: string
}

const maxReadRangeBytes = 8 * 1024 * 1024
// Only readOperation may use its own deadline instead of the media lifetime.
const operationBody = Symbol('signed Operation')

interface ReadOptions {
  maxBytes: number
  signal?: AbortSignal
  [operationBody]?: true
}

interface FileOptions {
  signal?: AbortSignal
  offline?: boolean
}

interface ReadRangeOptions extends FileOptions {
  offset: number
  length: number
}

export interface DirectoryEntry {
  name: string
  cid: string
  size: bigint
}

export function parseIpfsPath(value: string): { cid: CID; path?: string } {
  const [root, ...parts] = value.replace(/^\/ipfs\//, '').split('/')
  if (!root || parts.some(part => !part || part === '.' || part === '..' || /[\\\0]/.test(part))) {
    throw new Error('Invalid IPFS path')
  }
  return { cid: CID.parse(root), ...(parts.length && { path: parts.join('/') }) }
}

function newNode(options: NetworkOptions, privateKey: Awaited<ReturnType<typeof loadPeerIdentity>>, blockstore: MediaBlockstore) {
  const defaults = libp2pDefaults()
  const base = createHeliaLight({blockstore})
  if (options.isolated) {
    return withBitswap(withLibp2pLight(base, {
      privateKey,
      connectionEncrypters: defaults.connectionEncrypters,
      streamMuxers: defaults.streamMuxers,
      addresses: { listen: [] },
      transports: [webTransport()],
      connectionGater: {
        // Test peers may advertise otherwise-forbidden loopback addresses. Still require
        // their WebTransport certificate hashes; never accept arbitrary local HTTP/TCP.
        denyDialMultiaddr: address => !/^\/ip4\/127\.0\.0\.1\/udp\/\d+\/quic-v1\/webtransport(?:\/certhash\/[a-zA-Z0-9_-]+)+(?:\/p2p\/[a-zA-Z0-9]+)?$/.test(address.toString()),
      },
      services: {
        dht: kadDHT({ clientMode: true, protocol: '/ipfs/lan/kad/1.0.0', peerInfoMapper: passthroughMapper }),
        identify: identify(),
        identifyPush: identifyPush(),
        ping: ping(),
      },
    }))
  }

  // createHelia() also enables HTTP content brokers. Explicitly install Bitswap alone.
  return withBitswap(withLibp2pLight(base, {
    ...defaults,
    privateKey,
    addresses: { listen: [] },
    transports: [webSockets(), webTransport()],
    connectionGater: { denyDialMultiaddr: denyPublicDial },
  }))
}

export class NetworkClient {
  private node!: ReturnType<typeof newNode>
  private fs!: ReturnType<typeof unixfs>
  private names!: ReturnType<typeof ipns>
  private starting?: Promise<void>
  private waitForPin?: ReturnType<typeof startProjectPeering>
  private identity?: ReturnType<typeof loadPeerIdentity>
  private readonly options: NetworkOptions
  private lifetime = new AbortController()
  private readonly blocks = new MediaBlockstore()
  private readonly rangeRoots = new Map<string, Promise<Stats>>()
  private operationHead?: { sequence: bigint; path: string }
  private operationObserver?: (body: Uint8Array | 'pending' | undefined) => void

  observeOperation(observer: (body: Uint8Array | 'pending' | undefined) => void) {
    this.operationObserver = observer
  }

  constructor(options: NetworkOptions = {}) {
    this.options = options
  }

  get connectedPeers(): number {
    return this.node?.status === 'started' ? this.node.libp2p.getPeers().length : 0
  }

  async start(): Promise<void> {
    if (!this.starting) {
      this.lifetime = new AbortController()
      this.starting = this.startNode().catch(error => {
        this.starting = undefined
        throw error
      })
    }
    await this.starting
  }

  private loadIdentity() {
    return this.identity ??= loadPeerIdentity().catch(error => {
      this.identity = undefined
      throw error
    })
  }

  // This is the public ID of the exact key that will authenticate every connection
  // of this client. No network start, discovery or account request is necessary.
  async peerIdentity(): Promise<string> {
    return peerIdFromPrivateKey(await this.loadIdentity()).toString()
  }

  private async startNode(): Promise<void> {
    try {
      if (!this.node) {
        const privateKey = await this.loadIdentity()
        this.lifetime.signal.throwIfAborted()
        this.node = newNode(this.options, privateKey, this.blocks)
        this.fs = unixfs(this.node)
        this.names = ipns(this.node)
      }
      await this.node.start()
      if (!this.options.isolated) this.waitForPin = startProjectPeering(this.node.libp2p, this.lifetime.signal)
      const addresses = (this.options.bootstrapAddresses ?? []).map(address => multiaddr(address))
      const results = await Promise.allSettled(addresses.map(async address => {
        const scope = abortScope(10_000, this.lifetime.signal)
        try { return await this.node.libp2p.dial(address, {signal: scope.signal}) }
        finally { scope.dispose() }
      }))
      if (this.options.isolated && !results.some(result => result.status === 'fulfilled')) {
        throw new Error('No isolated bootstrap peer is reachable: ' + results.map(result => result.status === 'rejected' ? String(result.reason) : '').join('; '))
      }
      this.lifetime.signal.throwIfAborted()
    } catch (error) {
      await this.node?.stop()
      throw error
    }
  }

  async stop(): Promise<void> {
    this.lifetime.abort()
    this.clearMediaCache()
    this.waitForPin = undefined
    await this.starting?.catch(() => {})
    await this.node?.stop()
    this.starting = undefined
  }

  private scope(signal?: AbortSignal) {
    return abortScope(30_000, this.lifetime.signal, signal)
  }

  /** Invalidate old file reads without interrupting a sent purchase's receipt. */
  clearMediaCache() {
    this.rangeRoots.clear()
    this.blocks.clear()
  }

  private async fileScope(signal?: AbortSignal, offline = false, operation = false) {
    signal?.throwIfAborted()
    const generation = operation ? undefined : this.blocks.signal
    if (!offline) await this.start()
    else if (!this.fs || this.lifetime.signal.aborted) throw new DOMException('No local blocks.', 'NetworkError')
    generation?.throwIfAborted()
    // UnixFS may leave parallel siblings running after an iterator fails.
    // Stop them before releasing the compatibility scope's parent listeners.
    const done = new AbortController()
    const scope = abortScope(operation ? undefined : 30_000, this.lifetime.signal, generation, signal, done.signal)
    return {signal: scope.signal, dispose() { done.abort(); scope.dispose() }}
  }

  /** Resolve the fixed signed Operation (the isolated override is test-only). */
  async readOperation(signal?: AbortSignal): Promise<Uint8Array> {
    let attempted: typeof this.operationHead
    let scope: ReturnType<typeof abortScope> | undefined
    try {
      const publisher = this.options.isolated ? this.options.isolatedOperationName ?? officialOperation : officialOperation
      signal?.throwIfAborted()
      await this.start()
      scope = this.scope(signal)
      const bounded = scope.signal
      // Only the fixed publisher's first, validated IPNS record is authoritative.
      // The sequence in the signed DAG-CBOR data, not the optional protobuf field,
      // works for both V2-only and V1+V2 records.
      for await (const { record, value } of this.names.resolve(publisher.replace(/^\/ipns\//,''), {
        signal: bounded, nocache: true, validate: true,
      })) {
        bounded.throwIfAborted()
        if (!record.data || !value.startsWith('/ipfs/')) throw Error('Operation must directly identify IPFS content.')
        const raw = decodeDagCbor<{Sequence?: unknown}>(record.data).Sequence
        const sequence = typeof raw === 'bigint' ? raw :
          typeof raw === 'number' && Number.isSafeInteger(raw) ? BigInt(raw) : undefined
        if (sequence === undefined || sequence < 0n || sequence > (1n << 64n) - 1n) {
          throw Error('Operation sequence is invalid.')
        }
        const target = parseIpfsPath(value)
        const path = '/ipfs/' + target.cid.toV1().toString() + (target.path ? '/' + target.path : '')
        const seen = this.operationHead
        if (seen && (sequence < seen.sequence || (sequence === seen.sequence && path !== seen.path))) {
          throw Error('Operation conflicts with a previously verified record.')
        }
        // Never lower the in-memory watermark, even if fetching the new body fails.
        if (!seen || sequence > seen.sequence) {
          this.operationHead = { sequence, path }
          this.operationObserver?.('pending')
        }
        attempted = this.operationHead
        await this.waitForPin?.(bounded)
        const bytes = await this.readFile(path, { maxBytes: 1024 * 1024, signal: bounded, [operationBody]: true })
        if (this.operationHead !== attempted) {
          throw Error('Operation changed during the read.')
        }
        this.operationObserver?.(bytes)
        return bytes
      }
      throw Error('No verified Operation record was found.')
    } catch (error) {
      // An older in-flight read must not invalidate a newer validated result.
      if (!attempted || attempted === this.operationHead) this.operationObserver?.(undefined)
      throw error
    } finally { scope?.dispose() }
  }

  /** Resolve the signed Operation and pin this account session to one authenticated Web connection. */
  async openUserChannel(): Promise<UserChannel> {
    const { peer, addresses } = operationEndpoint(await this.readOperation())
    const dialScope = this.scope()
    const signal = dialScope.signal
    try {
      // Only reuse signed addresses. libp2p tries WSS before WT in one bounded
      // dial, before any account stream is opened or request bytes are sent.
      const reusable = this.node.libp2p.getConnections(peer).find(c => c.status === 'open' && addresses.some(a => a.equals(c.remoteAddr)))
      const connection = reusable ?? await this.node.libp2p.dial(addresses, { force: true, signal })
      if (!connection.remotePeer.equals(peer) || !addresses.some(a => a.equals(connection.remoteAddr))) {
        await connection.close({ signal })
        throw Error('User server transport identity mismatch.')
      }
      return {
        request: async (method, bytes, abort, beforeSend) => {
          const purchase = method === 'buy_scene' || method === 'buy_attachment'
          const budget = this.scope()
          const requestScope = abort ? abortScope(undefined, budget.signal, abort) : budget
          const signal = requestScope.signal
          try {
            const checkSend = () => {
              beforeSend?.()
              if (purchase && signal.aborted) throw new PurchaseBlockedBeforeSend('Purchase cancelled before sending.')
              signal.throwIfAborted()
            }
            checkSend()
            const stream = await connection.newStream(userProtocol, { signal }).catch(error => {
              // Opening a stream cannot send the purchase. After stream.send
              // even a thrown error must be treated as an unknown outcome.
              if (purchase) {
                throw new PurchaseBlockedBeforeSend('No stream was opened for this purchase.')
              }
              throw error
            })
            // A sent debit belongs to the account, not the reader that initiated it.
            // Drain its receipt within the same request budget even after navigation.
            const responseSignal = purchase ? budget.signal : signal
            const cancel = () => stream.abort(new Error('User request cancelled.'))
            responseSignal.addEventListener('abort', cancel, { once: true })
            try {
              checkSend()
              if (!stream.send(frameRequest(method, bytes))) await stream.onDrain({ signal:responseSignal })
              await stream.close({ signal:responseSignal }) // finish the request; the response half remains readable
              return await readReply(stream)
            } catch (error) {
              stream.abort(new Error('User request ended.'))
              throw error
            } finally { responseSignal.removeEventListener('abort', cancel) }
          } finally {
            requestScope.dispose()
            budget.dispose()
          }
        },
      }
    } finally { dialScope.dispose() }
  }

  async readFile(value: string, options: ReadOptions): Promise<Uint8Array> {
    if (!Number.isSafeInteger(options.maxBytes) || options.maxBytes < 0) {
      throw new RangeError('Invalid file size limit')
    }
    return this.read(value, options)
  }

  /** Only resolve the file's UnixFS metadata, never traverse its contents. */
  async statFile(value: string, options: FileOptions = {}): Promise<{size: bigint; cid: string}> {
    const {cid, path} = parseIpfsPath(value)
    const offline = options.offline || globalThis.navigator?.onLine === false
    const scope = await this.fileScope(options.signal, offline)
    try {
      const stat = await this.fileStat(cid, path, scope.signal, offline)
      return {size: stat.size, cid: stat.cid.toV1().toString()}
    } finally { scope.dispose() }
  }

  private async fileStat(cid: CID, path: string | undefined, signal: AbortSignal, offline: boolean) {
    signal.throwIfAborted()
    const stat = await this.fs.stat(cid, {path, signal, offline})
    signal.throwIfAborted()
    if (stat.type === 'directory') throw new Error('IPFS path is not a file')
    return stat
  }

  async readFileRange(value: string, options: ReadRangeOptions): Promise<Uint8Array> {
    const { offset, length } = options
    if (!Number.isSafeInteger(offset) || offset < 0 || !Number.isSafeInteger(length) ||
        length < 0 || length > maxReadRangeBytes || !Number.isSafeInteger(offset + length)) {
      throw new RangeError('Invalid IPFS file range')
    }
    return this.read(value, { maxBytes: length, signal: options.signal }, { offset, length, offline: options.offline })
  }

  // Bitswap shares wants by CID. Unmounting a card must not cancel a root
  // request just as the reader starts looking up that same directory.
  private async waitForRangeRoot(cid: CID, signal: AbortSignal, start = false) {
    signal.throwIfAborted()
    const key = cid.toV1().toString()
    let pending = this.rangeRoots.get(key)
    if (!pending && start) {
      const scope = abortScope(8_000, this.lifetime.signal, this.blocks.signal)
      pending = this.fs.stat(cid, { signal: scope.signal }).finally(async () => {
        scope.dispose()
        // Bitswap removes cancelled wants on a debounced send, not at abort.
        if (scope.signal.aborted) await new Promise(resolve => setTimeout(resolve, 100))
        if (this.rangeRoots.get(key) === pending) this.rangeRoots.delete(key)
      })
      this.rangeRoots.set(key, pending)
    }
    if (!pending) return
    await new Promise<void>(resolve => {
      const done = () => {
        signal.removeEventListener('abort', done)
        resolve()
      }
      signal.addEventListener('abort', done, { once: true })
      pending.then(done, done)
    })
    signal.throwIfAborted()
    // A failed thumbnail is not a failure of the authorized directory read.
    if (start) await pending
  }

  private async read(value: string, options: ReadOptions, range?: ReadRangeOptions): Promise<Uint8Array> {
    const { cid, path } = parseIpfsPath(value)
    options.signal?.throwIfAborted()
    if (range?.length === 0) return new Uint8Array()
    const offline = !!range && (range.offline || globalThis.navigator?.onLine === false)
    const scope = await this.fileScope(options.signal, offline, options[operationBody])
    const signal = scope.signal
    try {
      signal.throwIfAborted()
      if (range) {
        if (!offline && path && range.offset === 0) await this.waitForRangeRoot(cid, signal, true)
        const stat = await this.fileStat(cid, path, signal, offline)
        const remaining = stat.size - BigInt(range.offset)
        if (remaining <= 0n) return new Uint8Array()
        if (remaining < BigInt(range.length)) range = { offset: range.offset, length: Number(remaining) }
      }
      const chunks: Uint8Array[] = []
      let size = 0
      for await (const chunk of this.fs.cat(cid, { path, ...range, signal, offline })) {
        signal.throwIfAborted()
        size += chunk.byteLength
        if (size > options.maxBytes) throw new RangeError('IPFS file exceeds size limit')
        chunks.push(chunk)
      }
      signal.throwIfAborted()
      const bytes = new Uint8Array(size)
      let offset = 0
      for (const chunk of chunks) {
        bytes.set(chunk, offset)
        offset += chunk.byteLength
      }
      return bytes
    } finally { scope.dispose() }
  }

  async resolveName(value: string, options: { signal?: AbortSignal } = {}): Promise<string> {
    const [name, ...parts] = value.replace(/^\/ipns\//, '').split('/')
    if (!name) throw new Error('Invalid IPNS name')
    options.signal?.throwIfAborted()
    await this.start()
    const scope = this.scope(options.signal)
    const signal = scope.signal
    try {
      const results = this.names.resolve(name, { signal, nocache: true })
      let target: string | undefined
      for await (const result of results) {
        signal.throwIfAborted()
        target = result.value
      }
      if (!target?.startsWith('/ipfs/')) throw new Error('IPNS name does not resolve to IPFS')
      const path = [target, ...parts].join('/')
      parseIpfsPath(path)
      return path
    } finally { scope.dispose() }
  }

  async listDirectory(
    value: string,
    options: { signal?: AbortSignal; maxEntries?: number } = {},
  ): Promise<DirectoryEntry[]> {
    const { cid, path } = parseIpfsPath(value)
    const maxEntries = options.maxEntries ?? 10_000
    if (!Number.isSafeInteger(maxEntries) || maxEntries < 0) throw new RangeError('Invalid directory limit')
    options.signal?.throwIfAborted()
    const entries: DirectoryEntry[] = []
    const scope = await this.fileScope(options.signal)
    const signal = scope.signal
    try {
      await this.waitForRangeRoot(cid, signal)
      signal.throwIfAborted()
      for await (const entry of this.fs.ls(cid, { path, signal })) {
        signal.throwIfAborted()
        if (entries.length >= maxEntries) throw new RangeError('IPFS directory exceeds entry limit')
        entries.push({ name: entry.name, cid: entry.cid.toString(), size: entry.size })
      }
      signal.throwIfAborted()
      return entries
    } finally { scope.dispose() }
  }
}
