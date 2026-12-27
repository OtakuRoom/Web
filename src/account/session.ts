import { validInvitationCode, type InvitationInfo } from './invitation'

/** Account transport is injected; no server protocol or wallet amount is inferred here. */
export type Wallet = {coin:number; invitation?:InvitationInfo}
export type AccountReceipt = Wallet & {userId:string; signInId:string}
export type InvitationReceipt = Wallet & {invitation:InvitationInfo}
export type InvitationResult = 'redeemed'|'already-bound'|'invalid'|'unavailable'|'unknown-outcome'
export type PurchaseRequest = {kind: 'scene' | 'attachment'; sourceAddress: string; packet: string; sceneIdentity: string; sceneIpfsHash: string}
export type ReadingTarget = Omit<PurchaseRequest, 'packet' | 'kind'>
export type ReadIntent = 'open' | 'scene' | 'reload' | 'attachment'
export type ReadAccess = 'new' | 'authorized' | 'pending' | 'interrupted'
export class MissingAuthorization extends Error {
  constructor(readonly kind: PurchaseRequest['kind']) { super('Reading authorization is unavailable.') }
}
function purchaseTarget(userId: string, item: ReadingTarget, kind: PurchaseRequest['kind']) {
  return JSON.stringify([userId, item.sourceAddress, item.sceneIdentity, item.sceneIpfsHash, kind])
}
export type PurchaseReceipt = {key: string; coin: number; costCoin: number}
/** Only the guard or transport may prove that no purchase bytes were sent. */
export class PurchaseBlockedBeforeSend extends Error {
  constructor(reason = 'The current publication policy refused this purchase.') { super(reason) }
}
export type AccountErrorCode = 'unavailable' | 'invalid-receipt' | 'unknown-outcome' | 'not-signed-in' | 'not-enough-coin' | 'not-enough-voucher' | 'daily-limit' | number
export class PurchaseDenied extends Error {
  constructor(readonly code: AccountErrorCode) { super('Purchase denied.') }
}
const knownCodes = new Set<unknown>(['unavailable','invalid-receipt','unknown-outcome','not-signed-in','not-enough-coin','not-enough-voucher','daily-limit'])
function errorCode(error: unknown): AccountErrorCode {
  const code = error instanceof Error ? (error as Error & {code?: unknown}).code : undefined
  return knownCodes.has(code) || (typeof code === 'number' && Number.isSafeInteger(code)) ? code as AccountErrorCode : 'unknown-outcome'
}
// A failed balance read is never an unconfirmed debit.
function walletReadError(error: unknown): AccountErrorCode {
  const code = errorCode(error)
  return code === 'unknown-outcome' ? 'unavailable' : code
}
export interface AccountAdapter {
  peerIdentity(): Promise<string>
  createTemporary(installationId: string): Promise<AccountReceipt>
  signIn(installationId: string, signInId: string): Promise<AccountReceipt>
  reauthenticate(installationId: string, signInId: string, userId: string): Promise<AccountReceipt>
  disconnect(): Promise<void>
  userDetail(signal?: AbortSignal): Promise<Wallet>
  exchangeInvitation?(code:string,signal?:AbortSignal):Promise<InvitationReceipt>
  purchase(request: Pick<PurchaseRequest, 'kind'|'sourceAddress'|'packet'>, signal?: AbortSignal, beforeSend?: () => void): Promise<PurchaseReceipt>
}
export type AccountState = { status: 'idle' | 'connecting' | 'signed-out' | 'error' | 'creation-uncertain'; issue?: AccountErrorCode }
  | { status: 'sign-in-failed'; previousUserId?: string; issue?: AccountErrorCode }
  | { status: 'signed-in'; userId: string; coin?: number; lastCost?:number; issue?: AccountErrorCode; invitation?:InvitationInfo; invitationUncertain?:boolean; invitationRetryAllowed?:boolean }

type SavedAccount = { userId: string; signInId: string }
type PendingInvitation = {code:string; attempt:string}
type Record = { installationId: string; phase: 'new' | 'creating' | 'saved' | 'signed-out'; creationPeerId?: string; account?: SavedAccount }
export const accountStorageKey = 'otakuroom-account-v1'
const pendingPurchasesKey = 'otakuroom-pending-purchases-v1'
const undisplayedKey = (userId: string) => 'otakuroom-undisplayed-grants-v1:' + userId
const pendingInvitationsKey = 'otakuroom-pending-invitations-v1'
export const validSignInId = (value: unknown): value is string => typeof value === 'string' && /^[A-Za-z0-9]{32}$/.test(value)

export interface AccountStorage {
  getItem(key:string): Promise<string|null>
  setItem(key:string,value:string): Promise<void>
}
interface Options {
  storage: AccountStorage
  exclusive: <T>(action: () => Promise<T>) => Promise<T>
  newInstallationId: () => string
  adapter: () => AccountAdapter | undefined
  onState: (state: AccountState) => void
  onWalletChange?: () => void
  onAccountChangeRequested?: () => void
}

/** Recover uncertain creation only through the exact persisted authenticated peer. */
export class AccountSession {
  private state: AccountState = { status: 'idle' }
  private activeAdapter?: AccountAdapter
  private activeIdentity?: SavedAccount
  private previousInstallation?: string
  private generation=0
  private readonly purchased = new Map<string, { key: string; displayed: boolean }>()
  private invitationPermit?:{userId:string;attempt:string}

  constructor(private readonly options: Options) {}

  private publish(state: AccountState) {
    this.state = state
    this.options.onState(state)
  }

  private async read(): Promise<Record|undefined> {
    const raw = await this.options.storage.getItem(accountStorageKey)
    if (raw === null) return undefined
    const value = JSON.parse(raw) as Partial<Record>
    if (!value || typeof value.installationId !== 'string' || !value.installationId ||
        !['new', 'creating', 'saved', 'signed-out'].includes(value.phase ?? '') ||
        (value.account !== undefined && (!value.account || typeof value.account.userId !== 'string' ||
         !value.account.userId || !validSignInId(value.account.signInId))) ||
        (value.creationPeerId !== undefined && (typeof value.creationPeerId !== 'string' || !value.creationPeerId || value.creationPeerId.length>256)) ||
        (value.phase === 'saved' && !value.account) ||
        (value.account && (value.phase === 'new' || value.phase === 'creating'))) {
      throw new Error('Invalid local account record.')
    }
    return value as Record
  }

  private write(value: Record) {
    return this.options.storage.setItem(accountStorageKey, JSON.stringify(value))
  }

  private async action(run: () => Promise<void>, failure: 'error' | 'sign-in-failed' = 'error') {
    // A single shared lock protects creation and account replacement across tabs.
    try { await this.options.exclusive(run) }
    catch {
      this.publish({ status: failure })
      await this.disconnect()
    }
  }

  private async disconnect() {
    const adapter = this.activeAdapter
    this.activeAdapter = undefined
    this.activeIdentity = undefined
    this.generation++
    this.purchased.clear()
    this.invitationPermit=undefined
    if (adapter) { try { await adapter.disconnect() } catch { /* local access remains invalidated */ } }
  }

  private async connect(record: Record, signInId?: string, manual = false) {
    const previous = this.state
    this.publish({ status: 'connecting' })
    await this.disconnect()
    const adapter = this.options.adapter()
    const creating = signInId === undefined
    const recovering = creating && record.phase==='creating'
    if (!adapter || (recovering && !record.creationPeerId)) {
      this.publish({status:recovering?'creation-uncertain':'error'}); return
    }
    if (creating) {
      let actualPeerId:string
      try {
        actualPeerId=await adapter.peerIdentity()
        if (typeof actualPeerId!=='string' || !actualPeerId || actualPeerId.length>256) throw new Error('Invalid peer identity.')
      } catch (error) {
        this.publish({status:recovering?'creation-uncertain':'error',...(error instanceof Error && 'code' in error?{issue:errorCode(error)}:{})})
        return
      }
      // The server's empty sign-in is idempotent for the *authenticated* peer,
      // not a caller-provided installation UUID. Never retry for a different key.
      if (recovering && record.creationPeerId!==actualPeerId) {
        this.publish({status:'creation-uncertain'}); return
      }
      if (!recovering) await this.write({installationId:record.installationId,phase:'creating',creationPeerId:actualPeerId})
    }
    this.activeAdapter = adapter
    try {
      const receipt = creating
        ? await adapter.createTemporary(record.installationId)
        : await adapter.signIn(record.installationId, signInId)
      if (!receipt || typeof receipt.userId !== 'string' || !receipt.userId ||
          !validSignInId(receipt.signInId) || !Number.isFinite(receipt.coin) || receipt.coin < 0 ||
          (signInId !== undefined && receipt.signInId !== signInId) ||
          (record.account && record.account.signInId === signInId && record.account.userId !== receipt.userId)) {
        throw new Error('Invalid account receipt.')
      }
      const account = { userId: receipt.userId, signInId: receipt.signInId }
      await this.write({ installationId: record.installationId, phase: 'saved', account })
      this.activeIdentity = account
      this.publish({ status: 'signed-in', userId: receipt.userId, ...await this.invitationWallet(receipt.userId,receipt) })
    } catch (error) {
      const code = errorCode(error)
      await this.disconnect()
      // Only an explicit transport guarantee that sign_in was never sent
      // may clear the creation marker. A rejected local write still fails closed.
      const beforeSignIn = error instanceof Error && (error as Error & {beforeSignIn?:boolean}).beforeSignIn===true
      // A failed recovery attempt cannot erase an earlier uncertain creation.
      if (creating && beforeSignIn && !recovering) await this.write({installationId:record.installationId,phase:'new'})
      const issue = error instanceof Error && 'code' in error ? {issue:code} : {}
      if (manual) {
        // Keep only the identity of the previous wallet. Never save the attempted login.
        const userId = previous.status === 'signed-in' ? previous.userId
          : previous.status === 'sign-in-failed' && this.previousInstallation === record.installationId ? previous.previousUserId : undefined
        const canResume = userId && record.phase === 'saved' && record.account?.userId === userId
        this.previousInstallation = canResume ? record.installationId : undefined
        this.publish({ status: 'sign-in-failed', ...(canResume ? {previousUserId:userId} : {}), ...issue })
      } else this.publish({ status: creating && (recovering || !beforeSignIn) ? 'creation-uncertain' : 'error', ...issue })
    }
  }

  start() {
    return this.action(async () => {
      if (this.state.status === 'sign-in-failed') return
      const current = await this.read()
      if (current?.phase === 'creating') return this.connect(current)
      if (current?.phase === 'signed-out') { this.publish({ status: 'signed-out' }); return }
      if (current?.phase === 'saved') {
        if (this.state.status === 'signed-in' && this.activeIdentity?.signInId === current.account!.signInId &&
            this.activeIdentity.userId === current.account!.userId) return this.refreshCurrentBalance()
        return this.connect(current, current.account!.signInId)
      }
      if (!this.options.adapter()) { this.publish({ status: 'error' }); return }
      const record = current ?? { installationId: this.options.newInstallationId(), phase: 'new' as const }
      await this.write(record)
      return this.connect(record)
    })
  }

  get canSignIn() { return Boolean(this.options.adapter()) }

  signIn(signInId: string) {
    if (!validSignInId(signInId)) return Promise.resolve(false)
    // Cancel the old reader now, even if a sent purchase holds the account lock.
    // Its receipt still has to be recorded against that account.
    this.options.onAccountChangeRequested?.()
    return this.action(async () => {
      const current = await this.read()
      const record = !current || current.phase === 'new'
        ? { installationId: current?.installationId ?? this.options.newInstallationId(), phase: 'signed-out' as const }
        : current
      if (record !== current) await this.write(record)
      await this.connect(record, signInId, true)
    }, 'sign-in-failed').then(() => this.state.status === 'signed-in')
  }

  resumeSaved() {
    return this.action(async () => {
      if (this.state.status !== 'sign-in-failed' || !this.state.previousUserId) return
      const record = await this.read()
      if (record?.phase !== 'saved' || record.installationId !== this.previousInstallation ||
          record.account?.userId !== this.state.previousUserId) {
        this.publish({ status: 'signed-out' })
        return
      }
      await this.connect(record, record.account.signInId, true)
    }, 'sign-in-failed')
  }

  signOut() {
    this.options.onAccountChangeRequested?.()
    return this.action(async () => {
      const record = await this.read()
      // A sign-out must not reset first-run creation and silently create a new wallet.
      if (record?.phase !== 'creating') {
        await this.write({ installationId: record?.installationId ?? this.options.newInstallationId(), phase: 'signed-out' })
      }
      this.publish({ status: record?.phase === 'creating' ? 'creation-uncertain' : 'signed-out' })
      await this.disconnect()
    })
  }

  private async persistent<T>(work:()=>Promise<T>):Promise<T> {
    try { return await work() } catch {
      this.publish({status:'error'})
      await this.disconnect()
      throw new Error('Account storage unavailable.')
    }
  }

  private async session() {
    if (!this.activeAdapter || !this.activeIdentity || this.state.status!=='signed-in') throw new Error('Account is not signed in.')
    const record=await this.persistent(()=>this.read())
    if (record?.phase!=='saved' || record.account!.userId!==this.activeIdentity.userId ||
        record.account!.signInId!==this.activeIdentity.signInId) {
      this.publish({status:record?.phase==='creating'?'creation-uncertain':'signed-out'})
      await this.disconnect()
      throw new Error('Account is not signed in.')
    }
    return {adapter:this.activeAdapter,identity:this.activeIdentity,state:this.state,installationId:record.installationId}
  }

  private async purchaseMarkers(key = pendingPurchasesKey): Promise<string[]> {
    const raw=await this.options.storage.getItem(key)
    if (raw===null) return []
    const value:unknown=JSON.parse(raw)
    if (!Array.isArray(value) || value.length>512 || value.some(x=>typeof x!=='string' || x.length>1024)) {
      throw new Error('Invalid pending purchase record.')
    }
    return value
  }

  private clearPending(target:string, pending:string[]) {
    return this.options.storage.setItem(pendingPurchasesKey,JSON.stringify(pending.filter(x=>x!==target)))
  }

  private async pendingInvitations():Promise<Map<string,PendingInvitation>> {
    const raw=await this.options.storage.getItem(pendingInvitationsKey)
    if (raw===null) return new Map()
    const value:unknown=JSON.parse(raw)
    if (!Array.isArray(value) || value.length>512 || value.some(pair=>!Array.isArray(pair) || pair.length!==2 ||
        typeof pair[0]!=='string' || !pair[0] || pair[0].length>256 || !pair[1] ||
        !validInvitationCode(pair[1].code) || typeof pair[1].attempt!=='string' ||
        !/^[a-f0-9-]{36}$/.test(pair[1].attempt)) ||
        new Map(value).size!==value.length) throw Error('Invalid pending invitation record.')
    return new Map(value)
  }

  private writeInvitations(pending:Map<string,PendingInvitation>) {
    return this.options.storage.setItem(pendingInvitationsKey,JSON.stringify([...pending]))
  }

  /** A server-confirmed bound state is conclusive; an unbound state never triggers a retry itself. */
  private async invitationWallet(userId:string,wallet:Wallet,allowRetry=false,signal?:AbortSignal) {
    const view={coin:wallet.coin,...(wallet.invitation ? {invitation:wallet.invitation} : {})}
    try {
      const pending=await this.pendingInvitations()
      const marker=pending.get(userId)
      if (!marker || wallet.invitation?.bound) {
        this.invitationPermit=undefined
        if(marker) {
          pending.delete(userId)
          try { await this.writeInvitations(pending) } catch { /* The server has already confirmed binding. */ }
        }
        return view
      }
      if (allowRetry) this.invitationPermit=!signal?.aborted && wallet.invitation?.bound===false
        ? {userId,attempt:marker.attempt} : undefined
      const permitted=wallet.invitation?.bound===false && this.invitationPermit?.userId===userId && this.invitationPermit.attempt===marker.attempt
      if (!permitted) this.invitationPermit=undefined
      return {...view,invitationUncertain:true,...(permitted ? {invitationRetryAllowed:true} : {})}
    } catch {
      // A malformed invitation marker must not authorize a reward or disrupt normal reading.
      this.invitationPermit=undefined
      return {...view,invitationUncertain:true}
    }
  }

  private async currentWallet(current: Awaited<ReturnType<AccountSession['session']>>, signal?:AbortSignal) {
    const {adapter,identity,installationId}=current
    signal?.throwIfAborted()
    let wallet:Wallet
    try {
      wallet=await adapter.userDetail(signal)
    } catch(error) {
      signal?.throwIfAborted()
      const code=errorCode(error)
      if (code!==13000 && code!==10004 && code!==10000 && code!=='unavailable' && code!=='not-signed-in') throw error
      const receipt=await adapter.reauthenticate(installationId,identity.signInId,identity.userId)
      if (!receipt || receipt.userId!==identity.userId || receipt.signInId!==identity.signInId ||
          !Number.isFinite(receipt.coin) || receipt.coin<0) throw new Error('Invalid account receipt.')
      signal?.throwIfAborted()
      wallet=await adapter.userDetail(signal)
    }
    if (!Number.isFinite(wallet.coin) || wallet.coin<0) throw new Error('Invalid wallet receipt.')
    return wallet
  }

  private async walletUnavailable(userId:string,issue:AccountErrorCode) {
    this.invitationPermit=undefined
    const pending=await this.pendingInvitations().then(records=>records.has(userId),()=>true)
    this.publish({status:'signed-in',userId,issue,...(pending ? {invitationUncertain:true} : {})})
  }

  private async refreshCurrentBalance(signal?:AbortSignal,invitationUserId?:string) {
    const current=await this.session()
    if (invitationUserId!==undefined && invitationUserId!==current.identity.userId) return
    try {
      const wallet=await this.currentWallet(current,signal)
      const {invitation:_,invitationUncertain:__,invitationRetryAllowed:___,...state}=current.state
      this.publish({...state,...await this.invitationWallet(current.identity.userId,wallet,invitationUserId!==undefined,signal),issue:undefined})
    } catch(error) {
      await this.walletUnavailable(current.identity.userId,walletReadError(error))
    }
  }

  async refreshBalance(signal?:AbortSignal) {
    await this.options.exclusive(()=>this.refreshCurrentBalance(signal))
  }

  // Only a deliberate check on the invitation page may permit the same code again.
  async checkInvitation(userId:string,signal?:AbortSignal) {
    await this.options.exclusive(()=>this.refreshCurrentBalance(signal,userId))
  }

  // A notification from a peer tab is never proof of payment. Only the
  // signed-in server session may supply the new balance or invitation state.
  invalidateWallet() {
    if (this.state.status !== 'signed-in') return
    this.invitationPermit=undefined
    const {invitationRetryAllowed:_,...state}=this.state
    this.publish({...state, coin:undefined, lastCost:undefined})
  }

  async syncWallet() {
    await this.refreshBalance()
  }

  async redeemInvitation(expectedUserId:string,code:string,signal?:AbortSignal):Promise<InvitationResult> {
    if (!validInvitationCode(code)) return 'invalid'
    return this.options.exclusive(async()=>{
      signal?.throwIfAborted()
      const current=await this.session()
      if (current.identity.userId!==expectedUserId || !current.adapter.exchangeInvitation) return 'unavailable'
      let wallet:Wallet
      try { wallet=await this.currentWallet(current,signal) } catch {
        await this.walletUnavailable(expectedUserId,'unavailable')
        return 'unavailable'
      }
      signal?.throwIfAborted()
      const {invitation:_,invitationUncertain:__,invitationRetryAllowed:___,...state}=current.state
      this.publish({...state,...await this.invitationWallet(expectedUserId,wallet)})
      if (!wallet.invitation) return 'unavailable'
      if (wallet.invitation.bound) return 'already-bound'
      if (wallet.invitation.code===code) return 'invalid'
      let pending:Map<string,PendingInvitation>, previous:PendingInvitation|undefined
      try {
        pending=await this.pendingInvitations()
        previous=pending.get(expectedUserId)
        if (previous!==undefined && (this.invitationPermit?.userId!==expectedUserId || this.invitationPermit.attempt!==previous.attempt || code!==previous.code)) return 'unknown-outcome'
        if (!previous && pending.size>=512) return 'unavailable'
        signal?.throwIfAborted()
        this.invitationPermit=undefined
        pending.set(expectedUserId,{code,attempt:crypto.randomUUID()})
        await this.writeInvitations(pending)
      } catch { return 'unavailable' }
      const clear=async()=>{pending.delete(expectedUserId);try { await this.writeInvitations(pending) } catch { /* Preserve the marker on storage failure. */ }}
      if (signal?.aborted) {
        // This request has not been sent, but keep any prior uncertainty.
        if (!previous) await clear()
        this.publish({...state,...wallet,...(previous ? {invitationUncertain:true} : {})})
        return previous ? 'unknown-outcome' : 'unavailable'
      }
      try {
        const receipt=await current.adapter.exchangeInvitation(code,signal)
        if (!receipt.invitation?.bound || receipt.invitation.code!==wallet.invitation.code || !Number.isFinite(receipt.coin) || receipt.coin<0) throw Error('Invalid invitation receipt.')
        await clear()
        this.publish({...state,...receipt})
        return 'redeemed'
      } catch(error) {
        const reason=errorCode(error)
        if (reason===15000 || reason===10002 || reason===13000 || reason===10004) {
          // Refused requests did not grant a reward. Verify the binding, which
          // another authenticated device may have changed concurrently.
          try {
            const verified=await this.currentWallet(current,signal)
            if (verified.invitation?.bound) {
              await clear()
              this.publish({...state,...verified})
              return 'already-bound'
            }
            if (verified.invitation) {
              if (previous) {
                // This refusal cannot settle an older request whose outcome is unknown.
                this.publish({...state,...verified,invitationUncertain:true})
                return 'unknown-outcome'
              }
              await clear()
              this.publish({...state,...verified})
              return reason===15000 ? 'invalid' : 'unavailable'
            }
          } catch { /* Keep the marker if durable state is unavailable. */ }
        }
        this.publish({...state,...wallet,coin:undefined,invitationUncertain:true})
        return 'unknown-outcome'
      } finally {
        this.options.onWalletChange?.()
      }
    })
  }

  private async currentSignInId(expectedUserId:string,signal?:AbortSignal):Promise<string> {
    signal?.throwIfAborted()
    const {identity}=await this.session()
    signal?.throwIfAborted()
    if(identity.userId!==expectedUserId) throw new Error('Account changed before reveal.')
    return identity.signInId
  }

  /** Reveal only the current persisted login credential, on an explicit user request. */
  revealSignInId(expectedUserId:string,signal?:AbortSignal):Promise<string> {
    return this.options.exclusive(()=>this.currentSignInId(expectedUserId,signal))
  }

  /** Keep account replacement serialized with the start and completion of copying. */
  copySignInId(expectedUserId:string,expectedId:string,copy:(id:string)=>Promise<void>,signal?:AbortSignal):Promise<void> {
    return this.options.exclusive(async()=>{
      const id=await this.currentSignInId(expectedUserId,signal)
      signal?.throwIfAborted()
      if(id!==expectedId) throw new Error('Account changed before copying.')
      await copy(id)
    })
  }

  copyInvitationCode(expectedUserId:string,expectedCode:string,copy:(code:string)=>Promise<void>,signal?:AbortSignal):Promise<void> {
    return this.options.exclusive(async()=>{
      signal?.throwIfAborted()
      const {identity,state}=await this.session()
      signal?.throwIfAborted()
      if(identity.userId!==expectedUserId || state.invitation?.code!==expectedCode || !validInvitationCode(expectedCode)) throw Error('Account changed before copying.')
      await copy(expectedCode)
    })
  }

  // A normal marker means "request sent, result unknown". A received marker
  // survives until the first usable frame. Neither contains credentials or keys.
  readingAccess(item: ReadingTarget): Promise<ReadAccess> {
    return this.options.exclusive(async () => {
      const {identity} = await this.session()
      const [pending, granted] = await this.persistent(() => Promise.all([this.purchaseMarkers(), this.purchaseMarkers(undisplayedKey(identity.userId))]))
      const scene = purchaseTarget(identity.userId, item, 'scene')
      const attachment = purchaseTarget(identity.userId, item, 'attachment')
      const missing = [scene, attachment].filter(key => !this.purchased.has(key))
      // A lost attachment reply takes precedence over a confirmed scene grant.
      if (missing.some(key => pending.includes(key) && !granted.includes(key))) return 'pending'
      if (missing.some(key => granted.includes(key))) return 'interrupted'
      return this.purchased.has(scene) ? 'authorized' : 'new'
    })
  }

  confirmDisplayed(item: ReadingTarget) {
    const generation = this.generation
    return this.options.exclusive(async () => {
      if (generation !== this.generation) return
      const {identity} = await this.session()
      const targets = [purchaseTarget(identity.userId, item, 'scene'), purchaseTarget(identity.userId, item, 'attachment')]
        .filter(key => this.purchased.get(key)?.displayed === false)
      if (!targets.length) return
      for (const key of [pendingPurchasesKey, undisplayedKey(identity.userId)]) {
        const current = await this.purchaseMarkers(key)
        const rest = current.filter(value => !targets.includes(value))
        if (current.length !== rest.length) await this.options.storage.setItem(key, JSON.stringify(rest))
      }
      for (const key of targets) this.purchased.get(key)!.displayed = true
    })
  }

  authorizer(check?: (request: PurchaseRequest) => void, intent: ReadIntent = 'open') {
    if (!this.activeAdapter || !this.activeIdentity || this.state.status!=='signed-in') throw new Error('Account is not signed in.')
    const generation=this.generation
    return (request:PurchaseRequest,signal?:AbortSignal)=>this.purchase(request,signal,generation,check,intent)
  }

  purchase(request:PurchaseRequest,signal?:AbortSignal,expectedGeneration=this.generation,check?: (request: PurchaseRequest) => void,intent: ReadIntent = 'open'):Promise<string> {
    return this.options.exclusive(async()=>{
      if (expectedGeneration!==this.generation) throw new Error('Account changed before authorization.')
      const current=await this.session()
      const {adapter,identity,state}=current
      const guard = check && (() => {
        try { signal?.throwIfAborted(); check(request) } catch { throw new PurchaseBlockedBeforeSend() }
      })
      guard?.()
      signal?.throwIfAborted()
      const target=purchaseTarget(identity.userId, request, request.kind)
      if (target.length>1024) throw new Error('Invalid purchase target.')
      const cached=this.purchased.get(target)
      if (cached) return cached.key
      const [pending, granted] = await this.persistent(() => Promise.all([this.purchaseMarkers(), this.purchaseMarkers(undisplayedKey(identity.userId))]))
      if (pending.includes(target)) {
        this.publish({...state,issue:'unknown-outcome'})
        throw new Error('Previous purchase outcome is unknown.')
      }
      if (granted.includes(target) || intent === 'reload' || (intent === 'scene' && request.kind !== 'scene') ||
          (intent === 'attachment' && request.kind !== 'attachment')) {
        throw new MissingAuthorization(request.kind)
      }
      if (pending.length>=512 || granted.length>=512) throw new Error('Pending purchase limit reached.')
      let wallet:Wallet
      try {
        wallet=await this.currentWallet(current,signal)
      } catch(error) {
        await this.walletUnavailable(identity.userId,walletReadError(error))
        throw new Error('Account session unavailable.')
      }
      guard?.()
      signal?.throwIfAborted()
      // Store the target (never key, packet or sign-in ID) before any purchase request.
      // No automatic retry is safe without a server idempotency contract.
      await this.persistent(()=>this.options.storage.setItem(pendingPurchasesKey,JSON.stringify([...pending,target])))
      let receipt:PurchaseReceipt
      try {
        guard?.()
        if (signal?.aborted) throw new PurchaseBlockedBeforeSend('Purchase cancelled before sending.')
        const purchase={kind:request.kind,sourceAddress:request.sourceAddress,packet:request.packet}
        receipt=guard ? await adapter.purchase(purchase,signal,guard) : await adapter.purchase(purchase,signal)
        if (!receipt || typeof receipt.key!=='string' || ![16,24,32].includes(new TextEncoder().encode(receipt.key).byteLength) ||
            !Number.isFinite(receipt.coin) || receipt.coin<0 || !Number.isFinite(receipt.costCoin) || receipt.costCoin<0) {
          throw new Error('Invalid purchase receipt.')
        }
      } catch(error) {
        if (error instanceof PurchaseBlockedBeforeSend) {
          try { await this.clearPending(target,pending) } catch { /* Preserve the marker on storage failure. */ }
          throw error
        }
        const code=errorCode(error)
        // The server emits these two session errors before entering either debit path.
        const denied=code===13000 || code===10004 || code==='not-enough-coin' || code==='not-enough-voucher' || code==='daily-limit'
        if (denied) {
          try { await this.clearPending(target,pending) } catch { /* Fail closed if durable cleanup fails. */ }
          this.publish({status:'signed-in',userId:identity.userId,...await this.invitationWallet(identity.userId,wallet),issue:code})
          throw new PurchaseDenied(code)
        }
        await this.walletUnavailable(identity.userId,code)
        this.options.onWalletChange?.()
        throw new Error('Purchase outcome is unknown.')
      }
      this.options.onWalletChange?.()
      try {
        await this.options.storage.setItem(undisplayedKey(identity.userId), JSON.stringify([...granted, target]))
        await this.clearPending(target, pending)
      } catch { /* Keep the original marker. This tab can still display the authorized result. */ }
      // In-memory only, scoped to this authenticated account and scene version.
      if (this.purchased.size >= 64) {
        const oldest = [...this.purchased].find(([, grant]) => grant.displayed)
        if (oldest) this.purchased.delete(oldest[0])
      }
      this.purchased.set(target, { key:receipt.key, displayed:false })
      this.publish({status:'signed-in',userId:identity.userId,...await this.invitationWallet(identity.userId,wallet),coin:receipt.coin,lastCost:receipt.costCoin})
      // A user can navigate away before the response. Record the real charge,
      // but never give the previous reader keys after its cancellation.
      signal?.throwIfAborted()
      return receipt.key
    })
  }

  storageChanged() {
    return this.action(async () => {
      const record = await this.read()
      if (this.activeIdentity && record?.phase === 'saved' &&
          this.activeIdentity.userId === record.account!.userId &&
          this.activeIdentity.signInId === record.account!.signInId) return
      // A different tab signed in/out. Resume only an explicitly stored account.
      this.publish({ status: record?.phase === 'creating' ? 'creation-uncertain' : 'signed-out' })
      await this.disconnect()
    })
  }
}
