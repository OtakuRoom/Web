import { describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { parse, Root } from 'protobufjs'
import { createHeliaLight } from 'helia/light'
import { createIPNSRecord, IPNSEntry, ipns, RecordsFailedValidationError } from '@helia/ipns'
import { peerIdFromString } from '@libp2p/peer-id'
import { multiaddr } from '@multiformats/multiaddr'
import { encode } from '@ipld/dag-cbor'
import { CID } from 'multiformats/cid'
import { sha256 } from 'multiformats/hashes/sha2'
import { PurchaseBlockedBeforeSend } from '../../src/account/session'
import { NetworkClient } from '../../src/network/client'
import { UserAccountClient } from '../../src/network/user-account'
import { decodeInvitationRules } from '../../src/account/invitation'
import { officialOperation, operationEndpoint } from '../../src/network/user-wire'
import { p2p } from '../../src/content/schema/user.static.js'

const paths = await Promise.all(['old','new','next'].map(async label =>
  '/ipfs/'+CID.createV1(0x55,await sha256.digest(new TextEncoder().encode(label))).toString()))
// This seam represents an already validated Helia result; the real network test
// separately replays a captured, genuinely signed old record from Kubo.
const result = (sequence: bigint, value: string) => ({
  record: {data:encode({Sequence:sequence,Value:new TextEncoder().encode(value)}),sequence:99n},
  value,
})
function clientFixture() {
  const client=new NetworkClient()
  let next=result(1n,paths[0])
  const resolve=vi.fn(async function*(){yield next})
  const readFile=vi.fn(async(path:string)=>new TextEncoder().encode(path))
  Object.assign(client,{start:async()=>{},names:{resolve},readFile})
  return {client,resolve,readFile,record:(sequence:bigint,value:string)=>{next=result(sequence,value)}}
}

describe('fixed signed Operation high-water mark',()=>{
  it('finishes the verified public policy read across a media clear while cancelling ordinary reads of the same CID',async()=>{
    const client=new NetworkClient()
    const observe=vi.fn()
    client.observeOperation(observe)
    const names={resolve:async function*(){yield result(1n,paths[0])}}
    const cat=vi.fn(async function*(){
      yield Uint8Array.of(1)
      client.clearMediaCache()
      yield Uint8Array.of(2)
    })
    Object.assign(client,{start:async()=>{},names,fs:{cat}})
    const body=Uint8Array.of(1,2)
    await expect(client.readOperation()).resolves.toEqual(body)
    expect(observe.mock.calls).toEqual([['pending'],[body]])
    await expect(client.readFile(paths[0],{maxBytes:2})).rejects.toMatchObject({name:'AbortError'})
    expect(cat).toHaveBeenCalledTimes(2)
  })

  it.each(['caller','stop','deadline'])('keeps the %s cancellation on the signed body',async reason=>{
    const client=new NetworkClient()
    const deadline=new AbortController(), caller=new AbortController()
    const timeout=vi.spyOn(AbortSignal,'timeout').mockReturnValue(deadline.signal)
    const observe=vi.fn()
    client.observeOperation(observe)
    const names={resolve:async function*(){yield result(1n,paths[0])}}
    const cat=async function*(){
      if (reason==='stop') await client.stop()
      else if (reason==='deadline') deadline.abort(new DOMException('Expired','TimeoutError'))
      else caller.abort()
      yield Uint8Array.of(1)
    }
    Object.assign(client,{start:async()=>{},names,fs:{cat}})
    try {
      await expect(client.readOperation(caller.signal)).rejects.toMatchObject({name:reason==='deadline'?'TimeoutError':'AbortError'})
      expect(observe.mock.calls).toEqual([['pending'],[undefined]])
      expect(timeout).toHaveBeenCalledWith(30_000)
    } finally {timeout.mockRestore()}
  })

  it('rejects lower sequences and same-sequence conflicting content using the signed CBOR sequence',async()=>{
    const f=clientFixture()
    await expect(f.client.readOperation()).resolves.toEqual(new TextEncoder().encode(paths[0]))
    expect(f.resolve.mock.calls[0]).toEqual([officialOperation.replace('/ipns/',''),expect.objectContaining({validate:true,nocache:true})])
    f.record(2n,paths[1]);await f.client.readOperation()
    f.record(1n,paths[0]);await expect(f.client.readOperation()).rejects.toThrow('previously verified')
    f.record(2n,paths[0]);await expect(f.client.readOperation()).rejects.toThrow('previously verified')
    expect(f.readFile).toHaveBeenCalledTimes(2)
    f.record(2n,paths[1]);await expect(f.client.readOperation()).resolves.toEqual(new TextEncoder().encode(paths[1]))
    f.record(9007199254740993n,paths[2]);await f.client.readOperation()
    f.record(9007199254740992n,paths[0]);await expect(f.client.readOperation()).rejects.toThrow('previously verified')
  })

  it('does not return an older body after a concurrent newer verified record completes',async()=>{
    const f=clientFixture()
    let release!: (value: Uint8Array<ArrayBuffer>)=>void
    f.readFile.mockImplementationOnce(()=>new Promise(resolve=>{release=resolve}))
    const observe=vi.fn();f.client.observeOperation(observe)
    const old=f.client.readOperation()
    await vi.waitFor(()=>expect(f.readFile).toHaveBeenCalledTimes(1))
    f.record(2n,paths[1]);await f.client.readOperation()
    const rejected=expect(old).rejects.toThrow('changed during the read')
    release(new TextEncoder().encode(paths[0]));await rejected
    expect(observe.mock.calls).toEqual([['pending'],['pending'],[new TextEncoder().encode(paths[1])]])
  })

  it('never forgets a newer observed record when its body fails, and rejects recursive Operation pointers',async()=>{
    const f=clientFixture()
    await f.client.readOperation()
    f.record(2n,paths[1]);f.readFile.mockRejectedValueOnce(Error('body unavailable'))
    await expect(f.client.readOperation()).rejects.toThrow('body unavailable')
    f.record(1n,paths[0]);await expect(f.client.readOperation()).rejects.toThrow('previously verified')
    f.record(2n,officialOperation);await expect(f.client.readOperation()).rejects.toThrow('directly identify')
    expect(f.readFile).toHaveBeenCalledTimes(2)
    f.record(2n,paths[1]);await expect(f.client.readOperation()).resolves.toEqual(new TextEncoder().encode(paths[1]))
  })
})

it('publishes no eligible source body while a newer signed head is pending, clears on failure and never restores the old source',async()=>{
  const f=clientFixture()
  const observe=vi.fn();f.client.observeOperation(observe)
  await f.client.readOperation()
  f.record(2n,paths[1])
  f.readFile.mockRejectedValueOnce(Error('body unavailable'))
  await expect(f.client.readOperation()).rejects.toThrow('body unavailable')
  f.record(1n,paths[0]);await expect(f.client.readOperation()).rejects.toThrow('previously verified')
  expect(observe.mock.calls).toEqual([['pending'],[new TextEncoder().encode(paths[0])],['pending'],[undefined],[undefined]])
  f.record(2n,paths[1]);await f.client.readOperation()
  expect(observe).toHaveBeenLastCalledWith(new TextEncoder().encode(paths[1]))
})

const native='12D3KooWJzf2LNWqqmKcKzEhnFRrbit2GnZnjD2B2UmBfEusWdG6'
const peer='12D3KooWBA3FCXd5bLFGejGJZDpLgUZotC2tgetbRSn6NPGUQaoL'
const wt='/ip4/127.0.0.1/udp/47815/quic-v1/webtransport/certhash/uEiDMHvzk-J0XPTmoTjwhuTNeVOv8xcSqLX0dxz-jDOOHcQ/certhash/uEiBfI0Ud4GMHlWnEuo9GrJYIvUjAzJaWc1BsN6PLNAtwnQ'
const webFields={webPeerId:peer,webPeerAddrs:[wt]}
const endpoint=p2p.Operation.encode({userServer:{peerId:native,...webFields}}).finish()

it('keeps native invitation rules but cannot dial legacy addresses, even when they advertise WebTransport',async()=>{
  // Encode with the full test snapshot so the legacy address is really on the wire.
  const root=new Root()
  for(const file of ['../media/fixtures/operation-enums.proto','../../src/content/schema/p2p/common.proto','../media/fixtures/operation.proto']) {
    parse(readFileSync(new URL(file,import.meta.url),'utf8'),root)
  }
  const op=root.lookupType('p2p.Operation')
  const userServer={peerId:native,peerAddrs:[wt+'/p2p/'+native],inviterCoin:7,inviteeCoin:3,inviterFeedbackDuration:3600}
  const legacy=op.encode({userServer}).finish()
  const updated=op.encode({userServer:{...userServer,...webFields}}).finish()
  for(const bytes of [legacy,updated]) {
    expect(decodeInvitationRules(bytes)).toEqual({inviterCoin:7,inviteeCoin:3,feedbackDuration:3600})
    expect(p2p.Operation.decode(bytes).userServer).not.toHaveProperty('peerAddrs')
  }
  expect(operationEndpoint(updated).addresses.map(a=>a.toString())).toEqual([wt+'/p2p/'+peer])
  const f=clientFixture()
  const dial=vi.fn(),getConnections=vi.fn()
  Object.assign(f.client,{peerIdentity:async()=>'local-device',node:{libp2p:{dial,getConnections}}})
  for(const body of [legacy,op.encode({userServer:{...userServer,webPeerId:peer}}).finish(),
    op.encode({userServer:{...userServer,webPeerAddrs:[wt]}}).finish()]) {
    f.readFile.mockResolvedValue(Uint8Array.from(body))
    await expect(new UserAccountClient(f.client).createTemporary('device')).rejects.toMatchObject({code:'unavailable',beforeSignIn:true})
  }
  expect(getConnections).not.toHaveBeenCalled()
  expect(dial).not.toHaveBeenCalled()
})

it('validates real in-memory IPNS signatures and rejects rollback before looking for Web connections',async()=>{
  const memory=createHeliaLight()
  const key=await memory.keychain.generateKey('fixture')
  const cid=CID.createV1(0x55,await sha256.digest(endpoint))
  const sign=(sequence:number)=>createIPNSRecord(key,cid,sequence,60000,{v1Compatible:false})
  let record=await sign(2)
  const names=ipns(memory,{routers:[{get:async()=>IPNSEntry.encode(record),put:async()=>{throw Error('offline only')}}]})
  const client=new NetworkClient({isolated:true,isolatedOperationName:key.publicKey.toCID().toString()})
  const readFile=vi.fn(async()=>endpoint)
  const dial=vi.fn(async(addresses:unknown[])=>({remotePeer:peerIdFromString(peer),remoteAddr:addresses[0]}))
  Object.assign(client,{start:async()=>{},names,readFile,node:{libp2p:{getConnections:()=>[],dial}}})
  try {
    await client.openUserChannel()
    expect(dial.mock.calls[0][0].map(String)).toEqual([wt+'/p2p/'+peer])
    expect(dial).toHaveBeenCalledWith(expect.any(Array),expect.objectContaining({force:true}))
    record=await sign(3)
    record.signatureV2![0]^=1
    await expect(client.openUserChannel()).rejects.toThrow(RecordsFailedValidationError)
    record=await sign(1)
    await expect(client.openUserChannel()).rejects.toThrow('previously verified')
    expect(readFile).toHaveBeenCalledTimes(1)
    expect(dial).toHaveBeenCalledTimes(1)
  } finally { await memory.stop() }
})

it('closes connections with the wrong authenticated peer or certificate address before opening a stream',async()=>{
  const f=clientFixture()
  f.readFile.mockResolvedValue(Uint8Array.from(endpoint))
  const remoteAddr=multiaddr(wt+'/p2p/'+peer)
  const wrongAddr=multiaddr(wt.replace('uEiDM','uEiBM')+'/p2p/'+peer)
  for(const remote of [{remotePeer:peerIdFromString(native),remoteAddr},{remotePeer:peerIdFromString(peer),remoteAddr:wrongAddr}]) {
    const connection={...remote,close:vi.fn(),newStream:vi.fn()}
    const dial=vi.fn(async()=>connection)
    Object.assign(f.client,{node:{libp2p:{getConnections:()=>[{...connection,status:'open',remoteAddr:wrongAddr}],dial}}})
    await expect(f.client.openUserChannel()).rejects.toThrow('transport identity mismatch')
    expect(dial).toHaveBeenCalledTimes(1)
    expect(connection.close).toHaveBeenCalledTimes(1)
    expect(connection.newStream).not.toHaveBeenCalled()
  }
})

it('offers signed WSS then WT in one dial and never replays a sent purchase after losing the reply',async()=>{
  const f=clientFixture()
  const wss='/dns4/user.example/tcp/443/tls/ws'
  const bytes=p2p.Operation.encode({userServer:{...webFields,webPeerAddrs:[wt,wss]}}).finish()
  f.readFile.mockResolvedValue(Uint8Array.from(bytes))
  const {peer:remotePeer,addresses}=operationEndpoint(bytes)
  const stream={send:vi.fn(()=>true),close:vi.fn(),abort:vi.fn(),async *[Symbol.asyncIterator](){throw Error('reply lost')}}
  const newStream=vi.fn(async()=>stream)
  const dial=vi.fn(async()=>({remotePeer,remoteAddr:addresses[1],newStream}))
  const unsigned=multiaddr('/dns4/other.example/tcp/443/wss/p2p/'+peer)
  Object.assign(f.client,{node:{libp2p:{getConnections:()=>[{status:'open',remotePeer,remoteAddr:unsigned}],dial}}})
  const channel=await f.client.openUserChannel()
  await expect(channel.request('buy_scene',Uint8Array.of(1))).rejects.toThrow('reply lost')
  expect(dial).toHaveBeenCalledOnce()
  expect(dial).toHaveBeenCalledWith([wss,wt].map(a=>multiaddr(a+'/p2p/'+peer)),expect.objectContaining({force:true}))
  expect(newStream).toHaveBeenCalledOnce()
  expect(stream.send).toHaveBeenCalledOnce()
})

it('distinguishes a failure to open the stream from failure after calling send', async () => {
  const f = clientFixture()
  const {peer:remotePeer,addresses} = operationEndpoint(endpoint)
  f.readFile.mockResolvedValue(endpoint as Uint8Array<ArrayBuffer>)
  const send = vi.fn(() => { throw Error('send interrupted') })
  const newStream = vi.fn(async () => ({send,abort:vi.fn()}))
  Object.assign(f.client,{node:{libp2p:{getConnections:()=>[{
    status:'open',remotePeer,remoteAddr:addresses[0],newStream,
  }]}}})
  const channel = await f.client.openUserChannel()
  for (const method of ['buy_scene','buy_attachment']) {
    newStream.mockRejectedValueOnce(Error('disconnected'))
    await expect(channel.request(method,Uint8Array.of(1))).rejects.toBeInstanceOf(PurchaseBlockedBeforeSend)
    await expect(channel.request(method,Uint8Array.of(1))).rejects.toThrow('send interrupted')
  }
  newStream.mockRejectedValueOnce(Error('detail unavailable'))
  await expect(channel.request('user_detail',Uint8Array.of(1))).rejects.toThrow('detail unavailable')
  expect(send).toHaveBeenCalledTimes(2)
})

it('cancels an unsent purchase but drains a sent purchase after the view is cancelled', async () => {
  const f=clientFixture()
  f.readFile.mockResolvedValue(endpoint as Uint8Array<ArrayBuffer>)
  const {peer:remotePeer,addresses}=operationEndpoint(endpoint)
  const before=new AbortController()
  const send=vi.fn(()=>true)
  let deliver!:()=>void, fail!:(reason:Error)=>void
  const receipt=new Promise<void>((resolve,reject)=>{deliver=resolve;fail=reject})
  const stream={send,close:vi.fn(),abort:vi.fn((error:Error)=>fail(error)),async *[Symbol.asyncIterator](){await receipt;yield Uint8Array.of(0,0,0,1,7)}}
  const newStream=vi.fn(async()=>stream)
  Object.assign(f.client,{node:{libp2p:{getConnections:()=>[{status:'open',remotePeer,remoteAddr:addresses[0],newStream}]}}})
  const channel=await f.client.openUserChannel()
  const response=channel.request('buy_scene',Uint8Array.of(1),before.signal)
  // The remote receives the frame before navigation. Its response belongs to the account, not the view.
  await vi.waitFor(()=>expect(send).toHaveBeenCalledOnce())
  before.abort();f.client.clearMediaCache();deliver()
  await expect(response).resolves.toEqual(Uint8Array.of(7))
  expect(stream.abort).not.toHaveBeenCalled()
  const cancelled=new AbortController();cancelled.abort()
  await expect(channel.request('buy_scene',Uint8Array.of(2),cancelled.signal)).rejects.toBeInstanceOf(PurchaseBlockedBeforeSend)
  expect(send).toHaveBeenCalledOnce()
})

it('the original purchase budget still bounds a backpressured attachment after the reader leaves', async () => {
  const f=clientFixture()
  f.readFile.mockResolvedValue(endpoint as Uint8Array<ArrayBuffer>)
  const {peer:remotePeer,addresses}=operationEndpoint(endpoint)
  const view=new AbortController(), budget=new AbortController()
  const stream={send:vi.fn(()=>false),close:vi.fn(),abort:vi.fn(),onDrain:vi.fn(({signal}:{signal:AbortSignal})=>new Promise<void>((_,reject)=>{
    signal.addEventListener('abort',()=>reject(signal.reason),{once:true})
  }))}
  const newStream=vi.fn(async()=>stream)
  Object.assign(f.client,{node:{libp2p:{getConnections:()=>[{status:'open',remotePeer,remoteAddr:addresses[0],newStream}]}}})
  const channel=await f.client.openUserChannel()
  const timeout=vi.spyOn(AbortSignal,'timeout').mockReturnValue(budget.signal)
  try {
    const rejected=expect(channel.request('buy_attachment',Uint8Array.of(1),view.signal)).rejects.toThrow('budget exhausted')
    await vi.waitFor(()=>expect(stream.onDrain).toHaveBeenCalledOnce())
    view.abort()
    expect(stream.onDrain.mock.calls[0][0].signal.aborted).toBe(false)
    expect(stream.abort).not.toHaveBeenCalled()
    budget.abort(Error('budget exhausted'))
    await rejected
    expect(timeout).toHaveBeenCalledWith(30_000)
    expect(newStream).toHaveBeenCalledOnce()
    expect(stream.send).toHaveBeenCalledOnce()
    expect(stream.abort).toHaveBeenCalled()
    expect(stream.close).not.toHaveBeenCalled()
  } finally { timeout.mockRestore() }
})

it('rechecks authorization on the actual UserChannel immediately before stream.send',async()=>{
  const f=clientFixture()
  const {peer:remotePeer,addresses}=operationEndpoint(endpoint)
  f.readFile.mockResolvedValue(endpoint as Uint8Array<ArrayBuffer>)
  let allowed=true
  const stream={send:vi.fn(),abort:vi.fn()}
  Object.assign(f.client,{node:{libp2p:{getConnections:()=>[{
    status:'open',remotePeer,remoteAddr:addresses[0],newStream:async()=>{allowed=false;return stream},
  }]}}})
  const channel=await f.client.openUserChannel()
  const guard=()=>{if(!allowed)throw Error('Source revoked')}
  await expect(channel.request('buy_scene',Uint8Array.of(1),undefined,guard)).rejects.toThrow('Source revoked')
  expect(stream.send).not.toHaveBeenCalled()
  expect(stream.abort).toHaveBeenCalledTimes(1)
})
