import { afterEach, describe, expect, it, vi } from 'vitest'
import { base36 } from 'multiformats/bases/base36'
import { CID } from 'multiformats/cid'
import { create } from 'multiformats/hashes/digest'
import type { PublicationSource } from '../../src/catalog/publications'
import { retirePersonalScope, setPersonalScope } from '../../src/account/personalScope'
import { emptyAlbumQuery, sourceTag, systemTag, type AlbumQuery } from '../../src/workshop/query'
import {
  editablePreset, parseSourceFilter, presetValidator, readPresets, savePresets, watchPresets,
  type PresetBook, type PresetResult, type SavedPreset,
} from '../../src/workshop/presets'

const [a, b] = [1, 2].map(n => CID.createV1(0x72, create(0x12, new Uint8Array(32).fill(n))).toString(base36))
const manga = systemTag(2)
function item(n: number, terms: Partial<AlbumQuery> = { required: [manga], minRating: 3 }): SavedPreset {
  return { id: '00000000-0000-4000-8000-' + String(n).padStart(12, '0'), title: '海岸',
    query: { ...emptyAlbumQuery(), ...terms } }
}
function copy(n: number, terms: Partial<AlbumQuery>, source = a): SavedPreset {
  return { ...item(n, terms), publisher: { source, identity: 'publisher-filter' } }
}
function book(value: PresetResult = readPresets()): PresetBook {
  if (typeof value === 'string') throw Error('Expected a valid preset book, got ' + value)
  return value
}
function browser() {
  const tab = new EventTarget()
  const data = new Map<string, string>()
  const storage = {
    getItem: vi.fn((key: string) => data.get(key) ?? null),
    setItem: vi.fn((key: string, value: string) => { data.set(key, value) }),
  }
  const request = vi.fn(async (_key: string, _options: LockOptions, edit: () => unknown) => {
    await Promise.resolve()
    return edit()
  })
  vi.stubGlobal('localStorage', storage)
  vi.stubGlobal('window', tab)
  vi.stubGlobal('navigator', { locks: { request } })
  retirePersonalScope()
  setPersonalScope('anonymous')
  function key(fixed?: string[]) {
    readPresets(fixed)
    return storage.getItem.mock.lastCall![0]
  }
  function notify(key: string | null, area: object = storage) {
    tab.dispatchEvent(Object.assign(new Event('storage'), { key, storageArea: area, newValue: 'untrusted' }))
  }
  return { data, key, request, storage, notify, tab }
}
afterEach(() => {
  retirePersonalScope()
  vi.unstubAllGlobals()
})

describe('saved workshop filters', () => {
  it('saves individual definitions immediately and keeps enabled order independent for each category', async () => {
    browser()
    const first = item(1), second = item(2)
    const initial = book()
    const one = book(await savePresets(undefined, initial, { kind: 'create', category: 'manga', item: first }))
    const both = book(await savePresets(undefined, one, { kind: 'create', item: second }))
    expect(initial).toEqual({ items: [], enabled: {} })
    // Discarding a selection draft leaves the library intact.
    expect(book()).toEqual({ items: [first, second], enabled: {} })
    const ids = [first.id, second.id]
    const all = book(await savePresets(undefined, both, { kind: 'apply', category: 'all', ids }))
    const enabled = book(await savePresets(undefined, all, { kind: 'apply', category: 'manga', ids: [...ids].reverse() }))
    const replacement = { ...first, title: 'Evening', query: { ...first.query, minScenes: 15 } }
    const edited = book(await savePresets(undefined, enabled, { kind: 'edit', category: 'manga', item: replacement }))
    expect(edited.items).toEqual([replacement, second])
    expect(edited.enabled).toEqual({ all: ids, manga: [...ids].reverse() })
    expect(await savePresets(undefined, edited, { kind: 'edit', item: item(1, { minRating: 4 }) })).toBe('invalid')
    const removed = book(await savePresets(undefined, edited, { kind: 'delete', id: first.id }))
    expect(removed).toEqual({ items: [second], enabled: { all: [second.id], manga: [second.id] } })
    expect(book()).toEqual(removed)
    expect(edited.enabled.all).toEqual(ids)
  })

  it('copies only selected definitions on Done, keeping publisher identity, names and every signed condition', async () => {
    const { storage } = browser()
    const code = '#t/manga,#art/Blue Room,+#l/chinese,-#g/Harbor,@source(/ipns/' + a + '),@star(4),@scene(1-8),Blue,  Sea'
    const parsed = parseSourceFilter(code, { sourceName: a } as PublicationSource)!
    expect(parsed).toEqual({ category: null, sort: 'relevance', sources: [a], minRating: 4, minScenes: 1, maxScenes: 8,
      required: [manga, sourceTag(a, '/g/Blue Room')], any: [systemTag(201)], excluded: [sourceTag(a, '/f/Harbor')],
      name: 'Blue,  Sea' })
    const first = copy(1, parsed), second = copy(2, { name: 'Other' }, b)
    const initial = book()
    const apply = { kind: 'apply' as const, category: 'all' as const, copies: [first, second] }
    expect(await savePresets(undefined, initial, { ...apply, ids: [first.id] })).toBe('invalid')
    expect(storage.setItem).not.toHaveBeenCalled()
    const saved = book(await savePresets(undefined, initial, { ...apply, ids: [second.id, first.id] }))
    expect(book()).toEqual({ items: [first, second], enabled: { all: [second.id, first.id] } })
    const duplicate = copy(3, { name: 'Different' })
    expect(await savePresets(undefined, saved, { kind: 'apply', category: 'all', ids: [duplicate.id], copies: [duplicate] })).toBe('invalid')
    expect(await savePresets(undefined, saved, { kind: 'edit', item: { ...first, query: { ...parsed, name: '' } } })).toBe('invalid')
    expect(await savePresets(undefined, saved, { kind: 'edit', item: { ...second, publisher: first.publisher } })).toBe('invalid')
    expect(book()).toEqual(saved)
  })

  it('keeps valid expression boundaries and fails closed on incomplete source or tag tokens', () => {
    const source = { sourceName: a } as PublicationSource
    for (const code of ['', '#t/manga,,@star(4)', '#art/A\nB', '-#art/', '+#t/new', '#art/' + '天'.repeat(33),
      '#t/manga,@source(bad)', '@scene(0-9999999999999999999999)', '@star(6)']) {
      expect(parseSourceFilter(code, source)).toBeUndefined()
    }
    const parsed = parseSourceFilter('@source(' + a + '),@source(/ipns/' + a + '),#t/album,Sea,,  Sky', source)!
    expect(parsed.sources).toEqual([a])
    expect(parsed.name).toBe('Sea,,  Sky')
    expect(presetValidator('album')(copy(1, parsed))).toBe(true)
    expect(presetValidator('manga')(copy(1, parsed))).toBe(false)
  })

  it('distinguishes usable publisher definitions from the App editing limits without truncation', async () => {
    browser()
    const tags = Array.from({ length: 13 }, (_, i) => sourceTag(a, '/g/Tag ' + i))
    const large = { ...copy(1, { required: [manga, ...tags] }), title: 'Illustrated publisher catalog' }
    expect(presetValidator('manga')(large)).toBe(true)
    expect(presetValidator('album')(large)).toBe(false)
    expect(editablePreset(large, 'manga', large)).toBe(false)
    const saved = book(await savePresets(undefined, book(), { kind: 'apply', category: 'manga', ids: [large.id], copies: [large] }))
    expect(saved.items[0]).toEqual(large)
    const renamed = { ...large, title: '插画精选' }
    const edit = { kind: 'edit' as const, category: 'manga' as const, item: renamed }
    const updated = book(await savePresets(undefined, saved, edit))
    expect(updated.items).toEqual([renamed])
    const changed = { ...renamed, query: { ...renamed.query, minScenes: 10 } }
    expect(await savePresets(undefined, updated, { ...edit, item: changed })).toBe('invalid')
    expect(book().items[0]).toEqual(renamed)
    expect(editablePreset(item(2, { required: [manga, ...tags] }), 'manga')).toBe(false)
    expect(editablePreset(item(2, { required: [manga, ...tags.slice(1)] }), 'manga')).toBe(true)
    expect(editablePreset(item(2, { required: [manga] }), 'manga')).toBe(false)
    expect(editablePreset(item(2, { name: 'Accidental search' }), 'all')).toBe(false)
    expect(editablePreset({ ...item(2), title: '猫'.repeat(10) }, 'all')).toBe(true)
    expect(editablePreset({ ...item(2), title: '猫'.repeat(10) + 'a' }, 'all')).toBe(false)
    expect(editablePreset({ ...item(2), title: ' a ' }, 'all')).toBe(false)
    expect(editablePreset(item(2, { minRating: 5, category: 0 }), 'all')).toBe(false)
    expect(editablePreset(item(2, { minRating: 5, sort: 'published' }), 'all')).toBe(false)
  })

  it('reads a large dedicated set only once when checking a batch of publisher filters', () => {
    const fixed = Array.from({ length: 128 }, (_, n) =>
      CID.createV1(0x72, create(0x12, new Uint8Array(32).fill(n))).toString(base36))
    const traversals = vi.spyOn(fixed, Symbol.iterator)
    const fits = presetValidator('manga', fixed)
    const offers = fixed.flatMap(source => Array.from({ length: 8 }, (_, n) => copy(n, { required: [manga] }, source)))
    expect(offers.filter(fits)).toHaveLength(1024)
    expect(traversals).toHaveBeenCalledTimes(1)
  })

  it('scopes by a sorted, canonical, dedicated set and rejects any foreign signer, source or exclusion', async () => {
    const { request, key, data } = browser()
    const fixed = [b, a]
    const first = item(1, { sources: [a], excluded: [sourceTag(b, '/g/Blue')] })
    const result = book(await savePresets(fixed, book(readPresets(fixed)), { kind: 'create', item: first }))
    expect(readPresets([a, '/ipns/' + b, b])).toEqual(result)
    expect(fixed).toEqual([b, a])
    expect(request.mock.calls[0][0]).toBe(key([a, b]))
    expect(book().items).toEqual([])
    expect(book(readPresets([a])).items).toEqual([])
    expect(readPresets([])).toBe('invalid')
    expect(readPresets(['invalid'])).toBe('invalid')
    expect(presetValidator('all', [a])(first)).toBe(false)
    expect(presetValidator('all', [b])(first)).toBe(false)
    expect(presetValidator('all', [b])(copy(1, { minRating: 4 }))).toBe(false)
    expect(await savePresets([a], book(), { kind: 'create', item: first })).toBe('invalid')
    data.set(key([a]), JSON.stringify(result))
    expect(readPresets([a])).toBe('invalid')
  })
})

describe('preset persistence under contention and storage failures', () => {
  it('keeps saved filters private across account changes, tabs and a queued edit', async () => {
    const { data, key, storage, notify } = browser()
    const legacy = 'otakuroom-presets-v1:normal'
    const empty = { items: [], enabled: {} }
    const first = item(1), second = item(2), anonymous = item(3)
    const change = (item: SavedPreset) => ({ kind: 'create', item } as const)
    data.set(legacy, JSON.stringify({ items: [item(4)], enabled: {} }))
    expect(book()).toEqual(empty)
    const anonBook = book(await savePresets(undefined, book(), change(anonymous)))
    const changed = vi.fn()
    const stop = watchPresets(undefined, changed)
    try {
      retirePersonalScope()
      expect(book()).toEqual(empty)
      expect(changed).toHaveBeenLastCalledWith(empty)
      expect(await savePresets(undefined, book(), change(first))).toBe('aborted')
      setPersonalScope('account', 'A')
      const aBook = book(await savePresets(undefined, book(), change(first)))
      const aKey = key()
      const queued = savePresets(undefined, aBook, change(second))

      retirePersonalScope()
      setPersonalScope('account', 'B')
      const bKey = key()
      expect(await queued).toBe('aborted')
      expect(book()).toEqual(empty)
      const bBook = book(await savePresets(undefined, book(), change(second)))
      changed.mockClear()
      data.set(aKey, JSON.stringify({ ...aBook, enabled: { all: [first.id] } }))
      notify(aKey)
      expect(changed).not.toHaveBeenCalled()
      expect(book()).toEqual(bBook)
      data.set(bKey, JSON.stringify({ ...bBook, enabled: { all: [second.id] } }))
      notify(bKey)
      expect(changed).toHaveBeenLastCalledWith({ ...bBook, enabled: { all: [second.id] } })

      retirePersonalScope()
      setPersonalScope('account', 'A')
      const original = book()
      expect(original).toEqual({ ...aBook, enabled: { all: [first.id] } })
      expect(changed).toHaveBeenLastCalledWith(original)
      const stale = savePresets(undefined, original, change(second))
      retirePersonalScope()
      setPersonalScope('account', 'A')
      expect(await stale).toBe('aborted')
      expect(book()).toEqual(original)

      retirePersonalScope()
      setPersonalScope('anonymous')
      expect(book()).toEqual(anonBook)
      expect(changed).toHaveBeenLastCalledWith(anonBook)
      expect(data.get(legacy)).toBe(JSON.stringify({ items: [item(4)], enabled: {} }))
      expect(storage.getItem).not.toHaveBeenCalledWith(legacy)
      expect(storage.setItem).not.toHaveBeenCalledWith(legacy, expect.anything())
    } finally { stop() }
  })

  it('rechecks the latest book under the Web Lock, including the impact of a pending deletion', async () => {
    const { data, key, storage } = browser()
    const first = item(1)
    const base = book(await savePresets(undefined, book(), { kind: 'create', item: first }))
    storage.setItem.mockClear()
    const pending = savePresets(undefined, base, { kind: 'delete', id: first.id })
    const other = { ...base, enabled: { manga: [first.id] } }
    data.set(key(), JSON.stringify(other))
    expect(await pending).toBe('conflict')
    expect(await savePresets(undefined, base, { kind: 'apply', category: 'manga', ids: [] })).toBe('conflict')
    expect(await savePresets(undefined, base, { kind: 'edit', item: { ...first, title: 'Renamed' } })).toBe('conflict')
    expect(book()).toEqual(other)
    data.clear()
    expect(await savePresets(undefined, other, { kind: 'apply', category: 'all', ids: [first.id] })).toBe('conflict')
    expect(storage.setItem).not.toHaveBeenCalled()
  })

  it('captures a queued intent and never writes after cancellation or a failed lock', async () => {
    const { request, storage } = browser()
    const initial = book()
    const draft = item(1)
    const pending = savePresets(undefined, initial, { kind: 'create', item: draft })
    draft.title = 'New title'
    initial.items.push(item(2))
    expect(book(await pending).items).toEqual([item(1)])
    storage.setItem.mockClear()
    const change = { kind: 'create', item: item(2) } as const
    const route = new AbortController()
    const cancelled = savePresets(undefined, book(), change, route.signal)
    route.abort()
    expect(await cancelled).toBe('aborted')
    expect(await savePresets(undefined, book(), change, route.signal)).toBe('aborted')
    request.mockRejectedValueOnce(Error('denied'))
    expect(await savePresets(undefined, book(), change)).toBe('storage')
    vi.stubGlobal('navigator', {})
    expect(await savePresets(undefined, book(), change)).toBe('storage')
    expect(storage.setItem).not.toHaveBeenCalled()
  })

  it('keeps the exact previous value if reading, quota, or access fails', async () => {
    const { storage } = browser()
    const initial = book()
    const change = { kind: 'create', item: item(1) } as const
    storage.getItem.mockImplementationOnce(() => { throw Error('disabled') })
    expect(readPresets()).toBe('storage')
    storage.getItem.mockImplementationOnce(() => { throw Error('disabled') })
    expect(await savePresets(undefined, initial, change)).toBe('storage')
    expect(storage.setItem).not.toHaveBeenCalled()
    storage.setItem.mockImplementationOnce(() => { throw Error('quota') })
    expect(await savePresets(undefined, initial, change)).toBe('storage')
    expect(book()).toEqual(initial)
    expect(change.item).toEqual(item(1))
  })

  it('refuses unknown, malformed or missing criteria and never overwrites corrupt storage', async () => {
    const { key, data, storage } = browser()
    const initial = book()
    const value = item(1)
    const invalid = [
      '', '{', 'null', '[]', ' '.repeat(2 * 1024 * 1024 + 1),
      JSON.stringify({ items: [value, value], enabled: {} }),
      JSON.stringify({ items: [value], enabled: { all: [value.id, value.id] } }),
      JSON.stringify({ items: [value], enabled: { manga: [item(2).id] } }),
      JSON.stringify({ items: [value], enabled: { album: [value.id] } }),
      JSON.stringify({ items: [value], enabled: { constructor: [] } }),
      JSON.stringify({ items: [value], enabled: {}, unexpected: true }),
      ...[
        { id: 'all' }, { title: '' }, { query: null }, { publisher: null },
        ...[
          { minRating: 0 }, { minRating: 2.5 }, { minScenes: 5, maxScenes: 4 }, { minScenes: 1.5 }, { maxScenes: -1 },
          { required: null }, { required: ['system:101'] }, { required: [manga, manga] }, { excluded: [null] },
          { any: ['source:other:/g/Blue'] }, { excluded: [sourceTag(a, '/q/Blue')] }, { excluded: ['unrecognized'] },
          { sources: ['/ipns/' + a] }, { sources: ['unknown'] }, { scope: 'history' }, { otherCriterion: true },
        ].map(part => ({ query: { ...value.query, ...part } })),
      ].map(parts => JSON.stringify({ items: [{ ...value, ...parts }], enabled: {} })),
    ]
    for (const raw of invalid) {
      data.set(key(), raw)
      expect(readPresets()).toBe('invalid')
    }
    expect(await savePresets(undefined, initial, { kind: 'create', item: item(2) })).toBe('invalid')
    expect(storage.setItem).not.toHaveBeenCalled()
    expect(data.get(key())).toBe(invalid.at(-1))
  })

  it('enforces both capacities atomically while allowing edits of a full library', async () => {
    const { key, data } = browser()
    const items = Array.from({ length: 1000 }, (_, i) => item(i))
    data.set(key(), JSON.stringify({ items, enabled: {} }))
    const full = book()
    const next = item(1000)
    expect(await savePresets(undefined, full, { kind: 'create', item: next })).toBe('limit')
    const extra = copy(1000, { name: 'Ocean' })
    expect(await savePresets(undefined, full, { kind: 'apply', category: 'all', ids: [extra.id], copies: [extra] })).toBe('limit')
    const ids = items.slice(0, 100).map(it => it.id)
    expect(await savePresets(undefined, full, { kind: 'apply', category: 'all', ids: [...ids, items[100].id] })).toBe('limit')
    expect(book()).toEqual(full)
    const first = book(await savePresets(undefined, full, { kind: 'apply', category: 'all', ids }))
    const both = book(await savePresets(undefined, first, { kind: 'apply', category: 'manga', ids }))
    const edited = book(await savePresets(undefined, both, { kind: 'edit', item: { ...items[0], title: 'First' } }))
    expect(edited.enabled).toEqual({ all: ids, manga: ids })
    expect(book().items[0].title).toBe('First')
  })

  it('re-reads the relevant storage area on changes, clearing and bfcache return until detached', () => {
    const { key, data, notify, tab } = browser()
    const changed = vi.fn()
    const stop = watchPresets([b, a], changed)
    const valid = { items: [item(1)], enabled: {} }
    const scopedKey = key([a, b])
    data.set(scopedKey, JSON.stringify(valid))
    notify(key())
    notify(key([b]))
    notify(scopedKey, {})
    expect(changed).not.toHaveBeenCalled()
    notify(scopedKey)
    expect(changed).toHaveBeenLastCalledWith(valid)
    data.set(scopedKey, '{')
    tab.dispatchEvent(new Event('pageshow'))
    expect(changed).toHaveBeenLastCalledWith('invalid')
    data.clear()
    notify(null)
    expect(changed).toHaveBeenLastCalledWith({ items: [], enabled: {} })
    stop()
    notify(scopedKey)
    tab.dispatchEvent(new Event('pageshow'))
    expect(changed).toHaveBeenCalledTimes(3)
  })
})
