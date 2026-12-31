import type { PublicAlbum, PublicationSource, PublicScene } from '../catalog/publications'

export const categoryIds = { all: null, album: 0, manga: 2, webtoon: 3, anime: 5, movie: 6, game: 4, galgame: 1 } as const
export type CategoryKey = keyof typeof categoryIds
export type Category = NonNullable<typeof categoryIds[CategoryKey]>
export const categories = Object.values(categoryIds).filter(value => value !== null)
export const albumSorts = ['relevance', 'published', 'rating', 'popular', 'sceneCountAsc', 'sceneCountDesc'] as const
export type AlbumSort = typeof albumSorts[number]

// The public projection uses zero for absent or invalid scene counts.
export function knownSceneCount(album: PublicAlbum) {
  return Number.isSafeInteger(album.sceneNum) && album.sceneNum > 0 ? album.sceneNum : undefined
}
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

export { normalize as normalizeTitle, titleMatcher, yieldToInput }

export function titleScore(query: string, title: string) {
  return titleMatcher(normalize(query))(normalize(title))
}

/** Reuse the bounded edit-distance row for every title in this search. */
function titleMatcher(term: string) {
  const titleLimit = 240
  const left = [...term.slice(0, 160)].map(c => c.codePointAt(0))
  const characters = new Set(left)
  const costs = new Uint16Array(titleLimit + 1)
  return (name: string) => {
    if (!term || name === term) return 100
    if (name.includes(term)) return 95
    if (!name) return 0
    if (term.includes(name)) return 90
    const right = [...name.slice(0, titleLimit)].map(c => c.codePointAt(0))
    const length = Math.max(left.length, right.length)
    if (Math.min(left.length, right.length) < .15 * length || !right.some(c => characters.has(c))) return 0
    for (let j = 0; j <= right.length; j++) costs[j] = j
    for (let i = 0; i < left.length; i++) {
      let prior = costs[0]++
      for (let j = 1; j <= right.length; j++) {
        const saved = costs[j]
        costs[j] = Math.min(costs[j - 1] + 1, saved + 1, prior + Number(left[i] !== right[j - 1]))
        prior = saved
      }
    }
    return 100 * (length - costs[right.length]) / length
  }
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

/** The preview needs only twelve cards. Keep equal scores in publication order. */
export function rankedShelf(entries: readonly AlbumEntry[], key: 'rating' | 'popular' | 'published',
    rank: boolean, preview = false) {
  const now = Date.now() / 1000
  const index = new Map<string, number>()
  const rows: { entry: AlbumEntry; score: number }[] = []
  for (const entry of entries) {
    const name = entry.source.sourceName
    if (!index.has(name)) index.set(name, index.size)
    const score = key === 'published' ? entry.album.publishedTimestamp : albumRank(entry.album, key, index.get(name)!, now)
    if (score === undefined) continue
    if (!preview) rows.push({ entry, score })
    else {
      if (rows.length === 12 && (!rank || score <= rows[11].score)) continue
      let i = rows.length
      while (rank && i > 0 && rows[i - 1].score < score) i--
      rows.splice(i, 0, { entry, score })
      if (rows.length > 12) rows.pop()
    }
  }
  if (rank && !preview) rows.sort((a, b) => b.score - a.score)
  return rows.map(row => row.entry)
}

function albumSearch(query: AlbumQuery, preset?: AlbumQuery) {
  // Snapshot mutable controls before yielding. Each layer keeps its own ANY group.
  const layers = (preset ? [preset, query] : [query]).map(layer => ({
    ...layer, sources: new Set(layer.sources), required: [...layer.required],
    any: [...layer.any], excluded: [...layer.excluded],
  }))
  const tagged = layers.filter(layer => layer.required.length || layer.any.length || layer.excluded.length)
  const terms = [...new Set(layers.map(layer => normalize(layer.name)).filter(Boolean))].map(titleMatcher)
  const sort = query.sort
  const now = Date.now() / 1000
  const order = new Map<string, number>()
  const matches: AlbumEntry[] = []
  const ranked: { entry: AlbumEntry; score: number; rank: number }[] = []

  function add(entry: AlbumEntry) {
    const { album, source } = entry
    if (sort === 'rating' || sort === 'popular') {
      if (!order.has(source.sourceName)) order.set(source.sourceName, order.size)
    }
    if (source.tagIds.includes(100) || album.systemTagIds.includes(100)) return
    for (const layer of layers) {
      if (layer.sources.size && !layer.sources.has(source.sourceName)) return
      if (layer.category !== null && !album.systemTagIds.includes(layer.category)) return
      if (album.sceneNum < layer.minScenes || layer.maxScenes > 0 && album.sceneNum > layer.maxScenes) return
      if ((album.rating ?? 1) < layer.minRating) return
    }
    if (tagged.length) {
      const tags = new Set(album.systemTagIds.map(systemTag))
      for (const id of album.customTagKeys) tags.add(sourceTag(source.sourceName, id))
      const has = (key: string) => tags.has(key)
      for (const layer of tagged) {
        if (!layer.required.every(has) || layer.any.length && !layer.any.some(has) || layer.excluded.some(has)) return
      }
    }
    if (!terms.length && sort === 'relevance') {
      matches.push(entry)
      return
    }
    let score = 100
    if (terms.length) {
      const title = normalize(album.name)
      // Each term must qualify. The last nonempty term determines relevance.
      for (const match of terms) {
        score = match(title)
        if (score < 15) return
      }
    }
    let rank: number | undefined
    if (sort === 'sceneCountAsc' || sort === 'sceneCountDesc') {
      const count = knownSceneCount(album)
      rank = count === undefined ? -Infinity : sort === 'sceneCountAsc' ? -count : count
    } else rank = sort === 'relevance' ? score : sort === 'published' ? album.publishedTimestamp
      : albumRank(album, sort, order.get(source.sourceName)!, now)
    ranked.push({ entry, score, rank: rank ?? -1 })
  }

  function finish() {
    if (!ranked.length) return matches
    return ranked.sort((a, b) => b.rank - a.rank || b.score - a.score).map(result => result.entry)
  }
  return { add, finish }
}

export function filterAlbums(entries: readonly AlbumEntry[], query: AlbumQuery, preset?: AlbumQuery): AlbumEntry[] {
  const search = albumSearch(query, preset)
  for (const entry of entries) search.add(entry)
  return search.finish()
}

// A posted task lets input run between batches without a timer delay per batch.
function yieldToInput() {
  return new Promise<void>(resolve => {
    const { port1, port2 } = new MessageChannel()
    port1.onmessage = () => {
      port1.close()
      port2.close()
      resolve()
    }
    port2.postMessage(null)
  })
}

/** Yields between batches and rejects with the abort reason instead of returning partial matches. */
export async function filterAlbumsAsync(entries: readonly AlbumEntry[], query: AlbumQuery, signal: AbortSignal,
  preset?: AlbumQuery): Promise<AlbumEntry[]> {
  signal.throwIfAborted()
  const search = albumSearch(query, preset)
  let index = 0
  while (index < entries.length) {
    const deadline = performance.now() + 6
    const limit = Math.min(entries.length, index + 4096)
    do {
      const end = Math.min(limit, index + 32)
      while (index < end) search.add(entries[index++])
    } while (index < limit && performance.now() < deadline)
    if (index < entries.length) await yieldToInput()
    signal.throwIfAborted()
  }
  return search.finish()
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
