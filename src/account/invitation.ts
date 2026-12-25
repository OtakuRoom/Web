import { p2p } from '../content/schema/user.static.js'

export const validInvitationCode = (value: unknown): value is string => typeof value==='string' && /^io2r[a-z0-9]{26}$/.test(value)
export type InvitationInfo = {code:string; invitedCount:number; bound:boolean}
export type InvitationRules = {inviterCoin:number; inviteeCoin:number; feedbackDuration:number}

/** Only decode the already verified Operation; absent or invalid configuration stays unavailable. */
export function decodeInvitationRules(bytes:Uint8Array):InvitationRules|undefined {
  try {
    const config=p2p.Operation.decode(bytes).userServer
    if (!config) return undefined
    const {inviterCoin,inviteeCoin,inviterFeedbackDuration}=config
    if (typeof inviterCoin!=='number' || !Number.isFinite(inviterCoin) || inviterCoin<0 ||
        typeof inviteeCoin!=='number' || !Number.isFinite(inviteeCoin) || inviteeCoin<0 ||
        typeof inviterFeedbackDuration!=='number' || !Number.isSafeInteger(inviterFeedbackDuration) ||
        inviterFeedbackDuration<0) return undefined
    return {inviterCoin,inviteeCoin,feedbackDuration:inviterFeedbackDuration}
  } catch { return undefined }
}
