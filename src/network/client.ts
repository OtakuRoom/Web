import { withBitswap } from '@helia/bitswap'
import { ipns } from '@helia/ipns'
import { libp2pDefaults, withLibp2pLight } from '@helia/libp2p'
import { unixfs } from '@helia/unixfs'
import { decode } from '@ipld/dag-cbor'
import { identify, identifyPush } from '@libp2p/identify'
import { kadDHT, passthroughMapper } from '@libp2p/kad-dht'
import { peerIdFromPrivateKey } from '@libp2p/peer-id'
import { ping } from '@libp2p/ping'
import { webSockets } from '@libp2p/websockets'
import { webTransport } from '@libp2p/webtransport'
import { multiaddr } from '@multiformats/multiaddr'
import { createHeliaLight } from 'helia/light'
import { CID } from 'multiformats/cid'
import { abortScope, waitFor } from './abort-scope'
import { denyIsolatedDial, denyPublicDial } from './browser-addresses'
import { MediaBlockstore } from './media-blockstore'
import { loadPeerIdentity } from './peer-identity'
import { startProjectPeering } from './project-peers'
import { connectUserServer, officialOperation, operationEndpoint, type UserChannel } from './user-wire'

export interface NetworkOptions {
  bootstrapAddresses?: string[]
  /** Only certificate-bound loopback WebTransport peers can connect in isolated mode. */
  isolated?: boolean
  /** Ignored by the public network. */
  isolatedOperationName?: string
}

export interface DirectoryEntry {
  name: string
  cid: string
  size: bigint
}

type Identity = Awaited<ReturnType<typeof loadPeerIdentity>>
type Head = {sequence: bigint; path: string}
type IpfsPath = {cid: CID; path?: string}
type FileOptions = {signal?: AbortSignal; offline?: boolean}
type RangeOptions = FileOptions & {offset: number; length: number}
type RootProbe = {
  waiters: number
  evict: AbortController
  signal: AbortSignal
  pending: Promise<unknown>
}
const thumbnailRootBudget = 4

// A signed policy refresh can itself invalidate media reads, including the
// same CID. Only readOperation may attach this private capability.
const policyRead = Symbol('Operation')
type ReadOptions = {maxBytes: number; signal?: AbortSignal; [policyRead]?: true}

function validSegment(segment: string) {
  return segment.length > 0 && segment !== '.' && segment !== '..' && !/[\\\0]/.test(segment)
}

export function parseIpfsPath(value: string): IpfsPath {
  const [root, ...segments] = value.replace(/^\/ipfs\//, '').split('/')
  if (!root || !segments.every(validSegment)) throw new Error('Invalid IPFS path')
  const cid = CID.parse(root)
  return segments.length ? {cid, path: segments.join('/')} : {cid}
}

function signedHead(data: Uint8Array | undefined, value: string): Head {
  if (!data || !value.startsWith('/ipfs/')) throw new Error('Operation must directly identify IPFS content.')
  // Helia verifies the V2 signature over these CBOR fields. The legacy
  // protobuf sequence can be absent, and uint64 values may exceed 2^53.
  const {Sequence} = decode<{Sequence: unknown}>(data)
  const sequence = typeof Sequence === 'number' && Number.isSafeInteger(Sequence) ? BigInt(Sequence) : Sequence
  if (typeof sequence !== 'bigint' || sequence < 0n || sequence >= 1n << 64n) {
    throw new Error('Operation sequence is invalid.')
  }
  const {cid, path} = parseIpfsPath(value)
  return {sequence, path: '/ipfs/' + cid.toV1() + (path ? '/' + path : '')}
}

function browserNode(privateKey: Identity, blockstore: MediaBlockstore, isolated: boolean) {
  const defaults = libp2pDefaults()
  const transport = {
    privateKey,
    addresses: {listen: []},
    connectionEncrypters: defaults.connectionEncrypters,
    streamMuxers: defaults.streamMuxers,
  }
  // The light node has no HTTP content broker. All fetched blocks go through
  // Helia's multihash verifier and the same bounded store.
  const base = createHeliaLight({blockstore})
  // Keep receiving blocks without answering peer queries about the reading cache.
  const receiveOnly = {serveBlocks: false}
  if (isolated) {
    return withBitswap(withLibp2pLight(base, {
      ...transport,
      transports: [webTransport()],
      connectionGater: {denyDialMultiaddr: denyIsolatedDial},
      services: {
        identify: identify(), identifyPush: identifyPush(), ping: ping(),
        dht: kadDHT({clientMode: true, protocol: '/ipfs/lan/kad/1.0.0', peerInfoMapper: passthroughMapper}),
      },
    }), receiveOnly)
  }
  return withBitswap(withLibp2pLight(base, {
    ...defaults, ...transport,
    transports: [webSockets(), webTransport()],
    connectionGater: {denyDialMultiaddr: denyPublicDial},
  }), receiveOnly)
}

export class NetworkClient {
  private readonly options: NetworkOptions
  private readonly blocks = new MediaBlockstore()
  private readonly probes = new Map<string, RootProbe>()
  private node!: ReturnType<typeof browserNode>
  private fs!: ReturnType<typeof unixfs>
  private names!: ReturnType<typeof ipns>
  private identity?: Promise<Identity>
  private lifetime = new AbortController()
  private starting?: Promise<void>
  private stopping?: Promise<void>
  private refreshPin?: ReturnType<typeof startProjectPeering>

  private head?: Head
  private published?: {endpoint?: ReturnType<typeof operationEndpoint>}
  private observer?: (body: Uint8Array | 'pending' | undefined) => void

  constructor(options: NetworkOptions = {}) {
    this.options = {...options, bootstrapAddresses: options.bootstrapAddresses?.slice()}
  }

  get connectedPeers() {
    return this.node?.status === 'started' ? this.node.libp2p.getPeers().length : 0
  }

  private key() {
    if (!this.identity) {
      this.identity = loadPeerIdentity().catch(error => {
        this.identity = undefined
        throw error
      })
    }
    return this.identity
  }

  /** Report the committed peer without starting discovery or making an account call. */
  async peerIdentity(): Promise<string> {
    return peerIdFromPrivateKey(await this.key()).toString()
  }

  start(): Promise<void> {
    if (this.stopping) return Promise.reject(this.lifetime.signal.reason)
    if (this.starting) return this.starting
    if (this.lifetime.signal.aborted) this.lifetime = new AbortController()
    this.starting = this.launch(this.lifetime.signal).catch(async error => {
      this.lifetime.abort(error)
      try {
        await this.node?.stop()
      } finally {
        this.starting = undefined
      }
      throw error
    })
    return this.starting
  }

  private async launch(signal: AbortSignal) {
    const {isolated = false, bootstrapAddresses = []} = this.options
    const addresses = bootstrapAddresses.map(value => multiaddr(value))
    if (isolated && (!addresses.length || addresses.some(denyIsolatedDial))) {
      throw new Error('Expected an isolated loopback WebTransport peer.')
    }
    if (!this.node) {
      const key = await this.key()
      signal.throwIfAborted()
      this.node = browserNode(key, this.blocks, isolated)
      this.names = ipns(this.node)
      this.fs = unixfs(this.node)
    }
    await this.node.start()
    signal.throwIfAborted()
    if (!isolated) this.refreshPin = startProjectPeering(this.node.libp2p, signal)
    const attempts = await Promise.allSettled(addresses.map(async address => {
      const dial = abortScope(10_000, signal)
      try {
        await this.node.libp2p.dial(address, {signal: dial.signal})
      } finally {
        dial.dispose()
      }
    }))
    signal.throwIfAborted()
    if (isolated && attempts.every(result => result.status === 'rejected')) {
      throw new Error('No isolated bootstrap peer is reachable.')
    }
  }

  stop(): Promise<void> {
    if (this.stopping) return this.stopping
    this.lifetime.abort()
    this.clearMediaCache()
    this.refreshPin = undefined
    const running = this.starting ?? Promise.resolve()
    this.stopping = running.then(async () => { await this.node?.stop() }, () => {
      // Failed starts already stop the node and report the error to their callers.
    }).finally(() => {
      this.starting = undefined
      this.stopping = undefined
    })
    return this.stopping
  }

  observeOperation(observer: (body: Uint8Array | 'pending' | undefined) => void) {
    this.observer = observer
  }

  /** Keep the highest signed head even when its body cannot be read. */
  async readOperation(signal?: AbortSignal): Promise<Uint8Array> {
    let observed = this.head
    let previous = this.published
    let scope: ReturnType<typeof abortScope> | undefined
    try {
      signal?.throwIfAborted()
      const start = this.start()
      scope = abortScope(30_000, this.lifetime.signal, signal)
      const request = scope.signal
      await waitFor(start, request)
      request.throwIfAborted()
      const override = this.options.isolated && this.options.isolatedOperationName
      const publisher = (override || officialOperation).replace(/^\/ipns\//, '')
      const records = this.names.resolve(publisher, {signal: request, nocache: true, validate: true})
      for await (const {record, value} of records) {
        request.throwIfAborted()
        const candidate = signedHead(record.data, value)
        const peerHead = this.head
        if (peerHead && (candidate.sequence < peerHead.sequence ||
            candidate.sequence === peerHead.sequence && candidate.path !== peerHead.path)) {
          throw new Error('Operation conflicts with a previously verified record.')
        }
        if (!peerHead || candidate.sequence > peerHead.sequence) {
          observed = this.head = candidate
          previous = this.published = undefined
          this.observer?.('pending')
        } else {
          observed = peerHead
        }
        request.throwIfAborted()
        this.refreshPin?.()
        const bytes = await this.readFile(observed.path, {maxBytes: 1024 ** 2, signal: request, [policyRead]: true})
        request.throwIfAborted()
        if (observed !== this.head) throw new Error('Operation changed during the read.')
        let endpoint
        try {
          endpoint = operationEndpoint(bytes)
        } catch {
          // A catalog can omit the optional account service. Existing channels
          // lose authority until a verified record supplies a valid Web route.
        }
        this.observer?.(bytes)
        this.published = {endpoint}
        return bytes
      }
      throw new Error('No verified Operation record was found.')
    } catch (error) {
      // A late failure must not revoke a newer verified policy. This covers
      // errors during resolution as well as during the body transfer.
      if (observed === this.head && previous === this.published) {
        this.published = undefined
        this.observer?.(undefined)
      }
      scope?.signal.throwIfAborted()
      throw error
    } finally {
      scope?.dispose()
    }
  }

  async openUserChannel(): Promise<UserChannel> {
    const endpoint = operationEndpoint(await this.readOperation())
    return connectUserServer(this.node.libp2p, endpoint, this.lifetime.signal,
      () => this.head ? this.published?.endpoint : endpoint)
  }

  async resolveName(value: string, options: {signal?: AbortSignal} = {}): Promise<string> {
    const [name, ...suffix] = value.replace(/^\/ipns\//, '').split('/')
    if (!name || !suffix.every(validSegment)) throw new Error('Invalid IPNS name')
    options.signal?.throwIfAborted()
    const start = this.start()
    const scope = abortScope(30_000, this.lifetime.signal, options.signal)
    const {signal} = scope
    try {
      await waitFor(start, signal)
      signal.throwIfAborted()
      const visited = new Set<string>()
      for await (const result of this.names.resolve(name, {signal, nocache: true, validate: true})) {
        signal.throwIfAborted()
        if (result.value.startsWith('/ipfs/')) {
          const resolved = [result.value, ...suffix].join('/')
          parseIpfsPath(resolved)
          return resolved
        }
        if (!result.value.startsWith('/ipns/') || visited.has(result.value) || visited.size >= 32) break
        visited.add(result.value)
      }
      throw new Error('IPNS name does not resolve to IPFS')
    } catch (error) {
      signal.throwIfAborted()
      throw error
    } finally {
      scope.dispose()
    }
  }

  /** Invalidate media resources immediately without interrupting account receipts. */
  clearMediaCache() {
    this.probes.clear()
    this.blocks.clear()
  }

  private async files<T>(options: FileOptions, read: (signal: AbortSignal, offline: boolean) => Promise<T>, policy = false) {
    options.signal?.throwIfAborted()
    const generation = policy ? undefined : this.blocks.signal
    const offline = !!options.offline || globalThis.navigator?.onLine === false
    if (offline && (!this.fs || this.lifetime.signal.aborted)) {
      throw new DOMException('No local blocks.', 'NetworkError')
    }
    const starting = offline ? undefined : this.start()
    const done = new AbortController()
    const scope = abortScope(policy ? undefined : 30_000,
      this.lifetime.signal, generation, options.signal, done.signal)
    const {signal} = scope
    try {
      if (starting) await waitFor(starting, signal)
      signal.throwIfAborted()
      const value = await read(signal, offline)
      signal.throwIfAborted()
      return value
    } catch (error) {
      // A broker may wrap cancellation in an aggregate network error.
      signal.throwIfAborted()
      throw error
    } finally {
      // UnixFS may still be fetching sibling DAG nodes after the iterator ends.
      done.abort()
      scope.dispose()
    }
  }

  async readFile(value: string, options: ReadOptions): Promise<Uint8Array> {
    const {maxBytes} = options
    if (!Number.isSafeInteger(maxBytes) || maxBytes < 0) throw new RangeError('Invalid file size limit')
    const {cid, path} = parseIpfsPath(value)
    return this.files(options, async (signal, offline) => {
      const pieces: Uint8Array[] = []
      let size = 0
      for await (const piece of this.fs.cat(cid, {signal, offline, path})) {
        signal.throwIfAborted()
        size += piece.byteLength
        if (size > maxBytes) throw new RangeError('IPFS file exceeds size limit')
        if (piece.length) pieces.push(piece)
      }
      const bytes = new Uint8Array(size)
      let at = 0
      for (const piece of pieces) {
        bytes.set(piece, at)
        at += piece.length
      }
      return bytes
    }, options[policyRead])
  }

  private async metadata({cid, path}: IpfsPath, signal: AbortSignal, offline: boolean) {
    const info = await this.fs.stat(cid, {signal, path, offline})
    signal.throwIfAborted()
    if (info.type === 'directory') throw new Error('IPFS path is not a file')
    return info
  }

  async statFile(value: string, options: FileOptions = {}): Promise<{size: bigint; cid: string}> {
    const target = parseIpfsPath(value)
    return this.files(options, async (signal, offline) => {
      const info = await this.metadata(target, signal, offline)
      return {cid: info.cid.toV1().toString(), size: info.size}
    })
  }

  // Keep room for one wave of artwork so a reader can join a departing
  // card's lookup. Only live callers can exceed that budget.
  private trimProbes(limit: number) {
    for (const [key, probe] of this.probes) {
      if (this.probes.size <= limit) break
      if (probe.waiters) continue
      this.probes.delete(key)
      probe.evict.abort()
    }
  }

  private async probeRoot(cid: CID, signal: AbortSignal, thumbnail: boolean) {
    const key = cid.toV1().toString()
    let probe = this.probes.get(key)
    if (probe?.signal.aborted) {
      this.probes.delete(key)
      probe = undefined
    }
    if (!probe && thumbnail) {
      this.trimProbes(thumbnailRootBudget - 1)
      signal.throwIfAborted()
      const evict = new AbortController()
      const scope = abortScope(8_000, this.lifetime.signal, this.blocks.signal, evict.signal)
      const entry: RootProbe = {
        waiters: 0, evict, signal: scope.signal,
        pending: waitFor(this.fs.stat(cid, {signal: scope.signal}), scope.signal).finally(() => {
          scope.dispose()
          if (this.probes.get(key) === entry) this.probes.delete(key)
        }),
      }
      if (!scope.signal.aborted) this.probes.set(key, entry)
      probe = entry
    }
    if (!probe) return
    probe.waiters++
    try {
      await waitFor(probe.pending, signal)
    } catch (error) {
      signal.throwIfAborted()
      // A failed thumbnail lookup cannot decide the result of a directory listing.
      if (thumbnail) throw error
    } finally {
      if (--probe.waiters === 0 && this.probes.get(key) === probe) this.trimProbes(thumbnailRootBudget)
    }
  }

  async readFileRange(value: string, options: RangeOptions): Promise<Uint8Array> {
    const {offset, length} = options
    if (!Number.isSafeInteger(offset) || !Number.isSafeInteger(length) || !Number.isSafeInteger(offset + length) ||
        offset < 0 || length < 0 || length > 8 * 1024 ** 2) {
      throw new RangeError('Invalid IPFS file range')
    }
    const target = parseIpfsPath(value)
    options.signal?.throwIfAborted()
    if (!length) return new Uint8Array()
    return this.files(options, async (signal, offline) => {
      const {cid, path} = target
      if (!offline && path && !offset) await this.probeRoot(cid, signal, true)
      signal.throwIfAborted()
      const info = await this.metadata(target, signal, offline)
      const remaining = info.size - BigInt(offset)
      if (remaining <= 0n) return new Uint8Array()

      // Clamp a valid tail read to EOF, then require exactly the advertised bytes.
      const count = remaining < BigInt(length) ? Number(remaining) : length
      const output = new Uint8Array(count)
      let at = 0
      for await (const bytes of this.fs.cat(cid, {path, offline, signal, offset, length: count})) {
        signal.throwIfAborted()
        if (bytes.length > count - at) throw new RangeError('IPFS file exceeds size limit')
        output.set(bytes, at)
        at += bytes.length
      }
      if (at !== count) throw new DOMException('Incomplete IPFS file range', 'UnexpectedEOFError')
      return output
    })
  }

  async listDirectory(value: string, options: {signal?: AbortSignal; maxEntries?: number} = {}): Promise<DirectoryEntry[]> {
    const limit = options.maxEntries ?? 10_000
    if (!Number.isSafeInteger(limit) || limit < 0) throw new RangeError('Invalid directory limit')
    const {cid, path} = parseIpfsPath(value)
    return this.files(options, async (signal, offline) => {
      if (!offline) await this.probeRoot(cid, signal, false)
      signal.throwIfAborted()
      const entries: DirectoryEntry[] = []
      for await (const item of this.fs.ls(cid, {path, signal, offline})) {
        signal.throwIfAborted()
        if (entries.length >= limit) throw new RangeError('IPFS directory exceeds entry limit')
        entries.push({name: item.name, cid: item.cid.toString(), size: item.size})
      }
      return entries
    })
  }
}
