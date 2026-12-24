/** Account transport is injected; no server protocol or wallet amount is inferred here. */
export type AccountReceipt = { userId: string; signInId: string; coin: number }
export type PurchaseRequest = {kind: 'scene' | 'attachment'; sourceAddress: string; packet: string; sceneIdentity: string; sceneIpfsHash: string}
export type PurchaseReceipt = {key: string; coin: number; costCoin: number}
/** A synchronous authorization guard refused before any purchase bytes were sent. */
export class PurchaseBlockedBeforeSend extends Error {
  constructor() { super('The current publication policy refused this purchase.') }
}
export type AccountErrorCode = 'unavailable' | 'invalid-receipt' | 'unknown-outcome' | 'not-signed-in' | 'not-enough-coin' | 'not-enough-voucher' | 'daily-limit' | number
const knownCodes = new Set<unknown>(['unavailable','invalid-receipt','unknown-outcome','not-signed-in','not-enough-coin','not-enough-voucher','daily-limit'])
function errorCode(error: unknown): AccountErrorCode {
  const code = error instanceof Error ? (error as Error & {code?: unknown}).code : undefined
  return knownCodes.has(code) || (typeof code === 'number' && Number.isSafeInteger(code)) ? code as AccountErrorCode : 'unknown-outcome'
}
export interface AccountAdapter {
  peerIdentity(): Promise<string>
  createTemporary(installationId: string): Promise<AccountReceipt>
  signIn(installationId: string, signInId: string): Promise<AccountReceipt>
  reauthenticate(installationId: string, signInId: string, userId: string): Promise<AccountReceipt>
  disconnect(): Promise<void>
  userDetail(signal?: AbortSignal): Promise<{coin:number}>
  purchase(request: Pick<PurchaseRequest, 'kind'|'sourceAddress'|'packet'>, signal?: AbortSignal, beforeSend?: () => void): Promise<PurchaseReceipt>
}
export type AccountState = { status: 'idle' | 'connecting' | 'signed-out' | 'error' | 'creation-uncertain'; issue?: AccountErrorCode }
  | { status: 'signed-in'; userId: string; coin?: number; lastCost?:number; issue?: AccountErrorCode }

type SavedAccount = { userId: string; signInId: string }
type Record = { installationId: string; phase: 'new' | 'creating' | 'saved' | 'signed-out'; creationPeerId?: string; account?: SavedAccount }
export const accountStorageKey = 'otakuroom-account-v1'
const pendingPurchasesKey = 'otakuroom-pending-purchases-v1'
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
}

/** Recover uncertain creation only through the exact persisted authenticated peer. */
export class AccountSession {
  private state: AccountState = { status: 'idle' }
  private activeAdapter?: AccountAdapter
  private activeIdentity?: SavedAccount
  private generation=0
  private readonly purchased = new Map<string,string>()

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

  private async action(run: () => Promise<void>) {
    // A single shared lock protects creation and account replacement across tabs.
    try { await this.options.exclusive(run) }
    catch {
      this.publish({ status: 'error' })
      await this.disconnect()
    }
  }

  private async disconnect() {
    const adapter = this.activeAdapter
    this.activeAdapter = undefined
    this.activeIdentity = undefined
    this.generation++
    this.purchased.clear()
    if (adapter) { try { await adapter.disconnect() } catch { /* local access remains invalidated */ } }
  }

  private async connect(record: Record, signInId?: string) {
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
      this.publish({ status: 'signed-in', userId: receipt.userId, coin: receipt.coin })
    } catch (error) {
      const code = errorCode(error)
      await this.disconnect()
      // Only an explicit transport guarantee that sign_in was never sent
      // may clear the creation marker. A rejected local write still fails closed.
      const beforeSignIn = error instanceof Error && (error as Error & {beforeSignIn?:boolean}).beforeSignIn===true
      // A failed recovery attempt cannot erase an earlier uncertain creation.
      if (creating && beforeSignIn && !recovering) await this.write({installationId:record.installationId,phase:'new'})
      this.publish({ status: creating && (recovering || !beforeSignIn) ? 'creation-uncertain' : 'error',
        ...(error instanceof Error && 'code' in error ? {issue:code} : {}) })
    }
  }

  start() {
    return this.action(async () => {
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

  signIn(signInId: string) {
    if (!validSignInId(signInId)) return Promise.resolve(false)
    return this.action(async () => {
      const current = await this.read()
      const record = !current || current.phase === 'new'
        ? { installationId: current?.installationId ?? this.options.newInstallationId(), phase: 'signed-out' as const }
        : current
      if (record !== current) await this.write(record)
      await this.connect(record, signInId)
    }).then(() => this.state.status === 'signed-in')
  }

  signOut() {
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

  private async pendingPurchases(): Promise<string[]> {
    const raw=await this.options.storage.getItem(pendingPurchasesKey)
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

  private async currentBalance(current: Awaited<ReturnType<AccountSession['session']>>, signal?:AbortSignal) {
    const {adapter,identity,installationId}=current
    signal?.throwIfAborted()
    let wallet:{coin:number}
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
    return wallet.coin
  }

  private async refreshCurrentBalance(signal?:AbortSignal) {
    const current=await this.session()
    try {
      const coin=await this.currentBalance(current,signal)
      this.publish({...current.state,coin,issue:undefined})
    } catch(error) {
      this.publish({status:'signed-in',userId:current.identity.userId,issue:errorCode(error)})
    }
  }

  async refreshBalance(signal?:AbortSignal) {
    await this.options.exclusive(()=>this.refreshCurrentBalance(signal))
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

  authorizer(check?: (request: PurchaseRequest) => void) {
    if (!this.activeAdapter || !this.activeIdentity || this.state.status!=='signed-in') throw new Error('Account is not signed in.')
    const generation=this.generation
    return (request:PurchaseRequest,signal?:AbortSignal)=>this.purchase(request,signal,generation,check)
  }

  purchase(request:PurchaseRequest,signal?:AbortSignal,expectedGeneration=this.generation,check?: (request: PurchaseRequest) => void):Promise<string> {
    return this.options.exclusive(async()=>{
      if (expectedGeneration!==this.generation) throw new Error('Account changed before authorization.')
      const current=await this.session()
      const {adapter,identity,state}=current
      const guard = check && (() => {
        try { signal?.throwIfAborted(); check(request) } catch { throw new PurchaseBlockedBeforeSend() }
      })
      guard?.()
      signal?.throwIfAborted()
      const target=JSON.stringify([identity.userId,request.sourceAddress,request.sceneIdentity,request.sceneIpfsHash,request.kind])
      if (target.length>1024) throw new Error('Invalid purchase target.')
      const cached=this.purchased.get(target)
      if (cached) return cached
      const pending=await this.persistent(()=>this.pendingPurchases())
      if (pending.includes(target)) {
        this.publish({...state,issue:'unknown-outcome'})
        throw new Error('Previous purchase outcome is unknown.')
      }
      if (pending.length>=512) throw new Error('Pending purchase limit reached.')
      let coin:number
      try {
        coin=await this.currentBalance(current,signal)
      } catch(error) {
        this.publish({status:'signed-in',userId:identity.userId,issue:errorCode(error)})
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
        if (denied) { try { await this.clearPending(target,pending) } catch { /* Fail closed if durable cleanup fails. */ } }
        this.publish({status:'signed-in',userId:identity.userId,...(denied ? {coin} : {}),issue:code})
        throw new Error(denied?'Purchase denied.':'Purchase outcome is unknown.')
      }
      try { await this.clearPending(target,pending) } catch { /* Preserve the durable marker on failed storage cleanup. */ }
      // In-memory only, scoped to this authenticated account and scene version.
      if (this.purchased.size>=64) this.purchased.delete(this.purchased.keys().next().value!)
      this.purchased.set(target,receipt.key)
      this.publish({status:'signed-in',userId:identity.userId,coin:receipt.coin,lastCost:receipt.costCoin})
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
