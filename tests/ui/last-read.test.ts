import { createHash } from 'node:crypto'
import { create } from 'multiformats/hashes/digest'
import { afterEach, expect, it, vi } from 'vitest'
import { computed } from 'vue'
import { peerIdFromString } from '@libp2p/peer-id'
import { CID } from 'multiformats/cid'
import { sha256 } from 'multiformats/hashes/sha2'
import { historyAlbumKey } from '../../src/app/links'

const storageKey = (userId: string) => 'otakuroom-last-read-v1:' + JSON.stringify(userId)
const source = 'k51qzi5uqu5diwt9jtoj58nc0scd99g9jo8qruewwx8xyiybpqmdgv4horfgm6'
const other = 'k51qzi5uqu5diawzktwy3wpi6urg11uya4ykceva88yde9j44fzcalo4nspjga'
const fixtureAlbum = (title: string) => /^baf|^Qm/.test(title)
  ? title : CID.createV1(0x55, create(0x12, createHash('sha256').update(title).digest())).toString()
const edition = { signer: source, identity: 'series', version: 1 }
const publicationFor = (sourceName: string, album: string, binding = edition) =>
  ({ sourceName, ipfsHash: fixtureAlbum(album), ...binding })
const entry = (scene: string, album='album', name=source) => ({
  path: '/album/view/' + fixtureAlbum(album) + '/scene/' + scene + '?source=' + name, title: scene,
})

const signed = (row: ReturnType<typeof entry>) => ({ ...row, edition })

function storage(initial: Record<string,unknown> = {}) {
  const values = new Map(Object.entries(initial).map(([userId,value])=>[storageKey(userId),JSON.stringify(value)]))
  vi.stubGlobal('localStorage', {
    getItem: (key:string) => values.get(key) ?? null,
    setItem: (key:string,value:string) => { values.set(key,value) },
    removeItem: (key:string) => { values.delete(key) },
  })
  return values
}
async function loadRecords(user = 'a') {
  const { setPersonalScope } = await import('../../src/account/personalScope')
  setPersonalScope('account', user)
  return import('../../src/records/storage')
}

afterEach(() => { vi.unstubAllGlobals(); vi.resetModules() })

it('keeps only the latest successfully opened scene per account and album, separate from browse history', async () => {
  const values = storage()
  const library = await loadRecords('account-a')
  const personal = await import('../../src/account/personalScope')
  vi.stubGlobal('window', new EventTarget())
  const lifetime = new AbortController()
  library.restoreLibrary(lifetime.signal)
  library.remember(entry('metadata'))
  expect(library.lastReadFor('account-a')).toBeUndefined()
  library.rememberLastRead('account-a', entry('one'), edition)
  personal.retirePersonalScope()
  personal.setPersonalScope('account', 'account-b')
  library.rememberLastRead('account-b', entry('two'), edition)
  expect(library.lastReadFor('account-b')).toEqual(entry('two'))
  expect(library.lastReadFor('account-a')).toBeUndefined()
  personal.retirePersonalScope()
  personal.setPersonalScope('account', 'account-a')
  library.rememberLastRead('account-a', entry('three'), edition)
  expect(library.lastReadFor('account-a')).toEqual(entry('three'))
  expect(library.lastReadFor('account-b')).toBeUndefined()
  expect(library.lastReadFor('account-c')).toBeUndefined()
  expect(JSON.parse(values.get(storageKey('account-a'))!)).toEqual(signed(entry('three')))
  expect(JSON.parse(values.get(storageKey('account-b'))!)).toEqual(signed(entry('two')))
  expect(library.history.value).toEqual([entry('metadata')])
  library.forgetLastRead('account-a', () => true)
  expect(library.lastReadFor('account-a')).toBeUndefined()
  expect(library.lastReadFor('account-b')).toBeUndefined()
  expect(values.has(storageKey('account-a'))).toBe(false)
  personal.retirePersonalScope()
  personal.setPersonalScope('account', 'account-b')
  expect(library.lastReadFor('account-b')).toEqual(entry('two'))
  lifetime.abort()
})

it('rejects paths without a verified scene source hint and uses independent encoded account keys', async () => {
  const values = storage({
    'missing-source':{path:'/album/view/album/scene/one', title:'invalid'},
    'not-scene':{path:'/album/view/album?source=' + source, title:'invalid'},
  })
  const library = await loadRecords('missing-source')
  const personal = await import('../../src/account/personalScope')
  expect(library.lastReadFor('missing-source')).toBeUndefined()
  personal.setPersonalScope('account', 'not-scene')
  expect(library.lastReadFor('not-scene')).toBeUndefined()
  personal.setPersonalScope('account', 'a:b')
  library.rememberLastRead('a:b',entry('one'), edition)
  personal.setPersonalScope('account', 'a%3Ab')
  library.rememberLastRead('a%3Ab',entry('two'), edition)
  expect(JSON.parse(values.get(storageKey('a:b'))!)).toEqual(signed(entry('one')))
  expect(JSON.parse(values.get(storageKey('a%3Ab'))!)).toEqual(signed(entry('two')))
})

it('keeps current in-memory positions on persistence failures without exposing another account', async () => {
  const values = storage({'account-a':signed(entry('one'))})
  const available = localStorage
  const library = await loadRecords('account-a')
  const personal = await import('../../src/account/personalScope')
  vi.stubGlobal('window', new EventTarget())
  const lifetime = new AbortController()
  library.restoreLibrary(lifetime.signal)
  expect(library.lastReadFor('account-a')).toEqual(entry('one'))
  vi.stubGlobal('localStorage', {
    getItem: () => { throw Error('storage unavailable') },
    setItem: () => { throw Error('storage unavailable') },
    removeItem: () => { throw Error('storage unavailable') },
  })
  library.rememberLastRead('account-b',entry('two'), edition)
  expect(library.lastReadFor('account-a')).toEqual(entry('one'))
  expect(library.lastReadFor('account-b')).toBeUndefined()
  personal.retirePersonalScope()
  personal.setPersonalScope('account', 'account-b')
  library.rememberLastRead('account-b',entry('two'), edition)
  expect(library.lastReadFor('account-a')).toBeUndefined()
  expect(library.lastReadFor('account-b')).toEqual(entry('two'))
  expect(library.forgetLastRead('account-b', () => true)).toBe(false)
  expect(library.lastReadFor('account-b')).toEqual(entry('two'))
  expect(JSON.parse(values.get(storageKey('account-a'))!)).toEqual(signed(entry('one')))
  expect(values.has(storageKey('account-b'))).toBe(false)
  vi.stubGlobal('localStorage', available)
  personal.retirePersonalScope()
  personal.setPersonalScope('account', 'account-a')
  expect(library.lastReadFor('account-a')).toEqual(entry('one'))
  lifetime.abort()
})

it('never overwrites or resurrects another account when tabs have delayed storage events', async () => {
  const values=storage({'account-a':signed(entry('one')),'account-b':signed(entry('two'))})
  const events: ((event: Pick<StorageEvent,'key'|'newValue'>)=>void)[]=[]
  vi.stubGlobal('window',{addEventListener:(type:string,listener:typeof events[number])=>{
    if(type==='storage') events.push(listener)
  }})
  const tabA=await loadRecords('account-a')
  vi.resetModules()
  const tabB=await loadRecords('account-b')
  const personalB = await import('../../src/account/personalScope')
  expect(events).toHaveLength(0)
  for (const tab of [tabA,tabB]) tab.restoreLibrary(new AbortController().signal)
  // Both tabs read their own position. No storage events are delivered yet.
  expect(tabA.lastReadFor('account-a')).toEqual(entry('one'))
  expect(tabA.lastReadFor('account-b')).toBeUndefined()
  expect(tabB.lastReadFor('account-a')).toBeUndefined()
  expect(tabB.lastReadFor('account-b')).toEqual(entry('two'))
  const visibleA=computed(()=>tabA.lastReadFor('account-a'))
  expect(visibleA.value).toEqual(entry('one'))
  tabA.forgetLastRead('account-a', () => true)
  expect(visibleA.value).toBeUndefined()
  tabB.rememberLastRead('account-b',entry('three'), edition)
  expect(values.has(storageKey('account-a'))).toBe(false)
  expect(JSON.parse(values.get(storageKey('account-b'))!)).toEqual(signed(entry('three')))

  tabA.rememberLastRead('account-a',entry('four'), edition)
  tabB.forgetLastRead('account-b', () => true)
  expect(JSON.parse(values.get(storageKey('account-a'))!)).toEqual(signed(entry('four')))
  expect(values.has(storageKey('account-b'))).toBe(false)
  // An old clear event arrives after a newer save. Read the current value, not the event's stale payload.
  events[0]({key:storageKey('account-a'),newValue:null})
  events[1]({key:storageKey('account-a'),newValue:null})
  events[0]({key:storageKey('account-b'),newValue:JSON.stringify(entry('three'))})
  expect(visibleA.value).toEqual(entry('four'))
  expect(tabB.lastReadFor('account-a')).toBeUndefined()
  expect(tabA.lastReadFor('account-b')).toBeUndefined()
  personalB.retirePersonalScope()
  personalB.setPersonalScope('account', 'account-a')
  expect(tabB.lastReadFor('account-a')).toEqual(entry('four'))
})

it('remembers the most recent scene of 24 distinct albums, promoting revisits and separating sources', async () => {
  const values = storage({ a:signed(entry('old')) })
  const library = await loadRecords()
  library.rememberLastRead('a',entry('elsewhere','album',other), edition)
  library.rememberLastRead('a',entry('new'), edition)
  expect(library.lastReadForAlbum('a', publicationFor(other, 'album'))).toEqual(entry('elsewhere','album',other))
  expect(library.lastReadForAlbum('b', publicationFor(other, 'album'))).toBeUndefined()
  for (let i=0;i<22;i++) library.rememberLastRead('a',entry('page','book'+i), edition)
  library.rememberLastRead('a',entry('latest','book0'), edition)
  library.rememberLastRead('a',entry('next','book22'), edition)
  expect(JSON.parse(values.get(storageKey('a'))!).previous).toHaveLength(23)
  vi.resetModules()
  const reloaded = await loadRecords()
  expect(reloaded.lastReadForAlbum('a', publicationFor(other, 'album'))).toBeUndefined()
  expect(reloaded.lastReadForAlbum('a', publicationFor(source, 'album'))).toEqual(entry('new'))
  expect(reloaded.lastReadForAlbum('a', publicationFor(source, 'book0'))).toEqual(entry('latest','book0'))
  expect(reloaded.lastReadFor('a')).toEqual(entry('next','book22'))
})

it('filters and clears in-scope positions anywhere in the list without reviving stale entries from another tab', async () => {
  const values = storage({ a:signed(entry('old')) })
  const library = await loadRecords()
  const allowed = (path:string) => path.endsWith('?source='+source)
  const foreign = entry('other','album',other)
  library.rememberLastRead('a',foreign,edition)
  expect(library.lastReadFor('a',allowed)).toEqual(entry('old'))
  library.forgetLastRead('a',allowed)
  expect(library.lastReadFor('a',allowed)).toBeUndefined()
  expect(JSON.parse(values.get(storageKey('a'))!)).toEqual(signed(foreign))
  library.rememberLastRead('a',entry('new'), edition)
  library.forgetLastRead('a',allowed)
  expect(library.lastReadFor('a')).toEqual(foreign)
  values.set(storageKey('a'),JSON.stringify(signed(entry('from-tab'))))
  library.rememberLastRead('a',entry('page','book'), edition)
  expect(library.lastReadForAlbum('a', publicationFor(source, 'album'))).toEqual(entry('from-tab'))
  expect(library.lastReadForAlbum('a', publicationFor(other, 'album'))).toBeUndefined()
})

it('retains unrelated data and compacts only supported positions on the next save', async () => {
  const first = { ...signed(entry('one')), extra: 123 }
  const second = { ...signed(entry('two', 'book')), extra: 456 }
  const inactive = [null, entry('duplicate'), { ...second, path: second.path + '&other=value' },
    { ...second, title: 5 }]
  const values = storage({ a: { ...first, previous: [...inactive, second, signed(entry('stale', 'book'))] } })
  const library = await loadRecords()
  expect(library.lastReadForAlbum('a', publicationFor(source, 'book'))).toEqual(entry('two', 'book'))
  library.rememberLastRead('a', entry('latest', 'new'), edition)
  expect(JSON.parse(values.get(storageKey('a'))!)).toEqual({
    ...signed(entry('latest', 'new')), previous: [first, ...inactive, second],
  })
})

it('keeps multiple positions in memory if the browser denies persistence', async () => {
  storage()
  vi.stubGlobal('localStorage',{getItem:()=>null,setItem:()=>{ throw Error('quota') }})
  const library = await loadRecords()
  library.rememberLastRead('a',entry('one'), edition)
  library.rememberLastRead('a',entry('two','book'), edition)
  expect(library.lastReadForAlbum('a', publicationFor(source, 'album'))).toEqual(entry('one'))
  library.forgetLastRead('a',path=>path.includes('/' + fixtureAlbum('book') + '/'))
  expect(library.lastReadFor('a')).toEqual(entry('one'))
})

const historyKey = 'otakuroom-history:scope-v1:["account","a"]'
const allowed = (path:string) => path.endsWith('?source='+source)

const album = CID.createV0(await sha256.digest(new TextEncoder().encode('one album')))
const book = album.toV1().toString()
const otherBook = CID.createV1(0x55, album.multihash).toString()

it('resumes only complete matching editions while retaining unsupported records on disk', async () => {
  const legacy = entry('old', otherBook)
  const values = storage({ a:legacy })
  const library = await loadRecords()
  const first = entry('first', album.toString())
  const second = entry('second', book, other)
  const edition = { signer:source, identity:'spring', version:2 }
  const publication = { ...edition, name:'Spring', token:'private', grant:'private' }
  library.rememberLastRead('a', first, publication)
  library.rememberLastRead('a', second, publication)
  expect(JSON.parse(values.get(storageKey('a'))!)).toEqual({
    ...second, edition, previous:[{ ...first, edition }, legacy],
  })
  vi.resetModules()
  const reloaded = await loadRecords()
  expect(reloaded.lastReadFor('a')).toEqual(second)
  expect(reloaded.lastReadFor('a', allowed)).toEqual(first)
  expect(reloaded.lastReadForAlbum('a', publicationFor(source, otherBook, edition))).toBeUndefined()
  expect(reloaded.lastReadForAlbum('a', publicationFor(source, book, edition))).toEqual(first)
  for (const change of [{ signer:other }, { identity:'autumn' }, { version:3 }, { signer:'' }]) {
    expect(reloaded.lastReadForAlbum('a', publicationFor(source, book, { ...edition, ...change }))).toBeUndefined()
  }
  const next = { ...edition, version:3 }
  const latest = entry('third', book)
  reloaded.rememberLastRead('a', latest, next)
  expect(reloaded.lastReadForAlbum('a', publicationFor(source, book, edition))).toBeUndefined()
  expect(JSON.parse(values.get(storageKey('a'))!)).toEqual({
    ...latest, edition:next, previous:[{ ...second, edition }, legacy],
  })
})

it('retains edition checks through a scoped clear and rejects incomplete edition data', async () => {
  const edition = { signer:source, identity:'spring', version:2 }
  const first = entry('first', book)
  const invalid = { ...first, edition:{ ...edition, version:'2' } }
  const values = storage({
    a:{ ...signed(entry('other', book, other)), previous:[{ ...first, edition }] },
    b:{ ...invalid, previous:[entry('old', otherBook)] },
  })
  const library = await loadRecords()
  expect(library.forgetLastRead('a', path => !allowed(path))).toBe(true)
  expect(JSON.parse(values.get(storageKey('a'))!)).toEqual({ ...first, edition })
  expect(library.lastReadForAlbum('a', publicationFor(source, book, { ...edition, version:3 }))).toBeUndefined()
  expect(library.lastReadForAlbum('a', publicationFor(source, book, edition))).toEqual(first)
  expect(library.lastReadForAlbum('b', publicationFor(source, book, edition))).toBeUndefined()
  const personal = await import('../../src/account/personalScope')
  personal.setPersonalScope('account', 'b')
  expect(library.lastReadForAlbum('b', publicationFor(source, book, edition))).toBeUndefined()
  expect(library.lastReadFor('b')).toBeUndefined()
  personal.setPersonalScope('account', 'a')

  const next = { ...edition, version:3 }
  const recent = entry('recent', book)
  vi.spyOn(localStorage, 'setItem').mockImplementationOnce(() => { throw Error('quota') })
  library.rememberLastRead('a', recent, next)
  expect(library.lastReadForAlbum('a', publicationFor(source, book, next))).toEqual(recent)
  expect(library.lastReadForAlbum('a', publicationFor(source, book, edition))).toBeUndefined()
  expect(JSON.parse(values.get(storageKey('a'))!)).toEqual({ ...first, edition })
})

it('groups only unambiguous IPNS and album identities regardless of scene selection', async () => {
  const path = '/album/view/'+book
  const key = path+'?source='+source
  expect(historyAlbumKey(key)).toBe(key)
  expect(historyAlbumKey(entry('first',album.toString()).path)).toBe(key)
  expect(historyAlbumKey(path+'?scene=last&source=/ipns/'+peerIdFromString(source))).toBe(key)
  expect(historyAlbumKey(entry('first',book,other).path)).toBe(path+'?source='+other)
  expect(historyAlbumKey(entry('first',otherBook).path)).toBe('/album/view/'+otherBook+'?source='+source)
  for (const invalid of [path, key+'&source='+other, '/source/view/'+source, '/album/view/invalid/scene/one?source=' + source,
    entry('one',book,'invalid').path, entry('one',CID.createV1(0x71,album.multihash).toString()).path]) {
    expect(historyAlbumKey(invalid)).toBeUndefined()
  }
})

it('retains other books and same-CID sources while reading over a hundred scenes', async () => {
  const values = storage()
  const library = await loadRecords()
  const foreign = entry('first',book,other), second = entry('first',otherBook)
  library.remember(foreign)
  library.remember(second)
  for (let i=0; i<105; i++) library.remember(entry('s'+i,book))
  const recent = Array.from({length:98},(_,i)=>entry('s'+(104-i),book))
  expect(library.history.value).toEqual([...recent,second,foreign])
  expect(JSON.parse(values.get(historyKey)!)).toEqual([...recent,second,foreign])
  library.remember(foreign)
  expect(library.history.value).toEqual([foreign,...recent,second])
})

it('evicts the least recent book only after all hundred slots hold different books', async () => {
  const values = storage()
  const rows = await Promise.all(Array.from({length:101},async(_,i) => {
    const cid = CID.createV1(0x55,await sha256.digest(Uint8Array.of(i)))
    return entry('page',cid.toString())
  }))
  values.set(historyKey, JSON.stringify(rows.slice(1)))
  const library = await loadRecords()
  library.remember(rows[0])
  expect(library.history.value).toEqual(rows.slice(0,100))
})

it('restores and clears the selected book across legacy links without touching other records', async () => {
  const foreign = entry('one',book,other), current = entry('one',book)
  const values = storage({a:{...signed(current),previous:[signed(foreign)]},b:signed(current)})
  const scenes = Array.from({length:101},(_,i)=>entry('s'+i,book))
  const old = {path:'/album/view/'+album.toString()+'?source='+source,title:'album'}
  const unknown = {path:'/album/view/'+book,title:'old link'}
  values.set(historyKey,JSON.stringify([...scenes,old,foreign,unknown]))
  vi.stubGlobal('window',{addEventListener:vi.fn()})
  const library = await loadRecords()
  library.restoreLibrary(new AbortController().signal)
  const visible = [...scenes.slice(0,99),foreign]
  expect(library.history.value).toEqual(visible)
  expect(library.clearHistory(()=>false)).toBe(true)
  expect(library.history.value).toEqual(visible)
  const sameBook = (path:string) => historyAlbumKey(path) === '/album/view/'+book+'?source='+source
  expect(library.clearHistory(sameBook)).toBe(true)
  expect(library.forgetLastRead('a',sameBook)).toBe(true)
  expect(JSON.parse(values.get(historyKey)!)).toEqual([foreign,unknown])
  expect(library.lastReadFor('a')).toEqual(foreign)
  expect(library.lastReadFor('b')).toBeUndefined()
  expect(JSON.parse(values.get(storageKey('b'))!)).toEqual(signed(current))
  const personal = await import('../../src/account/personalScope')
  personal.retirePersonalScope()
  personal.setPersonalScope('account', 'b')
  expect(library.lastReadFor('b')).toEqual(current)
})

it('keeps history and progress visible until each removal succeeds', async () => {
  const values = storage({ a:signed(entry('one')), b:signed(entry('other')) })
  const library = await loadRecords()
  library.remember(entry('metadata'))
  expect(library.lastReadFor('a')).toEqual(entry('one'))
  const denied = () => { throw Error('denied') }
  const remove = vi.spyOn(localStorage,'removeItem').mockImplementationOnce(denied).mockImplementationOnce(denied)
  expect(library.clearHistory(() => true)).toBe(false)
  expect(library.forgetLastRead('a', () => true)).toBe(false)
  expect(library.history.value).toEqual([entry('metadata')])
  expect(library.lastReadFor('a')).toEqual(entry('one'))
  expect(library.clearHistory(() => true)).toBe(true)
  expect(library.history.value).toEqual([])
  expect(library.lastReadFor('a')).toEqual(entry('one'))
  expect(library.forgetLastRead('a', () => true)).toBe(true)
  expect(library.lastReadFor('a')).toBeUndefined()
  expect(Array.from(values.keys())).toEqual([storageKey('b')])
  expect(remove).toHaveBeenCalledTimes(4)
})

it('preserves hidden rows and fields when a scoped removal fails and is retried', async () => {
  const external = {...entry('external','book',other),extra:123}
  const values = storage({a:{...signed(entry('one')),previous:[signed(external)]}})
  const library = await loadRecords()
  library.remember(entry('metadata'))
  values.set(historyKey,JSON.stringify([entry('metadata'),external]))
  expect(library.lastReadFor('a')).toEqual(entry('one'))
  const denied = () => { throw Error('quota') }
  const set = vi.spyOn(localStorage,'setItem').mockImplementationOnce(denied).mockImplementationOnce(denied)
  expect(library.clearHistory(allowed)).toBe(false)
  expect(library.forgetLastRead('a',allowed)).toBe(false)
  expect(library.history.value).toEqual([entry('metadata')])
  expect(library.lastReadFor('a')).toEqual(entry('one'))
  for (let i=0;i<2;i++) {
    expect(library.clearHistory(allowed)).toBe(true)
    expect(library.forgetLastRead('a',allowed)).toBe(true)
  }
  expect(set).toHaveBeenCalledTimes(4)
  expect(JSON.parse(values.get(historyKey)!)).toEqual([external])
  expect(JSON.parse(values.get(storageKey('a'))!)).toEqual(signed(external))
})

it('never clears unreadable scoped records from a cached subset', async () => {
  const values = storage({ a:signed(entry('one')) })
  const library = await loadRecords()
  library.remember(entry('metadata'))
  expect(library.lastReadFor('a')).toEqual(entry('one'))
  const writes = vi.spyOn(localStorage,'setItem')
  const removals = vi.spyOn(localStorage,'removeItem')
  const denied = () => { throw Error('denied') }
  vi.spyOn(localStorage,'getItem').mockImplementationOnce(denied).mockImplementationOnce(denied)
  expect(library.clearHistory(allowed)).toBe(false)
  expect(library.forgetLastRead('a',allowed)).toBe(false)
  values.set(historyKey,'{}')
  values.set(storageKey('a'),JSON.stringify({...entry('one'),previous:{}}))
  expect(library.clearHistory(allowed)).toBe(false)
  expect(library.forgetLastRead('a',allowed)).toBe(false)
  expect(writes).not.toHaveBeenCalled()
  expect(removals).not.toHaveBeenCalled()
  expect(library.history.value).toEqual([entry('metadata')])
  expect(library.lastReadFor('a')).toEqual(entry('one'))
})

it('filters memory and disk independently when a newer position could not be saved', async () => {
  const external = entry('external','book',other)
  const values = storage({a:{...signed(entry('old')),previous:[signed(external)]}})
  const library = await loadRecords()
  vi.spyOn(localStorage,'setItem').mockImplementationOnce(()=>{ throw Error('quota') })
  const recent = entry('recent','book',other)
  library.rememberLastRead('a',recent,edition)
  expect(library.forgetLastRead('a',allowed)).toBe(true)
  expect(library.lastReadFor('a')).toEqual(recent)
  expect(library.lastReadFor('a',allowed)).toBeUndefined()
  expect(JSON.parse(values.get(storageKey('a'))!)).toEqual(signed(external))
})

it('detects a newer history or current account position before retrying',async()=>{
  const values = storage()
  const library = await loadRecords()
  const original = library.historyVersion('a')
  expect(original).toBeDefined()
  values.set(storageKey('b'),JSON.stringify(entry('other')))
  expect(library.historyVersion('a')).toBe(original)
  values.set(storageKey('a'),JSON.stringify(entry('new')))
  const changed = library.historyVersion('a')
  expect(changed).not.toBe(original)
  values.set(historyKey,JSON.stringify([entry('metadata')]))
  expect(library.historyVersion('a')).not.toBe(changed)
  vi.spyOn(localStorage,'getItem').mockImplementationOnce(()=>{ throw Error('denied') })
  expect(library.historyVersion('a')).toBeUndefined()
})
