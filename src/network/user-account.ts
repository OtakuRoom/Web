import { PurchaseBlockedBeforeSend, validSignInId, type AccountAdapter, type AccountReceipt, type Wallet, type InvitationReceipt } from '../account/session'
import { validInvitationCode, type InvitationInfo } from '../account/invitation'
import { maxUserMessage, type UserChannel } from './user-wire'
import { user } from '../content/schema/user.static.js'
import manifest from '../../package.json' with { type: 'json' }

type Method = keyof typeof fields
const fields = {
  'connect': ['connectRequest', 'connectResponse'],
  'sign_in': ['signInRequest', 'signInResponse'],
  'sign_out': ['signOutRequest', 'signOutResponse'],
  'disconnect': ['disconnectRequest', 'disconnectResponse'],
  'user_detail': ['userDetailRequest', 'userDetailResponse'],
  'ping': ['pingRequest', 'pingResponse'],
  'exchange_reward': ['exchangeRewardRequest','exchangeRewardResponse'],
  'buy_scene': ['buySceneRequest', 'buyResourceResponse'],
  'buy_attachment': ['buyAttachmentRequest', 'buyResourceResponse'],
} as const
const requestType = user.UserServerRequest
const responseType = user.UserServerResponse
const browse = user.SceneAccess.Enum.BROWSE

export class UserServiceError extends Error {
  constructor(readonly code: 'unavailable'|'invalid-receipt'|'unknown-outcome'|'not-signed-in'|'not-enough-coin'|'not-enough-voucher'|'daily-limit'|number, readonly beforeSignIn = false) {
    // The server may include arbitrary diagnostic text: expose only the protocol code.
    super('User service: ' + code)
  }
}

interface Body {
  clientId?: string
  userId?: string
  signInId?: string
  coinInfo?: { coin: number }
  rewardInfo?: {invitationCode:string; invitedCount:number; hasBoundInvitationCode:boolean}
  rewardEntities?: {coin:number; voucher:number}[]
  costCoin?: number
  costVoucher?: number
  encryptionKey?: string
  errorNotEnoughCoin?: boolean
  errorNotEnoughVoucher?: boolean
  errorDailyLimitReached?: boolean
}
function coin(body: Body): number {
  const amount = body.coinInfo?.coin
  if (typeof amount !== 'number' || !Number.isFinite(amount) || amount < 0) throw new UserServiceError('invalid-receipt')
  return amount
}
function invitation(body:Body):InvitationInfo|undefined {
  const info=body.rewardInfo
  if (!info || !validInvitationCode(info.invitationCode) || !Number.isSafeInteger(info.invitedCount) ||
      info.invitedCount<0 || typeof info.hasBoundInvitationCode!=='boolean') return undefined
  return {code:info.invitationCode,invitedCount:info.invitedCount,bound:info.hasBoundInvitationCode}
}
function wallet(body:Body):Wallet {
  const rewards=invitation(body)
  return {coin:coin(body),...(rewards ? {invitation:rewards} : {})}
}
interface Session {
  channel: UserChannel
  deviceId: string
  clientId?: string
  signedIn?: boolean
}

async function rpc(session: Session, method: Method, body: object, signal?: AbortSignal, beforeSend?: () => void): Promise<Body> {
  const [input, output] = fields[method]
  const payload = requestType.encode({ clientTimestamp: Date.now()/1000, deviceId:session.deviceId, clientId:session.clientId, [input]:body }).finish()
  let raw: Uint8Array
  try {
    raw = beforeSend ? await session.channel.request(method,payload,signal,beforeSend) : await session.channel.request(method,payload,signal)
  } catch (error) {
    if (error instanceof PurchaseBlockedBeforeSend) throw error
    throw new UserServiceError('unavailable')
  }
  const envelope = responseType.decode(raw) as unknown as {errorCode?: {code: number}; response?: string} & Record<string, Body>
  if (envelope.errorCode) {
    // A contradictory error plus response is not a definite refusal.
    if (envelope.response != null) throw new UserServiceError('invalid-receipt')
    throw new UserServiceError(envelope.errorCode.code)
  }
  if (envelope.response !== output) throw new UserServiceError('invalid-receipt')
  return envelope[output]
}

export type PurchaseRequest = {kind: 'scene'|'attachment'; sourceAddress: string; packet: string}
export type PurchaseReceipt = {key: string; coin: number; costCoin: number}

export class UserAccountClient implements AccountAdapter {
  private session?: Session
  private authenticated?: {peerId:string;deviceId:string;userId:string}
  constructor(private readonly network: { openUserChannel(): Promise<UserChannel>; peerIdentity(): Promise<string> }) {}
  async peerIdentity(): Promise<string> {
    try {
      return await this.network.peerIdentity()
    } catch {
      throw new UserServiceError('unavailable', true)
    }
  }
  createTemporary(installationId: string) { return this.login(installationId) }
  signIn(installationId: string, id: string) {
    if (!validSignInId(id)) throw new UserServiceError('not-signed-in')
    return this.login(installationId, id)
  }
  async reauthenticate(deviceId: string, id: string, userId: string): Promise<AccountReceipt> {
    const expected = this.authenticated
    if (!expected || expected.deviceId!==deviceId || expected.userId!==userId || !validSignInId(id)) {
      throw new UserServiceError('not-signed-in')
    }
    // A stale local channel can be discarded without logging out another tab
    // sharing the same authenticated server peer.
    this.session = undefined
    return this.login(deviceId,id,expected)
  }
  private async login(deviceId: string, existing?: string, expected?: {peerId:string;userId:string}): Promise<AccountReceipt> {
    if (this.session || !deviceId) throw new UserServiceError('unavailable')
    let session: Session
    let peerId: string
    try {
      peerId=await this.peerIdentity()
      if (expected && expected.peerId!==peerId) throw new UserServiceError('not-signed-in')
      session = {deviceId, channel:await this.network.openUserChannel()}
      const connected = await rpc(session,'connect',{deviceName:'OtakuRoom Web',clientVersion:manifest.version})
      if (!connected.clientId) throw new UserServiceError('invalid-receipt')
      session.clientId = connected.clientId
    } catch (error) {
      // Only this phase knows for certain that no SignIn request was sent.
      throw new UserServiceError(error instanceof UserServiceError ? error.code : 'unavailable', true)
    }
    this.session = session
    try {
      const r = await rpc(session,'sign_in',existing ? {signInId:existing} : {})
      if (!r.userId || !validSignInId(r.signInId) || existing && existing !== r.signInId || expected && expected.userId!==r.userId) throw new UserServiceError('invalid-receipt')
      const receipt = {userId:r.userId,signInId:r.signInId,...wallet(r)}
      if (this.session !== session) throw new UserServiceError('invalid-receipt')
      session.signedIn = true
      this.authenticated={peerId,deviceId,userId:receipt.userId}
      return receipt
    } catch (error) {
      if (this.session === session) {
        if (expected) this.session=undefined
        else await this.disconnect().catch(()=>{})
      }
      if (error instanceof UserServiceError && typeof error.code === 'number') throw error
      throw new UserServiceError('unknown-outcome')
    }
  }
  async disconnect(): Promise<void> {
    const session = this.session
    this.session = undefined
    this.authenticated=undefined
    if (!session) return
    try {
      if (session.signedIn) await rpc(session,'sign_out',{})
    } finally { await rpc(session,'disconnect',{}) }
  }
  private active() {
    if (!this.session?.signedIn) throw new UserServiceError('not-signed-in')
    return this.session
  }
  async userDetail(signal?: AbortSignal): Promise<Wallet> {
    const session = this.active()
    // Refresh the expiration timer only during a foreground balance preflight.
    // needUserInfo=false does not invoke the server's reward-bearing Ping path.
    await rpc(session,'ping',{needUserInfo:false},signal)
    const balance = wallet(await rpc(session,'user_detail',{},signal))
    if (session !== this.session) throw new UserServiceError('not-signed-in')
    return balance
  }
  async exchangeInvitation(code:string,signal?:AbortSignal):Promise<InvitationReceipt> {
    const session=this.active()
    if (!validInvitationCode(code)) throw new UserServiceError(15000)
    signal?.throwIfAborted()
    const reply=await rpc(session,'exchange_reward',{invitationCode:code},signal)
    const result=wallet(reply), rewards=reply.rewardEntities
    if (session!==this.session || !result.invitation?.bound || rewards?.length!==1 ||
        !Number.isFinite(rewards[0].coin) || rewards[0].coin<0 || rewards[0].voucher!==0) throw new UserServiceError('unknown-outcome')
    return {...result,invitation:result.invitation}
  }
  async purchase(request: PurchaseRequest, signal?: AbortSignal, beforeSend?: () => void): Promise<PurchaseReceipt> {
    const session = this.active()
    if (!request.sourceAddress || !request.packet || request.packet.length > Math.ceil(maxUserMessage/3)*4 ||
        (request.kind !== 'scene' && request.kind !== 'attachment')) throw new UserServiceError(10002)
    const packet = Uint8Array.from(atob(request.packet), c=>c.charCodeAt(0))
    if (!packet.length) throw new UserServiceError(10002)
    if (signal?.aborted) throw new PurchaseBlockedBeforeSend('Purchase cancelled before sending.')
    let receipt: Body
    try {
      receipt = request.kind === 'scene'
        ? await rpc(session,'buy_scene',{sceneAccess:browse,sourceAddress:request.sourceAddress,sceneEncryptionData:packet},signal,beforeSend)
        : await rpc(session,'buy_attachment',{useVoucher:false,sourceAddress:request.sourceAddress,attachmentEncryptionData:packet},signal,beforeSend)
    } catch (error) {
      if (error instanceof PurchaseBlockedBeforeSend) throw error
      if (error instanceof UserServiceError && typeof error.code === 'number') throw error
      // Never retry when the server may already have charged.
      throw new UserServiceError('unknown-outcome')
    }
    const denied = receipt.errorNotEnoughCoin ? 'not-enough-coin' : receipt.errorNotEnoughVoucher ? 'not-enough-voucher' : receipt.errorDailyLimitReached ? 'daily-limit' : undefined
    if (denied) {
      // A refusal with evidence of authorization or a nonzero charge cannot prove that no purchase occurred.
      if (receipt.encryptionKey || (receipt.costCoin ?? 0)!==0 || (receipt.costVoucher ?? 0)!==0) throw new UserServiceError('unknown-outcome')
      throw new UserServiceError(denied)
    }
    const {encryptionKey:key,costCoin} = receipt
    if (session !== this.session || !key || typeof costCoin !== 'number' || !Number.isFinite(costCoin) ||
        costCoin < 0 || receipt.costVoucher !== 0) throw new UserServiceError('unknown-outcome')
    return {key,costCoin,coin:coin(receipt)}
  }
}
