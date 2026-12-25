import { expect, it } from 'vitest'
import { invitationRules, observeInvitationRules } from '../../src/account/browser'
import { p2p } from '../../src/content/schema/user.static.js'

it('uses only signed Operation configuration and drops pending or invalid reward rules',()=>{
  const encoded=(userServer:object)=>p2p.Operation.encode({userServer}).finish()
  observeInvitationRules(encoded({inviterCoin:7.5,inviteeCoin:2,inviterFeedbackDuration:3600}))
  expect(invitationRules.value).toEqual({inviterCoin:7.5,inviteeCoin:2,feedbackDuration:3600})
  observeInvitationRules('pending')
  expect(invitationRules.value).toBeUndefined()
  observeInvitationRules(encoded({}))
  expect(invitationRules.value).toEqual({inviterCoin:0,inviteeCoin:0,feedbackDuration:0})
  observeInvitationRules(encoded({inviteeCoin:-1}))
  expect(invitationRules.value).toBeUndefined()
  observeInvitationRules(encoded({inviterCoin:Infinity}))
  expect(invitationRules.value).toBeUndefined()
  observeInvitationRules(p2p.Operation.encode({}).finish())
  expect(invitationRules.value).toBeUndefined()
  observeInvitationRules(undefined)
  expect(invitationRules.value).toBeUndefined()
})
