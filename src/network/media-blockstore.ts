import type { HeliaInit } from 'helia/light'
import { base32 } from 'multiformats/bases/base32'
import { CID } from 'multiformats/cid'

type Blockstore = NonNullable<HeliaInit['blockstore']>
type Options = {signal?: AbortSignal}
type CachedBlock = {cid: CID; pieces: Uint8Array[]; size: number}

// CID versions and codecs may differ while addressing identical verified bytes.
const blockKey = (cid: CID) => base32.encode(cid.multihash.bytes)

/** In-memory LRU behind Helia's CID verifier. A hit alone never authorizes playback. */
export class MediaBlockstore implements Blockstore {
  private readonly cache = new Map<string, CachedBlock>()
  private used = 0
  private lifetime = new AbortController()

  // Limit both bytes and block count so even many tiny blocks cannot
  // grow the cache indefinitely on a phone.
  constructor(private readonly maxBytes = 48 * 1024 ** 2, private readonly maxEntries = 512) {
    if (![maxBytes, maxEntries].every(limit => Number.isSafeInteger(limit) && limit >= 0)) {
      throw new RangeError('Invalid block cache capacity')
    }
  }

  get signal() { return this.lifetime.signal }

  clear() {
    const expired = this.lifetime
    this.lifetime = new AbortController()
    this.cache.clear()
    this.used = 0
    expired.abort()
  }

  has(cid: CID, options?: Options) {
    options?.signal?.throwIfAborted()
    return this.cache.has(blockKey(cid))
  }

  private remove(key: string) {
    const removed = this.cache.get(key)
    if (!removed) return
    this.cache.delete(key)
    this.used -= removed.size
  }

  delete(cid: CID, options?: Options) {
    options?.signal?.throwIfAborted()
    this.remove(blockKey(cid))
  }

  async put(cid: CID, data: Parameters<Blockstore['put']>[1], options?: Options) {
    const lifetime = this.signal
    const signal = options?.signal
    signal?.throwIfAborted()
    const pieces: Uint8Array[] = []
    let size = 0
    for await (const piece of data instanceof Uint8Array ? [data] : data) {
      signal?.throwIfAborted()
      lifetime.throwIfAborted()
      size += piece.byteLength
      if (size > this.maxBytes || !this.maxEntries) return cid
      // Both a block slice and its CID can retain much larger transport buffers.
      if (piece.byteLength) pieces.push(new Uint8Array(piece))
    }
    signal?.throwIfAborted()
    lifetime.throwIfAborted()
    const key = blockKey(cid)
    const owned = CID.decode(new Uint8Array(cid.bytes))
    this.remove(key)
    this.cache.set(key, {cid: owned, pieces, size})
    this.used += size
    while (this.used > this.maxBytes || this.cache.size > this.maxEntries) {
      this.remove(this.cache.keys().next().value!)
    }
    return cid
  }

  get(cid: CID, options?: Options) {
    // Bind the iterator when issued, even if the first pull happens after clear().
    return this.read(blockKey(cid), this.signal, options?.signal)
  }

  private *read(key: string, lifetime: AbortSignal, signal?: AbortSignal) {
    lifetime.throwIfAborted()
    signal?.throwIfAborted()
    const block = this.cache.get(key)
    if (!block) throw new DOMException('Block not in memory.', 'NotFoundError')
    this.cache.delete(key)
    this.cache.set(key, block)
    for (const piece of block.pieces) {
      signal?.throwIfAborted()
      lifetime.throwIfAborted()
      // A UnixFS consumer can retain and mutate its result after returning.
      yield piece.slice()
    }
  }

  async *putMany(source: Parameters<Blockstore['putMany']>[0], options?: Options) {
    const lifetime = this.signal
    for await (const entry of source) {
      lifetime.throwIfAborted()
      yield await this.put(entry.cid, entry.bytes, options)
    }
  }

  async *getMany(source: Parameters<Blockstore['getMany']>[0], options?: Options) {
    const lifetime = this.signal
    for await (const cid of source) {
      lifetime.throwIfAborted()
      options?.signal?.throwIfAborted()
      yield {cid, bytes: this.get(cid, options)}
    }
  }

  async *deleteMany(source: Parameters<Blockstore['deleteMany']>[0], options?: Options) {
    const lifetime = this.signal
    for await (const cid of source) {
      lifetime.throwIfAborted()
      this.delete(cid, options)
      yield cid
    }
  }

  *getAll(options?: Options) {
    const lifetime = this.signal
    // Reading reorders the LRU. Snapshot only keys to avoid retaining evicted blocks.
    for (const key of [...this.cache.keys()]) {
      lifetime.throwIfAborted()
      options?.signal?.throwIfAborted()
      const block = this.cache.get(key)
      if (block) yield {cid: CID.decode(block.cid.bytes.slice()), bytes: this.read(key, lifetime, options?.signal)}
    }
  }
}
