import type { PublicAlbum, PublicationSource, PublicScene } from './content/publications'

export const categories = [0, 1, 2, 3, 4, 5, 6] as const
export type Category = typeof categories[number]
export type AlbumSort = 'relevance' | 'published' | 'rating' | 'popular'
export type TagMode = 'required' | 'any' | 'excluded'
export interface AlbumEntry { source: PublicationSource; album: PublicAlbum }
export interface AlbumQuery {
  name: string
  category: Category | null
  sources: string[]
  required: string[]
  any: string[]
  excluded: string[]
  minRating: number
  minScenes: number
  maxScenes: number
  sort: AlbumSort
}
export const emptyAlbumQuery = (): AlbumQuery => ({
  name: '', category: null, sources: [], required: [], any: [], excluded: [],
  minRating: 1, minScenes: 0, maxScenes: 0, sort: 'relevance',
})
export function systemTag(id: number) { return 'system:' + id }
export function sourceTag(source: string, key: string) { return 'source:' + source + ':' + key }

function albumTags(entry: AlbumEntry): Set<string> {
  return new Set([
    ...entry.album.systemTagIds.map(systemTag),
    ...entry.album.customTagKeys.map(key => sourceTag(entry.source.sourceName, key)),
  ])
}
function normalized(value: string) {
  return value.normalize('NFKC').toLocaleLowerCase().trim().replace(/\s+/g, ' ')
}
function similarity(a: string, b: string): number {
  const left = Array.from(a.slice(0, 160))
  const right = Array.from(b.slice(0, 240))
  if (!left.length || !right.length) return 0
  let row = Array.from({ length: right.length + 1 }, (_, index) => index)
  for (let i = 0; i < left.length; i++) {
    const next = [i + 1]
    for (let j = 0; j < right.length; j++) {
      next.push(Math.min(row[j + 1] + 1, next[j] + 1, row[j] + Number(left[i] !== right[j])))
    }
    row = next
  }
  return 100 * (1 - row[right.length] / Math.max(left.length, right.length))
}
/** Fuzzy title score: exact titles rank first, contained phrases and typos follow. */
export function titleScore(query: string, title: string) {
  const a = normalized(query), b = normalized(title)
  if (!a) return 100
  if (a === b) return 100
  if (b.includes(a)) return 95
  if (a.includes(b) && b) return 90
  return similarity(a, b)
}

export function filterAlbums(entries: readonly AlbumEntry[], filter: AlbumQuery): AlbumEntry[] {
  const matches = entries.flatMap(entry => {
    const { album, source } = entry
    if (source.tagIds.includes(100) || album.systemTagIds.includes(100)) return []
    if (filter.sources.length && !filter.sources.includes(source.sourceName)) return []
    if (filter.category !== null && !album.systemTagIds.includes(filter.category)) return []
    if (filter.minScenes > 0 && album.sceneNum < filter.minScenes) return []
    if (filter.maxScenes > 0 && album.sceneNum > filter.maxScenes) return []
    if (filter.minRating > 1 && (album.rating === undefined || album.rating < filter.minRating)) return []
    const tags = albumTags(entry)
    if (!filter.required.every(tag => tags.has(tag))) return []
    if (filter.any.length && !filter.any.some(tag => tags.has(tag))) return []
    if (filter.excluded.some(tag => tags.has(tag))) return []
    const score = titleScore(filter.name, album.name)
    return score >= 15 ? [{ entry, score }] : []
  })
  const sourceOrder = [...new Set(entries.map(entry => entry.source.sourceName))]
  const now = Date.now() / 1000
  function sortValue(entry: AlbumEntry): number | undefined {
    if (filter.sort === 'published') return entry.album.publishedTimestamp
    if (filter.sort === 'rating') return albumRank(entry.album, 'rating', sourceOrder.indexOf(entry.source.sourceName), now)
    if (filter.sort === 'popular') return albumRank(entry.album, 'popular', sourceOrder.indexOf(entry.source.sourceName), now)
    return undefined
  }
  if (filter.sort === 'relevance') matches.sort((a, b) => b.score - a.score)
  else matches.sort((a, b) => (sortValue(b.entry) ?? -Infinity) - (sortValue(a.entry) ?? -Infinity) || b.score - a.score)
  return matches.map(item => item.entry)
}

export function filterScenes<T extends { bookmark: string; kind: number }>(scenes: readonly T[], query: string, kind: number | null) {
  const value = normalized(query)
  return scenes.map((scene, index) => ({ scene, index })).filter(({ scene, index }) =>
    (kind === null || scene.kind === kind) && (!value || normalized(scene.bookmark).includes(value) || String(index + 1) === value))
}


function tier(value: number, limits: number[], factors: number[]) {
  const index = limits.findIndex(limit => value <= limit)
  return factors[index < 0 ? factors.length - 1 : index]
}
function ageFactor(days: number) {
  const bounds = [1,2,3,7,30,60,120,365]
  const weights = [.5,.7,.9,1,.9,.8,.7,.6,.5]
  const index = bounds.findIndex(bound => days < bound)
  return weights[index < 0 ? weights.length - 1 : index]
}
/** Public ranking uses the native album quality, size, age and source factors.
 *  Do not invent community data; the Web order is deterministic without the native daily random factor. */
export function albumRank(album: PublicAlbum, order: 'rating' | 'popular', sourceIndex: number, now: number): number | undefined {
  const { firstPublishedTimestamp, publishedTimestamp, sceneNum, rating, ratingNum, weight, sizeBytes } = album
  if (firstPublishedTimestamp === undefined || publishedTimestamp === undefined) return undefined
  const age = (time: number) => ageFactor((now - time) / 86400)
  const sourceFactor = Math.max(1 - Math.max(0,sourceIndex) * .02,.6)
  if (order === 'rating') {
    if (rating === undefined || ratingNum === undefined) return undefined
    if (sceneNum <= 0) return 0
    const quality = tier(ratingNum,[10,30,100,300],[.3,.5,.7,.9,1])
    const factor = tier(ratingNum,[10,30,100,300],[.6,.7,.8,.9,1])
    return (rating * quality + 2 * (1 - quality)) * factor * (.3 * age(firstPublishedTimestamp) + .7 * age(publishedTimestamp)) * sourceFactor
  }
  if (weight === undefined || sizeBytes === undefined) return undefined
  if (sceneNum <= 0) return 0
  const size = tier(sizeBytes / 1048576,[20,50,100,200,500,2000,5000,10000,20000,50000],[.3,.4,.5,.7,.9,1,.9,.8,.7,.6,.5])
  const count = tier(sceneNum,[0,2,5,10,20,50,200,2000,5000],[0,.2,.3,.4,.5,.7,.9,1,.9,.7])
  return (weight / sceneNum) * size * count * (.5 * age(firstPublishedTimestamp) + .5 * age(publishedTimestamp)) * sourceFactor
}

/** Publishers sometimes repeat a generated number instead of a bookmark. */
export function sceneTitle(scene: PublicScene, index: number) {
  const title = scene.bookmark?.trim() ?? ''
  const ordinal = title.normalize('NFKC').match(/^(?:scene|场景|場景|シーン|#)?\s*0*(\d+)$/i)
  return ordinal && Number(ordinal[1]) === index + 1 ? '' : title
}

export function sceneEntryTitle(album: string, scene: PublicScene, index: number, label: string) {
  const bookmark = sceneTitle(scene,index)
  return album + ' · ' + (bookmark && bookmark !== album ? bookmark : label + ' ' + (index + 1))
}
