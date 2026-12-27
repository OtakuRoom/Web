import { describe, expect, it, vi } from 'vitest'
import { generateKeyPair } from '@libp2p/crypto/keys'
import { base36 } from 'multiformats/bases/base36'
import { CID } from 'multiformats/cid'
import { sha256 } from 'multiformats/hashes/sha2'
import { PublicationReader } from '../../src/catalog/publications'
import { Root, parse } from 'protobufjs'
import baseProto from '../../src/content/schema/common/base.proto?raw'
import albumProto from '../../src/content/schema/album/album.proto?raw'
import filterProto from '../../src/content/schema/album/filter.proto?raw'
import commonProto from '../../src/content/schema/p2p/common.proto?raw'
import sourceProto from '../../src/content/schema/p2p/source.proto?raw'

const proto = new Root()
for (const schema of [baseProto,albumProto,filterProto,commonProto,sourceProto]) parse(schema,proto)
proto.resolveAll()
const sourceType=proto.lookupType('p2p.Source')

async function fixture(giftAdvertisement: Record<string,unknown>, tagIds: number[] = []) {
  const sourceName = (await generateKeyPair('Ed25519')).publicKey.toCID().toString(base36)
  const bytes = sourceType.encode({name:'Synthetic publisher', publisherName:'Synthetic owner', tagIds, giftAdvertisement}).finish()
  const signedPath = `/ipfs/${CID.createV1(0x55,await sha256.digest(bytes))}`
  let allowed = true
  const network = {resolveName:vi.fn(async()=>signedPath), readFile:vi.fn(async()=>bytes)}
  const reader = new PublicationReader(network,{sourceAllowed:name=>allowed && name===sourceName,decodeScenePackets:()=>new Map()})
  return {sourceName,network,reader,revoke:()=>{allowed=false}}
}

describe('gift inventory in verified Source metadata',()=>{
  it('retains only enabled non-adult, positive-weight HTTPS public domains without fetching ad media',async()=>{
    const {reader,sourceName,network}=await fixture({enabled:true,advertisements:[
      {url:'https://example.com/opaque-path?campaign=synthetic',weight:2,displayMedia:{ipfsHash:'not-read.mov'},note:'not for display'},
      {url:'https://example.org',weight:1},
      {url:'https://example.net',weight:5,r18:true},
      {url:'https://example.net',weight:0},
      {url:'https://example.net',weight:-1},
      {url:'http://example.net',weight:1},
      {url:'https://fixture@example.net',weight:1},
      {url:'https://127.0.0.1',weight:1},
      {url:'https://localhost',weight:1},
      {url:'https://intranet.local',weight:1},
      {url:'https://example.net:444',weight:1},
      {url:'javascript:alert(1)',weight:1},
    ]})
    const result=await reader.readSource(sourceName)
    expect(result.giftAdvertisements).toEqual([{domain:'example.com',weight:2},{domain:'example.org',weight:1}])
    expect(network.readFile).toHaveBeenCalledTimes(1)
  })
  it('never exposes disabled, restricted or no longer authorized inventory',async()=>{
    const advertisement={url:'https://example.com',weight:1}
    const disabled=await fixture({enabled:false,advertisements:[advertisement]})
    expect((await disabled.reader.readSource(disabled.sourceName)).giftAdvertisements).toEqual([])
    const restricted=await fixture({enabled:true,advertisements:[advertisement]},[100])
    await expect(restricted.reader.readSource(restricted.sourceName)).rejects.toThrow('restricted')
    const revoked=await fixture({enabled:true,advertisements:[advertisement]})
    revoked.network.readFile.mockImplementationOnce(async()=>{revoked.revoke();return new Uint8Array()})
    await expect(revoked.reader.readSource(revoked.sourceName)).rejects.toThrow('signed catalog')
  })
})
