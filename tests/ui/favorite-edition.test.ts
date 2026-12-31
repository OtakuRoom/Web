import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { CID } from 'multiformats/cid'
import { sha256 } from 'multiformats/hashes/sha2'
import { loadSource, loadSourceNames, sourceCatalogRevision, type SourceView } from '../../src/app/runtime'
import { favoriteEntry, galleryWatchlist, inspectEdition, verifyEdition } from '../../src/records/edition'
import { favoriteSource, favorites } from '../../src/records/storage'
import { retirePersonalScope, setPersonalScope } from '../../src/account/personalScope'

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

beforeEach(() => setPersonalScope('account', 'a'))
afterEach(() => { retirePersonalScope(); favorites.value=[]; vi.resetAllMocks(); sourceCatalogRevision.value=0 })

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
  const fromDetail = favoriteEntry(path(cid),untitled)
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

it.each([before, { ...before, path: path(CID.parse(old).toV0().toString()) }])(
  'rejects a reassigned saved CID in the gallery and on confirmation for $path', async saved => {
    favorites.value = [saved]
    vi.mocked(loadSourceNames).mockResolvedValue([sourceName])
    const offer = { after, signedPath: view.source.signedPath }
    const signal = new AbortController().signal
    const original = { ...album, ...before.album, ipfsHash: old }
    for (const change of [{ identity: 'another' }, { identity: 'other', version: 3 }, { signer: 'another' }, { version: 4 }]) {
      const reused = { ...original, ...change }
      for (const albums of [[album, reused], [reused, album]]) {
        const published = { ...view, albums }
        vi.mocked(loadSource).mockResolvedValueOnce(published)
        expect(galleryWatchlist([published])).toEqual({ paths: new Set(), updates: new Set() })
        expect(await verifyEdition(saved, offer, signal)).toBe(false)
        expect(inspectEdition(saved, published)).toBe('unverified')
      }
    }
    vi.mocked(loadSource).mockResolvedValueOnce(view)
    expect(await verifyEdition(saved, offer, signal)).toBe(true)
  })

it('hides a conflicted saved CID even if directory deduplication retained the matching row', () => {
  favorites.value = [before]
  const original = { ...album, ...before.album, ipfsHash: old }
  const conflictingIdentities = new Set(['book', 'another'])
  for (const retained of [original, { ...original, identity: 'another' }]) {
    const published = { ...view, albums: [retained], conflictingIdentities }
    expect(inspectEdition(before, published)).toBe('unverified')
    expect(galleryWatchlist([published])).toEqual({ paths: new Set(), updates: new Set() })
  }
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

it('withdraws rejected evidence but propagates a transient failure for explicit retry', async () => {
  const check = () => verifyEdition(before, { after, signedPath: view.source.signedPath }, new AbortController().signal)
  vi.mocked(loadSourceNames).mockResolvedValue([sourceName])
  for (const read of [vi.mocked(loadSourceNames), vi.mocked(loadSource)]) {
    read.mockRejectedValueOnce(Error('Invalid publication.'))
    expect(await check()).toBe(false)
    const timeout = new DOMException('Slow publication.', 'TimeoutError')
    read.mockRejectedValueOnce(timeout)
    await expect(check()).rejects.toBe(timeout)
  }
})

it('projects signed updates in saved order across sources without reading or changing any record', () => {
  const elsewhere = { ...before, path: before.path.replace(sourceName, other) }
  const otherView = { ...view, source: { ...view.source, sourceName: other }, albums: [{ ...album, sourceName: other }] }
  const records = [elsewhere, before]
  favorites.value = records
  const { paths, updates } = galleryWatchlist([view, otherView])
  expect([...paths]).toEqual([after.path.replace(sourceName, other), after.path])
  expect(updates).toEqual(paths)
  expect(favorites.value).toBe(records)
  expect(records.map(row => row.path)).toEqual([path(old).replace(sourceName, other), path(old)])
  expect(loadSourceNames).not.toHaveBeenCalled()
  expect(loadSource).not.toHaveBeenCalled()
  favorites.value = [after]
  expect(galleryWatchlist([view])).toEqual({ paths: new Set([after.path]), updates: new Set() })
})

it('keeps signed CID aliases and scene bookmarks independent without upgrading them by title', () => {
  const alias = path(CID.parse(old).toV0().toString())
  const links = [{ path: before.path + '&scene=one', title: after.title },
    { path: before.path.replace('?', '/scene/one?'), title: after.title }]
  for (const link of links) {
    favorites.value = [link, { path: '/source/view/' + sourceName, title: after.title }]
    expect(galleryWatchlist([view])).toEqual({ paths: new Set([before.path]), updates: new Set() })
  }
  favorites.value = [{ ...before, path: alias }]
  const original = { ...album, ipfsHash: old, version: 2 }
  for (const albums of [[original], [original, album], [album, original]]) {
    expect(galleryWatchlist([{ ...view, albums }])).toEqual({ paths: new Set([before.path]), updates: new Set() })
  }
})

it('never attaches a signed favorite to another identity, signer or version at the same address', () => {
  favorites.value = [after]
  for (const change of [{ identity: 'another' }, { signer: 'another' }, { version: 4 }, { sourceName: other }]) {
    const changed = { ...view, albums: [{ ...album, ...change }] }
    for (const row of [changed, { ...changed, partial: true }]) {
      expect(galleryWatchlist([row])).toEqual({ paths: new Set(), updates: new Set() })
      expect(galleryWatchlist([row], [])).toEqual({ paths: new Set(), updates: new Set() })
    }
  }
})

it('offers nothing from an incomplete, unsigned, ambiguous or mismatched snapshot or saved list', () => {
  favorites.value = [before]
  for (const candidate of [
    { ...view, partial: true }, { ...view, source: { ...view.source, signedPath: '' } },
    { ...view, source: { ...view.source, sourceName: other } }, { ...view, conflictingIdentities: new Set(['book']) },
    { ...view, albums: [album, { ...album, name: 'outside the query', signer: 'another' }] },
    ...[{ signer: 'other' }, { version: 2 }, { version: 1 }, { ipfsHash: 'bad' }, { identity: 'other' }]
      .map(change => ({ ...view, albums: [{ ...album, ...change }] })),
  ]) {
    const result = galleryWatchlist([candidate])
    expect(result.updates.size).toBe(0)
    expect(result.paths.has(after.path)).toBe(false)
  }
  expect(galleryWatchlist([]).paths).toEqual(new Set([before.path]))
  expect(galleryWatchlist([view, view]).updates.size).toBe(0)
  for (const duplicate of [before, after, { ...after, title: '' }]) {
    favorites.value = [before, duplicate]
    expect(galleryWatchlist([view]).updates.size).toBe(0)
  }
})

it('reads each directory once even with many followed albums', async () => {
  const count = 32
  const cids = await Promise.all(Array.from({ length: 2 * count }, async (_, i) =>
    CID.createV1(0x70, await sha256.digest(Uint8Array.of(i))).toString()))
  favorites.value = cids.slice(0, count).map((cid, i) => ({
    ...before, path: path(cid), album: { ...before.album, identity: 'book-' + i },
  }))
  let reads = 0
  const albums = cids.slice(count).map((cid, i) => ({
    ...album, ipfsHash: cid, get identity() { reads++; return 'book-' + i },
  }))
  const published = { ...view, albums }
  expect(galleryWatchlist([published]).updates.size).toBe(count)
  expect(reads).toBeLessThan(count * 12)
  reads = 0
  const additional = { ...view, source: { ...view.source, sourceName: other }, albums: [] }
  expect(galleryWatchlist([additional, published]).updates.size).toBe(count)
  expect(reads).toBe(0)
  expect(galleryWatchlist([additional]).updates.size).toBe(0)
  favorites.value = favorites.value.slice(1)
  expect(galleryWatchlist([published]).updates.size).toBe(count - 1)
})
