import { afterEach, expect, it, vi } from 'vitest'
import { CID } from 'multiformats/cid'
import { sha256 } from 'multiformats/hashes/sha2'
import { loadSource, loadSourceNames, sourceCatalogRevision, type SourceView } from '../../src/app/runtime'
import { favoriteEntry, favoriteSource, inspectEdition, verifyEdition } from '../../src/records/edition'

vi.mock('../../src/app/runtime', () => ({
  loadSource:vi.fn(), loadSourceNames:vi.fn(), sourceCatalogRevision:{value:0},
}))

const sourceName = 'k51qzi5uqu5diwt9jtoj58nc0scd99g9jo8qruewwx8xyiybpqmdgv4horfgm6'
const other = 'k51qzi5uqu5diawzktwy3wpi6urg11uya4ykceva88yde9j44fzcalo4nspjga'
const [old,latest] = await Promise.all(['old','latest'].map(async name =>
  CID.createV1(0x70,await sha256.digest(new TextEncoder().encode(name))).toString()))
const path = (cid:string) => '/album/view/'+cid+'?source='+sourceName
const before = {path:path(old), title:'旧书名', album:{identity:'book', signer:'publisher', version:2}}
const after = {path:path(latest), title:'新书名', album:{...before.album, version:3}}
const album = {...after.album, ipfsHash:latest, name:after.title, sourceName,
  thumbnailPath:'', sceneNum:2, systemTagIds:[], customTagKeys:[]}
const view: SourceView = {
  source:{sourceName,signedPath:'/ipfs/'+latest,name:'源',publisherName:'',description:'',manifests:[],tagIds:[],tags:{},filters:[]},
  albums:[album], partial:false,
}

afterEach(() => { vi.resetAllMocks(); sourceCatalogRevision.value=0 })

it('checks only album favorites with a single source, valid CID and complete edition metadata',()=>{
  expect(favoriteSource(before)).toBe(sourceName)
  for (const entry of [
    {...before,album:undefined}, {...before,album:{...before.album,version:0}},
    {...before,album:{...before.album,signer:''}}, {...before,album:{...before.album,identity:''}},
    ...[path('bad'),path(old)+'&source='+other,path(old)+'&scene=one',path(old).replace('?','/scene/one?'),
      '/source/view/'+sourceName,'/album/view/'+old,path(old).replace(sourceName,'invalid')].map(path=>({...before,path})),
  ]) expect(favoriteSource(entry)).toBeUndefined()
})

it('offers the signed new name and distinguishes an unchanged CID from an update',()=>{
  expect(inspectEdition(before,view)).toEqual(after)
  expect(inspectEdition(before,{...view,albums:[{...album,name:''}]})).toEqual({...after,title:latest})
  expect(inspectEdition({...after,path:path(CID.parse(latest).toV0().toString())},view)).toBe('current')
  expect(loadSourceNames).not.toHaveBeenCalled()
  expect(loadSource).not.toHaveBeenCalled()
})

it('uses the same untitled fallback when updating from a CIDv0 detail link',async()=>{
  const cid = CID.parse(latest).toV0().toString()
  const untitled = {...album,name:''}
  const fromDetail = favoriteEntry(path(cid),cid,untitled)
  vi.mocked(loadSourceNames).mockResolvedValue([sourceName])
  vi.mocked(loadSource).mockResolvedValue({...view,albums:[untitled]})
  expect(fromDetail.title).toBe(latest)
  expect(await verifyEdition(before,{after:fromDetail,signedPath:view.source.signedPath},new AbortController().signal)).toBe(true)
})

it('does not report missing, incomplete or ambiguous books as current or updatable',()=>{
  for (const candidate of [
    {...view,partial:true}, {...view,albums:[]}, {...view,conflictingIdentities:new Set(['book'])},
    {...view,source:{...view.source,sourceName:other}}, {...view,albums:[album,{...album,ipfsHash:old}]},
    ...[{sourceName:other},{signer:'other'},{identity:'other'},{version:2},{version:1},{ipfsHash:old},{ipfsHash:'bad'}]
      .map(change=>({...view,albums:[{...album,...change}]})),
  ]) expect(inspectEdition(before,candidate)).toBe('unverified')
})

it('rechecks the exact candidate on confirmation, including revocation, title changes and cancellation',async()=>{
  const controller = new AbortController()
  const check = () => verifyEdition(before,{after,signedPath:view.source.signedPath},controller.signal)
  vi.mocked(loadSourceNames).mockResolvedValueOnce([other]).mockResolvedValue([sourceName])
  expect(await check()).toBe(false)
  expect(loadSource).not.toHaveBeenCalled()
  vi.mocked(loadSource).mockResolvedValue(view)
  expect(await check()).toBe(true)
  expect(loadSourceNames).toHaveBeenCalledWith(controller.signal,true)
  vi.mocked(loadSource).mockResolvedValueOnce({...view,source:{...view.source,signedPath:'/ipfs/'+old}})
  expect(await check()).toBe(false)
  for (const change of [{name:'又改名'},{version:4},{signer:'other'}]) {
    vi.mocked(loadSource).mockResolvedValueOnce({...view,albums:[{...album,...change}]})
    expect(await check()).toBe(false)
  }
  vi.mocked(loadSource).mockImplementationOnce(async()=>{sourceCatalogRevision.value++;return view})
  expect(await check()).toBe(false)
  vi.mocked(loadSource).mockImplementationOnce(async()=>{controller.abort();return view})
  await expect(check()).rejects.toMatchObject({name:'AbortError'})
})
