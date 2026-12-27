import type { AccountStorage } from './storage'

export interface ReadingTarget {
  sourceAddress: string
  sceneIdentity: string
  sceneIpfsHash: string
  edition: string
}
export interface PurchaseRequest extends ReadingTarget {
  kind: 'scene' | 'attachment'
  packet: string
}
export type PurchaseReceipt = { key: string; coin: number; costCoin: number }
export type ReadIntent = 'open' | 'scene' | 'attachment' | 'reload'
export type ReadAccess = 'new' | 'authorized' | 'pending' | 'interrupted'

export class MissingAuthorization extends Error {
  constructor(readonly kind: PurchaseRequest['kind']) {
    super('Reading authorization is unavailable.')
  }
}

/** Throw only while the transport can still prove that no purchase bytes were sent. */
export class PurchaseBlockedBeforeSend extends Error {
  constructor(message = 'The current publication policy refused this purchase.') {
    super(message)
  }
}

const pendingKey = 'otakuroom-pending-purchases-v1'
const undisplayedKey = (user: string) => 'otakuroom-undisplayed-grants-v1:' + user
const maxMarkers = 512
const maxDisplayedKeys = 64

type Grant = { id: string; source: string; key: string; packet: string; displayed: boolean }
type VisibleGrant = { slot: string; grant: Grant }
type Entries = { pending: string[]; undisplayed: string[]; user: string }

// The durable v1 marker spans editions, so a pending debit cannot be repeated
// via another album. A usable key and display evidence belong to one edition.
function slot(id: string, item: ReadingTarget) {
  if (typeof item.edition !== 'string' || !item.edition) throw Error('Invalid reading edition.')
  return JSON.stringify([id, item.edition])
}

function target(user: string, item: ReadingTarget, kind: PurchaseRequest['kind']) {
  const { sourceAddress, sceneIdentity, sceneIpfsHash } = item
  const fields = [user, sourceAddress, sceneIdentity, sceneIpfsHash, kind]
  const value = JSON.stringify(fields)
  if (fields.some(part => typeof part !== 'string' || !part) || value.length > 1024) {
    throw Error('Invalid purchase target.')
  }
  return value
}

/** The caller holds the account Web Lock for each read-modify-write sequence.
 * Revocation is immediate, including during an outstanding network request.
 */
export class ReadingLedger {
  private readonly keys = new Map<string, Grant>()
  private readonly revoked = new Map<string, number>()
  private resetAt = 0
  private revision = 0

  constructor(private readonly storage: AccountStorage) {}

  get version() { return this.revision }

  current(version: number, source: string) {
    return version >= (this.revoked.get(source) ?? this.resetAt)
  }

  revoke(source?: string) {
    this.revision++
    if (source === undefined) {
      this.resetAt = this.revision
      this.revoked.clear()
      this.keys.clear()
      return
    }
    this.revoked.set(source, this.revision)
    for (const [id, grant] of this.keys) {
      if (grant.source === source) this.keys.delete(id)
    }
  }

  private async read(key: string): Promise<string[]> {
    const raw = await this.storage.getItem(key)
    if (raw === null) return []
    const entries: unknown = JSON.parse(raw)
    if (!Array.isArray(entries) || entries.length > maxMarkers ||
        entries.some(id => typeof id !== 'string' || !id || id.length > 1024)) {
      throw Error('Invalid pending purchase record.')
    }
    return entries
  }

  private write(key: string, entries: string[]) {
    return this.storage.setItem(key, JSON.stringify(entries))
  }

  async entries(user: string): Promise<Entries> {
    const [pending, undisplayed] = await Promise.all([this.read(pendingKey), this.read(undisplayedKey(user))])
    return { user, pending, undisplayed }
  }

  /** Markers describe local recovery, never the amount or outcome of a debit. */
  async review(user: string, sources: ReadonlySet<string>) {
    const { pending, undisplayed } = await this.entries(user)
    const received = new Set(undisplayed)
    // A prior displayed edition may share the same v1 marker with a later debit.
    for (const grant of this.keys.values()) if (!grant.displayed) received.add(grant.id)
    let unknown = 0
    let unseen = 0
    for (const id of new Set([...pending, ...undisplayed])) {
      const fields: unknown = JSON.parse(id)
      if (!Array.isArray(fields) || fields.length !== 5 || fields.some(field => typeof field !== 'string' || !field) ||
          !['scene', 'attachment'].includes(fields[4]) || JSON.stringify(fields) !== id) {
        throw Error('Invalid purchase marker.')
      }
      if (fields[0] !== user || !sources.has(fields[1])) continue
      if (received.has(id)) unseen++
      else unknown++
    }
    return { unknown, unseen }
  }

  access({ user, pending, undisplayed }: Entries, item: ReadingTarget): ReadAccess {
    const scene = target(user, item, 'scene')
    const missing = [scene, target(user, item, 'attachment')].filter(id => !this.keys.has(slot(id, item)))
    // A missing file receipt also blocks a fresh scene debit on a different tab.
    if (missing.some(id => pending.includes(id) && !undisplayed.includes(id))) return 'pending'
    if (missing.some(id => undisplayed.includes(id))) return 'interrupted'
    return this.keys.has(slot(scene, item)) ? 'authorized' : 'new'
  }

  cached(user: string, item: PurchaseRequest) {
    const grant = this.keys.get(slot(target(user, item, item.kind), item))
    // The same target with different authorization data is not a new purchase.
    // Fail before either releasing a cached key or reserving a second debit.
    if (grant && grant.packet !== item.packet) throw Error('Reading authorization changed.')
    return grant?.key
  }

  requireSpace({ pending, undisplayed }: Entries) {
    if (pending.length >= maxMarkers || undisplayed.length >= maxMarkers) throw Error('Pending purchase limit reached.')
  }

  async reserve({ user, pending }: Entries, item: PurchaseRequest) {
    await this.write(pendingKey, [...pending, target(user, item, item.kind)])
  }

  async release(entries: Entries) {
    try {
      // The lock still covers the exact snapshot preceding our reservation.
      await this.write(pendingKey, entries.pending)
    } catch {
      // Any failed cleanup leaves the prior durable hold in force.
    }
  }

  async received(entries: Entries, item: PurchaseRequest, key: string, version: number) {
    const id = target(entries.user, item, item.kind)
    try {
      // Never leave a gap between the two durable protections, even on a crash.
      await this.write(undisplayedKey(entries.user), [...entries.undisplayed, id])
      await this.release(entries)
    } catch {
      // The original reservation remains. This tab may still use a valid receipt.
    }
    if (!this.current(version, item.sourceAddress)) return
    this.keys.set(slot(id, item), { id, key, source: item.sourceAddress, packet: item.packet, displayed: false })
  }

  private trim() {
    // Outstanding receipts are bounded by the durable ledgers. Evicting their
    // only keys would make a paid but unseen page impossible to repair.
    if (this.keys.size <= maxDisplayedKeys) return
    const displayed = [...this.keys].filter(([, grant]) => grant.displayed)
    for (const [id] of displayed.slice(0, -maxDisplayedKeys)) this.keys.delete(id)
  }

  /** UI evidence only. A usable key still requires the exact purchase packet. */
  status(user: string, item: ReadingTarget, kind: PurchaseRequest['kind']) {
    const grant = this.keys.get(slot(target(user, item, kind), item))
    return grant && (grant.displayed ? 'displayed' : 'unseen')
  }

  /** A frame can only prove delivery of keys this tab held at that instant. */
  visible(user: string, item: ReadingTarget, kind?: PurchaseRequest['kind']) {
    const kinds: PurchaseRequest['kind'][] = kind ? [kind] : ['scene', 'attachment']
    const visible: VisibleGrant[] = []
    for (const part of kinds) {
      const name = slot(target(user, item, part), item)
      const grant = this.keys.get(name)
      if (grant && !grant.displayed) visible.push({ slot: name, grant })
    }
    return visible
  }

  async displayed(user: string, visible: VisibleGrant[]) {
    // A retry may outlive revocation. Never acknowledge a different grant
    // which now occupies the same slot, even if it has an identical packet.
    const live = ({ slot, grant }: VisibleGrant) => !grant.displayed && this.keys.get(slot) === grant
    if (!visible.some(live)) return
    for (const key of [pendingKey, undisplayedKey(user)]) {
      const before = await this.read(key)
      const after = before.filter(id => !visible.some(item => item.grant.id === id && live(item)))
      if (after.length !== before.length) await this.write(key, after)
    }
    for (const item of visible) if (live(item)) item.grant.displayed = true
    this.trim()
  }
}
