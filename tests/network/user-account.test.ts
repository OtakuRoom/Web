import { describe, expect, it, vi } from 'vitest'
import { peerIdFromString } from '@libp2p/peer-id'
import { UserAccountClient } from '../../src/network/user-account'
import { AccountSession } from '../../src/account/session'
import { frameRequest, maxUserMessage, officialOperation, operationEndpoint, readReply } from '../../src/network/user-wire'

import manifest from '../../package.json' with { type: 'json' }
import { user, p2p } from '../../src/content/schema/user.static.js'

const req=user.UserServerRequest
const res=user.UserServerResponse
const signInId='x'.repeat(32)
function account(responses: object[]) {
  const request=vi.fn(async (_:string, bytes:Uint8Array)=>{
    expect(req.decode(bytes)).toBeDefined()
    if (!responses.length) throw Error('Response lost')
    return res.encode(responses.shift()!).finish()
  })
  return { client:new UserAccountClient({openUserChannel:async()=>({request}),peerIdentity:async()=>"fixture-peer"}), request }
}
const login = () => [
  {connectResponse:{clientId:'local-session'}},
  {signInResponse:{userId:'local-user',signInId,coinInfo:{coin:10.5}}},
]

describe('normal UserServer account and purchase wire contract',()=>{
  it('uses the same peer session and typed purchase receipts, with no telemetry or vouchers', async()=>{
    const {client,request}=account([...login(),{pingResponse:{}},{userDetailResponse:{coinInfo:{coin:10.5}}},
      {buyResourceResponse:{coinInfo:{coin:8.5},costCoin:2,encryptionKey:'test-scene'}},
      {buyResourceResponse:{coinInfo:{coin:7.25},costCoin:1.25,encryptionKey:'test-attachment'}},
      {signOutResponse:{}},{disconnectResponse:{}}])
    expect(await client.createTemporary('device')).toEqual({userId:'local-user',signInId,coin:10.5})
    expect(await client.userDetail()).toEqual({coin:10.5})
    const target={sourceAddress:'signed-source',packet:btoa('synthetic')}
    expect(await client.purchase({...target,kind:'scene'})).toEqual({key:'test-scene',coin:8.5,costCoin:2})
    expect(await client.purchase({...target,kind:'attachment'})).toEqual({key:'test-attachment',coin:7.25,costCoin:1.25})
    await client.disconnect()
    const calls=request.mock.calls.map(([method,wire])=>[method,req.decode(wire).toJSON()])
    expect(calls.map(c=>c[0])).toEqual(['connect','sign_in','ping','user_detail','buy_scene','buy_attachment','sign_out','disconnect'])
    expect(calls[0][1]).toMatchObject({connectRequest:{clientVersion:manifest.version}})
    expect(calls[1][1]).toMatchObject({deviceId:'device',clientId:'local-session',signInRequest:{}})
    expect(calls[2][1]).toMatchObject({pingRequest:{}})
    expect(req.decode(request.mock.calls[2][1]).pingRequest?.needUserInfo).toBe(false)
    expect(calls[3][1]).toMatchObject({userDetailRequest:{}})
    expect(calls[4][1]).toMatchObject({buySceneRequest:{sourceAddress:target.sourceAddress,sceneAccess:'BROWSE',sceneEncryptionData:target.packet}})
    expect((req.decode(request.mock.calls[5][1]) as unknown as {buyAttachmentRequest:{useVoucher:boolean}}).buyAttachmentRequest.useVoucher).toBe(false)
    expect(calls[5][1]).toMatchObject({buyAttachmentRequest:{sourceAddress:target.sourceAddress,attachmentEncryptionData:target.packet}})
  })
  it.each([[{errorNotEnoughCoin:true},'not-enough-coin'],[{errorDailyLimitReached:true},'daily-limit'],[{},'unknown-outcome']] as const)('rejects a non-successful purchase receipt',async(response,code)=>{
    const {client,request}=account([...login(),{buyResourceResponse:response}])
    await client.signIn('device',signInId)
    expect(req.decode(request.mock.calls[1][1]).toJSON().signInRequest).toEqual({signInId})
    await expect(client.purchase({kind:'scene',sourceAddress:'signed-source',packet:'YQ=='})).rejects.toHaveProperty('code',code)
    expect(request).toHaveBeenCalledTimes(3)
  })
  it('exchanges only a typed invitation code and validates the authoritative bound receipt',async()=>{
    const own='io2r'+'a'.repeat(26), code='io2r'+'b'.repeat(26)
    const rewardInfo={invitationCode:own,invitedCount:0,hasBoundInvitationCode:false}
    const {client,request}=account([...login(),{pingResponse:{}},{userDetailResponse:{coinInfo:{coin:5},rewardInfo}},
      {exchangeRewardResponse:{coinInfo:{coin:5},rewardInfo:{...rewardInfo,hasBoundInvitationCode:true},rewardEntities:[{}]}}])
    await client.signIn('device',signInId)
    expect(await client.userDetail()).toEqual({coin:5,invitation:{code:own,invitedCount:0,bound:false}})
    expect(await client.exchangeInvitation(code)).toEqual({coin:5,invitation:{code:own,invitedCount:0,bound:true}})
    const [method,bytes]=request.mock.calls[4]
    expect(method).toBe('exchange_reward')
    expect(req.decode(bytes).toJSON().exchangeRewardRequest).toEqual({invitationCode:code})
    const attempted={invitationCode:code,adSmartLinks:['unapproved'],actionRewardId:'share'}
    expect(user.ExchangeRewardRequest.decode(user.ExchangeRewardRequest.encode(attempted).finish()).toJSON()).toEqual({invitationCode:code})
  })
  it.each([{rewardEntities:[]},{rewardEntities:[{coin:1,voucher:2}]},{rewardEntities:[{coin:-1}]},{rewardEntities:[{coin:1},{coin:2}]}])('rejects a malformed invitation award',async({rewardEntities})=>{
    const {client}=account([...login(),{exchangeRewardResponse:{coinInfo:{coin:7},rewardInfo:{invitationCode:'io2r'+'a'.repeat(26),hasBoundInvitationCode:true},rewardEntities}}])
    await client.signIn('device',signInId)
    await expect(client.exchangeInvitation('io2r'+'b'.repeat(26))).rejects.toMatchObject({code:'unknown-outcome'})
  })
  it('obtains a local authenticated identity before making any account RPC', async () => {
    const openUserChannel=vi.fn()
    const peerIdentity=vi.fn().mockResolvedValueOnce('fixture-peer').mockRejectedValueOnce(Error('Unavailable storage'))
    const client=new UserAccountClient({openUserChannel,peerIdentity})
    await expect(client.peerIdentity()).resolves.toBe('fixture-peer')
    await expect(client.peerIdentity()).rejects.toMatchObject({code:'unavailable',beforeSignIn:true})
    expect(openUserChannel).not.toHaveBeenCalled()
  })
  it('reopens only the same saved peer and account without a remote logout or fresh wallet',async()=>{
    const {client,request}=account([...login(),{errorCode:{code:13000}},
      {connectResponse:{clientId:'fresh-session'}},
      {signInResponse:{userId:'local-user',signInId,coinInfo:{coin:10.5}}},
      {pingResponse:{}},{userDetailResponse:{coinInfo:{coin:10.5}}}])
    await client.signIn('device',signInId)
    await expect(client.userDetail()).rejects.toHaveProperty('code',13000)
    await expect(client.reauthenticate('device',signInId,'local-user')).resolves.toMatchObject({userId:'local-user',signInId})
    await expect(client.userDetail()).resolves.toEqual({coin:10.5})
    const calls=request.mock.calls.map(([method,wire])=>[method,req.decode(wire).toJSON()])
    expect(calls.map(c=>c[0])).toEqual(['connect','sign_in','ping','connect','sign_in','ping','user_detail'])
    expect(calls[4][1]).toMatchObject({clientId:'fresh-session',signInRequest:{signInId}})
    expect(calls[5][1]).toMatchObject({clientId:'fresh-session',pingRequest:{}})
  })
  it('refuses recovery for a changed authenticated peer or account receipt',async()=>{
    const peerIdentity=vi.fn().mockResolvedValueOnce('peer-a').mockResolvedValueOnce('peer-b')
    const replies=[...login()]
    const request=vi.fn(async()=>res.encode(replies.shift()!).finish())
    const client=new UserAccountClient({peerIdentity,openUserChannel:async()=>({request})})
    await client.signIn('device',signInId)
    await expect(client.reauthenticate('device',signInId,'local-user')).rejects.toMatchObject({code:'not-signed-in'})
    expect(request).toHaveBeenCalledTimes(2)
    const wrong=account([...login(),{connectResponse:{clientId:'fresh'}},
      {signInResponse:{userId:'wrong-user',signInId,coinInfo:{coin:5}}}])
    await wrong.client.signIn('device',signInId)
    await expect(wrong.client.reauthenticate('device',signInId,'local-user')).rejects.toHaveProperty('code','unknown-outcome')
    await expect(wrong.client.userDetail()).rejects.toHaveProperty('code','not-signed-in')
    expect(wrong.request.mock.calls.map(c=>c[0])).toEqual(['connect','sign_in','connect','sign_in'])
  })
  it('allows creation retry only after a proven pre-sign-in failure', async () => {
    const outdated = account([{errorCode:{code:11000}}])
    await expect(outdated.client.createTemporary('device')).rejects.toMatchObject({code:11000,beforeSignIn:true})
    expect(outdated.request.mock.calls.map(c=>c[0])).toEqual(['connect'])
    const lost = account([{connectResponse:{clientId:'local'}}])
    await expect(lost.client.createTemporary('device')).rejects.toMatchObject({code:'unknown-outcome',beforeSignIn:false})
    expect(lost.request.mock.calls.map(c=>c[0])).toEqual(['connect','sign_in','disconnect'])
  })
  it('a contradictory purchase receipt is never a definite expired-session refusal',async()=>{
    const {client,request}=account([...login(),{errorCode:{code:13000},buyResourceResponse:{coinInfo:{coin:8.5},costCoin:2,encryptionKey:'fixture'}}])
    await client.signIn('device',signInId)
    await expect(client.purchase({kind:'scene',sourceAddress:'signed-source',packet:'YQ=='})).rejects.toHaveProperty('code','unknown-outcome')
    expect(request).toHaveBeenCalledTimes(3)
  })
  it.each([
    {errorNotEnoughCoin:true,encryptionKey:'0123456789abcdef'},
    {errorNotEnoughVoucher:true,costCoin:2},
    {errorDailyLimitReached:true,costVoucher:1},
    {errorNotEnoughCoin:true,costCoin:NaN},
  ])('does not classify conflicting debit evidence as a definite refusal',async response=>{
    const {client,request}=account([...login(),{buyResourceResponse:response}])
    await client.signIn('device',signInId)
    await expect(client.purchase({kind:'scene',sourceAddress:'signed-source',packet:'YQ=='})).rejects.toHaveProperty('code','unknown-outcome')
    expect(request).toHaveBeenCalledTimes(3)
  })
  it('preserves exact historical and conflicting pending purchases while a complete refusal permits a new explicit gesture',async()=>{
    const preflight=[{pingResponse:{}},{userDetailResponse:{coinInfo:{coin:10.5}}}]
    const {client,request}=account([...login(),
      ...preflight,{buyResourceResponse:{}},
      ...preflight,{buyResourceResponse:{errorNotEnoughCoin:true,encryptionKey:'0123456789abcdef'}},
      ...preflight,{buyResourceResponse:{errorNotEnoughCoin:true}},
      ...preflight,{buyResourceResponse:{coinInfo:{coin:10.5},costCoin:0,encryptionKey:'0123456789abcdef'}}])
    const raw=new Map<string,string>()
    const session=new AccountSession({storage:{getItem:async key=>raw.get(key)??null,setItem:async(key,value)=>{raw.set(key,value)}},
      exclusive:action=>action(),newInstallationId:()=> 'device',adapter:()=>client,onState:()=>{}})
    await session.start()
    const target={kind:'scene' as const,sourceAddress:'signed-source',sceneIpfsHash:'cid',packet:'YQ=='}
    const pending=()=>JSON.parse(raw.get('otakuroom-pending-purchases-v1')??'[]')
      .map((entry:string)=>JSON.parse(entry)[2])
    for (const sceneIdentity of ['historical','conflicting']) {
      await expect(session.purchase({...target,sceneIdentity})).rejects.toThrow('unknown')
    }
    expect(pending()).toEqual(['historical','conflicting'])
    await expect(session.purchase({...target,sceneIdentity:'conflicting'})).rejects.toThrow('unknown')
    expect(request.mock.calls.filter(([method])=>method==='buy_scene')).toHaveLength(2)
    await expect(session.purchase({...target,sceneIdentity:'refused'})).rejects.toThrow('denied')
    expect(pending()).toEqual(['historical','conflicting'])
    expect(await session.purchase({...target,sceneIdentity:'refused'})).toBe('0123456789abcdef')
    expect(pending()).toEqual(['historical','conflicting'])
    expect(request.mock.calls.filter(([method])=>method==='buy_scene')).toHaveLength(4)
  })
  it('does not replay an unconfirmed debit or replace an invalid login with a new account',async()=>{
    const {client,request}=account(login())
    await client.signIn('device',signInId)
    await expect(client.purchase({kind:'attachment',sourceAddress:'signed-source',packet:'YQ=='})).rejects.toHaveProperty('code','unknown-outcome')
    expect(request).toHaveBeenCalledTimes(3)
    const invalid=account([{connectResponse:{clientId:'local'}},{errorCode:{code:13003}},{disconnectResponse:{}}])
    await expect(invalid.client.signIn('device',signInId)).rejects.toHaveProperty('code',13003)
    expect(invalid.request.mock.calls.map(c=>c[0])).toEqual(['connect','sign_in','disconnect'])
  })
})
describe('stream framing and signed Operation endpoint selection',()=>{
  it('encodes big-endian lengths and decodes split replies without trusting declared size',async()=>{
    expect([...frameRequest('x',new Uint8Array([9]))]).toEqual([0,0,0,1,120,0,0,0,1,9])
    async function* parts(...xs:number[][]) { for(const x of xs) yield Uint8Array.from(x) }
    expect(await readReply(parts([0],[0,0],[2,1],[9]))).toEqual(Uint8Array.of(1,9))
    await expect(readReply(parts([0,0,0,2,1]))).rejects.toThrow('Incomplete')
    await expect(readReply(parts([0,0,0,1,1,9]))).rejects.toThrow('Unexpected')
    await expect(readReply(parts([0,5,0,0]))).rejects.toThrow('Oversized')
    expect(()=>frameRequest('x',new Uint8Array(maxUserMessage+1))).toThrow()
  })
  it('accepts only WebTransport+certificate hashes tied to the advertised peer',()=>{
    const op=p2p.Operation
    const peer=peerIdFromString(officialOperation.split('/').pop()!).toString()
    const other=peerIdFromString('k51qzi5uqu5diwt9jtoj58nc0scd99g9jo8qruewwx8xyiybpqmdgv4horfgm6').toString()
    const wt='/ip4/127.0.0.1/udp/41001/quic-v1/webtransport'
    const hashed=wt+'/certhash/uEiAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'
    const encode=(peerAddrs:string[])=>op.encode({userServer:{peerId:peer,peerAddrs}}).finish()
    expect(operationEndpoint(encode([hashed])).addresses[0].toString()).toBe(hashed+'/p2p/'+peer)
    expect(()=>operationEndpoint(encode([wt,hashed+'/p2p/'+other,'/ip4/127.0.0.1/tcp/41001']))).toThrow('no browser')
  })
})
