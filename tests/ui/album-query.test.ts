import { describe, it, expect } from 'vitest'
import { emptyAlbumQuery, filterAlbums, filterAlbumsAsync, filterScenes, rankedShelf, sourceTag, systemTag, titleScore, type AlbumEntry } from '../../src/workshop/query'
import { parseSourceFilter } from '../../src/workshop/presets'
import type { PublicationSource, PublicAlbum } from '../../src/catalog/publications'

const source: PublicationSource = {
  name: 'Catalog', publisherName: '', description: '', sourceName: 'k51qzi5uqu5dhcfivw8yfdw1dygs63fd2c21qjdxhucna902gu9esnqb41dku6',
  signedPath: '', manifests: [], tagIds: [], tags: { '/g/Artist': {l10nName:{'0':'Artist'}} }, filters: [],
}
function entry(name: string, extra: Partial<PublicAlbum>, parent = source): AlbumEntry {
  return { source: parent, album: {
    name, identity: name, ipfsHash: 'bafy-' + name, version: 1, thumbnailPath: '',
    sourceName: parent.sourceName, signer: parent.sourceName, sceneNum: 12, systemTagIds: [0], customTagKeys: [], ...extra,
  } }
}
const entries = [
  entry('Wallpaper', { systemTagIds:[0,201], customTagKeys:['/g/Artist'], sceneNum:52, rating:4.4, ratingNum:20, weight:10, sizeBytes:104857600, firstPublishedTimestamp:1, publishedTimestamp:3 }),
  entry('Manga', { systemTagIds:[2,200], sceneNum:3, rating:3.8, ratingNum:7, weight:5, sizeBytes:10485760, firstPublishedTimestamp:1, publishedTimestamp:2 }),
  entry('Video & Attachment', { systemTagIds:[1001,1000], sceneNum:2, publishedTimestamp:1 }),
  entry('HIDDEN', { systemTagIds:[100] }),
  entry('RESTRICTED SOURCE', {}, { ...source, tagIds:[100] }),
]
const names = (rows: AlbumEntry[]) => rows.map(({album}) => album.name)
describe('public catalog filtering', () => {
  it('keeps the preview identical to the first twelve full shelf results, including ties and missing ranks', () => {
    const list = Array.from({ length: 310 }, (_, i) => entry('Item ' + i, {
      publishedTimestamp: i % 10 ? 100 + i % 8 : undefined, firstPublishedTimestamp: 99, weight: i % 13,
      sizeBytes: 40000, ratingNum: 24, rating: 1 + i % 5,
    }, { ...source, sourceName: String(i % 3) }))
    for (const key of ['popular', 'rating', 'published'] as const) {
      for (const rank of [true, false]) {
        const full = rankedShelf(list, key, rank)
        expect(full.length).toBeGreaterThan(12)
        expect(rankedShelf(list, key, rank, true)).toEqual(full.slice(0, 12))
      }
    }
  })

  it('matches Unicode titles case-insensitively, ranks exact and typo matches, and never returns restricted entries', () => {
    expect(titleScore('ＷＡＬＬＰＡＰＥＲ','Wallpaper')).toBe(100)
    expect(titleScore('Wallpaer','Wallpaper')).toBeGreaterThan(80)
    expect(names(filterAlbums(entries, {...emptyAlbumQuery(), name:'Wallpaer'}))[0]).toBe('Wallpaper')
    expect(names(filterAlbums(entries, emptyAlbumQuery()))).toEqual(['Wallpaper','Manga','Video & Attachment'])
  })
  it('combines category, required / optional / excluded tags, source and scene range', () => {
    const query = {...emptyAlbumQuery(),category:0 as const, required:[sourceTag(source.sourceName,'/g/Artist')],any:[systemTag(200),systemTag(201)],excluded:[systemTag(1001)],sources:[source.sourceName],minScenes:10,maxScenes:60}
    expect(names(filterAlbums(entries,query))).toEqual(['Wallpaper'])
    expect(filterAlbums(entries,{...query,maxScenes:20})).toEqual([])
    expect(names(filterAlbums(entries,{...emptyAlbumQuery(),category:0}))).toEqual(['Wallpaper'])
    expect(filterAlbums(entries,{...emptyAlbumQuery(),sources:['other']})).toEqual([])
  })
  it('never gives an unknown community rating a fabricated score or passes a higher minimum', () => {
    expect(names(filterAlbums(entries,{...emptyAlbumQuery(),minRating:4}))).toEqual(['Wallpaper'])
    expect(names(filterAlbums(entries,{...emptyAlbumQuery(),sort:'rating'}))).toEqual(['Wallpaper','Manga','Video & Attachment'])
    expect(names(filterAlbums(entries,{...emptyAlbumQuery(),sort:'published'}))).toEqual(['Wallpaper','Manga','Video & Attachment'])
  })
  it('sorts known scene counts in either direction, with unknowns last and stable ties', () => {
    const rows = [
      entry('Atlas missing', { sceneNum: 0 }),
      entry('Atlas small', { sceneNum: 3 }),
      entry('Atlas large', { sceneNum: 20 }),
      entry('Atlas equal', { sceneNum: 3 }),
      entry('Atlas unknown', { sceneNum: 0 }),
      entry('Atlas restricted', { sceneNum: 1, systemTagIds: [100] }),
      entry('Atlas other source', { sceneNum: 2 }, { ...source, sourceName: 'second' }),
    ]
    const query = { ...emptyAlbumQuery(), sources: [source.sourceName] }
    expect(names(filterAlbums(rows, { ...query, sort: 'sceneCountAsc' })))
      .toEqual(['Atlas small', 'Atlas equal', 'Atlas large', 'Atlas missing', 'Atlas unknown'])
    expect(names(filterAlbums(rows, { ...query, sort: 'sceneCountDesc' })))
      .toEqual(['Atlas large', 'Atlas small', 'Atlas equal', 'Atlas missing', 'Atlas unknown'])
    expect(names(filterAlbums(rows, { ...query, sort: 'sceneCountAsc', minScenes: 4 })))
      .toEqual(['Atlas large'])
    const preset = { ...emptyAlbumQuery(), maxScenes: 10 }
    expect(names(filterAlbums(rows, { ...query, sort: 'sceneCountDesc', minScenes: 1 }, preset)))
      .toEqual(['Atlas small', 'Atlas equal'])
    const invalid = [entry('Invalid', { sceneNum: Number.NaN }), entry('Known', { sceneNum: 1 })]
    for (const sort of ['sceneCountAsc', 'sceneCountDesc'] as const)
      expect(names(filterAlbums(invalid, { ...emptyAlbumQuery(), sort }))).toEqual(['Known', 'Invalid'])
    const tied = [entry('Atlsa', { sceneNum: 12 }), entry('Atlas', { sceneNum: 12 })]
    expect(names(filterAlbums(tied, { ...query, name: 'Atlas', sort: 'sceneCountAsc' }))).toEqual(['Atlas', 'Atlsa'])
    expect(names(filterAlbums(tied, { ...query, name: 'Atlas', sort: 'sceneCountDesc' }))).toEqual(['Atlas', 'Atlsa'])
  })
  it('parses whole native filter presets (and rejects malformed tokens)', () => {
    const result = parseSourceFilter('#art/Artist, +#l/chinese, +#l/english, -#i/video, @scene(10-0), @star(3), Wall',source)!
    expect(result.required).toEqual([sourceTag(source.sourceName,'/g/Artist')])
    expect(result.any).toEqual([systemTag(201),systemTag(200)])
    expect(result.excluded).toEqual([systemTag(1001)])
    expect(result.name).toBe('Wall')
    expect(names(filterAlbums(entries,result))).toEqual(['Wallpaper'])
    expect(parseSourceFilter('#t/noSuch, Wallpaper',source)).toBeUndefined()
    expect(parseSourceFilter('@scene(10-2)',source)).toBeUndefined()
    expect(parseSourceFilter('@exec(something)',source)).toBeUndefined()
    expect(parseSourceFilter('@source(/ipns/'+source.sourceName+')',source)?.sources).toEqual([source.sourceName])
  })
  it('matches scene bookmark / displayed number and exact type without losing original scene index', () => {
    const scenes = [{bookmark:'',kind:0},{bookmark:'Video',kind:2},{bookmark:'Attachment',kind:1}]
    expect(filterScenes(scenes,'',2).map(row=>row.index)).toEqual([1])
    expect(filterScenes(scenes,'attachment',null).map(row=>row.index)).toEqual([2])
    expect(filterScenes(scenes,'1',0).map(row=>row.index)).toEqual([0])
  })
})

describe('category, preset and manual album filters', () => {
  it('requires an independent match in each any group while keeping category and source constraints', () => {
    const query = { ...emptyAlbumQuery(), category: 0 as const, any: [systemTag(200), systemTag(201)], minScenes: 10 }
    const preset = { ...emptyAlbumQuery(), any: [systemTag(1000), systemTag(1001)], maxScenes: 12,
      sources: [source.sourceName], excluded: [sourceTag(source.sourceName, '/g/Artist')] }
    const both = { systemTagIds: [0, 201, 1000] }
    const rows = [
      entry('Both', both), entry('Manual only', { systemTagIds: [0, 200] }),
      entry('Preset only', { systemTagIds: [0, 1001] }), entry('Wrong category', { systemTagIds: [2, 201, 1001] }),
      entry('Wrong source', both, { ...source, sourceName: 'second' }),
      entry('Too short', { ...both, sceneNum: 9 }), entry('Too long', { ...both, sceneNum: 13 }),
      entry('Excluded', { ...both, customTagKeys: ['/g/Artist'] }), entry('Restricted', { systemTagIds: [0, 100, 201, 1000] }),
    ]
    expect(names(filterAlbums(rows, query, preset))).toEqual(['Both'])
    expect(filterAlbums(rows, { ...query, sources: ['second'] }, preset)).toEqual([])
    expect(filterAlbums(rows, query, { ...preset, minRating: 2 })).toEqual([])
  })

  it('applies both title thresholds, using the last nonempty term and current sort for ordering', () => {
    const query = { ...emptyAlbumQuery(), name: 'ＡＢＣＤ' }
    const preset = { ...emptyAlbumQuery(), name: 'abxy', sort: 'published' as const }
    const rows = ['ABXY', 'XXXY', 'ABCY', 'CDDD', 'ABCD'].map((name, i) => entry(name, { publishedTimestamp: 10 - i }))
    expect(names(filterAlbums(rows, query, preset))).toEqual(['ABCD', 'ABCY', 'ABXY'])
    expect(names(filterAlbums(rows, { ...query, sort: 'published' }, preset))).toEqual(['ABXY', 'ABCY', 'ABCD'])
    expect(names(filterAlbums(rows, { ...query, name: '  ' }, preset))).toEqual(['ABXY', 'ABCY', 'XXXY', 'ABCD'])
    const threshold = { ...query, name: 'a'.repeat(20) }
    const boundary = [entry('aaa' + 'b'.repeat(17), {}), entry('aa' + 'b'.repeat(18), {})]
    expect(filterAlbums(boundary, threshold, threshold)).toEqual([boundary[0]])
  })

  it('keeps stable ties and identical results across slices with every toolbar sort', async () => {
    const rows = Array.from({ length: 5000 }, (_, i) => entry('Atlas ' + i, {
      systemTagIds: [0, i % 2 ? 201 : 200], rating: 3 + i % 3, ratingNum: 22, weight: i % 7, sceneNum: i % 11,
      publishedTimestamp: 1 + i % 9, firstPublishedTimestamp: 1, sizeBytes: 1024,
    }))
    const preset = { ...emptyAlbumQuery(), name: 'Atlas', required: [systemTag(201)] }
    for (const sort of ['relevance', 'published', 'rating', 'popular', 'sceneCountAsc', 'sceneCountDesc'] as const) {
      const query = { ...emptyAlbumQuery(), name: 'ATLAS', sort }
      const expected = filterAlbums(rows, query, preset)
      const actual = await filterAlbumsAsync(rows, query, new AbortController().signal, preset)
      expect(actual.length).toBe(2500)
      expect(actual.every((row, i) => row === expected[i])).toBe(true)
      if (sort === 'relevance') expect(actual.every((row, i) => row === rows[i * 2 + 1])).toBe(true)
    }
  })

  it('snapshots editable criteria and propagates a late data error', async () => {
    const signal = new AbortController().signal
    const rows = Array<AlbumEntry>(5000).fill(entries[0])
    const query = { ...emptyAlbumQuery(), name: 'Wall' }
    const preset = { ...emptyAlbumQuery(), any: [systemTag(201)] }
    const pending = filterAlbumsAsync(rows, query, signal, preset)
    query.name = 'xyz'
    preset.any[0] = systemTag(200)
    expect(await pending).toHaveLength(rows.length)
    const failure = Error('Invalid title')
    const broken = { ...entries[0].album, get name(): string { throw failure } }
    rows.push({ source, album: broken })
    await expect(filterAlbumsAsync(rows, query, signal)).rejects.toBe(failure)
  })

  it('yields to cancellation, propagates its reason and never returns partial results', async () => {
    const controller = new AbortController()
    const reason = Error('Search replaced')
    const rows = Array<AlbumEntry>(20_000).fill(entries[0])
    const query = emptyAlbumQuery()
    const pending = filterAlbumsAsync(rows, query, controller.signal)
    controller.abort(reason)
    await expect(pending).rejects.toBe(reason)
    await expect(filterAlbumsAsync([], query, controller.signal)).rejects.toBe(reason)
  })
})
