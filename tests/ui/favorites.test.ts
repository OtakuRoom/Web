import { createHash } from 'node:crypto'
import { create } from 'multiformats/hashes/digest'
import { afterEach, expect, it, vi } from 'vitest'
import { CID } from 'multiformats/cid'
import { sha256 } from 'multiformats/hashes/sha2'

const key = 'otakuroom-favorites:scope-v1:["account","a"]'
const historyKey = 'otakuroom-history:scope-v1:["account","a"]'
const source = 'k51qzi5uqu5diwt9jtoj58nc0scd99g9jo8qruewwx8xyiybpqmdgv4horfgm6'
const other = 'k51qzi5uqu5diawzktwy3wpi6urg11uya4ykceva88yde9j44fzcalo4nspjga'
function entry(id: string, name = source) {
  const cid = /^[bQ](?:af|m)/.test(id) ? id : CID.createV1(0x55,
    create(0x12, createHash('sha256').update(id).digest())).toString()
  return { path: '/album/view/' + cid + '?source=' + name, title: id, album: { signer: source, identity: id, version: 1 } }
}
function edition(version: number, name = source, signer = source) {
  return { ...entry('edition' + version, name), album: { signer, identity: 'book', version } }
}
function storage(initial: unknown[] = []) {
  const values = new Map([[key, JSON.stringify(initial)]])
  const read = vi.fn((name:string) => values.get(name) ?? null)
  const write = vi.fn((name:string,value:string) => { values.set(name,value) })
  vi.stubGlobal('localStorage',{getItem:read,setItem:write})
  return {values,read,write,list:()=>JSON.parse(values.get(key)!)}
}
async function loadRecords() {
  const { setPersonalScope } = await import('../../src/account/personalScope')
  setPersonalScope('account', 'a')
  return import('../../src/records/storage')
}

afterEach(() => { vi.unstubAllGlobals(); vi.resetModules() })

it('keeps every saved favorite after reload, independently of rolling history',async()=>{
  const original = Array.from({length:100},(_,i)=>entry(String(i)))
  const history = original.map(({ path, title }) => ({ path, title }))
  const {values}=storage(original)
  values.set(historyKey,JSON.stringify(history))
  const tab = await loadRecords()
  expect(await tab.editFavorite({after:entry('100')})).toBe('saved')
  tab.remember(entry('other'))
  expect(tab.history.value).toHaveLength(100)
  vi.resetModules()
  const reload = await loadRecords()
  reload.refreshFavorites()
  expect(reload.favorites.value).toEqual([entry('100'),...original])
})

it('never publishes a failed add, removal or replacement as saved',async()=>{
  const before = edition(1), after = edition(2)
  const {write,list}=storage([before])
  const tab = await loadRecords()
  tab.refreshFavorites()
  for (const change of [{after:entry('other')},{before},{before,after}]) {
    write.mockImplementationOnce(()=>{throw new DOMException('Full','QuotaExceededError')})
    expect(await tab.editFavorite(change)).toBe('storage')
    expect(tab.favorites.value).toEqual([before])
    expect(tab.favoritesUnavailable.value).toBe(false)
    expect(list()).toEqual([before])
  }
  expect(await tab.editFavorite({before,after})).toBe('saved')
  expect(list()).toEqual([after])
})

it('does not treat unreadable or corrupt storage as an empty library',async()=>{
  const {values,read,write}=storage([entry('old')])
  const tab = await loadRecords()
  tab.refreshFavorites()
  read.mockImplementationOnce(()=>{throw Error('Blocked')})
  expect(await tab.editFavorite({after:entry('new')})).toBe('storage')
  for(const raw of ['[broken','{}','null']) {
    values.set(key,raw)
    expect(await tab.editFavorite({after:entry('new')})).toBe('storage')
    expect(tab.favoritesUnavailable.value).toBe(true)
    expect(tab.favorites.value).toEqual([entry('old')])
  }
  expect(write).not.toHaveBeenCalled()
  values.set(key,'[]')
  tab.refreshFavorites()
  expect(tab.favoritesUnavailable.value).toBe(false)
  expect(tab.favorites.value).toEqual([])
})

it('rechecks the current scope and latest rows inside the lock, including undo',async()=>{
  const before=entry('old'), hidden={...entry('hidden',other),extra:1}
  const {values,write,list}=storage([before, hidden])
  const tab = await loadRecords()
  const later = entry('later')
  const request = vi.fn(async(_name:string, _options:LockOptions, edit:()=>unknown)=>{
    values.set(key,JSON.stringify([later, before, hidden]))
    return edit()
  })
  vi.stubGlobal('navigator',{locks:{request}})
  expect(await tab.editFavorite({before},()=>false)).toBe('conflict')
  expect(write).not.toHaveBeenCalled()
  expect(await tab.editFavorite({before})).toBe('saved')
  expect(request.mock.calls[0][0]).toBe(key)
  expect(list()).toEqual([later,hidden])
  vi.stubGlobal('navigator',{})
  expect(await tab.editFavorite({before})).toBe('unchanged')
  expect(await tab.editFavorite({after:before,index:1})).toBe('saved')
  expect(await tab.editFavorite({after:before,index:1})).toBe('unchanged')
  expect(list()).toEqual([later,before,hidden])
  expect(write).toHaveBeenCalledTimes(2)
})

it('only updates a verified album candidate in place and never reverts another tab',async()=>{
  const before=edition(2), after=edition(3)
  const {list}=storage([entry('new'),{...before,note:'keep'},entry('old')])
  const tab = await loadRecords()
  expect(tab.sameFavoriteAlbum(before,after)).toBe(true)
  expect(tab.sameFavoriteAlbum(before,{...after,path:after.path.replace('?','/scene/one?')})).toBe(false)
  for (const invalid of [edition(1),edition(3,other),edition(3,source,'other'),entry('missing')]) {
    expect(await tab.editFavorite({before,after:invalid})).toBe('conflict')
  }
  expect(await tab.editFavorite({after})).toBe('conflict')
  expect(await tab.editFavorite({before,after})).toBe('saved')
  expect(await tab.editFavorite({before,after})).toBe('unchanged')
  expect(await tab.editFavorite({before})).toBe('conflict')
  expect(await tab.editFavorite({after:before})).toBe('conflict')
  expect(list()).toEqual([entry('new'),{...after,note:'keep'},entry('old')])
})

const [oldCid, newCid] = await Promise.all([1, 2].map(async n =>
  CID.createV1(0x70, await sha256.digest(Uint8Array.of(n)))))
const prior = { ...entry(oldCid.toString()), album: edition(2).album }
const current = { ...entry(newCid.toString()), album: edition(3).album }
const { path: aliasPath, title: aliasTitle } = entry(newCid.toV0().toString())
const alias = { path: aliasPath, title: aliasTitle }

it.each([
  ['a damaged signed binding for the same CID', { ...alias, album: { ...current.album, version: 0 } }],
  ['a CID alias with a different signer', { ...alias, album: edition(3, source, 'another').album }],
  ['a different CID with the same identity and another signer', { ...prior, album: edition(2, source, 'another').album }],
])('rejects a stale add when another tab saves %s before the lock opens', async (_, contender) => {
  const { values, write, list } = storage()
  const tab = await loadRecords()
  tab.refreshFavorites()
  vi.stubGlobal('navigator', { locks: { request: async (_key: string, _options: LockOptions, edit: () => unknown) => {
    values.set(key, JSON.stringify([contender]))
    return edit()
  } } })
  expect(await tab.editFavorite({ after: current })).toBe('conflict')
  expect(write).not.toHaveBeenCalled()
  expect(list()).toEqual([contender])
})

it.each([
  ['an occupied target CID', [prior, { ...alias, album: { ...current.album, identity: 'other' } }], current],
  ['an unchanged CID under a new spelling', [prior], { ...entry(oldCid.toV0().toString()), album: current.album }],
  ['an older version', [prior], { ...current, album: edition(1).album }],
  ['an equal version', [prior], { ...current, album: edition(2).album }],
] as const)('rejects an upgrade to %s', async (_, rows, after) => {
  const { write, list } = storage([...rows])
  const tab = await loadRecords()
  expect(await tab.editFavorite({ before: prior, after })).toBe('conflict')
  expect(write).not.toHaveBeenCalled()
  expect(list()).toEqual(rows)
})

it('ignores an old plain album while a signed album and independent bookmarks are edited and undone', async () => {
  const independent = [
    { ...current, path: current.path.replace(source, other) },
    { path: '/source/view/' + source, title: source },
    { ...alias, path: alias.path.replace('?', '/scene/one?') },
    { path: current.path + '&scene=two', title: current.title },
  ]
  const { list } = storage([alias, ...independent])
  const tab = await loadRecords()
  tab.refreshFavorites()
  expect(tab.favorites.value).toEqual(independent)
  expect(await tab.editFavorite({ before: alias })).toBe('conflict')
  expect(await tab.editFavorite({ after: current })).toBe('saved')
  expect(tab.favorites.value).toEqual([current, ...independent])
  expect(await tab.editFavorite({ before: current })).toBe('saved')
  expect(await tab.editFavorite({ after: current })).toBe('saved')
  expect(list()).toEqual([alias, current, ...independent])
})

it('keeps personal lists separate and retires a queued edit even after returning to the same account', async () => {
  const personal = await import('../../src/account/personalScope')
  const records = await import('../../src/records/storage')
  const a = entry('account-a'), b = entry('account-b'), anonymous = entry('anonymous')
  const historyFor = ({ path, title }: ReturnType<typeof entry>) => ({ path, title })
  const { values, read, write } = storage([a])
  const bKey = 'otakuroom-favorites:scope-v1:["account","b"]'
  const anonymousKey = 'otakuroom-favorites:scope-v1:["anonymous",""]'
  values.set(bKey, JSON.stringify([b]))
  values.set(anonymousKey, JSON.stringify([anonymous]))
  values.set(historyKey, JSON.stringify([historyFor(a)]))
  values.set('otakuroom-history:scope-v1:["account","b"]', JSON.stringify([historyFor(b)]))
  values.set('otakuroom-history:scope-v1:["anonymous",""]', JSON.stringify([historyFor(anonymous)]))
  values.set('otakuroom-favorites', JSON.stringify([entry('unowned')]))
  values.set('otakuroom-history', JSON.stringify([historyFor(entry('unowned'))]))
  const original = [...values]
  vi.stubGlobal('window', new EventTarget())
  const lifetime = new AbortController()
  try {
    records.restoreLibrary(lifetime.signal)
    expect(records.favorites.value).toEqual([])
    expect(records.history.value).toEqual([])
    personal.setPersonalScope('account', 'a')
    expect(records.favorites.value).toEqual([a])
    expect(records.history.value).toEqual([historyFor(a)])

    let release!: () => void
    const request = vi.fn((_key: string, _options: LockOptions, edit: () => unknown) =>
      new Promise((resolve, reject) => {
        release = () => { void Promise.resolve().then(edit).then(resolve, reject) }
      }))
    vi.stubGlobal('navigator', { locks: { request } })
    const pending = records.editFavorite({ before: a })
    await vi.waitFor(() => expect(request).toHaveBeenCalledTimes(1))
    expect(request.mock.calls[0][0]).toBe(key)
    personal.retirePersonalScope()
    expect(records.favorites.value).toEqual([])
    expect(records.history.value).toEqual([])
    personal.setPersonalScope('account', 'b')
    expect(records.favorites.value).toEqual([b])
    expect(records.history.value).toEqual([historyFor(b)])
    personal.retirePersonalScope()
    personal.setPersonalScope('account', 'a')
    release()
    expect(await pending).toBe('conflict')
    expect(records.favorites.value).toEqual([a])
    expect(records.history.value).toEqual([historyFor(a)])
    personal.retirePersonalScope()
    personal.setPersonalScope('anonymous')
    expect(records.favorites.value).toEqual([anonymous])
    expect(records.history.value).toEqual([historyFor(anonymous)])
    expect(write).not.toHaveBeenCalled()
    expect([...values]).toEqual(original)
    expect(read).not.toHaveBeenCalledWith('otakuroom-favorites')
    expect(read).not.toHaveBeenCalledWith('otakuroom-history')
  } finally {
    lifetime.abort()
    personal.retirePersonalScope()
  }
})
