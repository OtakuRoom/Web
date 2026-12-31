import { afterEach, expect, it, vi } from 'vitest'
import { personalViewMarker, retirePersonalScope, setPersonalScope } from '../../src/account/personalScope'
import type { SourceView } from '../../src/app/runtime'
import type { PublicAlbum } from '../../src/catalog/publications'
import { forgetPublication, peekVerifiedDirectory, readPublication, resetPublications, saveDirectory, takeDirectory } from '../../src/catalog/snapshots'
import { initialQuery } from '../../src/workshop/gallery'
import { sourceTag, titleScore } from '../../src/workshop/query'
import { findSimilarAlbums, stillListed } from '../../src/workshop/similarAlbums'
import { tagSearchTargets } from '../../src/workshop/tags'

const name = 'k51qzi5uqu5diwt9jtoj58nc0scd99g9jo8qruewwx8xyiybpqmdgv4horfgm6'
const other = 'k51qzi5uqu5diawzktwy3wpi6urg11uya4ykceva88yde9j44fzcalo4nspjga'
const source = {
  sourceName: name, signedPath: '/ipfs/one', name: 'One', publisherName: '', description: '',
  manifests: [], tagIds: [], tags: {}, filters: [],
}
function album(identity: string, extra: Partial<PublicAlbum> = {}): PublicAlbum {
  return {
    identity, name: '星空物语', sourceName: name, ipfsHash: 'cid-' + identity,
    version: 1, signer: 'author', sceneNum: 1, thumbnailPath: '', systemTagIds: [], customTagKeys: [], ...extra,
  }
}
const seed = { source, album: album('seed') }
const view = (albums: PublicAlbum[]): SourceView => ({ source, albums, partial: false })
const scan = (albums: PublicAlbum[], title = seed.album.name) =>
  findSimilarAlbums({ source, album: album('seed', { name: title }) }, [view(albums)], new AbortController().signal)

afterEach(() => {
  retirePersonalScope()
  resetPublications()
  vi.unstubAllGlobals()
})

it('keeps offline Back separate from eligibility and retires replaced, consumed and rejected evidence', async () => {
  vi.stubGlobal('navigator', { onLine: false })
  const row = view([seed.album])
  await readPublication(name, async () => source, new AbortController().signal)
  const save = () => saveDirectory('/', [row], [row])
  saveDirectory('/', [row])
  expect(peekVerifiedDirectory()).toBeUndefined()
  expect(takeDirectory('/')?.get(name)).toBe(row)
  save()
  const saved = peekVerifiedDirectory()
  expect(saved?.[0]).toBe(row)
  save()
  expect(peekVerifiedDirectory()).not.toBe(saved)
  expect(takeDirectory('/')?.get(name)).toBe(row)
  expect(peekVerifiedDirectory()).toBeUndefined()
  save()
  saveDirectory('/search', [], [])
  expect(peekVerifiedDirectory()).toBeUndefined()
  save()
  saveDirectory('/search', [view(Array(4001).fill(seed.album))], [row])
  expect(peekVerifiedDirectory()).toBeUndefined()
  save()
  forgetPublication(name)
  expect(peekVerifiedDirectory()).toBeUndefined()
  expect(takeDirectory('/')?.size).toBe(0)
})

it.each([{ version: 2 }, { signer: 'other' }, { ipfsHash: 'different' }])('rejects a whole conflict before top eight %o', async change => {
  const good = Array.from({ length: 8 }, (_, i) => album(String(i)))
  const rows = [view([seed.album, album('same'), album('conflict'), ...good, ...good, album('same', change)])]
  rows[0].conflictingIdentities = new Set(['conflict'])
  const result = await findSimilarAlbums(seed, rows, new AbortController().signal)
  expect(result?.map(item => item.album)).toEqual(good)
  const first = result![0]
  expect(stillListed(first, rows)).toBe(true)
  rows[0].albums[first.index] = { ...first.album, ...change }
  expect(stillListed(first, rows)).toBe(false)
})

it('matches reordered non-ASCII letters without changing ordinary search or relaxing the 1:5 limit', async () => {
  expect(titleScore('星空物语', '物语星空')).toBe(0)
  const candidate = album('ok', { name: '物语星空' })
  const result = await scan([album('copy', { ipfsHash: seed.album.ipfsHash }), candidate,
    album('blocked', { systemTagIds: [100] }), album('long', { name: '星空物语'.repeat(5) + 'a' })])
  expect(result?.map(item => item.album)).toEqual([candidate])
  expect(await scan([album('exact', { name: '星空物语'.repeat(5) })])).toHaveLength(1)
  expect(await scan([album('none', { name: '花火大会' })])).toEqual([])
})

it('uses only listed ratings as a bonus and breaks ties by title', async () => {
  const ranked = await scan([album('b', { name: '星空物语 B' }), album('a', { name: '星空物语 A' }),
    album('c', { name: '星空物语 C', rating: 4 })])
  expect(ranked?.map(item => item.album.identity)).toEqual(['c', 'a', 'b'])
})

it('checks raw counts, normalization expansion and cumulative cost before returning any result', async () => {
  const row = album('a')
  expect(await scan(Array(4000).fill(row))).toHaveLength(1)
  expect(await scan(Array(4001).fill(row))).toBeUndefined()
  expect(await scan([row], ' ')).toBeUndefined()
  expect(await scan([row], 'ﬃ'.repeat(60))).toBeUndefined()
  expect(await scan([album('expanded', { name: 'ﬃ'.repeat(90) })])).toBeUndefined()
  const large = Array.from({ length: 110 }, (_, i) => album(String(i), { name: 'a'.repeat(240) }))
  expect(await scan(large, 'a'.repeat(160))).toBeUndefined()
})

it('yields and rejects a cancelled batch without a partial answer', async () => {
  const request = new AbortController()
  const job = findSimilarAlbums(seed, [view(Array(65).fill(album('a')))], request.signal)
  request.abort()
  await expect(job).rejects.toBe(request.signal.reason)
})

it('offers two scopes only for a system tag and preserves colons in a publisher key', () => {
  const key = sourceTag(name, '/g/A:B:C')
  const here = '/source/view/' + name
  expect(tagSearchTargets(key, name, [name, other])).toEqual([{ path: here, query: { tag: key } }])
  expect(tagSearchTargets(key, other, [name, other])).toEqual([])
  expect(tagSearchTargets('system:2', name, [other])).toEqual([])
  expect(tagSearchTargets('system:2', name, [name, name])).toHaveLength(1)
  expect(tagSearchTargets('system:2', name, [name, other]).map(item => item.path)).toEqual([here, '/search'])
  setPersonalScope('account', 'fixture-owner')
  vi.stubGlobal('history', { state: { gallery: { viewOwner: personalViewMarker(), required: ['system:2'] } } })
  expect(initialQuery({ tag: key }, undefined, false, undefined, name).required).toEqual([key])
  expect(initialQuery({ tag: key }, undefined, false, undefined, other).invalidCriteria).toBe(true)
  expect(initialQuery({ tag: key }).invalidCriteria).toBe(true)
})

it('refuses malformed URL conditions even with a valid older history draft', () => {
  setPersonalScope('account', 'fixture-owner')
  const gallery = { viewOwner: personalViewMarker(), linkedTag: 'system:2', required: ['system:2'], excluded: ['system:5'] }
  vi.stubGlobal('history', { state: { gallery } })
  for (const tag of [null, '', 'system:02', 'system:100', 'system:999', 'other', ['system:2', 'system:2'],
    sourceTag(name, ''), sourceTag(name, 'a\nb')]) {
    expect(initialQuery({ tag }, undefined, false, undefined, name).invalidCriteria).toBe(true)
  }
  expect(initialQuery({ tag: 'system:2' }).excluded).toEqual(['system:5'])
  expect(initialQuery({ tag: 'system:0' }).required).toEqual(['system:0'])
  gallery.excluded.push('')
  expect(initialQuery({ tag: 'system:2' }).invalidCriteria).toBe(true)
  gallery.excluded.pop()
  retirePersonalScope()
  expect(initialQuery({ tag: 'system:2' }).excluded).toEqual([])
  setPersonalScope('account', 'other-owner')
  expect(initialQuery({ tag: 'system:2' }).excluded).toEqual([])
  setPersonalScope('account', 'fixture-owner')
  expect(initialQuery({ tag: 'system:2' }).excluded).toEqual(['system:5'])
  gallery.viewOwner = undefined
  expect(initialQuery({ tag: 'system:2' }).excluded).toEqual([])
})
