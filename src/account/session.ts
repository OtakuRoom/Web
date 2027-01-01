import { abortScope, waitFor } from '../network/abort-scope'
import { InvitationLedger, validInvitationCode, type InvitationInfo, type InvitationResult } from './invitation'
import {
  MissingAuthorization, PurchaseBlockedBeforeSend, ReadingLedger,
  type PurchaseReceipt, type PurchaseRequest, type ReadAccess, type ReadIntent, type ReadingTarget,
} from './ledger'
import {
  accountStorageKey, readAccount, validPeer, validSignInId,
  type AccountRecord, type AccountStorage, type SavedAccount,
} from './storage'

export { accountStorageKey, validSignInId, type AccountStorage }
export { MissingAuthorization, PurchaseBlockedBeforeSend }
export type { InvitationResult, PurchaseReceipt, PurchaseRequest, ReadAccess, ReadIntent, ReadingTarget }

// Neither a coin balance nor a reading receipt establishes voucher counts,
// membership status or orders. A missing voucher count does not mean zero.
export type Wallet = { coin: number; invitation?: InvitationInfo }
export type AccountReceipt = Wallet & SavedAccount
export type InvitationReceipt = Wallet & { invitation: InvitationInfo }
export type ChatRefusal = 'payment' | 'insufficient' | 'limit' | 'busy' | 'refused'
export type ChatAdmission =
  | { kind: 'admitted'; response: Response; coin: number; cost: number; dayCount: number }
  | { kind: 'refused'; reason: ChatRefusal }
  | { kind: 'unknown' }
type WirePurchase = Pick<PurchaseRequest, 'kind' | 'sourceAddress' | 'packet'>
type Guard = () => void
type PolicyCheck = (request: PurchaseRequest) => void

// Use the sign-in token to resume the same wallet. A public ID only identifies
// the account. This client cannot link or unlink third-party accounts, edit
// profiles or manage sessions on other devices.
export interface AccountAdapter {
  peerIdentity(): Promise<string>
  createTemporary(installationId: string): Promise<AccountReceipt>
  signIn(installationId: string, signInId: string): Promise<AccountReceipt>
  reauthenticate(installationId: string, signInId: string, userId: string): Promise<AccountReceipt>
  disconnect(): Promise<void>
  userDetail(signal?: AbortSignal): Promise<Wallet>
  chatTicket?(signal: AbortSignal): Promise<string>
  exchangeInvitation?(code: string, signal?: AbortSignal, beforeSend?: Guard): Promise<InvitationReceipt>
  purchase(request: WirePurchase, signal?: AbortSignal, beforeSend?: Guard): Promise<PurchaseReceipt>
}

const serviceErrors = [
  'unavailable', 'invalid-receipt', 'unknown-outcome', 'not-signed-in',
  'not-enough-coin', 'not-enough-voucher', 'daily-limit',
] as const
export type AccountErrorCode = typeof serviceErrors[number] | number

export class PurchaseDenied extends Error {
  constructor(readonly code: AccountErrorCode) { super('Purchase denied.') }
}

type SignedIn = {
  status: 'signed-in'
  userId: string
  coin?: number
  lastCost?: number
  issue?: AccountErrorCode
  invitation?: InvitationInfo
  invitationUncertain?: boolean
  invitationRetryAllowed?: boolean
}
export type AccountState = SignedIn
  | { status: 'idle' | 'connecting' | 'signed-out' | 'creation-uncertain' | 'error'; issue?: AccountErrorCode }
  | { status: 'sign-in-failed'; previousUserId?: string; issue?: AccountErrorCode }

// Another tab's wallet refresh may need several 30s RPCs and reauthentication.
// Only background delivery confirmation can outwait an interactive lock request.
const displayLockWaitMs = 5 * 60_000

interface Options {
  storage: AccountStorage
  exclusive: <T>(run: () => Promise<T>, signal?: AbortSignal, lockWaitMs?: number) => Promise<T>
  newInstallationId: () => string
  adapter: () => AccountAdapter | undefined
  onState: (state: AccountState) => void
  // Invalidate at intent and again after a new identity or sign-out is saved.
  // Another tab can still record private views under the old login while we wait.
  onAccountChange?: () => void
  // String: verified owner; null: confirmed sign-out; undefined: unresolved or pending.
  onPersonalOwner?: (owner: string | null | undefined) => void
  onWalletChange?: () => void
  onDisplayChange?: () => void
}

type Login = SavedAccount & { installationId: string; adapter: AccountAdapter }
type Previous = { installationId: string; userId: string }

function matches(active: Login, record?: AccountRecord) {
  return record?.phase === 'saved' && record.installationId === active.installationId &&
    record.account.userId === active.userId && record.account.signInId === active.signInId
}

function codeOf(error: unknown): AccountErrorCode | undefined {
  if (!(error instanceof Error) || !('code' in error)) return
  const code = error.code
  if (typeof code === 'number' && Number.isSafeInteger(code)) return code
  return serviceErrors.find(candidate => candidate === code) ?? 'unknown-outcome'
}

function readIssue(error: unknown): AccountErrorCode {
  const code = codeOf(error)
  return code === undefined || code === 'unknown-outcome' ? 'unavailable' : code
}

function validAmount(value: number) {
  return Number.isFinite(value) && value >= 0
}

function validAccount(receipt: AccountReceipt, expected?: string) {
  return !!receipt && typeof receipt.userId === 'string' && !!receipt.userId &&
    validSignInId(receipt.signInId) && (!expected || expected === receipt.signInId) && validAmount(receipt.coin)
}

/** All account mutations use the same origin lock, including receipt handling.
 * A reader can be cancelled without cancelling ownership of a dispatched debit.
 */
export class AccountSession {
  private state: AccountState = { status: 'idle' }
  private login?: Login
  private previous?: Previous
  private generation = 0
  private personalIntent = 0
  private readonly ledger: ReadingLedger
  private readonly invitations: InvitationLedger

  constructor(private readonly options: Options) {
    this.ledger = new ReadingLedger(options.storage)
    this.invitations = new InvitationLedger(options.storage)
  }

  get canSignIn() { return !!this.options.adapter() }

  private publish(state: AccountState) {
    // A receipt may arrive after a queued identity change failed. Settle it
    // in the ledger, but only a coordinated login can reopen a suspended UI.
    if (state.status === 'signed-in' && this.state.status !== 'signed-in' && this.state.status !== 'connecting') return
    this.state = state
    if (state.status !== 'signed-in') this.options.onPersonalOwner?.(undefined)
    this.options.onState(state)
  }

  private save(record: AccountRecord) {
    return this.options.storage.setItem(accountStorageKey, JSON.stringify(record))
  }

  private invalidate() {
    this.generation++
    this.ledger.revoke()
    this.invitations.invalidate()
  }

  private async disconnect(adapter = this.login?.adapter) {
    this.invalidate()
    this.login = undefined
    try {
      await adapter?.disconnect()
    } catch {
      // Local revocation is final even when the remote session cannot be closed.
      // Signing out here cannot confirm token revocation or the state of
      // sessions on other devices.
    }
  }

  // Only an identity command may settle personal storage; a late wallet state cannot reopen it.
  private confirmedPersonalOwner() {
    if (this.state.status === 'signed-in' && this.login?.userId === this.state.userId) return this.state.userId
  }

  private async change(run: () => Promise<string | null | undefined>, failure: 'error' | 'sign-in-failed' = 'error') {
    const intent = ++this.personalIntent
    this.options.onPersonalOwner?.(undefined)
    let owner: string | null | undefined
    try {
      await this.options.exclusive(async () => {
        try { owner = await run() }
        catch {
          // An unreadable record or failed commit invalidates this session.
          this.publish({ status: failure })
          await this.disconnect()
        }
      })
    } catch {
      owner = undefined
      // No lock means no sign-out or disconnect RPC, even during recovery.
      // Keep the channel for cleanup under the next lock and let any already
      // dispatched transaction finish without restoring its grant.
      this.invalidate()
      const saved = this.login ?? this.previous
      if (failure === 'sign-in-failed' && saved) {
        this.previous = { installationId: saved.installationId, userId: saved.userId }
        this.publish({ status: failure, previousUserId: saved.userId })
      } else this.publish({ status: failure })
    }
    if (intent === this.personalIntent) this.options.onPersonalOwner?.(owner)
  }

  // Tabs in one browser profile share this site's saved login. Recheck it
  // under the lock to avoid restoring the old wallet after an account switch.
  start() {
    return this.change(async () => {
      if (this.state.status === 'sign-in-failed') return
      const record = await readAccount(this.options.storage)
      if (this.state.status === 'signed-in' && this.login && matches(this.login, record)) {
        await this.refresh()
        return this.confirmedPersonalOwner()
      }
      if (record?.phase === 'signed-out') {
        await this.stop(record)
        return null
      }
      if (record?.phase === 'saved') {
        await this.connect(record, record.account.signInId)
        return this.confirmedPersonalOwner()
      }
      if (record) {
        await this.connect(record)
        return this.confirmedPersonalOwner()
      }
      if (!this.canSignIn || this.login) throw Error('Account unavailable.')
      const fresh = { phase: 'new' as const, installationId: this.options.newInstallationId() }
      await this.save(fresh)
      await this.connect(fresh)
      return this.confirmedPersonalOwner()
    })
  }

  signIn(id: string): Promise<boolean> {
    if (!validSignInId(id)) return Promise.resolve(false)
    this.invalidate()
    this.options.onAccountChange?.()
    return this.change(async () => {
      let record = await readAccount(this.options.storage)
      if (!record || record.phase === 'new') {
        // A failed attempt to restore an account must not enable guest creation.
        record = { phase: 'signed-out', installationId: record?.installationId ?? this.options.newInstallationId() }
        await this.save(record)
      }
      await this.connect(record, id, true)
      return this.confirmedPersonalOwner()
    }, 'sign-in-failed').then(() => this.state.status === 'signed-in')
  }

  resumeSaved() {
    return this.change(async () => {
      if (this.state.status !== 'sign-in-failed' || !this.previous) return
      const record = await readAccount(this.options.storage)
      if (record?.phase !== 'saved' || this.previous.installationId !== record.installationId ||
          this.previous.userId !== record.account.userId) {
        await this.stop(record)
        return record?.phase === 'signed-out' ? null : undefined
      }
      await this.connect(record, record.account.signInId, true)
      return this.confirmedPersonalOwner()
    }, 'sign-in-failed')
  }

  signOut() {
    // Invalidate readers synchronously, before queueing behind an ongoing debit.
    this.invalidate()
    this.options.onAccountChange?.()
    return this.change(async () => {
      const record = await readAccount(this.options.storage)
      if (record?.phase !== 'creating') {
        await this.save({ phase: 'signed-out', installationId: record?.installationId ?? this.options.newInstallationId() })
        this.options.onAccountChange?.()
      }
      await this.stop(record)
      return record?.phase === 'creating' ? undefined : null
    })
  }

  storageChanged() {
    return this.change(async () => {
      const record = await readAccount(this.options.storage)
      if (this.login && matches(this.login, record)) return this.confirmedPersonalOwner()
      await this.stop(record)
      return record?.phase === 'signed-out' ? null : undefined
    })
  }

  private async stop(record?: AccountRecord) {
    this.previous = undefined
    this.publish({ status: record?.phase === 'creating' ? 'creation-uncertain' : 'signed-out' })
    await this.disconnect()
  }

  private async connect(record: AccountRecord, id?: string, manual = false) {
    const previous = this.login ?? this.previous
    const { installationId } = record
    this.previous = undefined
    this.publish({ status: 'connecting' })
    await this.disconnect()
    const adapter = this.options.adapter()
    const recovery = !id && record.phase === 'creating'
    if (!adapter) {
      this.publish({ status: recovery ? 'creation-uncertain' : 'error' })
      return
    }

    // Empty SignIn is idempotent only for the authenticated peer. An installation
    // UUID alone cannot establish which wallet was created.
    let creating = false
    try {
      if (!id) {
        const peer = await adapter.peerIdentity()
        if (!validPeer(peer) || (recovery && peer !== record.creationPeerId)) throw Error('Wrong account peer.')
        if (!recovery) await this.save({ installationId, phase: 'creating', creationPeerId: peer })
        creating = true
      }
      const receipt = id ? await adapter.signIn(installationId, id) : await adapter.createTemporary(installationId)
      if (!validAccount(receipt, id) || (record.phase === 'saved' && record.account.signInId === id &&
          record.account.userId !== receipt.userId)) throw Error('Invalid account receipt.')
      const { userId, signInId } = receipt
      const login = { adapter, installationId, userId, signInId }
      if (!matches(login, record)) {
        await this.save({ installationId, phase: 'saved', account: { userId, signInId } })
        if (manual) this.options.onAccountChange?.()
      }
      this.login = login
      await this.publishWallet(userId, receipt)
    } catch (error) {
      // A lost response, invalid identity or failed save must leave the creation
      // hold intact. Only the first attempt can be rolled back before SignIn.
      await this.disconnect(adapter)
      const unsent = error instanceof Error && 'beforeSignIn' in error && error.beforeSignIn === true
      if (creating && !recovery && unsent) await this.save({ installationId, phase: 'new' })
      const code = codeOf(error)
      const issue = code === undefined ? {} : { issue: code }
      if (manual) {
        if (record.phase === 'saved' && previous?.installationId === installationId &&
            previous.userId === record.account.userId) {
          this.previous = { installationId, userId: previous.userId }
        }
        const resume = this.previous ? { previousUserId: this.previous.userId } : {}
        this.publish({ status: 'sign-in-failed', ...resume, ...issue })
      } else {
        this.publish({ status: recovery || (creating && !unsent) ? 'creation-uncertain' : 'error', ...issue })
      }
    }
  }

  private async persisted<T>(operation: () => Promise<T>): Promise<T> {
    try {
      return await operation()
    } catch {
      // Invalid data and failed I/O alike make the current purchase scope unverifiable.
      this.publish({ status: 'error' })
      await this.disconnect()
      throw Error('Account storage unavailable.')
    }
  }

  private async current() {
    const active = this.login
    if (!active || this.state.status !== 'signed-in') throw Error('Account is not signed in.')
    const record = await this.persisted(() => readAccount(this.options.storage))
    if (!matches(active, record)) {
      await this.stop(record)
      throw Error('Account is not signed in.')
    }
    return active
  }

  private async identity(user: string, generation: number, signal?: AbortSignal) {
    signal?.throwIfAborted()
    const login = await this.current()
    signal?.throwIfAborted()
    if (generation !== this.generation || user !== login.userId) throw Error('Account changed before access.')
    return login
  }

  revealSignInId(user: string, signal?: AbortSignal) {
    const generation = this.generation
    return this.options.exclusive(async () => (await this.identity(user, generation, signal)).signInId, signal)
  }

  copySignInId(user: string, expected: string, copy: (id: string) => Promise<void>, signal?: AbortSignal) {
    const generation = this.generation
    return this.options.exclusive(async () => {
      const { signInId } = await this.identity(user, generation, signal)
      if (expected !== signInId) throw Error('Account changed before copying.')
      await copy(signInId)
    }, signal)
  }

  /** Bound local reads after lock acquisition. Never time out a committed write this way. */
  private readLocked<T>(user: string, signal: AbortSignal | undefined, read: () => Promise<T>) {
    const generation = this.generation
    return this.options.exclusive(async () => {
      const scope = abortScope(3_000, signal)
      const check = () => {
        scope.signal.throwIfAborted()
        if (!this.login || this.state.status !== 'signed-in' || this.login.userId !== user ||
            this.generation !== generation) throw Error('Account changed.')
        return this.login
      }
      try {
        const login = check()
        const record = await waitFor(readAccount(this.options.storage), scope.signal)
        if (check() !== login || !matches(login, record)) throw Error('Account changed.')
        const value = await waitFor(read(), scope.signal)
        check()
        return value
      } finally { scope.dispose() }
    }, signal)
  }

  async copyInvitationCode(user: string, expected: string, copy: (code: string) => Promise<void>, signal?: AbortSignal) {
    const generation = this.generation
    const check = () => {
      if (generation !== this.generation || this.state.status !== 'signed-in' ||
          this.state.invitation?.code !== expected || !validInvitationCode(expected)) {
        throw Error('Account changed before copying.')
      }
    }
    // Only the public invitation may wait for the system prompt outside the lock.
    const { completion } = await this.readLocked(user, signal, async () => {
      check()
      return { completion: copy(expected).then(() => true, () => false) }
    })
    const prompt = abortScope(10_000, signal)
    try {
      const copied = await waitFor(completion, prompt.signal).catch(() => false)
      // Revalidate the owner even if this tab missed a cross-tab invalidation.
      return this.readLocked(user, signal, async () => {
        check()
        return copied
      })
    } finally { prompt.dispose() }
  }

  private async wallet(login: Login, signal?: AbortSignal): Promise<Wallet> {
    const { adapter, installationId, signInId, userId } = login
    signal?.throwIfAborted()
    let result
    try {
      result = await adapter.userDetail(signal)
    } catch (error) {
      signal?.throwIfAborted()
      const code = codeOf(error)
      if (code !== 13000 && code !== 10004 && code !== 10000 && code !== 'unavailable' &&
          code !== 'not-signed-in') throw error
      // Recovery is bounded to one reauthentication and one read. Never replay a write.
      const loginReceipt = await adapter.reauthenticate(installationId, signInId, userId)
      if (!validAccount(loginReceipt, signInId) || loginReceipt.userId !== userId) throw Error('Invalid login.')
      signal?.throwIfAborted()
      result = await adapter.userDetail(signal)
    }
    signal?.throwIfAborted()
    if (!validAmount(result.coin)) throw Error('Invalid wallet receipt.')
    return result
  }

  private async publishWallet(userId: string, wallet: Wallet, changes: Partial<Pick<SignedIn, 'issue' | 'lastCost'>> = {},
                              check = false, signal?: AbortSignal) {
    const { coin, invitation } = wallet
    const flags = await this.invitations.status(userId, invitation, check, signal)
    const lastCost = this.state.status === 'signed-in' ? this.state.lastCost : undefined
    // A login receipt also contains the recovery ID. Project only public fields.
    this.publish({
      status: 'signed-in', userId, coin,
      ...(lastCost === undefined ? {} : { lastCost }),
      ...(invitation ? { invitation } : {}), ...flags, ...changes,
    })
  }

  private async unavailable(userId: string, issue: AccountErrorCode) {
    this.invitations.invalidate()
    this.publish({ status: 'signed-in', userId, issue, ...await this.invitations.status(userId) })
  }

  private async refresh(signal?: AbortSignal, checkUser?: string) {
    const active = await this.current()
    if (checkUser !== undefined && checkUser !== active.userId) return
    try {
      const wallet = await this.wallet(active, signal)
      await this.publishWallet(active.userId, wallet, {}, checkUser !== undefined, signal)
    } catch (error) {
      // A failed read never means an unknown purchase.
      await this.unavailable(active.userId, readIssue(error))
    }
  }

  refreshBalance(signal?: AbortSignal) {
    return this.options.exclusive(() => this.refresh(signal), signal)
  }

  syncWallet() { return this.refreshBalance() }

  invalidateWallet() {
    if (this.state.status !== 'signed-in') return
    this.invitations.invalidate()
    const { invitationRetryAllowed, coin, lastCost, ...state } = this.state
    this.publish(state)
  }

  /** Keep ticket issuance and the one possible debit under the account lock.
   * The response body belongs to the caller and streams after the lock is released.
   */
  admitChat(user: string, signal: AbortSignal, send: (ticket: string) => Promise<ChatAdmission>) {
    const generation = this.generation
    return this.options.exclusive(async () => {
      const login = await this.identity(user, generation, signal)
      if (!login.adapter.chatTicket) throw Error('Chat unavailable.')
      // Only a read may recover an expired channel. A ticket never authorizes replay.
      await this.wallet(login, signal)
      if (generation !== this.generation || login !== this.login) throw Error('Account changed.')
      const ticket = await login.adapter.chatTicket(signal)
      signal.throwIfAborted()
      if (generation !== this.generation || login !== this.login) throw Error('Account changed.')
      let result: ChatAdmission | undefined
      try {
        result = await send(ticket)
        return result
      } finally {
        // Losing the HTTP response can hide an immediate charge. Keep stale
        // balances out of every tab even when the dialog has already closed.
        if (result?.kind !== 'refused') {
          if (generation === this.generation && login === this.login && this.state.status === 'signed-in') {
            if (result?.kind === 'admitted') {
              this.publish({ ...this.state, coin: result.coin, lastCost: result.cost })
            } else this.invalidateWallet()
          }
          this.options.onWalletChange?.()
        }
      }
    }, signal)
  }

  checkInvitation(user: string, signal?: AbortSignal) {
    return this.options.exclusive(() => this.refresh(signal, user), signal)
  }

  async redeemInvitation(user: string, code: string, signal?: AbortSignal,
                         termsCurrent?: () => boolean): Promise<InvitationResult> {
    if (!validInvitationCode(code)) return 'invalid'
    const generation = this.generation
    return this.options.exclusive(async () => {
      signal?.throwIfAborted()
      const active = await this.current()
      if (user !== active.userId || !active.adapter.exchangeInvitation || generation !== this.generation) return 'unavailable'
      let wallet
      try {
        wallet = await this.wallet(active, signal)
      } catch {
        // Without a verified binding and balance there is no exchange to attempt.
        await this.unavailable(user, 'unavailable')
        return 'unavailable'
      }
      await this.publishWallet(user, wallet)
      if (!wallet.invitation || generation !== this.generation || signal?.aborted) return 'unavailable'
      if (wallet.invitation.bound) return 'already-bound'
      if (wallet.invitation.code === code) return 'invalid'
      if (termsCurrent?.() === false) return 'terms-changed'

      const hold = await this.invitations.reserve(user, code)
      if (typeof hold === 'string') {
        // A failed commit consumes the in-memory permit without sending anything.
        if (hold === 'unavailable') await this.publishWallet(user, wallet)
        return hold
      }
      const beforeSend = () => {
        if (signal?.aborted || generation !== this.generation || termsCurrent?.() === false) {
          throw new PurchaseBlockedBeforeSend()
        }
      }
      try {
        beforeSend()
        const receipt = await active.adapter.exchangeInvitation(code, signal, beforeSend)
        if (!receipt.invitation?.bound || receipt.invitation.code !== wallet.invitation.code ||
            !validAmount(receipt.coin)) throw Error('Invalid invitation receipt.')
        await hold.clear()
        await this.publishWallet(user, receipt)
        return 'redeemed'
      } catch (error) {
        // Only an unsent request or a definite refusal backed by a wallet read
        // can clear this attempt. Neither settles an earlier lost response.
        if (error instanceof PurchaseBlockedBeforeSend) {
          if (!hold.retry) await hold.clear()
          await this.publishWallet(user, wallet)
          if (hold.retry) return 'unknown-outcome'
          return termsCurrent?.() === false ? 'terms-changed' : 'unavailable'
        }
        const reason = codeOf(error)
        if (reason === 15000 || reason === 10002 || reason === 13000 || reason === 10004) {
          // A second device may have bound the account. Any failed read leaves the hold.
          const latest = await this.wallet(active, signal).catch(() => undefined)
          if (latest?.invitation && latest.invitation.code === wallet.invitation.code) {
            if (latest.invitation.bound || !hold.retry) await hold.clear()
            await this.publishWallet(user, latest)
            if (latest.invitation.bound) return 'already-bound'
            if (!hold.retry) return reason === 15000 ? 'invalid' : 'unavailable'
            return 'unknown-outcome'
          }
        }
        this.invitations.invalidate()
        this.publish({ status: 'signed-in', userId: user, invitation: wallet.invitation, invitationUncertain: true })
        return 'unknown-outcome'
      } finally {
        this.options.onWalletChange?.()
      }
    }, signal)
  }

  /** Revoke one source or the entire catalog synchronously. Keep outstanding
   * reservations and undisplayed receipts across policy and account changes.
   */
  revokeReadingGrants(sourceAddress?: string) {
    this.ledger.revoke(sourceAddress)
  }

  /** A read-only summary must neither reconnect nor change the active account. */
  readingReview(user: string, sources: readonly string[], signal: AbortSignal) {
    const available = new Set(sources)
    const version = this.ledger.version
    const check = () => {
      if (version !== this.ledger.version) throw Error('Reading scope changed.')
    }
    return this.readLocked(user, signal, async () => {
      check()
      const counts = await this.ledger.review(user, available)
      check()
      return counts
    })
  }

  readingAccess(item: ReadingTarget): Promise<ReadAccess> {
    const target = { ...item }
    return this.options.exclusive(async () => {
      const { userId } = await this.current()
      const entries = await this.persisted(() => this.ledger.entries(userId))
      return this.ledger.access(entries, target)
    })
  }

  /** Neither proof of a scene grant nor a balance can establish that an attachment was purchased. */
  readingGrants(item: ReadingTarget) {
    if (this.state.status !== 'signed-in' || !this.login) return
    const { userId } = this.login
    return {
      scene: this.ledger.status(userId, item, 'scene'),
      attachment: this.ledger.status(userId, item, 'attachment'),
    }
  }

  /** Capture only the grants that produced this frame. A manual retry must
   * reuse this operation, even if another receipt has since arrived.
   */
  displayConfirmation(item: ReadingTarget, kind?: PurchaseRequest['kind']): () => Promise<void> {
    if (!this.login) return async () => {}
    const { userId } = this.login
    const generation = this.generation
    const visible = this.ledger.visible(userId, item, kind)
    if (!visible.length) return async () => {}
    return () => this.options.exclusive(async () => {
      if (generation !== this.generation) return
      await this.identity(userId, generation)
      try {
        await this.ledger.displayed(userId, visible)
      } catch {
        // A static page may never emit another frame. Retry the local cleanup
        // once under the same lock, rechecking identity and the original grants.
        await this.identity(userId, generation)
        await this.ledger.displayed(userId, visible)
      }
      this.options.onDisplayChange?.()
    }, undefined, displayLockWaitMs)
  }

  async confirmDisplayed(item: ReadingTarget, kind?: PurchaseRequest['kind']) {
    return this.displayConfirmation(item, kind)()
  }

  authorizer(check: PolicyCheck = () => {}, intent: ReadIntent = 'open') {
    if (!this.login || this.state.status !== 'signed-in') throw Error('Account is not signed in.')
    const generation = this.generation
    const version = this.ledger.version
    return (request: PurchaseRequest, signal?: AbortSignal) =>
      this.purchase(request, signal, generation, check, intent, version)
  }

  purchase(request: PurchaseRequest, signal?: AbortSignal, generation = this.generation,
           check?: PolicyCheck, intent: ReadIntent = 'open', version = this.ledger.version): Promise<string> {
    // Snapshot the confirmed action before waiting on any other tab or storage.
    const item = Object.freeze({ ...request })
    const { sourceAddress, packet, kind } = item
    const beforeSend = () => {
      if (generation !== this.generation || signal?.aborted || !this.ledger.current(version, sourceAddress)) {
        throw new PurchaseBlockedBeforeSend()
      }
      try {
        check?.(item)
      } catch {
        // Every policy failure here precedes dispatch, so this reservation can be released.
        throw new PurchaseBlockedBeforeSend()
      }
    }

    return this.options.exclusive(async () => {
      if (generation !== this.generation) throw Error('Account changed before authorization.')
      const active = await this.current()
      const { userId, adapter } = active
      if (!packet || (kind !== 'scene' && kind !== 'attachment')) throw Error('Invalid purchase request.')
      beforeSend()
      const cached = this.ledger.cached(userId, item)
      if (cached) return cached
      const entries = await this.persisted(() => this.ledger.entries(userId))
      const access = this.ledger.access(entries, item)
      if (access === 'pending') {
        if (this.state.status === 'signed-in') this.publish({ ...this.state, issue: 'unknown-outcome' })
        throw Error('Previous purchase outcome is unknown.')
      }
      if (access === 'interrupted' || (intent !== 'open' && intent !== kind)) throw new MissingAuthorization(kind)

      beforeSend()
      this.ledger.requireSpace(entries)
      let wallet
      try {
        wallet = await this.wallet(active, signal)
      } catch (error) {
        // No debit was attempted during balance or identity verification.
        await this.unavailable(userId, readIssue(error))
        throw Error('Account session unavailable.')
      }
      beforeSend()
      await this.persisted(() => this.ledger.reserve(entries, item))
      let receipt: PurchaseReceipt
      try {
        beforeSend()
        const body = { sourceAddress, packet, kind }
        receipt = check ? await adapter.purchase(body, signal, beforeSend) : await adapter.purchase(body, signal)
        if (typeof receipt?.key !== 'string' || ![16, 24, 32].includes(new TextEncoder().encode(receipt.key).length) ||
            !validAmount(receipt.costCoin) || !validAmount(receipt.coin)) throw Error('Invalid purchase receipt.')
      } catch (error) {
        // A timeout or a malformed reply can follow a successful debit. Only
        // pre-dispatch cancellation and these server refusals prove otherwise.
        if (error instanceof PurchaseBlockedBeforeSend) {
          await this.ledger.release(entries)
          throw error
        }
        const code = codeOf(error)
        if (code === 13000 || code === 10004 || code === 'not-enough-coin' ||
            code === 'not-enough-voucher' || code === 'daily-limit') {
          await this.ledger.release(entries)
          await this.publishWallet(userId, wallet, { issue: code })
          throw new PurchaseDenied(code)
        }
        await this.unavailable(userId, code ?? 'unknown-outcome')
        this.options.onWalletChange?.()
        throw Error('Purchase outcome is unknown.')
      }

      await this.ledger.received(entries, item, receipt.key, version)
      await this.publishWallet(userId, { ...wallet, coin: receipt.coin }, { lastCost: receipt.costCoin })
      this.options.onWalletChange?.()
      // Late success still settles the account. It cannot restore a stale reader.
      signal?.throwIfAborted()
      if (generation !== this.generation || !this.ledger.current(version, sourceAddress)) throw new MissingAuthorization(kind)
      check?.(item)
      return receipt.key
    }, signal)
  }
}
