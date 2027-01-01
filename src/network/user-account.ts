import manifest from '../../package.json' with { type: 'json' }
import { validInvitationCode } from '../account/invitation'
import {
  PurchaseBlockedBeforeSend, type AccountAdapter, type AccountErrorCode, type AccountReceipt,
  type InvitationReceipt, type Wallet,
} from '../account/session'
import { validPeer, validSignInId } from '../account/storage'
import { user } from '../content/schema/user.static.js'
import { maxUserMessage, type UserChannel } from './user-wire'

export type PurchaseRequest = Parameters<AccountAdapter['purchase']>[0]
export type PurchaseReceipt = Awaited<ReturnType<AccountAdapter['purchase']>>

export class UserServiceError extends Error {
  constructor(readonly code: AccountErrorCode, readonly beforeSignIn = false) {
    // Server diagnostics can contain private data. Only the protocol code crosses this boundary.
    super('User service: ' + code)
  }
}

interface Network {
  peerIdentity(): Promise<string>
  openUserChannel(): Promise<UserChannel>
}

type Channel = { deviceId: string; clientId?: string; transport: UserChannel }
type Principal = { deviceId: string; peer: string; userId: string; signInId: string }
type Request = user.UserServerRequest.$Properties
type Reply = user.UserServerResponse.$Properties
type Guard = () => void

// Pair each method with the request and response in the checked-in Web projection.
const messages = {
  connect: ['connectRequest', 'connectResponse'],
  sign_in: ['signInRequest', 'signInResponse'],
  ping: ['pingRequest', 'pingResponse'],
  user_detail: ['userDetailRequest', 'userDetailResponse'],
  exchange_reward: ['exchangeRewardRequest', 'exchangeRewardResponse'],
  ai_chat_ticket: ['aiChatCostRequest', 'connectResponse'],
  buy_scene: ['buySceneRequest', 'buyResourceResponse'],
  buy_attachment: ['buyAttachmentRequest', 'buyResourceResponse'],
  sign_out: ['signOutRequest', 'signOutResponse'],
  disconnect: ['disconnectRequest', 'disconnectResponse'],
} as const satisfies Record<string, readonly [NonNullable<Request['request']>, NonNullable<Reply['response']>]>

type Method = keyof typeof messages
type Input<M extends Method> = NonNullable<Request[typeof messages[M][0]]>
type Output<M extends Method> = NonNullable<Reply[typeof messages[M][1]]>

function decode(bytes: Uint8Array): Reply {
  try {
    return user.UserServerResponse.decode(bytes)
  } catch {
    // All malformed envelopes are inconclusive. Never expose decoder input or diagnostics.
    throw new UserServiceError('invalid-receipt')
  }
}

async function rpc<M extends Method>(channel: Channel, method: M, body: Input<M>,
                                     signal?: AbortSignal, beforeSend?: Guard): Promise<Output<M>> {
  const [request, response] = messages[method]
  const bytes = user.UserServerRequest.encode({
    deviceId: channel.deviceId, clientId: channel.clientId, clientTimestamp: Date.now() / 1000,
    [request]: body,
  }).finish()
  if (bytes.length > maxUserMessage) throw new PurchaseBlockedBeforeSend('Request exceeds the message size limit.')
  let reply
  try {
    reply = await channel.transport.request(method, bytes, signal, beforeSend)
  } catch (error) {
    // Network exceptions can contain packet data. Only the unsent guarantee is safe to forward.
    if (error instanceof PurchaseBlockedBeforeSend) throw error
    throw new UserServiceError('unavailable')
  }
  const envelope = decode(reply)
  if (envelope.errorCode) {
    const { code } = envelope.errorCode
    if (envelope.response || typeof code !== 'number' || !Number.isSafeInteger(code)) {
      throw new UserServiceError('invalid-receipt')
    }
    throw new UserServiceError(code)
  }
  const result = envelope[response]
  if (envelope.response !== response || !result) throw new UserServiceError('invalid-receipt')
  // The response discriminator above narrows the generated message to this method.
  return result as Output<M>
}

function amount(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0
}

function balance(body: user.UserDetailResponse.$Properties) {
  const coin = body.coinInfo?.coin
  if (!amount(coin)) throw new UserServiceError('invalid-receipt')
  return coin
}

// Spending also changes the balance, so it cannot tell us this week's sign-in rewards.
function wallet(body: user.UserDetailResponse.$Properties): Wallet {
  const coin = balance(body)
  const rewards = body.rewardInfo
  if (!rewards) return { coin }
  const { invitationCode: code, invitedCount, hasBoundInvitationCode: bound } = rewards
  if (!validInvitationCode(code) || !amount(invitedCount) || !Number.isSafeInteger(invitedCount) ||
      typeof bound !== 'boolean') return { coin }
  return { coin, invitation: { code, invitedCount, bound } }
}

function purchaseReceipt(body: Output<'buy_scene'>): PurchaseReceipt {
  const { encryptionKey: key, costCoin, costVoucher } = body
  const refusal = body.errorNotEnoughCoin ? 'not-enough-coin'
    : body.errorNotEnoughVoucher ? 'not-enough-voucher'
    : body.errorDailyLimitReached ? 'daily-limit' : undefined
  if (refusal) {
    // A denial accompanied by a debit or grant is contradictory and cannot permit replay.
    if (key || costCoin !== 0 || costVoucher !== 0) throw new UserServiceError('unknown-outcome')
    throw new UserServiceError(refusal)
  }
  if (!key || !amount(costCoin) || costVoucher !== 0) throw new UserServiceError('unknown-outcome')
  return { coin: balance(body), costCoin, key }
}

function packetBytes(request: PurchaseRequest) {
  if (!request.sourceAddress || !request.packet || request.packet.length > 4 * Math.ceil(maxUserMessage / 3) ||
      (request.kind !== 'scene' && request.kind !== 'attachment')) throw new UserServiceError(10002)
  let packet
  try {
    packet = atob(request.packet)
  } catch {
    // All decode errors occur before a request can be constructed.
    throw new PurchaseBlockedBeforeSend('Invalid purchase packet.')
  }
  if (!packet) throw new UserServiceError(10002)
  return Uint8Array.from(packet, value => value.charCodeAt(0))
}

/** One authenticated Web channel per login. Only a balance preflight can renew it. */
export class UserAccountClient implements AccountAdapter {
  private checkedPeer?: string
  private principal?: Principal
  private active?: Channel
  private opening?: symbol

  constructor(private readonly network: Network) {}

  async peerIdentity(): Promise<string> {
    try {
      const peer = await this.network.peerIdentity()
      if (!validPeer(peer)) throw Error('Invalid local peer.')
      this.checkedPeer = peer
      return peer
    } catch {
      // The peer is required even for a temporary login. No SignIn has run yet.
      throw new UserServiceError('unavailable', true)
    }
  }

  createTemporary(deviceId: string) {
    return this.authenticate(deviceId)
  }

  signIn(deviceId: string, id: string) {
    if (!validSignInId(id)) throw new UserServiceError('not-signed-in')
    return this.authenticate(deviceId, id)
  }

  async reauthenticate(deviceId: string, id: string, userId: string) {
    const saved = this.principal
    if (!saved || saved.deviceId !== deviceId || saved.userId !== userId || saved.signInId !== id) {
      throw new UserServiceError('not-signed-in')
    }
    // Discard only this tab's channel. A remote logout could affect a different tab.
    this.active = undefined
    return this.authenticate(deviceId, id, saved)
  }

  private async authenticate(deviceId: string, id?: string, saved?: Principal): Promise<AccountReceipt> {
    if (!deviceId || this.opening || this.active) throw new UserServiceError('unavailable', true)
    const attempt = Symbol()
    this.opening = attempt
    let channel: Channel | undefined
    let sent = false
    try {
      const expectedPeer = saved?.peer ?? (id ? undefined : this.checkedPeer)
      const peer = await this.peerIdentity()
      if (expectedPeer && peer !== expectedPeer) throw new UserServiceError('not-signed-in')
      const transport = await this.network.openUserChannel()
      if (attempt !== this.opening) throw new UserServiceError('not-signed-in')
      channel = { deviceId, transport }
      const connected = await rpc(channel, 'connect', { deviceName: 'OtakuRoom Web', clientVersion: manifest.version })
      if (!connected.clientId) throw new UserServiceError('invalid-receipt')
      channel.clientId = connected.clientId
      if (attempt !== this.opening) throw new UserServiceError('not-signed-in')
      sent = true
      const reply = await rpc(channel, 'sign_in', id ? { signInId: id } : {})
      const { userId, signInId } = reply
      if (!userId || !validSignInId(signInId) || (id && signInId !== id) ||
          (saved && userId !== saved.userId) || attempt !== this.opening) throw new UserServiceError('invalid-receipt')
      const result = { userId, signInId, ...wallet(reply) }
      this.principal = { deviceId, peer, userId, signInId }
      this.active = channel
      return result
    } catch (error) {
      // Any failure after SignIn could follow account creation. Never present
      // transport or receipt failure as a definite pre-login error.
      if (!sent) throw new UserServiceError(error instanceof UserServiceError ? error.code : 'unavailable', true)
      if (channel && !saved && this.opening === attempt) {
        // Cleanup cannot prove whether SignIn succeeded or replace its outcome.
        await rpc(channel, 'disconnect', {}).catch(() => {})
      }
      if (error instanceof UserServiceError && typeof error.code === 'number') throw error
      throw new UserServiceError('unknown-outcome')
    } finally {
      if (attempt === this.opening) this.opening = undefined
    }
  }

  async disconnect() {
    const channel = this.active
    this.opening = undefined
    this.active = undefined
    this.principal = undefined
    if (!channel) return
    try {
      await rpc(channel, 'sign_out', {})
    } finally {
      await rpc(channel, 'disconnect', {})
    }
  }

  private channel() {
    if (!this.active) throw new UserServiceError('not-signed-in')
    return this.active
  }

  async userDetail(signal?: AbortSignal): Promise<Wallet> {
    const channel = this.channel()
    // Keep needUserInfo off. Refreshing a balance must not claim a reward.
    await rpc(channel, 'ping', { needUserInfo: false }, signal)
    signal?.throwIfAborted()
    if (this.active !== channel) throw new UserServiceError('not-signed-in')
    const detail = await rpc(channel, 'user_detail', {}, signal)
    if (this.active !== channel) throw new UserServiceError('not-signed-in')
    return wallet(detail)
  }

  private guard(channel: Channel, signal?: AbortSignal, beforeSend?: Guard): Guard {
    return () => {
      if (signal?.aborted || channel !== this.active) throw new PurchaseBlockedBeforeSend('Cancelled before dispatch.')
      beforeSend?.()
    }
  }

  async chatTicket(signal: AbortSignal): Promise<string> {
    const channel = this.channel()
    const ready = this.guard(channel, signal)
    ready()
    // The ticket travels in a ConnectResponse but never replaces this channel's client ID.
    const { clientId } = await rpc(channel, 'ai_chat_ticket', {}, signal, ready)
    ready()
    if (!clientId || clientId === channel.clientId || !/^[a-zA-Z0-9_-]{43}$/.test(clientId)) {
      throw new UserServiceError('invalid-receipt')
    }
    return clientId
  }

  // Only an explicit invitation redemption authorizes a reward request.
  // Sharing, other activities, balance checks and gift views imply no such consent.
  async exchangeInvitation(code: string, signal?: AbortSignal, beforeSend?: Guard): Promise<InvitationReceipt> {
    const channel = this.channel()
    if (!validInvitationCode(code)) throw new UserServiceError(15000)
    const ready = this.guard(channel, signal, beforeSend)
    ready()
    const reply = await rpc(channel, 'exchange_reward', { invitationCode: code }, signal, ready)
    const result = wallet(reply)
    const awards = reply.rewardEntities
    if (channel !== this.active || !result.invitation?.bound || awards?.length !== 1 ||
        !amount(awards[0].coin) || awards[0].voucher !== 0) throw new UserServiceError('unknown-outcome')
    return { coin: result.coin, invitation: result.invitation }
  }

  // Readers approve coin spending only. Never substitute a voucher or
  // prepay a download when they ask to read online.
  async purchase(request: PurchaseRequest, signal?: AbortSignal, beforeSend?: Guard): Promise<PurchaseReceipt> {
    const channel = this.channel()
    const packet = packetBytes(request)
    const ready = this.guard(channel, signal, beforeSend)
    ready()
    const { sourceAddress } = request
    let reply
    try {
      reply = request.kind === 'scene'
        ? await rpc(channel, 'buy_scene', {
            sourceAddress, sceneAccess: user.SceneAccess.Enum.BROWSE, sceneEncryptionData: packet,
          }, signal, ready)
        : await rpc(channel, 'buy_attachment', {
            sourceAddress, useVoucher: false, attachmentEncryptionData: packet,
          }, signal, ready)
    } catch (error) {
      // Only a guard failure or an unambiguous protocol error can prove a refusal.
      if (error instanceof PurchaseBlockedBeforeSend ||
          (error instanceof UserServiceError && typeof error.code === 'number')) throw error
      throw new UserServiceError('unknown-outcome')
    }
    if (channel !== this.active) throw new UserServiceError('unknown-outcome')
    return purchaseReceipt(reply)
  }
}
