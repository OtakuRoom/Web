import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { p2p, user } from '../../src/content/schema/user.static.js'
import { encode } from '@ipld/dag-cbor'
import { CID } from 'multiformats/cid'
import { sha256 } from 'multiformats/hashes/sha2'
import { effectScope, nextTick, shallowRef } from 'vue'

const first = 'k51qzi5uqu5diwt9jtoj58nc0scd99g9jo8qruewwx8xyiybpqmdgv4horfgm6'
const second = 'k51qzi5uqu5diawzktwy3wpi6urg11uya4ykceva88yde9j44fzcalo4nspjga'
const album = 'bafybeidb5ab6uyemabuut4zlmmzpbbmdd5vnbopnp6wriwrlqmavplglky'
const signal = () => new AbortController().signal
const policy = (source:p2p.ISourceConfig) => p2p.Operation.encode({source}).finish()

function productionEnv() {
  for(const key of ['VITE_NATIVE_CODEC_TEST','VITE_PREVIEW_ISOLATED','VITE_PUBLIC_METADATA_ONLY','VITE_PREVIEW_SOURCES','VITE_PREVIEW_PEERS','VITE_PREVIEW_SERVER','VITE_TEST_OPERATION']) vi.stubEnv(key,'')
  vi.stubEnv('VITE_NATIVE_CODEC_PRODUCTION','true')
}
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.restoreAllMocks(); vi.doUnmock('../../src/network/client'); vi.doUnmock('../../src/catalog/publications'); vi.doUnmock('../../src/account/browser'); vi.doUnmock('../../src/media/native-scene'); vi.resetModules() })

describe('formal production reading mode', () => {
  it.each([
    ['VITE_NATIVE_CODEC_TEST','true'],
    ['VITE_PREVIEW_ISOLATED','true'],
    ['VITE_PUBLIC_METADATA_ONLY','true'],
    ['VITE_PREVIEW_SOURCES',first],
    ['VITE_TEST_OPERATION',first],
    ['VITE_PREVIEW_PEERS','/ip4/127.0.0.1/udp/1'],
    ['VITE_PREVIEW_SERVER','http://127.0.0.1:1234'],
  ])('does not permit a production build with conflicting %s', async (key,value) => {
    productionEnv()
    vi.stubEnv(key,value)
    const content = await import('../../src/app/runtime')
    expect(content.isProductionReading()).toBe(false)
    expect(content.canReadScenes()).toBe(false)
    expect(await content.loadSourceNames(signal(),true)).toEqual([])
  })

  it('displays only signed policy candidates, rejects an explicit blocked source and drops stale policy on failure', async () => {
    productionEnv()
    const readOperation=vi.fn(async()=>policy({official:[first],great:[second],blockedAdd:[second]}))
    const readSource=vi.fn(async (sourceName:string)=>({sourceName,manifests:[{metaIpfsHash:'manifest'}]}))
    const readAlbums=vi.fn(async()=>[{ipfsHash:album}])
    const readScenes=vi.fn(async()=>[])
    vi.doMock('../../src/network/client',()=>({NetworkClient:class {
      clearMediaCache=vi.fn()
      constructor(options:unknown){expect(options).toEqual({})}
      observer?: (body:Uint8Array | undefined)=>void
      observeOperation(fn: (body:Uint8Array | undefined)=>void){this.observer=fn}
      async readOperation(){
        try {const result=await readOperation();this.observer?.(result);return result}
        catch(error){this.observer?.(undefined);throw error}
      }
    }}))
    vi.doMock('../../src/catalog/publications',()=>({createPublicationReader:(_network:unknown,options:{sourceAllowed:(s:string)=>boolean})=>{
      expect(options.sourceAllowed(first)).toBe(true)
      return {readSource,readAlbums,readScenes,clearArtwork:vi.fn()}
    }}))
    const content=await import('../../src/app/runtime')
    expect(content.isProductionReading()).toBe(true)
    expect(content.canReadScenes()).toBe(true)
    expect(content.previewSourceNames()).toEqual([])
    expect(await content.loadSourceNames(signal(),true)).toEqual([first])
    await expect(content.loadSourceSummary(first,signal())).resolves.toMatchObject({sourceName:first})
    await expect(content.loadSourceSummary(second,signal())).rejects.toThrow('catalog')
    await expect(content.loadAlbum(album,second,signal())).rejects.toThrow('catalog')
    expect(readSource).toHaveBeenCalledTimes(1)
    readOperation.mockResolvedValueOnce(policy({official:[first,second],blockedViewAndAdd:[first]}))
    expect(await content.loadSourceNames(signal(),true)).toEqual([second])
    expect(content.sourceCatalogRevision.value).toBe(1)
    await expect(content.loadSourceSummary(first,signal())).rejects.toThrow('catalog')
    readOperation.mockRejectedValueOnce(new Error('Expired or invalid signed Operation'))
    await expect(content.loadSourceNames(signal(),true)).rejects.toThrow('Expired or invalid')
    expect(content.previewSourceNames()).toEqual([])
    expect(content.sourceCatalogRevision.value).toBe(2)
    readOperation.mockResolvedValueOnce(policy({official:[second],blockedViewAndAdd:[second]}))
    await expect(content.loadAlbum(album,undefined,signal())).rejects.toThrow('not listed')
    expect(readSource).toHaveBeenCalledTimes(1)
  })
})

it('uses a single verified Operation for all source groups and hides the catalog during a replacement',async()=>{
  productionEnv()
  const clearMediaCache=vi.fn()
  let observe!: (body:Uint8Array|'pending'|undefined)=>void
  const readOperation=vi.fn(async()=>{const body=policy({official:[first],great:[first,second]});observe(body);return body})
  vi.doMock('../../src/network/client',()=>({NetworkClient:class {
    clearMediaCache=clearMediaCache
    observeOperation(fn:typeof observe){observe=fn}
    readOperation=readOperation
  }}))
  const content=await import('../../src/app/runtime')
  expect(await content.loadSourceNames(signal(),true)).toEqual([first,second])
  expect(content.previewSourceNames('official')).toEqual([first])
  expect(content.previewSourceNames('great')).toEqual([second])
  expect(readOperation).toHaveBeenCalledTimes(1)

  observe('pending')
  expect(content.previewSourceNames()).toEqual([])
  expect(content.previewSourceNames('official')).toEqual([])
  expect(content.previewSourceNames('great')).toEqual([])
  // Regrouping without a change to the eligible source list does not interrupt the reader.
  observe(policy({official:[first,second]}))
  expect(content.previewSourceNames('official')).toEqual([first,second])
  expect(content.previewSourceNames('great')).toEqual([])
  expect(content.sourceCatalogRevision.value).toBe(0)
  expect(clearMediaCache).not.toHaveBeenCalled()

  observe(policy({official:[first],great:[second],blockedViewAndAdd:[first]}))
  expect(content.previewSourceNames('official')).toEqual([])
  expect(content.previewSourceNames('great')).toEqual([second])
  expect(content.sourceCatalogRevision.value).toBe(1)
  expect(clearMediaCache).toHaveBeenCalledTimes(1)
  observe(undefined)
  expect(content.previewSourceNames()).toEqual([])
  expect(content.previewSourceNames('great')).toEqual([])
  expect(clearMediaCache).toHaveBeenCalledTimes(2)
  const {accountRevision}=await import('../../src/account/browser')
  accountRevision.value++
  expect(clearMediaCache).toHaveBeenCalledTimes(3)
})

describe('real account preflight fixture', () => {
  let Real: typeof import('../../src/network/client').NetworkClient
  beforeEach(async () => {
    productionEnv()
    // Prepare the actual network module after each case's module reset.
    const { NetworkClient } = await vi.importActual<typeof import('../../src/network/client')>('../../src/network/client')
    Real = NetworkClient
  })

  it.each([true,false])('rechecks source after real account preflight reauthentication reads the next verified Operation (revoked: %s)',async revoked=>{
    const {AccountSession}=await import('../../src/account/session')
    const {UserAccountClient}=await import('../../src/network/user-account')
    const paths=await Promise.all(['old','new'].map(async label=>'/ipfs/'+CID.createV1(0x55,await sha256.digest(new TextEncoder().encode(label))).toString()))
    const old=policy({official:[first]})
    const next=policy({official:[first],blockedViewAndAdd:revoked?[first]:[]})
    let index=0, expire=false
    const network=new Real()
    // The Helia seam supplies already-validated signed record data; the real
    // Kubo test separately verifies signatures and rejects replayed old records.
    Object.assign(network,{start:async()=>{},peerIdentity:async()=> 'synthetic-peer',
      names:{resolve:async function*(){yield {record:{data:encode({Sequence:BigInt(index+1)})},value:paths[index]}}},
      readFile:async(path:string)=>path===paths[0]?old:next})
    const wire:string[]=[]
    const encodeReply=(response:object)=>user.UserServerResponse.encode(response).finish()
    Object.assign(network,{openUserChannel:async()=>{
      await network.readOperation()
      return {request:async(method:string,_packet:Uint8Array,_signal?:AbortSignal,guard?:()=>void)=>{
        guard?.()
        wire.push(method)
        if(method==='connect')return encodeReply({connectResponse:{clientId:'session-'+index}})
        if(method==='sign_in')return encodeReply({signInResponse:{userId:'synthetic-user',signInId:'x'.repeat(32),coinInfo:{coin:100}}})
        if(method==='ping'){
          if(expire){expire=false;index=1;return encodeReply({errorCode:{code:13000}})}
          return encodeReply({pingResponse:{}})
        }
        if(method==='user_detail')return encodeReply({userDetailResponse:{coinInfo:{coin:100}}})
        if(method==='buy_scene')return encodeReply({buyResourceResponse:{encryptionKey:'0123456789abcdef',coinInfo:{coin:99},costCoin:1,costVoucher:0}})
        throw Error('Unexpected RPC')
      }}
    }})
    const account=new UserAccountClient(network)
    const storage=new Map<string,string>()
    const state=shallowRef<import('../../src/account/session').AccountState>({status:'idle'})
    const session=new AccountSession({storage:{getItem:async key=>storage.get(key)??null,setItem:async(key,v)=>{storage.set(key,v)}},
      exclusive:action=>action(),newInstallationId:()=> 'synthetic-device',adapter:()=>account,onState:value=>{state.value=value}})
    const configurePersonalAccount = vi.fn()
    vi.doMock('../../src/account/browser',()=>({accountState:state,accountRevision:shallowRef(0),accountSession:session,installAccountAdapter:()=>{},observeInvitationRules:()=>{},configurePersonalAccount}))
    vi.doMock('../../src/network/client',()=>({NetworkClient:function(){return network}}))
    const access={edition:'album-1',sourceAddress:first,sceneIdentity:'synthetic-scene',sceneIpfsHash:album,sceneEncryptionData:'AQID',sceneKind:0}
    vi.doMock('../../src/catalog/publications',()=>({createPublicationReader:()=>({createNativeSceneAccess:()=>access,clearArtwork:vi.fn()})}))
    const protectedBody=vi.fn()
    let target = {edition:'album-1',sourceAddress:first,sceneIdentity:access.sceneIdentity,sceneIpfsHash:album,packet:'AQID'}
    vi.doMock('../../src/media/native-scene',()=>({decodeScenePackets:()=>new Map(),loadNativeScene:async({authorize}:{authorize: (request:import('../../src/account/session').PurchaseRequest)=>Promise<string>})=>{
      await authorize({kind:'scene',...target})
      protectedBody()
      return {layout:'stack',actions:[]}
    }}))
    const content=await import('../../src/app/runtime')
    await content.initializeConfiguredAccount()
    expect(configurePersonalAccount).toHaveBeenCalledExactlyOnceWith(true)
    expect(await content.loadSourceNames(signal(),true)).toEqual([first])
    expect(state.value).toMatchObject({status:'signed-in',coin:100})
    expire=true
    const result=content.loadSceneContent({} as Parameters<typeof content.loadSceneContent>[0],signal())
    if(revoked){
      await expect(result).rejects.toThrow('policy refused')
      expect(wire.filter(x=>x==='buy_scene')).toHaveLength(0)
      expect(protectedBody).not.toHaveBeenCalled()
      expect(content.previewSourceNames()).toEqual([])
      expect(storage.has('otakuroom-pending-purchases-v1')).toBe(false)
    }else{
      await expect(result).resolves.toMatchObject({layout:'stack'})
      expect(wire.filter(x=>x==='buy_scene')).toHaveLength(1)
      expect(protectedBody).toHaveBeenCalledTimes(1)
      expect(content.previewSourceNames()).toEqual([first])

      // A cached scene may outlive the network connection, never its verified
      // source, issued grant or exact target. No extra Operation poll or RPC.
      const calls = vi.spyOn(network, 'readOperation')
      const view = {} as Parameters<typeof content.loadSceneContent>[0]
      const reload = () => content.loadSceneContent(view,signal(),'reload')
      const sent = [...wire]
      vi.stubGlobal('navigator', {onLine:false})
      await expect(reload()).resolves.toMatchObject({layout:'stack'})
      expect(protectedBody).toHaveBeenCalledTimes(2)
      await expect(content.loadSceneContent(view,signal(),'scene')).rejects.toThrow('connection')
      const original = target
      for (const wrong of [{sourceAddress:second},{sceneIdentity:'different'},{sceneIpfsHash:'other'}]) {
        target = {...original,...wrong}
        await expect(reload()).rejects.toThrow('policy refused')
      }
      target = {...original,packet:'BAUG'}
      await expect(reload()).rejects.toThrow()
      target = original
      session.revokeReadingGrants(first)
      await expect(reload()).rejects.toThrow()
      expect(calls).not.toHaveBeenCalled()
      expect(wire).toEqual(sent)
      vi.stubGlobal('navigator', {onLine:true})
      await expect(reload()).rejects.toThrow()
      expect(calls).toHaveBeenCalledTimes(1)
      expect(wire).toEqual(sent)
    }
    expect(wire.filter(x=>x==='sign_in')).toHaveLength(2)
  })
})

it('keeps a scene receipt when the network drops before separate attachment consent', async () => {
  productionEnv()
  const { AccountSession, MissingAuthorization } = await import('../../src/account/session')
  const login = { userId: 'synthetic', signInId: 'x'.repeat(32), coin: 10 }
  const state = shallowRef<import('../../src/account/session').AccountState>({ status: 'idle' })
  const storage = new Map<string, string>()
  const purchase = vi.fn(async () => ({ key: '0123456789abcdef', coin: 9, costCoin: 1 }))
  const session = new AccountSession({
    exclusive: task => task(), newInstallationId: () => 'synthetic',
    storage: { getItem: async key => storage.get(key) ?? null, setItem: async (key, value) => { storage.set(key, value) } },
    onState: value => { state.value = value },
    adapter: () => ({
      peerIdentity: async () => 'synthetic', disconnect: async () => {}, userDetail: async () => ({ coin: 10 }),
      createTemporary: async () => login, signIn: async () => login, reauthenticate: async () => login, purchase,
    }),
  })
  vi.doMock('../../src/account/browser', () => ({
    accountState: state, accountRevision: shallowRef(0), accountSession: session, observeInvitationRules: vi.fn(),
  }))
  let observe!: (body: Uint8Array | undefined) => void
  let dropped = false
  const readOperation = vi.fn(async () => {
    if (dropped) { observe(undefined); throw new DOMException('Late poll', 'TimeoutError') }
    observe(policy({ official: [first] }))
  })
  vi.doMock('../../src/network/client', () => ({ NetworkClient: class {
    clearMediaCache = vi.fn()
    observeOperation(fn: typeof observe) { observe = fn }
    readOperation = readOperation
  }}))
  const access = { edition: 'album-1', sourceAddress: first, sceneIdentity: 'film', sceneIpfsHash: album, sceneEncryptionData: 'AQID' }
  vi.doMock('../../src/catalog/publications', () => ({ createPublicationReader: () => ({
    createNativeSceneAccess: () => access, clearArtwork: vi.fn(),
  }) }))
  type Options = Parameters<typeof import('../../src/media/native-scene').loadNativeScene>[0]
  vi.doMock('../../src/media/native-scene', () => ({ decodeScenePackets: vi.fn(), loadNativeScene: async ({ authorize }: Options) => {
    await authorize({ ...access, kind: 'scene', packet: 'AQID' })
    dropped = purchase.mock.calls.length === 1 && readOperation.mock.calls.length === 1
    await authorize({ ...access, kind: 'attachment', packet: 'BAUG' })
    return { layout: 'video', actions: [] }
  } }))
  await session.start()
  const content = await import('../../src/app/runtime')
  const read = (intent: 'scene' | 'reload' | 'attachment') => content.loadSceneContent(
    {} as Parameters<typeof content.loadSceneContent>[0], signal(), intent)
  await expect(read('scene')).rejects.toMatchObject({ kind: 'attachment' })
  expect(readOperation).toHaveBeenCalledTimes(1)
  expect(await session.readingAccess(access)).toBe('authorized')
  dropped = false
  await expect(read('reload')).rejects.toBeInstanceOf(MissingAuthorization)
  expect(purchase).toHaveBeenCalledTimes(1)
  await expect(read('attachment')).resolves.toMatchObject({ layout: 'video' })
  expect(purchase).toHaveBeenCalledTimes(2)
  expect(purchase).toHaveBeenNthCalledWith(2, expect.objectContaining({ kind: 'attachment' }), expect.anything(), expect.any(Function))
  expect(readOperation).toHaveBeenCalledTimes(4)
})

it.each(['revocation','invalid policy','account change','leave'])('holds paid video ranges across a pending signed policy, ending on %s',async ending=>{
  productionEnv()
  let observe!: (body:Uint8Array|'pending'|undefined)=>void
  const same=policy({official:[first]})
  const bytes=new Uint8Array([0x1a,0x45,0xdf,0xa3])
  const readFileRange=vi.fn(async()=>bytes)
  const readOperation=vi.fn(async()=>{observe(same);return same})
  vi.doMock('../../src/network/client',()=>({NetworkClient:class {
    clearMediaCache=vi.fn()
    observeOperation(fn:typeof observe){observe=fn}
    readOperation=readOperation
    statFile=async()=>({size:64n,cid:album})
    readFileRange=readFileRange
  }}))
  const authorize=vi.fn(async()=> '0123456789abcdef')
  const accountRevision=shallowRef(0)
  vi.doMock('../../src/account/browser',()=>({accountState:shallowRef({status:'signed-in'}),accountRevision,
    accountSession:{authorizer:()=>authorize},observeInvitationRules:()=>{}}))
  const access={edition:'album-1',sourceAddress:first,sceneIdentity:'video',sceneIpfsHash:album,packet:'AQID'}
  const clearArtwork=vi.fn()
  vi.doMock('../../src/catalog/publications',()=>({createPublicationReader:()=>({createNativeSceneAccess:()=>access,clearArtwork})}))
  type Options=Parameters<typeof import('../../src/media/native-scene').loadNativeScene>[0]
  vi.doMock('../../src/media/native-scene',()=>({decodeScenePackets:vi.fn(),loadNativeScene:async({authorize,video}:Options)=>{
    await authorize({...access,kind:'scene'})
    await authorize({...access,kind:'attachment'})
    return {layout:'video',actions:[{id:'one',video:video!.open('movie.webm',64,'video/webm')}]}
  }}))
  const content=await import('../../src/app/runtime')
  const reader=new AbortController()
  const scene=await content.loadSceneContent({} as Parameters<typeof content.loadSceneContent>[0],reader.signal,'attachment')
  const video=scene.actions[0].video!
  expect(await video.read(0,4,signal())).toEqual(bytes)

  // No requests before the new policy, and no delivery of bytes that arrived during verification.
  for (const inFlight of [false,true]) {
    const count=readFileRange.mock.calls.length
    if(inFlight) readFileRange.mockImplementationOnce(async()=>{observe('pending');return bytes})
    else observe('pending')
    const settled=vi.fn()
    const pending=video.read(4,4,signal())
    void pending.then(settled,settled)
    await new Promise(resolve=>setTimeout(resolve,0))
    expect(readFileRange).toHaveBeenCalledTimes(count+Number(inFlight))
    expect(settled).not.toHaveBeenCalled()
    observe(same)
    await expect(pending).resolves.toEqual(bytes)
    expect(readFileRange).toHaveBeenCalledTimes(count+1)
  }
  observe('pending')
  for(const name of ['AbortError','TimeoutError']) {
    const seek=new AbortController()
    const cancelled=video.read(8,4,seek.signal)
    seek.abort(new DOMException('stopped',name))
    await expect(cancelled).rejects.toBe(seek.signal.reason)
  }
  expect(clearArtwork).not.toHaveBeenCalled()
  const revoked=video.read(8,4,signal())
  if(ending==='revocation') observe(policy({official:[second]}))
  if(ending==='invalid policy') observe(undefined)
  if(ending==='account change') accountRevision.value++
  if(ending==='leave') reader.abort()
  await expect(revoked).rejects.toThrow()
  expect(clearArtwork).toHaveBeenCalledTimes(ending==='leave'?0:1)
  observe(same)
  await expect(video.read(8,4,signal())).rejects.toThrow()
  expect(readFileRange).toHaveBeenCalledTimes(3)
  expect(readOperation).toHaveBeenCalledTimes(2)
  expect(authorize).toHaveBeenCalledTimes(2)
})

it('does not clear a newer catalog when an older concurrent read fails after its replacement',async()=>{
  productionEnv()
  let observe!: (body:Uint8Array)=>void
  let rejectOld!: (reason:Error)=>void
  const readOperation=vi.fn(async()=>{const body=policy({official:[first]});observe(body);return body})
  vi.doMock('../../src/network/client',()=>({NetworkClient:class {
    clearMediaCache=vi.fn()
    observeOperation(fn:typeof observe){observe=fn}
    readOperation=readOperation
  }}))
  const content=await import('../../src/app/runtime')
  expect(await content.loadSourceNames(signal(),true)).toEqual([first])
  readOperation.mockImplementationOnce(()=>new Promise((_,reject)=>{rejectOld=reject}))
  const old=content.loadSourceNames(signal(),true)
  await vi.waitFor(()=>expect(readOperation).toHaveBeenCalledTimes(2))
  // A concurrent account Operation read has already verified and published B.
  observe(policy({official:[second]}))
  const failure=expect(old).rejects.toThrow('Operation changed during the read')
  rejectOld(Error('Operation changed during the read'));await failure
  expect(content.previewSourceNames()).toEqual([second])
  expect(await content.loadSourceNames(signal())).toEqual([second])
})

describe('verified multi-manifest sources', () => {
  const timeout = new DOMException('Read timed out', 'TimeoutError')
  async function fixture() {
    productionEnv()
    let publish!: (body: Uint8Array) => void
    vi.doMock('../../src/network/client', () => ({NetworkClient: class {
      clearMediaCache = vi.fn()
      observeOperation(fn: typeof publish) { publish = fn }
      async readOperation() { publish(policy({official:[first], great:[second]})) }
    }}))
    const manifests = ['a', 'b', 'c'].map(metaIpfsHash => ({metaIpfsHash}))
    const summary = (sourceName: string) => ({sourceName, signedPath: 'v1', manifests})
    const readSource = vi.fn(async (name: string, _signal: AbortSignal, previous?: ReturnType<typeof summary>) =>
      previous?.sourceName === name ? previous : summary(name))
    const entry = Object.freeze({ipfsHash:album})
    const readAlbums = vi.fn(async (_source: unknown, hash: string) => hash === 'a' ? [entry] : [{ipfsHash:hash}])
    const readScenes = vi.fn(async (): Promise<{identity:string}[]> => [])
    vi.doMock('../../src/catalog/publications', () => ({
      createPublicationReader: () => ({readSource, readAlbums, readScenes, clearArtwork:vi.fn()}),
    }))
    const content = await import('../../src/app/runtime')
    await content.loadSourceNames(signal())
    const calls = () => readAlbums.mock.calls.map(([,hash]) => hash)
    return {content, readSource, readAlbums, readScenes, calls, publish, entry, manifests}
  }

  it('always resolves the signed path and only reuses a source verified by this reader', async () => {
    const {PublicationReader} = await import('../../src/catalog/publications')
    const {p2p} = await import('../../src/content/schema/publication.static.js')
    const resolveName = vi.fn(async () => '/ipfs/v1')
    const readFile = vi.fn(async () => p2p.Source.encode({name:'Original'}).finish())
    let allowed = true
    const reader = new PublicationReader({resolveName, readFile}, {sourceAllowed:() => allowed, decodeScenePackets:() => new Map()})
    const source = await reader.readSource(first)
    readFile.mockRejectedValue(timeout)
    await expect(reader.readSource(first, signal(), source)).resolves.toBe(source)
    expect(resolveName).toHaveBeenCalledTimes(2)
    expect(readFile).toHaveBeenCalledTimes(1)
    await expect(reader.readSource(first, signal(), {...source})).rejects.toBe(timeout)
    await expect(reader.readSource(second, signal(), source)).rejects.toBe(timeout)
    resolveName.mockResolvedValueOnce('/ipfs/v2')
    await expect(reader.readSource(first, signal(), source)).rejects.toBe(timeout)
    resolveName.mockRejectedValueOnce(timeout)
    await expect(reader.readSource(first, signal(), source)).rejects.toBe(timeout)
    const stop = new AbortController()
    resolveName.mockImplementationOnce(async () => { stop.abort(); return source.signedPath })
    await expect(reader.readSource(first, stop.signal, source)).rejects.toMatchObject({name:'AbortError'})
    resolveName.mockImplementationOnce(async () => { allowed = false; return source.signedPath })
    await expect(reader.readSource(first, signal(), source)).rejects.toThrow('catalog')
    expect(readFile).toHaveBeenCalledTimes(4)
  })

  it('opens a late directory before optional ratings and verifies its signed page again on repeat', async () => {
    productionEnv()
    const {generateKeyPair, publicKeyToProtobuf} = await import('@libp2p/crypto/keys')
    const {album: schema, p2p} = await import('../../src/content/schema/publication.static.js')
    const key = await generateKeyPair('Ed25519')
    const text = new TextEncoder()
    const files = new Map<string, Uint8Array>()
    async function store(bytes: Uint8Array) {
      const id = CID.createV1(0x55, await sha256.digest(bytes)).toString()
      files.set(id, bytes)
      return id
    }
    const manifests = []
    for (const identity of ['a', 'b', 'c', 'd']) {
      const ipfsHash = identity === 'd' ? album : await store(text.encode(identity))
      const metaIpfsHash = await store(schema.AlbumMetaList.encode({albums: [{
        identity, ipfsHash, version: 1, publicKey: publicKeyToProtobuf(key.publicKey),
        signature: await key.sign(text.encode(identity)), ipfsHashSignature: await key.sign(text.encode(ipfsHash + '@1')),
      }]}).finish())
      const extendIpfsHash = await store(schema.AlbumExtendList.encode({albums: [{identity, rating: 4, ratingNum: 2}]}).finish())
      manifests.push({sourceAddress: first, metaIpfsHash, extendIpfsHash})
    }
    const head = '/ipfs/' + await store(p2p.Source.encode({manifests}).finish())
    const directory = '/ipfs/' + album + '/scene_meta_list'
    files.set(directory, schema.SceneMetaList.encode({scenes: [{identity: 's', version: 1, ipfsHash: album}]}).finish())
    const reads: string[] = []
    const resolveName = vi.fn(async () => head)
    let publish!: (body: Uint8Array) => void
    vi.doMock('../../src/network/client', () => ({NetworkClient: class {
      clearMediaCache = vi.fn()
      observeOperation(fn: typeof publish) { publish = fn }
      async readOperation() { publish(policy({official:[first]})) }
      resolveName = resolveName
      async readFile(path: string) {
        reads.push(path)
        return files.get(path === head ? head.slice(6) : path)!
      }
    }}))
    const {loadAlbum, loadSource} = await import('../../src/app/runtime')
    const open = () => loadAlbum(album, first, signal())
    const view = await open()
    expect(view.scenes[0].identity).toBe('s')
    expect(reads).toEqual([head, ...manifests.map(m => m.metaIpfsHash), directory])
    await expect(view.loadRating!(signal())).resolves.toMatchObject({rating: 4, ratingNum: 2})
    expect(reads.at(-1)).toBe(manifests[3].extendIpfsHash)
    expect((await loadSource(first, signal())).albums.map(item => item.rating)).toEqual([4, 4, 4, 4])
    reads.length = 0
    resolveName.mockClear()
    await open()
    expect(resolveName).toHaveBeenCalledTimes(1)
    expect(reads).toEqual([head, manifests[3].metaIpfsHash, directory])
    const target = manifests[3].metaIpfsHash
    const modified = schema.AlbumMetaList.decode(files.get(target)!)
    modified.albums[0].version = 2
    files.set(target, schema.AlbumMetaList.encode(modified).finish())
    await expect(open()).rejects.toThrow('signature')
    publish(policy({official:[second]}))
    await expect(view.loadRating!(signal())).rejects.toThrow('catalog')
    expect(reads.at(-1)).toBe(target)
  })

  it('scopes each position hint to a signed path, authorized source and catalog generation', async () => {
    const {content, readSource, readAlbums, calls, publish, manifests, entry} = await fixture()
    readAlbums.mockResolvedValueOnce([]).mockResolvedValueOnce([entry])
    await content.loadAlbum(album, first, signal())
    readSource.mockResolvedValueOnce({sourceName:first, signedPath:'v2', manifests})
    await content.loadAlbum(album, first, signal())
    await content.loadAlbum(album, second, signal())
    publish(policy({official:[first]}))
    await content.loadAlbum(album, first, signal())
    expect(calls()).toEqual(['a', 'b', 'a', 'a', 'a'])
  })

  it('does not fall through to a later identity when the known manifest stalls', async () => {
    const {content, readAlbums, readScenes, entry, calls} = await fixture()
    readAlbums.mockResolvedValueOnce([]).mockResolvedValueOnce([entry])
    await content.loadAlbum(album, first, signal())
    const laterEdition = {...entry, identity: 'different'}
    readAlbums.mockRejectedValueOnce(timeout).mockRejectedValueOnce(timeout).mockResolvedValueOnce([laterEdition])
    await expect(content.loadAlbum(album, first, signal())).rejects.toBe(timeout)
    expect(calls()).toEqual(['a', 'b', 'b', 'b'])
    expect(readScenes).toHaveBeenCalledTimes(1)
  })

  it.each(['source', 'manifest'])('a source-less lookup forgets a rejected %s before continuing', async failure => {
    const {content, readSource, readAlbums} = await fixture()
    const {rememberSource, saveDirectory, savedPreview, takeDirectory} = await import('../../src/catalog/snapshots')
    const views = await Promise.all([first, second].map(name => content.loadSource(name, signal())))
    for (const view of views) rememberSource(view.source)
    saveDirectory('/search', views)
    if (failure === 'source') readSource.mockRejectedValueOnce(Error('Source is restricted.'))
    else readAlbums.mockRejectedValueOnce(Error('Invalid album publication signature.'))
    const result = await content.loadAlbum(album, undefined, signal())
    expect(result.source.sourceName).toBe(second)
    expect(savedPreview(first, '/source/view/' + first)).toBeUndefined()
    expect(savedPreview(second, '/source/view/' + second)).toEqual({source: views[1].source})
    vi.stubGlobal('navigator', { onLine: false })
    expect([...takeDirectory('/search')!.keys()]).toEqual([second])
  })

  it.each(['rejected', 'timeout', 'cancelled'])('binds a source-less scene directory %s to its matched publisher', async verdict => {
    const {content, readScenes} = await fixture()
    const {rememberSource, saveDirectory, savedPreview, takeDirectory} = await import('../../src/catalog/snapshots')
    const views = await Promise.all([first, second].map(name => content.loadSource(name, signal())))
    for (const view of views) rememberSource(view.source)
    saveDirectory('/search', views)
    const active = new AbortController()
    readScenes.mockImplementation(async () => {
      if (verdict === 'cancelled') active.abort()
      throw verdict === 'timeout' ? timeout : Error('Duplicate scene identity.')
    })
    await expect(content.loadAlbum(album, undefined, active.signal)).rejects.toBeDefined()
    expect(readScenes).toHaveBeenCalledTimes(verdict === 'timeout' ? 2 : 1)
    const keep = verdict !== 'rejected'
    expect(!!savedPreview(first, '/source/view/' + first)).toBe(keep)
    expect(savedPreview(second, '/source/view/' + second)).toEqual({source: views[1].source})
    vi.stubGlobal('navigator', { onLine: false })
    expect([...takeDirectory('/search')!.keys()]).toEqual(keep ? [first, second] : [second])
  })

  it('a newly signed head invalidates old pages even if every new manifest times out', async () => {
    const {content, readSource, readAlbums, manifests} = await fixture()
    const {rememberSource, saveDirectory, savedPreview, takeDirectory} = await import('../../src/catalog/snapshots')
    const previous = await content.loadSource(first, signal())
    const link = '/source/view/' + first
    rememberSource(previous.source)
    readSource.mockResolvedValueOnce({sourceName:first, signedPath:'next', manifests:manifests.slice(0,1)})
    readAlbums.mockRejectedValueOnce(timeout).mockRejectedValueOnce(timeout)
    await expect(content.loadSource(first, signal(), previous)).rejects.toBe(timeout)
    rememberSource(previous.source)
    saveDirectory('/search', [previous])
    expect(savedPreview(first, link)).toBeUndefined()
    vi.stubGlobal('navigator', { onLine: false })
    expect(takeDirectory('/search')?.size ?? 0).toBe(0)
    const verified = await content.loadSource(first, signal())
    rememberSource(verified.source)
    expect(savedPreview(first, link)).toEqual({source: verified.source})
  })

  it.each(['bad link', 'missing album', 'bad scene', 'bad scene without source'])('isolates the cause of a %s on offline Back', async failure => {
    const {content, readSource, readAlbums, readScenes, entry} = await fixture()
    const {rememberSource, saveDirectory, savedPreview, takeDirectory} = await import('../../src/catalog/snapshots')
    const {useAlbum} = await import('../../src/workshop/albumDetails')
    const views = await Promise.all([first, second].map(name => content.loadSource(name, signal())))
    for (const view of views) rememberSource(view.source)
    saveDirectory('/search', views)
    readSource.mockClear()
    const published = { ...entry, sourceName: first }
    if (failure === 'missing album') readAlbums.mockResolvedValueOnce([])
    else readAlbums.mockResolvedValueOnce([published])
    readScenes.mockResolvedValueOnce([{ identity: 'scene 1' }])
    const keep = !failure.startsWith('bad scene')
    const invalid = failure === 'bad link'
    const path = '/album/view/' + (invalid ? 'x' : album) + (failure.endsWith('without source') ? '' : '?source=' + first)
    vi.stubGlobal('window', new EventTarget())
    vi.stubGlobal('navigator', { onLine: true })
    const scope = effectScope()
    try {
      const state = scope.run(() => useAlbum(() => path))!
      await vi.waitFor(() => expect(state.phase.value).toBe(keep ? 'failed' : 'blocked'))
      expect(state.current.value).toBeUndefined()
      expect(readSource).toHaveBeenCalledTimes(invalid ? 0 : 1)
      expect(!!savedPreview(first, '/source/view/' + first)).toBe(keep)
      expect(savedPreview(second, '/source/view/' + second)).toEqual({source: views[1].source})
      vi.stubGlobal('navigator', { onLine: false })
      expect([...takeDirectory('/search')!.keys()]).toEqual(keep ? [first, second] : [second])
    } finally { scope.stop() }
  })

  it.each(['Back', 'catalog update'])('the mounted page retries its matched publisher on %s', async cause => {
    const {readSource, readAlbums, readScenes, publish} = await fixture()
    const {useAlbum} = await import('../../src/workshop/albumDetails')
    readSource.mockRejectedValueOnce(Error('First publisher unavailable.'))
    readAlbums.mockImplementation(async source => [{ ipfsHash: album, sourceName: (source as { sourceName: string }).sourceName }])
    readScenes.mockRejectedValueOnce(timeout).mockRejectedValueOnce(timeout)
    const bare = '/album/view/' + album
    const url = shallowRef(bare)
    vi.stubGlobal('window', new EventTarget())
    vi.stubGlobal('navigator', { onLine: true })
    const scope = effectScope()
    try {
      const state = scope.run(() => useAlbum(() => url.value))!
      const publisher = () => state.current.value?.view.source.sourceName
      await vi.waitFor(() => expect(state.phase.value).toBe('failed'), { timeout: 2500 })
      expect(readSource.mock.calls.map(([name]) => name)).toEqual([first, second])
      if (cause === 'Back') {
        url.value = bare + '?source=' + first
        await vi.waitFor(() => expect(publisher()).toBe(first))
        url.value = bare
      } else {
        const third = 'k51qzi5uqu5djmvw342g8ezr66r0tj24jydr1dm4eml4k98o28y4nlhrfgnw9j'
        publish(policy({ official:[first], great:[second, third] }))
      }
      await vi.waitFor(() => expect(publisher()).toBe(second))
      expect(readSource.mock.calls.at(-1)?.[0]).toBe(second)
      const count = readSource.mock.calls.length
      url.value = bare + '?source=' + second
      await nextTick()
      url.value = bare
      await nextTick()
      expect(publisher()).toBe(second)
      expect(readSource).toHaveBeenCalledTimes(count)
      publish(policy({ official:[first] }))
      await vi.waitFor(() => expect(state.current.value).toBeUndefined())
      expect(readSource).toHaveBeenCalledTimes(count)
    } finally { scope.stop() }
  })

  it('an unhinted retry keeps the matched publisher if an earlier source recovers', async () => {
    const {content, readSource, readScenes} = await fixture()
    readSource.mockRejectedValueOnce(timeout).mockRejectedValueOnce(timeout)
    readScenes.mockRejectedValueOnce(timeout).mockRejectedValueOnce(timeout)
    await expect(content.loadAlbum(album, undefined, signal())).rejects.toBe(timeout)
    expect((await content.loadAlbum(album, undefined, signal())).source.sourceName).toBe(second)
    expect(readSource.mock.calls.map(([name]) => name)).toEqual([first, first, second, second])
    // An explicit link is independent and cannot change the unhinted retry.
    expect((await content.loadAlbum(album, first, signal())).source.sourceName).toBe(first)
    expect((await content.loadAlbum(album, undefined, signal())).source.sourceName).toBe(second)
  })

  it.each([1, 3])('a known page owns a source-less link on timeout (%i manifests)', async count => {
    const {content, readAlbums, readSource, readScenes, entry, manifests} = await fixture()
    readSource.mockImplementation(async sourceName => ({sourceName, signedPath: 'v1', manifests: manifests.slice(0, count)}))
    if (count > 1) readAlbums.mockResolvedValueOnce([])
    readAlbums.mockResolvedValueOnce([entry])
    const view = await content.loadAlbum(album, undefined, signal())
    expect(view.source.sourceName).toBe(first)
    const unrelated = {...entry, identity: 'unrelated'}
    readAlbums.mockRejectedValueOnce(timeout).mockRejectedValueOnce(timeout).mockResolvedValueOnce([unrelated])
    await expect(content.loadAlbum(album, undefined, signal())).rejects.toBe(timeout)
    expect(readSource.mock.calls.map(([name]) => name)).toEqual([first, first])
    expect(readScenes).toHaveBeenCalledTimes(1)
  })

  it.each([first, undefined])('a partial match still stops at its verified page on retry, source %s', async source => {
    const {content, readSource, readAlbums, readScenes, entry, calls} = await fixture()
    const later = {...entry, identity: 'different'}
    readAlbums.mockRejectedValueOnce(timeout).mockRejectedValueOnce(timeout).mockResolvedValueOnce([entry])
    await content.loadAlbum(album, source, signal())
    readAlbums.mockResolvedValueOnce([]).mockRejectedValueOnce(timeout)
      .mockRejectedValueOnce(timeout).mockResolvedValueOnce([later])
    await expect(content.loadAlbum(album, source, signal())).rejects.toBe(timeout)
    expect(calls()).toEqual(['a', 'a', 'b', 'a', 'b', 'b'])
    expect(readSource.mock.calls.map(([name]) => name)).toEqual([first, first])
    expect(readScenes).toHaveBeenCalledTimes(1)
  })

  it('a slow partial lookup cannot replace a first page verified meanwhile', async () => {
    const {content, readAlbums, readScenes, entry} = await fixture()
    let release!: () => void
    const ready = new Promise<void>(done => { release = done })
    readAlbums.mockRejectedValueOnce(timeout).mockRejectedValueOnce(timeout).mockImplementationOnce(async () => {
      await ready
      return [{...entry, identity: 'different'}]
    })
    const slow = content.loadAlbum(album, undefined, signal())
    await vi.waitFor(() => expect(readAlbums).toHaveBeenCalledTimes(3))
    expect((await content.loadAlbum(album, first, signal())).album).toBe(entry)
    release()
    await expect(slow).rejects.toThrow('earlier album page')
    expect(readScenes).toHaveBeenCalledTimes(1)
  })

  it('checks an unverified prefix until the first matching page is established', async () => {
    const {content, readAlbums, entry, calls} = await fixture()
    readAlbums.mockRejectedValueOnce(timeout).mockRejectedValueOnce(timeout).mockResolvedValueOnce([entry])
      .mockResolvedValueOnce([]).mockResolvedValueOnce([entry]).mockResolvedValueOnce([entry])
    for (let i = 0; i < 3; i++) await content.loadAlbum(album, first, signal())
    expect(calls()).toEqual(['a', 'a', 'b', 'a', 'b', 'b'])
  })

  it('never changes publishers if the known source metadata times out on a source-less link', async () => {
    const {content, readSource, readScenes, calls} = await fixture()
    await content.loadAlbum(album, undefined, signal())
    readSource.mockRejectedValueOnce(timeout).mockRejectedValueOnce(timeout)
    await expect(content.loadAlbum(album, undefined, signal())).rejects.toBe(timeout)
    expect(readSource.mock.calls.map(([name]) => name)).toEqual([first, first, first])
    expect(calls()).toEqual(['a'])
    expect(readScenes).toHaveBeenCalledTimes(1)
  })

  it('a partial scan keeps its publisher but never skips an unchecked earlier page', async () => {
    const {content, readSource, readAlbums, readScenes, entry, calls} = await fixture()
    readAlbums.mockRejectedValueOnce(timeout).mockRejectedValueOnce(timeout).mockResolvedValueOnce([entry])
    await content.loadAlbum(album, undefined, signal())
    readSource.mockRejectedValueOnce(timeout).mockRejectedValueOnce(timeout)
    await expect(content.loadAlbum(album, undefined, signal())).rejects.toBe(timeout)
    expect(readSource.mock.calls.map(([name]) => name)).toEqual([first, first, first])
    await content.loadAlbum(album, undefined, signal())
    expect(calls()).toEqual(['a', 'a', 'b', 'a'])
    expect(readScenes).toHaveBeenCalledTimes(2)
  })

  it('does not switch publishers when the previously verified page has no matching album', async () => {
    const {content, readAlbums, readSource, readScenes} = await fixture()
    await content.loadAlbum(album, undefined, signal())
    readAlbums.mockResolvedValueOnce([])
    await expect(content.loadAlbum(album, undefined, signal())).rejects.toThrow('no longer lists')
    expect(readSource.mock.calls.map(([name]) => name)).toEqual([first, first])
    expect(readScenes).toHaveBeenCalledTimes(1)
  })

  it('stops at a verified match and retries only its scene list', async () => {
    const {content, calls, readScenes, entry} = await fixture()
    readScenes.mockRejectedValueOnce(timeout)
    const result = await content.loadAlbum(CID.parse(album).toV0().toString(), first, signal())
    expect(calls()).toEqual(['a'])
    expect(result.album).toBe(entry)
    expect(readScenes).toHaveBeenCalledTimes(2)
    expect(readScenes).toHaveBeenCalledWith(entry, expect.any(AbortSignal))
  })

  it('publishes a verified first page before slow pages and refreshes a visible edition atomically', async () => {
    const { content, calls, readAlbums, entry } = await fixture()
    let release!: () => void
    const blocked = new Promise<void>(resolve => { release = resolve })
    readAlbums.mockResolvedValueOnce([entry]).mockImplementationOnce(async () => {
      await blocked
      return [{ ipfsHash: 'b' }]
    })
    const seen: import('../../src/app/runtime').SourceView[] = []
    const read = content.loadSource(first, signal(), undefined, page => seen.push(page))
    await vi.waitFor(() => expect(calls()).toEqual(['a', 'b']))
    expect(seen.map(page => page.albums)).toEqual([[], [entry]])
    expect(seen.every(page => page.partial)).toBe(true)
    release()
    const result = await read
    expect(result.albums.map(value => value.ipfsHash)).toEqual([album, 'b', 'c'])
    expect(seen[1].albums).toEqual([entry])
    const next = vi.fn()
    await content.loadSource(first, signal(), result, next)
    expect(next).not.toHaveBeenCalled()
    expect(calls()).toEqual(['a', 'b', 'c', 'a', 'b', 'c'])
  })

  it('revocation during a slow manifest prevents late progress and reuse of earlier pages', async () => {
    const { content, calls, readAlbums, publish, entry } = await fixture()
    readAlbums.mockResolvedValueOnce([entry]).mockImplementationOnce(async () => {
      publish(policy({ official: [second] }))
      return [{ ipfsHash: 'b' }]
    })
    const seen: import('../../src/app/runtime').SourceView[] = []
    await expect(content.loadSource(first, signal(), undefined, page => seen.push(page))).rejects.toThrow('catalog')
    expect(seen.map(page => page.albums)).toEqual([[], [entry]])
    expect(calls()).toEqual(['a', 'b'])
    await expect(content.loadSource(first, signal(), seen[1])).rejects.toThrow('catalog')
    publish(policy({ official: [first] }))
    await content.loadSource(first, signal(), seen[1])
    expect(calls()).toEqual(['a', 'b', 'a', 'b', 'c'])
  })

  it('keeps both sides of a timeout and retries only missing pages in signed order', async () => {
    const {content, calls, readSource, readAlbums, publish, entry, manifests} = await fixture()
    readAlbums.mockResolvedValueOnce([entry]).mockRejectedValueOnce(timeout).mockRejectedValueOnce(timeout)
      .mockResolvedValueOnce([{ipfsHash:album}, {ipfsHash:'c'}])
    const partial = await content.loadSource(first, signal())
    expect(partial.partial).toBe(true)
    expect(partial.albums.map(a => a.ipfsHash)).toEqual([album, 'c'])
    expect(calls()).toEqual(['a', 'b', 'b', 'c'])
    const result = await content.loadSource(first, signal(), partial)
    expect(result.partial).toBe(false)
    expect(result.source).toBe(partial.source)
    expect(result.albums[0]).toBe(entry)
    expect(result.albums[2]).toBe(partial.albums[1])
    expect(result.albums.map(a => a.ipfsHash)).toEqual([album, 'b', 'c'])
    expect(calls().slice(4)).toEqual(['b'])

    // A different signed record, source or catalog generation cannot reuse the pages.
    readAlbums.mockClear()
    readSource.mockResolvedValueOnce({sourceName:first, signedPath:'v2', manifests})
    await content.loadSource(first, signal(), partial)
    await content.loadSource(second, signal(), partial)
    publish(policy({official:[first]}))
    await content.loadSource(first, signal(), partial)
    expect(calls()).toEqual(['a', 'b', 'c', 'a', 'b', 'c', 'a', 'b', 'c'])
  })

  it('requires a unique fully verified edition before replacing a local favorite', async () => {
    const {readAlbums, readScenes} = await fixture()
    const {verifyEdition, previousEdition} = await import('../../src/records/edition')
    const {favorites} = await import('../../src/records/storage')
    const old = CID.createV1(0x55,await sha256.digest(new TextEncoder().encode('old'))).toString()
    const edition = (cid:string, version:number) => ({
      path:'/album/view/'+cid+'?source='+first, title:'River', album:{identity:'river',signer:'publisher',version},
    })
    const before = edition(old,1), after = edition(album,2)
    const current = {...after.album,ipfsHash:album,sourceName:first,name:after.title}
    favorites.value = [before]
    expect(previousEdition(after)).toEqual(before)
    expect(previousEdition({...after,album:{...after.album,signer:'someone-else'}})).toBeUndefined()
    expect(previousEdition(edition(album,1))).toBeUndefined()
    expect(previousEdition({...after,path:after.path.replace(first,second)})).toBeUndefined()
    favorites.value = [{path:before.path,title:before.title}]
    expect(previousEdition(after)).toBeUndefined()
    favorites.value = [before]
    const check = () => verifyEdition(before,{after,signedPath:'v1'},signal())
    readAlbums.mockResolvedValueOnce([current])
    expect(await check()).toBe(true)
    readAlbums.mockResolvedValueOnce([current]).mockResolvedValueOnce([{...current,ipfsHash:old}])
    expect(await check()).toBe(false)
    const otherTitle = {...current,identity:'different'}
    const otherPublisher = {...current,signer:'someone-else'}
    readAlbums.mockResolvedValueOnce([current]).mockResolvedValueOnce([otherTitle])
    expect(await check()).toBe(false)
    // A second identity for the same CID must not be hidden by card de-duplication.
    const alternate = {...otherTitle,ipfsHash:old}
    const fork = {...current,ipfsHash:old}
    readAlbums.mockResolvedValueOnce([current]).mockResolvedValueOnce([alternate]).mockResolvedValueOnce([fork])
    expect(await check()).toBe(false)
    readAlbums.mockResolvedValueOnce([otherPublisher])
    expect(await check()).toBe(false)
    readAlbums.mockResolvedValueOnce([current]).mockRejectedValueOnce(timeout).mockRejectedValueOnce(timeout)
    await expect(check()).rejects.toBe(timeout)
    expect(readScenes).not.toHaveBeenCalled()
    expect(favorites.value).toEqual([before])
  })

  it('does not treat a missing page as evidence the target is absent', async () => {
    const {content, readAlbums, calls, readSource, manifests, entry} = await fixture()
    const {readPublication, saveDirectory, takeDirectory} = await import('../../src/catalog/snapshots')
    const previous = await content.loadSource(first, signal())
    readAlbums.mockClear()
    saveDirectory('/search', [previous])
    readAlbums.mockRejectedValueOnce(timeout).mockRejectedValueOnce(timeout)
    const active = signal()
    await expect(readPublication(first, () => content.loadAlbum(album, first, active), active)).rejects.toBe(timeout)
    vi.stubGlobal('navigator', { onLine: false })
    expect(takeDirectory('/search')?.get(first)).toBe(previous)
    vi.unstubAllGlobals()
    expect(calls()).toEqual(['a', 'a', 'b', 'c'])
    const later = {...entry, identity:'later'}
    readAlbums.mockRejectedValueOnce(timeout).mockRejectedValueOnce(timeout).mockResolvedValueOnce([later])
    expect((await content.loadAlbum(album, first, signal())).album).toBe(later)
    expect(calls().slice(4)).toEqual(['a', 'a', 'b'])
    // The first page has recovered and owns the same CID under a different identity.
    expect((await content.loadAlbum(album, first, signal())).album).toBe(entry)
    expect(calls().slice(7)).toEqual(['a'])
    readSource.mockResolvedValueOnce({sourceName:first, signedPath:'v2', manifests:manifests.slice(0,1)})
    readAlbums.mockRejectedValue(timeout)
    await expect(content.loadAlbum(album, first, signal())).rejects.toBe(timeout)
  })

  it('rejects the whole view on a permanent error, cancellation or change of permissions', async () => {
    const {content, readAlbums, calls, publish, entry} = await fixture()
    const badSignature = new Error('Album publication signature is invalid.')
    readAlbums.mockResolvedValueOnce([entry]).mockRejectedValueOnce(badSignature)
    await expect(content.loadSource(first, signal())).rejects.toBe(badSignature)
    const stop = new AbortController()
    const cancelled = new DOMException('Left the page', 'AbortError')
    readAlbums.mockImplementationOnce(async () => { stop.abort(cancelled); throw timeout })
    await expect(content.loadSource(first, stop.signal)).rejects.toBe(cancelled)
    readAlbums.mockImplementationOnce(async () => { publish(policy({official:[second]})); return [entry] })
    await expect(content.loadSource(first, signal())).rejects.toThrow('catalog')
    expect(calls()).toEqual(['a', 'b', 'a', 'a'])
  })

  it('bounds featured previews and stops on a missing page', async () => {
    const {content, readAlbums, calls} = await fixture()
    const source = await content.loadSourceSummary(second, signal())
    expect(await content.loadSourcePreview(source, 1, signal())).toHaveLength(1)
    readAlbums.mockRejectedValueOnce(timeout).mockRejectedValueOnce(timeout)
    await expect(content.loadSourcePreview(source, 3, signal())).rejects.toBe(timeout)
    expect(calls()).toEqual(['a', 'a', 'a'])
  })
})
