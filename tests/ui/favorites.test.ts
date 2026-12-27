import { afterEach, expect, it, vi } from 'vitest'

const key = 'otakuroom-favorites'
const source = 'k51qzi5uqu5diwt9jtoj58nc0scd99g9jo8qruewwx8xyiybpqmdgv4horfgm6'
const other = 'k51qzi5uqu5diawzktwy3wpi6urg11uya4ykceva88yde9j44fzcalo4nspjga'
function entry(id: string, name = source) {
  return {path:'/album/view/'+id+'?source='+name, title:id}
}
function edition(version: number, name = source, signer = 'publisher') {
  return {...entry('edition'+version, name), album:{signer, identity:'book', version}}
}
function storage(initial: unknown[] = []) {
  const values = new Map([[key, JSON.stringify(initial)]])
  const read = vi.fn((name:string) => values.get(name) ?? null)
  const write = vi.fn((name:string,value:string) => { values.set(name,value) })
  vi.stubGlobal('localStorage',{getItem:read,setItem:write})
  return {values,read,write,list:()=>JSON.parse(values.get(key)!)}
}
afterEach(() => { vi.unstubAllGlobals(); vi.resetModules() })

it('keeps every saved favorite after reload, independently of rolling history',async()=>{
  const original = Array.from({length:100},(_,i)=>entry(String(i)))
  const {values}=storage(original)
  values.set('otakuroom-history',JSON.stringify(original))
  const tab = await import('../../src/records/storage')
  expect(await tab.editFavorite({after:entry('100')})).toBe('saved')
  tab.remember(entry('other'))
  expect(tab.history.value).toHaveLength(100)
  vi.resetModules()
  const reload = await import('../../src/records/storage')
  reload.refreshFavorites()
  expect(reload.favorites.value).toEqual([entry('100'),...original])
})

it('never publishes a failed add, removal or replacement as saved',async()=>{
  const before = edition(1), after = edition(2)
  const {write,list}=storage([before])
  const tab = await import('../../src/records/storage')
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
  const tab = await import('../../src/records/storage')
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
  const tab = await import('../../src/records/storage')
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
  const tab = await import('../../src/records/storage')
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
