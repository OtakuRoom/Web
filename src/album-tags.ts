import { systemTag, sourceTag, emptyAlbumQuery, type AlbumQuery, type TagMode } from './album-query'
import { canonicalSource } from './content/source-identity'
import type { PublicationSource } from './content/publications'

const systemKeys: Record<string, number> = {
  't/album': 0, 't/galgame': 1, 't/manga': 2, 't/webtoon': 3, 't/game': 4, 't/anime': 5, 't/movie': 6,
  'i/r18': 100, 'i/attachment': 1000, 'i/video': 1001, 'l/english': 200, 'l/chinese': 201,
}
const customKeys: Record<string, string> = {
  '': 'Z', u: 'Z', s: 'c', p: 'd', c: 'e', g: 'f', art: 'g', a: 'h', f: 'i', m: 'j', o: '[',
}
const tagModes: Record<string, TagMode> = {'': 'required', '+': 'any', '-': 'excluded'}

/** Parses the native saved filter syntax; rejects an unsupported complete preset. */
export function parseSourceFilter(code: string, source: PublicationSource): AlbumQuery | undefined {
  const query = emptyAlbumQuery()
  const tokens = code.split(',').map(token => token.trim())
  for (let index = 0; index < tokens.length; index++) {
    const token = tokens[index]
    if (!token) continue
    if (/^[+-]?#/.test(token)) {
      const match = /^([+-]?)#(?:(\w+)\/)?([^#,\/\s]+)$/.exec(token)
      if (!match) return undefined
      const [,prefix,short='',identity] = match
      const systemId = systemKeys[short + '/' + identity]
      let key: string
      if (systemId !== undefined) key = systemTag(systemId)
      else {
        const category = customKeys[short]
        if (category === undefined) return undefined
        const nativeKey = '/' + category + '/' + identity
        key = sourceTag(source.sourceName, nativeKey)
      }
      query[tagModes[prefix]].push(key)
      continue
    }
    if (token.startsWith('@')) {
      const sourceToken = /^@source\(([^)]+)\)$/.exec(token)
      if (sourceToken) {
        try {
          const address = canonicalSource(sourceToken[1])
          query.sources.push(address)
        } catch { return undefined }
        continue
      }
      const scenes = /^@scene\((\d+)-(\d+)\)$/.exec(token)
      if (scenes) {
        const min = Number(scenes[1]), max = Number(scenes[2])
        if (!Number.isSafeInteger(min) || !Number.isSafeInteger(max) || (max && max < min)) return undefined
        query.minScenes = min; query.maxScenes = max
        continue
      }
      const stars = /^@star\(([1-5])\)$/.exec(token)
      if (stars) { query.minRating = Number(stars[1]); continue }
      return undefined
    }
    query.name = tokens.slice(index).join(', ')
    break
  }
  return query
}
