import type { HeliaInit } from 'helia/light'
import { base32 } from 'multiformats/bases/base32'
import { CID } from 'multiformats/cid'

type Blockstore = NonNullable<HeliaInit['blockstore']>
type Options = {signal?: AbortSignal}
type Block = {cid: CID; chunks: Uint8Array[]; size: number}

// As in Helia's memory store, CIDv0 and CIDv1 can identify the same bytes.
const keyOf = (cid: CID) => base32.encode(cid.multihash.bytes)

/** Per-client byte cache only. Source and purchase checks stay above UnixFS. */
export class MediaBlockstore implements Blockstore {
  private readonly blocks = new Map<string, Block>()
  private bytes = 0
  private generation = new AbortController()

  constructor(private readonly maxBytes = 48 * 1024 * 1024, private readonly maxEntries = 512) {}

  get signal() { return this.generation.signal }

  clear() {
    const previous = this.generation
    this.generation = new AbortController()
    this.blocks.clear()
    this.bytes = 0
    previous.abort()
  }

  has(cid: CID, options?: Options) {
    options?.signal?.throwIfAborted()
    return this.blocks.has(keyOf(cid))
  }

  async put(cid: CID, value: Parameters<Blockstore['put']>[1], options?: Options) {
    const generation = this.signal
    options?.signal?.throwIfAborted()
    const chunks: Uint8Array[] = []
    let size = 0
    // Copy views so a tiny block cannot retain an entire transport buffer.
    for await (const chunk of value instanceof Uint8Array ? [value] : value) {
      generation.throwIfAborted()
      options?.signal?.throwIfAborted()
      size += chunk.byteLength
      if (size > this.maxBytes) return cid
      if (chunk.byteLength) chunks.push(new Uint8Array(chunk))
    }
    generation.throwIfAborted()
    options?.signal?.throwIfAborted()
    this.delete(cid)
    // A decoded child CID can itself be a view into an evicted parent block.
    this.blocks.set(keyOf(cid), {cid: CID.decode(new Uint8Array(cid.bytes)), chunks, size})
    this.bytes += size
    while (this.bytes > this.maxBytes || this.blocks.size > this.maxEntries) {
      this.delete(this.blocks.values().next().value!.cid)
    }
    return cid
  }

  *get(cid: CID, options?: Options) {
    const generation = this.signal
    options?.signal?.throwIfAborted()
    const key = keyOf(cid)
    const block = this.blocks.get(key)
    if (!block) throw new DOMException('Block not in memory.', 'NotFoundError')
    this.blocks.delete(key)
    this.blocks.set(key, block)
    for (const chunk of block.chunks) {
      generation.throwIfAborted()
      options?.signal?.throwIfAborted()
      yield chunk
    }
  }

  delete(cid: CID, options?: Options) {
    options?.signal?.throwIfAborted()
    const key = keyOf(cid)
    this.bytes -= this.blocks.get(key)?.size ?? 0
    this.blocks.delete(key)
  }

  async *putMany(source: Parameters<Blockstore['putMany']>[0], options?: Options) {
    const generation = this.signal
    for await (const {cid, bytes} of source) {
      generation.throwIfAborted()
      yield await this.put(cid, bytes, options)
    }
  }

  async *getMany(source: Parameters<Blockstore['getMany']>[0], options?: Options) {
    const generation = this.signal
    for await (const cid of source) {
      generation.throwIfAborted()
      yield {cid, bytes: this.get(cid, options)}
    }
  }

  async *deleteMany(source: Parameters<Blockstore['deleteMany']>[0], options?: Options) {
    const generation = this.signal
    for await (const cid of source) {
      generation.throwIfAborted()
      this.delete(cid, options)
      yield cid
    }
  }

  *getAll(options?: Options) {
    const generation = this.signal
    // Reading a block mutates LRU order, so iterate a snapshot of its keys.
    for (const key of [...this.blocks.keys()]) {
      generation.throwIfAborted()
      options?.signal?.throwIfAborted()
      const block = this.blocks.get(key)
      if (block) yield {cid: block.cid, bytes: this.get(block.cid, options)}
    }
  }
}
