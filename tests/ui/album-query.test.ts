import { describe, it, expect } from 'vitest'
import { emptyAlbumQuery, filterAlbums, filterScenes, sourceTag, systemTag, titleScore, type AlbumEntry } from '../../src/workshop/query'
import { parseSourceFilter } from '../../src/workshop/presets'
import type { PublicationSource, PublicAlbum } from '../../src/catalog/publications'

const source: PublicationSource = {
  name: 'Catalog', publisherName: '', description: '', sourceName: 'k51qzi5uqu5dhcfivw8yfdw1dygs63fd2c21qjdxhucna902gu9esnqb41dku6',
  signedPath: '', manifests: [], tagIds: [], tags: { '/g/Artist': {l10nName:{'0':'Artist'}} }, filters: [],
}
function entry(name: string, extra: Partial<PublicAlbum>, parent = source): AlbumEntry {
  return { source: parent, album: {
    name, identity: name, ipfsHash: 'bafy-' + name, version: 1, thumbnailPath: '',
    sourceName: parent.sourceName, sceneNum: 12, systemTagIds: [0], customTagKeys: [], ...extra,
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
