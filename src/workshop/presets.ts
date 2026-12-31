import { watch } from 'vue'
import { personalScope, personalStorageKey, type PersonalScope } from '../account/personalScope'
import { editStorage } from '../app/storageLock'
import { parseSourceList } from '../catalog/config'
import { canonicalSource } from '../catalog/identity'
import type { PublicationSource } from '../catalog/publications'
import { abortScope } from '../network/abort-scope'
import { categoryIds, emptyAlbumQuery, sourceTag, systemTag, type AlbumQuery, type CategoryKey } from './query'

const system = new Map<string, number>([
  ['i/r18', 100], ['l/english', 200], ['l/chinese', 201], ['i/attachment', 1000], ['i/video', 1001],
])
for (const [name, id] of Object.entries(categoryIds)) if (id !== null) system.set('t/' + name, id)

const codes = new Map([
  ['', 'Z'], ['u', 'Z'], ['s', 'c'], ['p', 'd'], ['c', 'e'], ['g', 'f'], ['art', 'g'],
  ['a', 'h'], ['f', 'i'], ['m', 'j'], ['o', '['],
])

// Same approximate display width as the App's input formatter.
export function withinWidth(value: string, limit: number) {
  for (const char of value) {
    limit -= char.charCodeAt(0) < 128 ? 1 : 2
    if (limit < 0) return false
  }
  return true
}

function parseTag(value: string, source: string) {
  if (system.has(value)) return systemTag(system.get(value)!)
  const match = /^(?:(\w+)\/)?([^#,\r\n/]+)$/.exec(value)
  if (!match) return
  const category = codes.get(match[1] ?? '')
  const name = match[2].trim()
  if (category && name && withinWidth(name, 64)) return sourceTag(source, '/' + category + '/' + name)
}

/** A preset is data. Reject an unsupported constraint instead of broadening the search. */
export function parseSourceFilter(code: string, source: PublicationSource): AlbumQuery | undefined {
  if (code.length > 8192) return
  const query = emptyAlbumQuery()
  const tokens = code.split(',')
  for (const [i, token] of tokens.entries()) {
    const part = token.trim()
    if (!part) return
    const tag = /^([-+]?)#(.*)$/s.exec(part)
    if (tag) {
      const id = parseTag(tag[2], source.sourceName)
      if (!id) return
      const list = tag[1] === '+' ? query.any : tag[1] === '-' ? query.excluded : query.required
      if (!list.includes(id)) list.push(id)
      continue
    }
    if (!part.startsWith('@')) {
      query.name = [part, ...tokens.slice(i + 1)].join(',').trim().replaceAll('\n', ' | ')
      break
    }
    const directive = /^@(source|scene|star)\(([^()]+)\)$/.exec(part)
    if (!directive) return
    const [, kind, arg] = directive
    if (kind === 'source') {
      try {
        const name = canonicalSource(arg)
        if (!query.sources.includes(name)) query.sources.push(name)
      } catch { return }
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

export interface SavedPreset {
  id: string
  title: string
  query: AlbumQuery
  /** Identifies a copied filter, never an authority to load its source. */
  publisher?: { source: string; identity: string }
}
export interface PresetBook {
  items: SavedPreset[]
  enabled: Partial<Record<CategoryKey, string[]>>
}
export type PresetChange =
  | { kind: 'create' | 'edit'; category?: CategoryKey; item: SavedPreset }
  | { kind: 'delete'; id: string }
  | { kind: 'apply'; category: CategoryKey; ids: string[]; copies?: SavedPreset[] }
export type PresetRead = PresetBook | 'invalid' | 'storage'
export type PresetResult = PresetRead | 'limit' | 'conflict' | 'aborted' | 'timeout'

type Fixed = readonly string[] | undefined
type CheckSource = (name: string) => boolean
export const maxItems = 1000
export const maxEnabled = 100
const maxLength = 2 * 1024 * 1024
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/
const knownTags = new Set(Array.from(system.values(), systemTag))
const customCodes = new Set(codes.values())
const typeTags = new Set(Object.values(categoryIds).filter(value => value !== null).map(systemTag))
const queryFields = ['name', 'category', 'sort', 'sources', 'required', 'any', 'excluded', 'minRating', 'minScenes', 'maxScenes']

function scopeFor(fixed: Fixed) {
  const names = fixed === undefined ? undefined : [...parseSourceList(fixed)].sort()
  const key = 'otakuroom-presets-v1:' + (names ? names.join(',') : 'normal')
  const known = new Set(names)
  function accepts(name: string) {
    if (known.has(name)) return true
    if (names || typeof name !== 'string' || name.length > 256) return false
    try {
      if (canonicalSource(name) !== name) return false
      known.add(name)
      return true
    } catch { return false }
  }
  return { key, accepts }
}

// Never ignore an unrecognized criterion, including in the negative and ANY groups.
function fields(value: object, keys: string[]) {
  return !!value && typeof value === 'object' && !Array.isArray(value) &&
    Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key))
}

function validTag(value: string, accepts: CheckSource) {
  if (knownTags.has(value)) return true
  if (typeof value !== 'string' || value.length > 512) return false
  const match = /^source:([a-z0-9]+):\/(.)\/([^#,\r\n/]+)$/.exec(value)
  return !!match && customCodes.has(match[2]) && !!match[3].trim() && accepts(match[1])
}

export function terms(q: AlbumQuery) {
  return q.required.length + q.any.length + q.excluded.length + q.sources.length +
    Number(q.minRating > 1) + Number(!!(q.minScenes || q.maxScenes)) + Number(!!q.name)
}

function validList(list: string[], accepts: (value: string) => boolean) {
  if (!Array.isArray(list) || list.length !== new Set(list).size) return false
  for (const entry of list) if (!accepts(entry)) return false
  return true
}

function validItem(item: SavedPreset, accepts: CheckSource) {
  if (!item || !fields(item, item.publisher ? ['id', 'title', 'query', 'publisher'] : ['id', 'title', 'query'])) return false
  const { id, title, publisher, query: q } = item
  if (typeof id !== 'string' || !uuid.test(id) || typeof title !== 'string' ||
      !title.trim() || title.length > 8192 || /[\r\n]/.test(title)) return false
  if (publisher && (!fields(publisher, ['source', 'identity']) || !accepts(publisher.source) ||
      typeof publisher.identity !== 'string' || !publisher.identity.trim() ||
      new TextEncoder().encode(publisher.identity).length > 255)) return false
  if (!fields(q, queryFields) || q.category !== null || q.sort !== 'relevance' ||
      typeof q.name !== 'string' || q.name.length > 8192 || q.name.trim() !== q.name || /[\r\n]/.test(q.name) ||
      !Number.isInteger(q.minRating) || q.minRating < 1 || q.minRating > 5 ||
      !Number.isSafeInteger(q.minScenes) || q.minScenes < 0 ||
      !Number.isSafeInteger(q.maxScenes) || q.maxScenes < 0 || (q.maxScenes && q.maxScenes < q.minScenes)) return false
  if (!validList(q.sources, accepts) ||
      ![q.required, q.any, q.excluded].every(group => validList(group, value => validTag(value, accepts)))) return false
  const count = terms(q)
  if (!count || publisher) return count > 0
  // A local definition can include one category constraint outside the 12 editable terms.
  return !q.name && title.trim() === title && withinWidth(title, 20) &&
    count <= 12 + Number(q.required.some(tag => typeTags.has(tag)))
}

export function matchesCategory(item: SavedPreset, category: CategoryKey) {
  const id = categoryIds[category]
  return Object.hasOwn(categoryIds, category) && (id === null || item.query.required.includes(systemTag(id)))
}

/** A published definition can still be used when it exceeds the local editor's limits. */
export function presetValidator(category: CategoryKey, fixed?: Fixed) {
  // Resolve the configured source set once for the entire list of offers.
  try {
    const { accepts } = scopeFor(fixed)
    return (item: SavedPreset) => validItem(item, accepts) && matchesCategory(item, category)
  } catch { return () => false }
}

export function editablePreset(item: SavedPreset, category: CategoryKey, previous?: SavedPreset) {
  if (!presetValidator(category)(item) || item.title.trim() !== item.title || !withinWidth(item.title, 20)) return false
  if ((previous && previous.id !== item.id) || previous?.publisher?.source !== item.publisher?.source ||
      previous?.publisher?.identity !== item.publisher?.identity || item.query.name !== (previous?.query.name ?? '')) return false
  const count = terms(item.query) - Number(category !== 'all')
  // Renaming an imported definition must preserve every signed term, even above the editor limit.
  const rename = previous?.publisher && JSON.stringify(item.query) === JSON.stringify(previous.query)
  return count > 0 && (count <= 12 || !!rename)
}

function validBook(book: PresetBook, accepts: CheckSource) {
  if (!fields(book, ['items', 'enabled']) || !Array.isArray(book.items) || book.items.length > maxItems ||
      !book.enabled || typeof book.enabled !== 'object' || Array.isArray(book.enabled)) return false
  const index = new Map<string, SavedPreset>()
  const copies = new Set<string>()
  for (const item of book.items) {
    if (!validItem(item, accepts) || index.has(item.id)) return false
    index.set(item.id, item)
    if (item.publisher) {
      const key = item.publisher.source + ':' + item.publisher.identity
      if (copies.has(key)) return false
      copies.add(key)
    }
  }
  for (const [category, ids] of Object.entries(book.enabled)) {
    if (!Object.hasOwn(categoryIds, category) || !Array.isArray(ids) ||
        ids.length > maxEnabled || ids.length !== new Set(ids).size) return false
    for (const id of ids) {
      const item = index.get(id)
      if (!item || !matchesCategory(item, category as CategoryKey)) return false
    }
  }
  return true
}

function storageScope(fixed: Fixed, owner: PersonalScope) {
  const scope = scopeFor(fixed)
  return { ...scope, key: personalStorageKey(scope.key, owner) }
}

function snapshot({ key, accepts }: ReturnType<typeof storageScope>): PresetRead {
  let raw
  try { raw = localStorage.getItem(key) } catch { return 'storage' }
  if (raw === null) return { items: [], enabled: {} }
  if (raw.length > maxLength) return 'invalid'
  try {
    const book: PresetBook = JSON.parse(raw)
    return validBook(book, accepts) ? book : 'invalid'
  } catch { return 'invalid' }
}

export function readPresets(fixed?: Fixed): PresetRead {
  const owner = personalScope.value
  if (!owner) return { items: [], enabled: {} }
  try { return snapshot(storageScope(fixed, owner)) } catch { return 'invalid' }
}

export function watchPresets(fixed: Fixed, onChange: (value: PresetRead) => void) {
  let base: string
  try { base = scopeFor(fixed).key } catch {
    onChange('invalid')
    return () => {}
  }
  const refresh = () => onChange(readPresets(fixed))
  function changed(event: StorageEvent) {
    const owner = personalScope.value
    if (!owner || (event.key !== null && event.key !== personalStorageKey(base, owner))) return
    try { if (event.storageArea && event.storageArea !== localStorage) return }
    catch { return onChange('storage') }
    refresh()
  }
  const stop = watch(personalScope, refresh, { flush: 'sync' })
  window.addEventListener('storage', changed)
  window.addEventListener('pageshow', refresh)
  return () => {
    stop()
    window.removeEventListener('storage', changed)
    window.removeEventListener('pageshow', refresh)
  }
}

function revise(book: PresetBook, change: PresetChange): PresetResult {
  const items = [...book.items]
  const enabled = { ...book.enabled }
  if (change.kind === 'apply') {
    const copies = change.copies ?? []
    if (change.ids.length > maxEnabled || items.length + copies.length > maxItems) return 'limit'
    if (!Object.hasOwn(categoryIds, change.category) ||
        copies.some(item => !item.publisher || !change.ids.includes(item.id))) return 'invalid'
    items.push(...copies)
    enabled[change.category] = change.ids
  } else if (change.kind === 'delete') {
    const index = items.findIndex(item => item.id === change.id)
    if (index < 0) return 'conflict'
    items.splice(index, 1)
    for (const category of Object.keys(enabled) as CategoryKey[]) {
      enabled[category] = enabled[category]!.filter(id => id !== change.id)
    }
  } else {
    const index = items.findIndex(item => item.id === change.item.id)
    if (change.kind === 'create') {
      if (index >= 0) return 'conflict'
      if (items.length >= maxItems) return 'limit'
      if (!editablePreset(change.item, change.category ?? 'all')) return 'invalid'
      items.push(change.item)
    } else {
      if (index < 0) return 'conflict'
      if (!editablePreset(change.item, change.category ?? 'all', items[index])) return 'invalid'
      items[index] = change.item
    }
  }
  items.sort((a, b) => a.title < b.title ? -1 : a.title > b.title ? 1 : 0)
  return { items, enabled }
}

/** One locked replacement commits the library and every affected ordered list together. */
export async function savePresets(fixed: Fixed, expected: PresetBook, change: PresetChange,
    parent?: AbortSignal, current?: () => boolean): Promise<PresetResult> {
  const owner = personalScope.value
  if (parent?.aborted || !owner) return 'aborted'
  // Freeze the intent before queuing. Editing a form while another tab holds the
  // lock must not change the pending write or turn a deleted ID into an import.
  let scope: ReturnType<typeof storageScope>, before: string, after: string
  try {
    scope = storageScope(fixed, owner)
    before = JSON.stringify(expected)
    const next = revise(expected, change)
    if (typeof next === 'string') return next
    if (!validBook(next, scope.accepts)) return 'invalid'
    after = JSON.stringify(next)
    if (after.length > maxLength) return 'limit'
  } catch { return 'invalid' }

  const { signal, dispose } = abortScope(5000, parent)
  try {
    const result = await editStorage(navigator.locks, scope.key, signal, (): PresetResult => {
      if (personalScope.value !== owner) return 'aborted'
      const latest = snapshot(scope)
      if (typeof latest === 'string') return latest
      if (JSON.stringify(latest) !== before) return 'conflict'
      if (current && !current()) return 'invalid'
      if (after !== before) localStorage.setItem(scope.key, after)
      return JSON.parse(after)
    })
    return personalScope.value === owner ? result : 'aborted'
  } catch {
    if (parent?.aborted || personalScope.value !== owner) return 'aborted'
    return signal.aborted ? 'timeout' : 'storage'
  } finally { dispose() }
}
