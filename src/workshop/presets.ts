import { canonicalSource } from '../catalog/identity'
import type { PublicationSource } from '../catalog/publications'
import { categoryIds, emptyAlbumQuery, sourceTag, systemTag, type AlbumQuery } from './query'

const system = new Map<string, number>([
  ['i/r18', 100], ['l/english', 200], ['l/chinese', 201], ['i/attachment', 1000], ['i/video', 1001],
])
for (const [name, id] of Object.entries(categoryIds)) if (id !== null) system.set('t/' + name, id)

const codes = new Map([
  ['', 'Z'], ['u', 'Z'], ['s', 'c'], ['p', 'd'], ['c', 'e'], ['g', 'f'], ['art', 'g'],
  ['a', 'h'], ['f', 'i'], ['m', 'j'], ['o', '['],
])

function parseTag(value: string, source: string) {
  if (system.has(value)) return systemTag(system.get(value)!)
  const match = /^(?:(\w+)\/)?([^#,\s/]+)$/.exec(value)
  if (!match) return
  const category = codes.get(match[1] ?? '')
  if (category) return sourceTag(source, '/' + category + '/' + match[2])
}

/** A preset is data. Reject an unsupported constraint instead of broadening the search. */
export function parseSourceFilter(code: string, source: PublicationSource): AlbumQuery | undefined {
  if (code.length > 8192) return
  const query = emptyAlbumQuery()
  const tokens = code.split(',').map(value => value.trim()).filter(Boolean)
  for (const [i, part] of tokens.entries()) {
    const tag = /^([-+]?)#(.*)$/.exec(part)
    if (tag) {
      const id = parseTag(tag[2], source.sourceName)
      if (!id) return
      const list = tag[1] === '+' ? query.any : tag[1] === '-' ? query.excluded : query.required
      if (!list.includes(id)) list.push(id)
      continue
    }
    if (!part.startsWith('@')) {
      query.name = tokens.slice(i).join(', ')
      break
    }
    const directive = /^@(source|scene|star)\(([^()]+)\)$/.exec(part)
    if (!directive) return
    const [, kind, arg] = directive
    if (kind === 'source') {
      try { query.sources.push(canonicalSource(arg)) } catch { return }
    } else if (kind === 'star') {
      if (!/^[1-5]$/.test(arg)) return
      query.minRating = Number(arg)
    } else {
      if (!/^\d+-\d+$/.test(arg)) return
      const [min, max] = arg.split('-').map(Number)
      if (!Number.isSafeInteger(min) || !Number.isSafeInteger(max) || max !== 0 && max < min) return
      query.minScenes = min
      query.maxScenes = max
    }
  }
  return query
}
