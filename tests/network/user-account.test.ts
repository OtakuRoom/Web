import { describe, expect, it, vi } from 'vitest'
import { peerIdFromString } from '@libp2p/peer-id'
import { base64url } from 'multiformats/bases/base64'
import { create } from 'multiformats/hashes/digest'
import { UserAccountClient } from '../../src/network/user-account'
import { AccountSession, type AccountState } from '../../src/account/session'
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
const login = (coin = 10.5) => [
  {connectResponse:{clientId:'local-session'}},
  {signInResponse:{userId:'local-user',signInId,coinInfo:{coin}}},
]

describe('normal UserServer account and purchase wire contract',()=>{
  it('requests a chat ticket without replacing the authenticated channel identity', async () => {
    const {client,request}=account([...login(),{connectResponse:{clientId:'t'.repeat(43)}},
      {pingResponse:{}},{userDetailResponse:{coinInfo:{coin:10}}}])
    await client.signIn('device',signInId)
    expect(await client.chatTicket(new AbortController().signal)).toBe('t'.repeat(43))
    await client.userDetail()
    expect(request.mock.calls[2][0]).toBe('ai_chat_ticket')
    expect(req.decode(request.mock.calls[2][1]).toJSON()).toMatchObject({clientId:'local-session',aiChatCostRequest:{}})
    expect(req.decode(request.mock.calls[3][1]).clientId).toBe('local-session')
  })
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
    const target={kind:'scene' as const,sourceAddress:'signed-source',sceneIpfsHash:'cid',edition:'first',packet:'YQ=='}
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
describe('wallet amount boundaries', () => {
  const scene = { kind: 'scene' as const, sourceAddress: 'signed-source', sceneIdentity: 'one',
    sceneIpfsHash: 'cid', edition: 'first', packet: 'YQ==' }
  const key = '0123456789abcdef'
  const detail = (coin: number) => [{ pingResponse: {} }, { userDetailResponse: { coinInfo: { coin } } }]

  function wallet(replies: object[]) {
    const { client, request } = account(replies)
    const records = new Map<string, string>()
    const states: AccountState[] = []
    const session = new AccountSession({
      storage: {
        getItem: async name => records.get(name) ?? null,
        setItem: async (name, value) => { records.set(name, value) },
      },
      exclusive: run => run(), newInstallationId: () => 'device', adapter: () => client,
      onState: state => { states.push(state) },
    })
    return { client, session, records, state: () => states.at(-1), calls: () => request.mock.calls.map(([name]) => name) }
  }

  it('publishes the chat receipt under the original login and invalidates a later uncertain balance', async () => {
    const ticket = { connectResponse: { clientId: 't'.repeat(43) } }
    const { session, state, calls } = wallet([...login(), ...detail(10.5), ticket, ...detail(9), ticket])
    await session.start()
    const signal = new AbortController().signal
    const send = vi.fn(async () => ({ kind: 'admitted' as const, response: new Response(),
      coin: 9, cost: 1.5, dayCount: 3 }))
    await expect(session.admitChat('other', signal, send)).rejects.toThrow('Account changed')
    await session.admitChat('local-user', signal, send)
    expect(state()).toMatchObject({ status: 'signed-in', coin: 9, lastCost: 1.5 })
    expect(send).toHaveBeenCalledOnce()
    await expect(session.admitChat('local-user', signal, async () => { throw Error('lost') })).rejects.toThrow('lost')
    expect(state()).not.toHaveProperty('coin')
    expect(calls().filter(name => name === 'ai_chat_ticket')).toHaveLength(2)
  })

  it('does not accept an infinite sign-in balance or open a replacement wallet', async () => {
    const { session, state, calls } = wallet([...login(Infinity), { disconnectResponse: {} }])
    await session.start()
    expect(state()).toMatchObject({ status: 'creation-uncertain' })
    expect(calls()).toEqual(['connect', 'sign_in', 'disconnect'])
  })

  it('accepts a zero wallet and free scene, then blocks a negative preflight without losing the grant', async () => {
    const { session, state, calls } = wallet([...login(0), ...detail(0),
      { buyResourceResponse: { coinInfo: { coin: 0 }, costCoin: 0, encryptionKey: key } }, ...detail(-0.25)])
    await session.start()
    expect(state()).toMatchObject({ status: 'signed-in', coin: 0 })
    await expect(session.purchase(scene)).resolves.toBe(key)
    expect(state()).toMatchObject({ coin: 0, lastCost: 0 })
    await expect(session.purchase({ ...scene, kind: 'attachment', packet: 'Yg==' })).rejects.toThrow('unavailable')
    expect(state()).toEqual({ status: 'signed-in', userId: 'local-user', issue: 'invalid-receipt' })
    await expect(session.authorizer(undefined, 'reload')(scene)).resolves.toBe(key)
    expect(calls()).toEqual(['connect', 'sign_in', 'ping', 'user_detail', 'buy_scene', 'ping', 'user_detail'])
  })

  it.each([{ coin: NaN, costCoin: 1 }, { coin: 8, costCoin: -1 }])(
    'retains the hold after an invalid receipt ($coin remaining, $costCoin spent) even after refresh', async ({ coin, costCoin }) => {
      const { session, state, calls } = wallet([...login(), ...detail(10),
        { buyResourceResponse: { encryptionKey: key, coinInfo: { coin }, costCoin } }, ...detail(9)])
      await session.start()
      await expect(session.purchase(scene)).rejects.toThrow('unknown')
      expect(state()).not.toHaveProperty('coin')
      expect(state()).not.toHaveProperty('lastCost')
      await session.refreshBalance()
      expect(state()).toMatchObject({ coin: 9 })
      expect(await session.readingAccess(scene)).toBe('pending')
      await expect(session.purchase(scene)).rejects.toThrow('unknown')
      expect(calls()).toEqual(['connect', 'sign_in', 'ping', 'user_detail', 'buy_scene', 'ping', 'user_detail'])
    },
  )

  it('checks adapter amounts independently before dispatch and after a possible debit', async () => {
    const { client, session, records } = wallet([...login(), ...detail(5)])
    await session.start()
    vi.spyOn(client, 'userDetail').mockResolvedValueOnce({ coin: Infinity })
    const buy = vi.spyOn(client, 'purchase').mockResolvedValueOnce({ key, coin: -1, costCoin: 1 })
    await expect(session.purchase(scene)).rejects.toThrow('unavailable')
    expect(buy).not.toHaveBeenCalled()
    expect(records.has('otakuroom-pending-purchases-v1')).toBe(false)
    await expect(session.purchase(scene)).rejects.toThrow('unknown')
    expect(await session.readingAccess(scene)).toBe('pending')
    await expect(session.purchase(scene)).rejects.toThrow('unknown')
    expect(buy).toHaveBeenCalledTimes(1)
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
  const native=peerIdFromString(officialOperation.split('/').pop()!)
  const peer='12D3KooWBA3FCXd5bLFGejGJZDpLgUZotC2tgetbRSn6NPGUQaoL'
  const wt='/ip4/127.0.0.1/udp/41001/quic-v1/webtransport'
  const pin=(fill:number,code=0x12,length=32)=>'/certhash/'+base64url.encode(create(code,new Uint8Array(length).fill(fill)).bytes)
  const hashed=wt+pin(1)+pin(2)
  const encode=(webPeerAddrs:string[],webPeerId=peer)=>p2p.Operation.encode({
    userServer:{peerId:native.toString(),webPeerId,webPeerAddrs},
  }).finish()

  it('dials only direct Web addresses and binds a missing suffix to the advertised Web peer',()=>{
    const ipv6=hashed.replace('/ip4/127.0.0.1','/ip6/::1')+'/p2p/'+peer
    const dns=hashed.replace('/ip4/127.0.0.1','/dns4/user.example')
    const endpoint=operationEndpoint(encode([wt,hashed,hashed+'/p2p/'+native,ipv6,dns]))
    expect(endpoint.peer.toString()).toBe(peer)
    expect(endpoint.addresses.map(a=>a.toString())).toEqual([hashed+'/p2p/'+peer,ipv6,dns+'/p2p/'+peer])
  })
  it('rejects missing, invalid and native identities, including a different encoding of the same peer',()=>{
    expect(()=>operationEndpoint(p2p.Operation.encode({}).finish())).toThrow('No Web')
    expect(()=>operationEndpoint(encode([]))).toThrow('no browser')
    for(const id of ['', 'bad peer',native.toString(),native.toCID().toString()]) {
      expect(()=>operationEndpoint(encode([hashed],id))).toThrow()
    }
  })
  it('prefers TLS WebSockets on the same Web peer and still accepts WT-only records',()=>{
    const tls='/dns4/user.example/tcp/443/tls/ws'
    const wss='/dns/user.example/tcp/8443/wss/p2p/'+peer
    const sni='/ip4/192.0.2.1/tcp/443/tls/sni/user.example/ws'
    const bind=(addr:string)=>addr+'/p2p/'+peer
    expect(operationEndpoint(encode([hashed,tls,sni])).addresses.map(String))
      .toEqual([bind(tls),bind(sni),bind(hashed)])
    expect(operationEndpoint(encode([wss])).addresses.map(String)).toEqual([wss])
    expect(operationEndpoint(encode([hashed])).addresses.map(String)).toEqual([bind(hashed)])
  })

  it('reserves time for WT even when five distinct WSS dials could consume the whole account timeout',()=>{
    const routes=Array.from({length:5},(_,i)=>'/dns4/user'+i+'.example/tcp/443/wss')
    const mixed=operationEndpoint(encode([routes[0],...routes,hashed,hashed]))
    expect(mixed.addresses.map(String)).toEqual([routes[0],routes[1],hashed].map(a=>a+'/p2p/'+peer))
    expect(operationEndpoint(encode(routes)).addresses).toHaveLength(5)
  })

  it('rejects insecure or malformed WebSockets, relays, wrong peers and invalid rotation pins',()=>{
    const tcp='/dns4/user.example/tcp/443'
    for(const invalid of [
      tcp+'/ws',tcp+'/tls',tcp+'/wss/p2p/'+native,tcp+'/tls/ws/p2p/'+native+'/p2p-circuit/p2p/'+peer,
      tcp+'/wss/http',tcp+'/tls/sni/bad..name/ws',tcp+'/tls/sni/user@host.example/ws',
      '/dns/host@proxy.example/tcp/443/wss','/dns/127.0.0.1/tcp/443/tls/ws',
      '/dns/user.example/tcp/0/wss','/dns/localhost/tcp/443/tls/ws','/ip4/127.0.0.1/tcp/443/ws',
      '/ip4/127.0.0.1/tcp/41001',wt.replace('/webtransport',''),hashed+'/p2p/'+native,
      hashed+'/p2p/'+native+'/p2p-circuit/p2p/'+peer,hashed+'/http',hashed.replace('/41001/','/0/'),
      hashed.replace('/41001/','/NaN/'),hashed.replace('/41001/','/65536/'),
      hashed.replace('/ip4/127.0.0.1','/dns/host@proxy.invalid'),
      hashed.replace('/ip4/127.0.0.1','/dns/host..invalid'),
      wt,wt+pin(1),wt+pin(1)+pin(1),hashed+pin(3),wt+pin(1)+'/certhash/not-a-hash',
      wt+pin(1)+pin(2,0x13),wt+pin(1)+pin(2,0x12,31),
    ]) expect(()=>operationEndpoint(encode([invalid])),invalid).toThrow('no browser')
  })
})
