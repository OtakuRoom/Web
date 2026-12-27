import type { PublicAlbum, PublicationSource, PublicScene } from '../catalog/publications'

export const categoryIds = { all: null, album: 0, manga: 2, webtoon: 3, anime: 5, movie: 6, game: 4, galgame: 1 } as const
export type CategoryKey = keyof typeof categoryIds
export type Category = NonNullable<typeof categoryIds[CategoryKey]>
export const categories = Object.values(categoryIds).filter(value => value !== null)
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

export function emptyAlbumQuery(): AlbumQuery {
  return {
    name: '', category: null, sort: 'relevance', minScenes: 0, maxScenes: 0,
    minRating: 1, sources: [], required: [], any: [], excluded: [],
  }
}

export const systemTag = (id: number) => 'system:' + id
export const sourceTag = (source: string, id: string) => 'source:' + source + ':' + id

const normalize = (text: string) => text.normalize('NFKC').toLowerCase().trim().replace(/\s+/gu, ' ')

/** Bound fuzzy matching independently of the length of a publisher's title. */
export function titleScore(query: string, title: string) {
  const term = normalize(query)
  if (!term) return 100
  const name = normalize(title)
  if (name === term) return 100
  if (name.includes(term)) return 95
  if (!name) return 0
  if (term.includes(name)) return 90
  const left = [...term.slice(0, 160)]
  const right = [...name.slice(0, 240)]
  const length = Math.max(left.length, right.length)
  if (!left.some(c => right.includes(c)) || Math.min(left.length, right.length) < .15 * length) return 0
  const costs = Uint16Array.from({ length: right.length + 1 }, (_, i) => i)
  for (let i = 0; i < left.length; i++) {
    let prior = costs[0]++
    for (let j = 1; j < costs.length; j++) {
      const saved = costs[j]
      costs[j] = Math.min(costs[j - 1] + 1, saved + 1, prior + Number(left[i] !== right[j - 1]))
      prior = saved
    }
  }
  return 100 * (length - costs[right.length]) / length
}

function passes({ album, source }: AlbumEntry, query: AlbumQuery) {
  if (source.tagIds.includes(100) || album.systemTagIds.includes(100)) return false
  if (query.sources.length && !query.sources.includes(source.sourceName)) return false
  if (query.category !== null && !album.systemTagIds.includes(query.category)) return false
  if (album.sceneNum < query.minScenes || query.maxScenes > 0 && album.sceneNum > query.maxScenes) return false
  if ((album.rating ?? 1) < query.minRating) return false
  if (!query.required.length && !query.any.length && !query.excluded.length) return true
  const tags = new Set(album.systemTagIds.map(systemTag))
  for (const id of album.customTagKeys) tags.add(sourceTag(source.sourceName, id))
  const has = (key: string) => tags.has(key)
  return query.required.every(has) && (!query.any.length || query.any.some(has)) && !query.excluded.some(has)
}

function factor(value: number, bounds: number[], factors: number[]) {
  const i = bounds.findIndex(bound => value <= bound)
  return factors[i < 0 ? factors.length - 1 : i]
}

/** The App's deterministic score components. Missing statistics stay unknown. */
export function albumRank(item: PublicAlbum, sort: 'rating' | 'popular', sourceIndex: number, now: number) {
  const { publishedTimestamp, firstPublishedTimestamp, sceneNum, rating, ratingNum, weight, sizeBytes } = item
  if (publishedTimestamp === undefined || firstPublishedTimestamp === undefined) return
  const age = (time: number) => factor(Math.floor((now - time) / 86400), [0, 1, 2, 6, 29, 59, 119, 364],
    [.5, .7, .9, 1, .9, .8, .7, .6, .5])
  const release = age(firstPublishedTimestamp)
  const update = age(publishedTimestamp)
  const source = Math.max(.6, 1 - Math.max(0, sourceIndex) * .02)
  if (sort === 'rating') {
    if (rating === undefined || ratingNum === undefined) return
    if (!sceneNum) return 0
    const quality = factor(ratingNum, [10, 30, 100, 300], [.3, .5, .7, .9, 1])
    const count = factor(ratingNum, [10, 30, 100, 300], [.6, .7, .8, .9, 1])
    return (2 + (rating - 2) * quality) * count * source * (.3 * release + .7 * update)
  }
  if (weight === undefined || sizeBytes === undefined) return
  if (!sceneNum) return 0
  const size = factor(sizeBytes / 1048576, [20, 50, 100, 200, 500, 2000, 5000, 10000, 20000, 50000],
    [.3, .4, .5, .7, .9, 1, .9, .8, .7, .6, .5])
  const volume = factor(sceneNum, [2, 5, 10, 20, 50, 200, 2000, 5000], [.2, .3, .4, .5, .7, .9, 1, .9, .7])
  return weight / sceneNum * size * volume * source * (release + update) / 2
}

export function filterAlbums(entries: readonly AlbumEntry[], query: AlbumQuery): AlbumEntry[] {
  const now = Date.now() / 1000
  const order = new Map<string, number>()
  const results: { entry: AlbumEntry; score: number; rank: number }[] = []
  for (const entry of entries) {
    const { album, source } = entry
    if (!order.has(source.sourceName)) order.set(source.sourceName, order.size)
    if (!passes(entry, query)) continue
    const score = query.name ? titleScore(query.name, album.name) : 100
    if (score < 15) continue
    const rank = query.sort === 'relevance' ? score : query.sort === 'published' ? album.publishedTimestamp
      : albumRank(album, query.sort, order.get(source.sourceName)!, now)
    results.push({ entry, score, rank: rank ?? -1 })
  }
  return results.sort((a, b) => b.rank - a.rank || b.score - a.score).map(result => result.entry)
}

export function filterScenes<T extends Pick<PublicScene, 'kind' | 'bookmark'>>(scenes: readonly T[], input: string, kind: number | null) {
  const phrase = normalize(input)
  return scenes.flatMap((scene, index) => {
    if (kind !== null && kind !== scene.kind) return []
    if (phrase && phrase !== String(index + 1) && !normalize(scene.bookmark).includes(phrase)) return []
    return [{ scene, index }]
  })
}

export function sceneTitle(scene: PublicScene, index: number) {
  const text = scene.bookmark?.trim() ?? ''
  const n = normalize(text).match(/^(?:#|scene|场景|場景|シーン)?\s*(\d+)$/)
  return n && Number(n[1]) === index + 1 ? '' : text
}

export function sceneEntryTitle(album: string, scene: PublicScene, index: number, label: string) {
  const text = sceneTitle(scene, index)
  return album + ' · ' + (text && text !== album ? text : label + ' ' + (index + 1))
}
