import { describe, expect, it, vi } from 'vitest'
import { encode } from '@ipld/dag-cbor'
import { CID } from 'multiformats/cid'
import { sha256 } from 'multiformats/hashes/sha2'
import { NetworkClient } from '../../src/network/client'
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

it('rechecks authorization on the actual UserChannel immediately before stream.send',async()=>{
  const f=clientFixture()
  const peer='12D3KooWBA3FCXd5bLFGejGJZDpLgUZotC2tgetbRSn6NPGUQaoL'
  const endpoint=p2p.Operation.encode({userServer:{peerId:peer,peerAddrs:['/ip4/127.0.0.1/udp/47815/quic-v1/webtransport/certhash/uEiBhWTLVHOsd9r0GnVLaGPxF7Gcw09XRpaNKMaplaeHtXg']}}).finish()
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
