import { afterEach, expect, it, vi } from 'vitest'
import { computed } from 'vue'

const storageKey = (userId: string) => 'otakuroom-last-read-v1:' + JSON.stringify(userId)
const source = 'k51qzi5uqu5diwt9jtoj58nc0scd99g9jo8qruewwx8xyiybpqmdgv4horfgm6'
const entry = (scene: string) => ({path: '/album/view/album/scene/' + scene + '?source=' + source, title: scene})

function storage(initial: Record<string,unknown> = {}) {
  const values = new Map(Object.entries(initial).map(([userId,value])=>[storageKey(userId),JSON.stringify(value)]))
  vi.stubGlobal('localStorage', {
    getItem: (key:string) => values.get(key) ?? null,
    setItem: (key:string,value:string) => { values.set(key,value) },
    removeItem: (key:string) => { values.delete(key) },
  })
  return values
}
afterEach(() => { vi.unstubAllGlobals(); vi.resetModules() })

it('keeps only the latest successfully opened scene per account, separate from browse history', async () => {
  const values = storage()
  const library = await import('../../src/library')
  library.remember(entry('metadata'))
  expect(library.lastReadFor('account-a')).toBeUndefined()
  library.rememberLastRead('account-a', entry('one'))
  library.rememberLastRead('account-b', entry('two'))
  library.rememberLastRead('account-a', entry('three'))
  expect(library.lastReadFor('account-a')).toEqual(entry('three'))
  expect(library.lastReadFor('account-b')).toEqual(entry('two'))
  expect(library.lastReadFor('account-c')).toBeUndefined()
  expect(JSON.parse(values.get(storageKey('account-a'))!)).toEqual(entry('three'))
  expect(JSON.parse(values.get(storageKey('account-b'))!)).toEqual(entry('two'))
  expect(library.history.value).toEqual([entry('metadata')])
  library.forgetLastRead('account-a')
  expect(library.lastReadFor('account-a')).toBeUndefined()
  expect(library.lastReadFor('account-b')).toEqual(entry('two'))
  expect(values.has(storageKey('account-a'))).toBe(false)
})

it('rejects paths without a verified scene source hint and uses independent encoded account keys', async () => {
  const values = storage({
    'missing-source':{path:'/album/view/album/scene/one', title:'invalid'},
    'not-scene':{path:'/album/view/album?source=' + source, title:'invalid'},
  })
  const library = await import('../../src/library')
  expect(library.lastReadFor('missing-source')).toBeUndefined()
  expect(library.lastReadFor('not-scene')).toBeUndefined()
  library.rememberLastRead('a:b',entry('one'))
  library.rememberLastRead('a%3Ab',entry('two'))
  expect(JSON.parse(values.get(storageKey('a:b'))!)).toEqual(entry('one'))
  expect(JSON.parse(values.get(storageKey('a%3Ab'))!)).toEqual(entry('two'))
})

it('keeps other known in-memory positions if persistence is unavailable', async () => {
  storage({'account-a':entry('one')})
  const library = await import('../../src/library')
  expect(library.lastReadFor('account-a')).toEqual(entry('one'))
  vi.stubGlobal('localStorage', {
    getItem: () => { throw Error('storage unavailable') },
    setItem: () => { throw Error('storage unavailable') },
    removeItem: () => { throw Error('storage unavailable') },
  })
  library.rememberLastRead('account-b',entry('two'))
  expect(library.lastReadFor('account-a')).toEqual(entry('one'))
  expect(library.lastReadFor('account-b')).toEqual(entry('two'))
  library.forgetLastRead('account-b')
  expect(library.lastReadFor('account-a')).toEqual(entry('one'))
  expect(library.lastReadFor('account-b')).toBeUndefined()
})

it('never overwrites or resurrects another account when tabs have delayed storage events', async () => {
  const values=storage({'account-a':entry('one'),'account-b':entry('two')})
  const events: ((event: Pick<StorageEvent,'key'|'newValue'>)=>void)[]=[]
  vi.stubGlobal('window',{addEventListener:(type:string,listener:typeof events[number])=>{
    if(type==='storage') events.push(listener)
  }})
  const tabA=await import('../../src/library')
  vi.resetModules()
  const tabB=await import('../../src/library')
  expect(events).toHaveLength(0)
  for (const tab of [tabA,tabB]) tab.restoreLibrary(new AbortController().signal)
  // Both tabs initially cache both positions. No storage events are delivered yet.
  for(const tab of [tabA,tabB]){
    expect(tab.lastReadFor('account-a')).toEqual(entry('one'))
    expect(tab.lastReadFor('account-b')).toEqual(entry('two'))
  }
  const visibleA=computed(()=>tabA.lastReadFor('account-a'))
  expect(visibleA.value).toEqual(entry('one'))
  tabA.forgetLastRead('account-a')
  expect(visibleA.value).toBeUndefined()
  tabB.rememberLastRead('account-b',entry('three'))
  expect(values.has(storageKey('account-a'))).toBe(false)
  expect(JSON.parse(values.get(storageKey('account-b'))!)).toEqual(entry('three'))

  tabA.rememberLastRead('account-a',entry('four'))
  tabB.forgetLastRead('account-b')
  expect(JSON.parse(values.get(storageKey('account-a'))!)).toEqual(entry('four'))
  expect(values.has(storageKey('account-b'))).toBe(false)
  // An old clear event arrives after a newer save. Read the current value, not the event's stale payload.
  events[1]({key:storageKey('account-a'),newValue:null})
  events[0]({key:storageKey('account-b'),newValue:JSON.stringify(entry('three'))})
  expect(tabB.lastReadFor('account-a')).toEqual(entry('four'))
  expect(tabA.lastReadFor('account-b')).toBeUndefined()
})
