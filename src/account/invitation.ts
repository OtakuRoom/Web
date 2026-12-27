import { p2p } from '../content/schema/user.static.js'
import type { AccountStorage } from './storage'

export type InvitationInfo = { code: string; invitedCount: number; bound: boolean }
export type InvitationRules = { inviterCoin: number; inviteeCoin: number; feedbackDuration: number }
export type InvitationResult = 'redeemed' | 'already-bound' | 'invalid' | 'terms-changed' | 'unavailable' | 'unknown-outcome'

export function validInvitationCode(value: unknown): value is string {
  return typeof value === 'string' && /^io2r[a-z0-9]{26}$/.test(value)
}

/** The caller supplies the currently verified Operation only. */
export function decodeInvitationRules(bytes: Uint8Array): InvitationRules | undefined {
  let settings
  try {
    settings = p2p.Operation.decode(bytes).userServer
  } catch {
    // Any decoding failure disables the optional reward explanation.
    return
  }
  if (!settings) return
  const { inviterCoin, inviteeCoin, inviterFeedbackDuration: feedbackDuration } = settings
  if (typeof inviterCoin !== 'number' || !Number.isFinite(inviterCoin) || inviterCoin < 0 ||
      typeof inviteeCoin !== 'number' || !Number.isFinite(inviteeCoin) || inviteeCoin < 0 ||
      typeof feedbackDuration !== 'number' || !Number.isSafeInteger(feedbackDuration) || feedbackDuration < 0) return
  return { inviterCoin, inviteeCoin, feedbackDuration }
}

const storageKey = 'otakuroom-pending-invitations-v1'
type Attempt = { code: string; attempt: string }
type Reservation = { retry: boolean; clear(): Promise<void> }

/** A fresh server check can permit one explicit retry of the exact saved code.
 * Replacing the attempt under the Web Lock consumes that permission in every tab.
 */
export class InvitationLedger {
  private permit?: { user: string; attempt: string }

  constructor(private readonly storage: AccountStorage) {}

  invalidate() { this.permit = undefined }

  private async read() {
    const pending = new Map<string, Attempt>()
    const raw = await this.storage.getItem(storageKey)
    if (raw === null) return pending
    const items: unknown = JSON.parse(raw)
    const invalid = Error('Invalid pending invitation record.')
    if (!Array.isArray(items) || items.length > 512) throw invalid
    for (const pair of items) {
      if (!Array.isArray(pair) || pair.length !== 2) throw invalid
      const [user, value] = pair
      if (typeof user !== 'string' || !user || user.length > 256 || pending.has(user) ||
          !validInvitationCode(value?.code) || typeof value.attempt !== 'string' ||
          !/^[a-f0-9-]{36}$/.test(value.attempt)) throw invalid
      pending.set(user, { code: value.code, attempt: value.attempt })
    }
    return pending
  }

  private write(pending: Map<string, Attempt>) {
    return this.storage.setItem(storageKey, JSON.stringify([...pending]))
  }

  private async clear(pending: Map<string, Attempt>, user: string) {
    pending.delete(user)
    try {
      await this.write(pending)
    } catch {
      // A failed cleanup can only leave a hold. The next wallet check can reconcile it.
    }
  }

  private allowed(user: string, marker: Attempt) {
    return this.permit?.user === user && this.permit.attempt === marker.attempt
  }

  async status(user: string, info?: InvitationInfo, check = false, signal?: AbortSignal) {
    const uncertain = { invitationUncertain: true }
    let pending
    try {
      pending = await this.read()
    } catch {
      // An unreadable record disables further exchange without disabling the reader.
      this.invalidate()
      return uncertain
    }
    const marker = pending.get(user)
    if (!marker || info?.bound) {
      this.invalidate()
      if (marker) await this.clear(pending, user)
      return {}
    }
    if (info?.bound !== false || signal?.aborted) this.invalidate()
    else if (check) this.permit = { user, attempt: marker.attempt }
    if (this.allowed(user, marker)) return { ...uncertain, invitationRetryAllowed: true }
    this.invalidate()
    return uncertain
  }

  async reserve(user: string, code: string): Promise<Reservation | 'unavailable' | 'unknown-outcome'> {
    if (user.length > 256) return 'unavailable'
    try {
      const pending = await this.read()
      const previous = pending.get(user)
      if (previous && (previous.code !== code || !this.allowed(user, previous))) return 'unknown-outcome'
      if (!previous && pending.size >= 512) return 'unavailable'
      this.invalidate()
      pending.set(user, { code, attempt: crypto.randomUUID() })
      await this.write(pending)
      return { retry: !!previous, clear: () => this.clear(pending, user) }
    } catch {
      // Every read, UUID or commit failure occurs before exchange is admitted.
      this.invalidate()
      return 'unavailable'
    }
  }
}
