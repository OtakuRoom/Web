import { afterEach, expect, it, vi } from 'vitest'
import { CID } from 'multiformats/cid'
import { sha256 } from 'multiformats/hashes/sha2'
import type { ViewportBinding, ViewportHint } from '../../src/records/storage'

const source = 'k51qzi5uqu5diwt9jtoj58nc0scd99g9jo8qruewwx8xyiybpqmdgv4horfgm6'
const other = 'k51qzi5uqu5diawzktwy3wpi6urg11uya4ykceva88yde9j44fzcalo4nspjga'
const [album, scene, publication] = await Promise.all([1, 2, 3].map(async n =>
  CID.createV1(0x55, await sha256.digest(Uint8Array.of(n))).toString()))
const key = 'otakuroom-last-read-v1:"a"'
const historyKey = 'otakuroom-history:scope-v1:["account","a"]'
const exitKey = 'otakuroom-reader-exit-v1:scope-v1:["account","a"]'
const entry = { path: '/album/view/' + album + '/scene/one?source=' + source, title: 'One' }
const second = { path: entry.path.replace('one?', 'two?'), title: 'Two' }
const elsewhere = { path: entry.path.replace(source, other), title: 'Elsewhere' }
const edition = { signer: source, identity: 'book', version: 7 }
const binding: ViewportBinding = { signedPath: '/ipfs/' + publication + '/source.pb', sceneCID: scene, sceneVersion: 2, kind: 2 }
const hint: ViewportHint = { action: 'a_1-x', direction: 'auto', x: 0.5, y: 0.8, zoom: 1.75, video: { time: 4.5, rate: 1.25 } }
const next: ViewportHint = { action: '42', direction: 'cascade', x: 0, y: 1, zoom: 4 }
const visit = { binding, hint, current: () => true }

async function tab() {
  vi.resetModules()
  const { setPersonalScope } = await import('../../src/account/personalScope')
  setPersonalScope('account', 'a')
  return import('../../src/records/storage')
}

async function setup() {
  const disk = new Map<string, string>()
  const setItem = vi.fn((name: string, value: string) => { disk.set(name, value) })
  vi.stubGlobal('localStorage', {
    getItem: (name: string) => disk.get(name) ?? null, setItem, removeItem: (name: string) => disk.delete(name),
  })
  return { records: await tab(), disk, setItem, saved: () => JSON.parse(disk.get(key)!) }
}

// Delay the lock callback itself, including after expiry. The production
// wrapper must reject the stale callback even when the host still invokes it.
function delayLocks() {
  const jobs: (() => Promise<void>)[] = []
  const request = vi.fn((key: string, options: LockOptions, run: () => Promise<void>) =>
    new Promise<void>((resolve, reject) => {
      jobs.push(async () => { await run().then(resolve, reject) })
    }))
  vi.stubGlobal('window', { navigator: { locks: { request } } })
  return { request, release: () => jobs.shift()!() }
}

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.resetModules() })

it('persists one projected hint with a signed visit and checks every scope before restoration', async () => {
  const { records, saved, setItem } = await setup()
  const secret = { grant: 'private', volume: 0.7, muted: true, label: 'private', path: ['private'] }
  const input = { ...secret, ...hint, video: { ...secret, ...hint.video! } }
  const patch = records.rememberLastRead('a', { ...secret, ...entry }, { ...edition, ...secret },
    { ...visit, binding: { ...secret, ...binding }, hint: input })
  expect(patch?.update).toBeTypeOf('function')
  expect(patch?.token).toBeTypeOf('string')
  expect(setItem).toHaveBeenCalledTimes(1)
  expect(saved()).toEqual({ ...entry, edition, viewport: { ...binding, version: 1, token: expect.any(String), hint } })
  input.video.time = 999
  expect(records.readViewportVisit('a', entry.path, edition, binding)?.hint).toEqual(hint)
  const reload = await tab()
  const read = () => reload.readViewportVisit('a', entry.path, edition, binding)?.hint
  expect(read()).toEqual(hint)
  Object.assign(read()!.video!, { time: 77 })
  expect(read()).toEqual(hint)
  expect(reload.lastReadFor('a')).toEqual(entry)
  expect(reload.lastReadForAlbum('a', { sourceName: source, ipfsHash: album, ...edition })).toEqual(entry)
  expect(reload.readViewportVisit('b', entry.path, edition, binding)?.hint).toBeUndefined()
  for (const path of [elsewhere.path, second.path, entry.path.replace(album, scene)]) {
    expect(reload.readViewportVisit('a', path, edition, binding)?.hint).toBeUndefined()
  }
  for (const change of [{ signer: other }, { signer: '' }, { identity: 'other' }, { version: 8 }]) {
    expect(reload.readViewportVisit('a', entry.path, { ...edition, ...change }, binding)?.hint).toBeUndefined()
  }
  for (const change of [{ sceneCID: album }, { sceneVersion: 1 }, { kind: 0 }, { signedPath: '/ipfs/' + scene }]) {
    expect(reload.readViewportVisit('a', entry.path, edition, { ...binding, ...change })?.hint).toBeUndefined()
  }
})

it('retains displaced scene hints only within one uninterrupted document and publication', async () => {
  const { records, saved } = await setup()
  let active = true
  records.remember(entry)
  records.rememberLastRead('a', entry, edition, visit)
  records.rememberLastRead('a', second, edition, {
    hint: next, current: () => active, binding: { ...binding, sceneCID: album },
  })
  const peer = await tab()
  const prior = () => records.readViewportVisit('a', entry.path, edition, binding)?.hint
  expect(prior()).toEqual(hint)
  expect(saved()).toMatchObject({ path: second.path, viewport: { hint: next } })
  expect(saved().previous).toBeUndefined()
  expect(peer.readViewportVisit('a', entry.path, edition, binding)).toBeUndefined()
  expect(records.readViewportVisit('b', entry.path, edition, binding)).toBeUndefined()
  expect(records.readViewportVisit('a', entry.path, { ...edition, version: 8 }, binding)).toBeUndefined()
  expect(records.readViewportVisit('a', entry.path, edition, { ...binding, signedPath: '/ipfs/' + scene })).toBeUndefined()
  active = false
  expect(prior()).toBeUndefined()
  active = true
  peer.rememberLastRead('a', second, edition, visit)
  expect(prior()).toBeUndefined()
})

it('rejects malformed first and settled samples while preserving v1 and ordinary scene bookmarks', async () => {
  const { records, saved, setItem, disk } = await setup()
  expect(Reflect.apply(records.rememberLastRead, undefined, ['a', entry, undefined, visit])).toBeUndefined()
  expect(disk.has(key)).toBe(false)
  for (const change of [{ signedPath: 'private' }, { signedPath: '/ipfs/' + publication + '/../private' },
    { sceneCID: 'a/file' }, { sceneVersion: 0 }, { kind: 4 }]) {
    expect(records.rememberLastRead('a', entry, edition, { ...visit, binding: { ...binding, ...change } })).toBeUndefined()
    expect(saved()).toEqual({ ...entry, edition })
  }
  expect(records.rememberLastRead('a', entry, edition, { ...visit, hint: { ...hint, action: 'a/file' } })).toBeUndefined()
  expect(saved()).toEqual({ ...entry, edition })
  const patch = records.rememberLastRead('a', entry, edition, visit)!
  const first = saved()
  setItem.mockClear()
  for (const change of [{ action: '' }, { action: '../private' }, { action: 'x'.repeat(97) }, { direction: 'sideways' },
    { x: NaN }, { x: -0.01 }, { y: 1.1 }, { y: null }, { zoom: 0.9 }, { zoom: 4.01 }, { video: [] },
    { video: { time: 604801, rate: 1 } }, { video: { time: -1, rate: 1 } }, { video: { time: 0, rate: 0.8 } },
    { video: { time: Infinity, rate: 1 } }, { video: { time: 0, rate: 2.25 } }, { video: { time: 0, rate: 0 } }]) {
    const bad = { ...hint, ...change }
    patch.update(bad as ViewportHint)
    disk.set(key, JSON.stringify({ ...first, viewport: { ...first.viewport, hint: bad } }))
    expect(records.readViewportVisit('a', entry.path, edition, binding)?.hint).toBeUndefined()
    expect(records.lastReadFor('a')).toEqual(entry)
  }
  for (const viewport of [null, [], {}, { ...first.viewport, version: 2 }, { ...first.viewport, token: 'bad' }]) {
    disk.set(key, JSON.stringify({ ...first, viewport }))
    expect(records.readViewportVisit('a', entry.path, edition, binding)?.hint).toBeUndefined()
    expect(records.lastReadFor('a')).toEqual(entry)
  }
  expect(setItem).not.toHaveBeenCalled()
})

it('patches a previous book without promotion and loses authority on eviction or another visit to the same scene', async () => {
  const { records, saved, setItem } = await setup()
  const old = records.rememberLastRead('a', entry, edition, visit)!
  const another = await tab()
  another.rememberLastRead('a', elsewhere, edition, visit)
  const top = saved().viewport
  old.update(next)
  expect(saved()).toEqual({ ...elsewhere, edition, viewport: top, previous: [
    { ...entry, edition, viewport: { ...binding, version: 1, token: expect.any(String), hint: next } },
  ] })
  const current = another.rememberLastRead('a', entry, edition, visit)!
  setItem.mockClear()
  old.update(next)
  expect(setItem).not.toHaveBeenCalled()
  expect(saved().viewport.hint).toEqual(hint)
  for (let i = 0; i < 24; i++) {
    const otherAlbum = CID.createV1(0x55, await sha256.digest(Uint8Array.of(10, i))).toString()
    another.rememberLastRead('a', { ...entry, path: entry.path.replace(album, otherAlbum) }, edition)
  }
  expect(saved().previous).toHaveLength(23)
  setItem.mockClear()
  current.update(next)
  expect(setItem).not.toHaveBeenCalled()
  expect(records.readViewportVisit('a', entry.path, edition, binding)?.hint).toBeUndefined()
})

it('invalidates removed visits across tabs even on undo while leaving other sources editable', async () => {
  const { records, saved, setItem, disk } = await setup()
  const keep = records.rememberLastRead('a', elsewhere, edition, visit)!
  const patch = records.rememberLastRead('a', entry, edition, visit)!
  const original = saved()
  const unsupported = { ...entry, title: 'Unsigned visit', viewport: original.viewport }
  original.previous.unshift(unsupported)
  disk.set(key, JSON.stringify(original))
  const otherAccount = 'otakuroom-last-read-v1:"b"'
  const otherRaw = JSON.stringify({ ...entry, edition })
  disk.set(otherAccount, otherRaw)
  const another = await tab()
  const remove = another.prepareRemoval('a', path => path === entry.path)
  expect(await remove(() => true)).toBe('done')
  expect(saved()).toEqual({ ...unsupported, previous: original.previous.slice(1) })
  patch.update(next)
  expect(records.readViewportVisit('a', entry.path, edition, binding)?.hint).toBeUndefined()
  expect(await remove(() => true)).toBe('done')
  expect(saved().viewport.token).not.toBe(original.viewport.token)
  expect(saved().previous).toEqual(original.previous)
  setItem.mockClear()
  patch.update(next)
  expect(setItem).not.toHaveBeenCalled()
  expect(records.readViewportVisit('a', entry.path, edition, binding)?.hint).toEqual(hint)
  keep.update(next)
  expect(saved().previous[0]).toEqual(unsupported)
  expect(saved().previous[1].viewport.hint).toEqual(next)
  expect(disk.get(otherAccount)).toBe(otherRaw)
})

it.each(['before confirmation', 'while confirming', 'before undo'])(
  'keeps a different album playing when its checkpoint changes %s', async phase => {
    const { records, saved } = await setup()
    const playing = { ...entry, path: entry.path.replace(album, publication) }
    const movie = records.rememberLastRead('a', playing, edition, visit)!
    const old = records.rememberLastRead('a', entry, edition, visit)!
    records.remember(entry)
    const peer = await tab()
    peer.refreshHistory('a')
    const checkpoint = { ...hint, video: { time: 42, rate: 1 } }
    if (phase === 'before confirmation') movie.update(checkpoint)
    const remove = peer.prepareRemoval('a', path => path === entry.path)
    if (phase === 'while confirming') movie.update(checkpoint)
    expect(await remove(() => true)).toBe('done')
    expect(peer.history.value).toEqual([])
    if (phase === 'before undo') movie.update(checkpoint)
    const kept = saved()
    expect(kept).toMatchObject({ path: playing.path, viewport: { token: movie.token, hint: checkpoint } })
    expect(await remove(() => true)).toBe('done')
    old.update(next)
    expect(peer.history.value).toEqual([entry])
    expect(saved()).toMatchObject({ path: entry.path, viewport: { hint } })
    expect(saved().viewport.token).not.toBe(old.token)
    expect(saved().previous).toEqual([kept])
    movie.update(next)
    expect(saved().previous[0].viewport.hint).toEqual(next)
  },
)

it('refuses a changed target checkpoint and a replacement visit in another tab', async () => {
  const { records, disk } = await setup()
  const target = records.rememberLastRead('a', entry, edition, visit)!
  records.rememberLastRead('a', elsewhere, edition, visit)
  records.remember(entry)
  const peer = await tab()
  const ask = () => peer.prepareRemoval('a', path => path === entry.path)
  const pending = ask()
  target.update(next)
  const changed = Object.fromEntries(disk)
  expect(await pending(() => true)).toBe('changed')
  expect(Object.fromEntries(disk)).toEqual(changed)
  peer.refreshHistory('a')
  const undo = ask()
  expect(await undo(() => true)).toBe('done')
  records.rememberLastRead('a', elsewhere, edition, visit)
  const replaced = Object.fromEntries(disk)
  expect(await undo(() => true)).toBe('changed')
  expect(Object.fromEntries(disk)).toEqual(replaced)
})

it('checks ownership and policy at the lock and coalesces rapid pending updates to the latest settled sample', async () => {
  const { records, setItem, saved } = await setup()
  const locks = delayLocks()
  let current = true
  const scoped = { ...visit, current: () => current }
  records.rememberLastRead('a', entry, edition, scoped)
  current = false
  await locks.release()
  expect(setItem).not.toHaveBeenCalled()
  current = true
  const patch = records.rememberLastRead('a', entry, edition, scoped)!
  await locks.release()
  patch.update(next)
  current = false
  await locks.release()
  expect(saved().viewport.hint).toEqual(hint)
  current = true
  for (let n = 1; n <= 100; n++) patch.update({ ...next, x: n / 100 })
  expect(locks.request.mock.calls.map(([key]) => key)).toEqual(Array(4).fill(historyKey))
  await locks.release()
  expect(setItem).toHaveBeenCalledTimes(2)
  expect(saved().viewport.hint).toEqual({ ...next, x: 1 })
})

it('cancels pending admissions on clear, a newer local visit, and a competing cross-tab change', async () => {
  const { records, disk, saved, setItem } = await setup()
  const locks = delayLocks()
  records.rememberLastRead('a', entry, edition, visit)
  expect(records.forgetLastRead('a', path => path === entry.path)).toBe(true)
  await locks.release()
  expect(setItem).not.toHaveBeenCalled()
  records.rememberLastRead('a', entry, edition, visit)
  records.rememberLastRead('a', second, edition, visit)
  await locks.release()
  await locks.release()
  expect(saved().path).toEqual(second.path)
  expect(setItem).toHaveBeenCalledTimes(1)
  records.rememberLastRead('a', entry, edition, visit)
  disk.delete(key)
  await locks.release()
  expect(disk.has(key)).toBe(false)
  records.rememberLastRead('a', entry, edition, visit)
  const newer = { ...second, edition }
  disk.set(key, JSON.stringify(newer))
  await locks.release()
  expect(saved()).toEqual(newer)
  expect(setItem).toHaveBeenCalledTimes(1)
})

it.each([true, false])('checks the visit removed in another tab before first progress, same scene %s', async same => {
  const { records, disk } = await setup()
  const peer = await tab()
  const locks = delayLocks()
  disk.set(historyKey, JSON.stringify([entry, elsewhere]))
  const remove = peer.prepareRemoval('a', path => path === (same ? entry : elsewhere).path)
  const result = remove(() => true)
  // The first frame is visible before removal completes. Neither tab has a progress row yet.
  const patch = records.rememberLastRead('a', entry, edition, visit)!
  await locks.release()
  expect(await result).toBe('done')
  expect(disk.has(key)).toBe(false)
  expect(JSON.parse(disk.get(historyKey)!)).toEqual([same ? elsewhere : entry])
  await locks.release()
  patch.update(next)
  await locks.release()
  expect(records.lastReadFor('a')).toEqual(same ? undefined : entry)
  expect((await tab()).readViewportVisit('a', entry.path, edition, binding)?.hint).toEqual(same ? undefined : next)
})

it.each(['removed', 'undone', 'revisited', 'next scene', 'unrelated'] as const)(
  'keeps the opening album across delayed authorization when a peer has %s', async change => {
    const { records, disk, setItem } = await setup()
    const first = records.rememberLastRead('a', entry, edition, visit)!
    const start = records.beginLastRead('a', entry.path)
    const peer = await tab()
    if (change === 'removed' || change === 'undone') {
      const remove = peer.prepareRemoval('a', path => path === entry.path)
      expect(await remove(() => true)).toBe('done')
      if (change === 'undone') expect(await remove(() => true)).toBe('done')
    } else {
      peer.rememberLastRead('a', change === 'unrelated' ? elsewhere : change === 'revisited' ? entry : second,
        edition, { ...visit, hint: next })
    }
    const prior = disk.get(key)
    setItem.mockClear()
    const resume = records.readViewportVisit('a', entry.path, edition, binding, start)
    const patch = records.rememberLastRead('a', entry, edition, { ...visit, unchanged: start })
    if (change === 'unrelated') {
      expect(resume?.token).toBe(first.token)
      expect(patch?.token).toBeTypeOf('string')
      expect(setItem).toHaveBeenCalledTimes(1)
      expect(records.lastReadForAlbum('a', { sourceName: other, ipfsHash: album, ...edition })).toEqual(elsewhere)
    } else {
      expect(resume).toBeUndefined()
      expect(patch).toBeUndefined()
      expect(setItem).not.toHaveBeenCalled()
      expect(disk.get(key)).toBe(prior)
    }
  },
)

it('rechecks the opening visit after restoration and at the lock, without a viewport or storage events', async () => {
  const { records, disk, setItem } = await setup()
  records.rememberLastRead('a', entry, edition, visit)
  const start = records.beginLastRead('a', entry.path)
  expect(records.readViewportVisit('a', entry.path, edition, binding, start)?.hint).toEqual(hint)
  const locks = delayLocks()
  setItem.mockClear()
  records.rememberLastRead('a', entry, edition, { ...visit, unchanged: start, hint: undefined })
  disk.delete(key)
  await locks.release()
  expect(records.lastReadFor('a')).toBeUndefined()
  expect(setItem).not.toHaveBeenCalled()
})

it('protects a signed bookmark for a different scene and a first navigation still waiting for its lock', async () => {
  const { records, disk, setItem } = await setup()
  disk.set(key, JSON.stringify({ ...second, edition }))
  const prior = records.beginLastRead('a', entry.path)
  disk.delete(key)
  records.rememberLastRead('a', entry, edition, { ...visit, unchanged: prior })
  expect(setItem).not.toHaveBeenCalled()
  const locks = delayLocks()
  records.remember(entry)
  const start = records.beginLastRead('a', entry.path)
  await locks.release()
  expect(JSON.parse(disk.get(historyKey)!)).toEqual([entry])
  disk.delete(historyKey)
  expect(records.rememberLastRead('a', entry, edition, { ...visit, unchanged: start })).toBeUndefined()
  expect(locks.request).toHaveBeenCalledTimes(1)
  expect(disk.has(key)).toBe(false)
})

it('keeps blocked reads local and never treats newly readable storage as the original empty album', async () => {
  const { records, disk, setItem } = await setup()
  const unavailable = vi.spyOn(localStorage, 'getItem').mockImplementation(() => { throw Error('denied') })
  const start = records.beginLastRead('a', entry.path)
  expect(records.readViewportVisit('a', entry.path, edition, binding, start)).toBeUndefined()
  records.rememberLastRead('a', entry, edition, { ...visit, unchanged: start })
  expect(records.lastReadFor('a')).toEqual(entry)
  const another = records.beginLastRead('a', entry.path)
  unavailable.mockRestore()
  expect(records.rememberLastRead('a', entry, edition, { ...visit, unchanged: another })).toBeUndefined()
  expect(disk.has(key)).toBe(false)
  expect(setItem).not.toHaveBeenCalled()
})

it('rereads the committed row even without storage events and cannot revive a deleted scene', async () => {
  const { records, disk, setItem } = await setup()
  const patch = records.rememberLastRead('a', entry, edition, visit)!
  const locks = delayLocks()
  patch.update(next)
  disk.delete(key)
  await locks.release()
  expect(setItem).toHaveBeenCalledTimes(1)
  expect(records.lastReadFor('a')).toBeUndefined()
  expect(records.readViewportVisit('a', entry.path, edition, binding)?.hint).toBeUndefined()
})

it('drops expired lock callbacks and permits fresh samples without replaying old updates', async () => {
  const { records, saved, setItem } = await setup()
  const patch = records.rememberLastRead('a', entry, edition, visit)!
  const locks = delayLocks()
  const deadline = new AbortController()
  vi.spyOn(AbortSignal, 'timeout').mockReturnValueOnce(deadline.signal)
  patch.update(next)
  deadline.abort()
  await locks.release()
  expect(saved().viewport.hint).toEqual(hint)
  await Promise.resolve()
  patch.update({ ...next, zoom: 3 })
  expect(locks.request).toHaveBeenCalledTimes(2)
  await locks.release()
  expect(saved().viewport.hint).toEqual({ ...next, zoom: 3 })
  expect(setItem).toHaveBeenCalledTimes(2)
})

it('keeps uncommitted visits and updates local on quota errors and never publishes them from another book', async () => {
  const { records, saved, setItem } = await setup()
  const fail = () => { throw new DOMException('Quota', 'QuotaExceededError') }
  const keep = records.rememberLastRead('a', elsewhere, edition, visit)!
  setItem.mockImplementationOnce(fail)
  const patch = records.rememberLastRead('a', entry, edition, visit)!
  patch.update(next)
  expect(records.readViewportVisit('a', entry.path, edition, binding)?.hint).toEqual(next)
  expect((await tab()).readViewportVisit('a', entry.path, edition, binding)?.hint).toBeUndefined()
  expect(saved().path).toEqual(elsewhere.path)
  keep.update(next)
  expect(saved().previous).toBeUndefined()
  expect(saved().viewport.hint).toEqual(next)
  setItem.mockImplementationOnce(fail)
  keep.update(hint)
  expect(records.readViewportVisit('a', elsewhere.path, edition, binding)?.hint).toEqual(hint)
  expect((await tab()).readViewportVisit('a', elsewhere.path, edition, binding)?.hint).toEqual(next)
  records.rememberLastRead('a', second, edition, visit)
  expect(saved().previous[0].viewport.hint).toEqual(next)
})

it('does not replace unreadable records with a cached hint or write over damaged data', async () => {
  const { records, disk, setItem } = await setup()
  const patch = records.rememberLastRead('a', entry, edition, visit)!
  setItem.mockClear()
  for (const raw of ['{', '{}', '[]', 'null', JSON.stringify({ ...entry, previous: {} })]) {
    disk.set(key, raw)
    patch.update(next)
    records.rememberLastRead('a', second, edition, visit)
    expect(records.readViewportVisit('a', second.path, edition, binding)?.hint).toBeUndefined()
    expect(disk.get(key)).toBe(raw)
  }
  vi.spyOn(localStorage, 'getItem').mockImplementation(() => { throw Error('denied') })
  records.rememberLastRead('a', entry, edition, visit)
  expect(records.lastReadFor('a')).toEqual(entry)
  expect(setItem).not.toHaveBeenCalled()
})

it('changes only the current viewport when another source has extra or damaged optional fields', async () => {
  const { records, disk, saved } = await setup()
  const patch = records.rememberLastRead('a', entry, edition, visit)!
  const foreign = { ...elsewhere, edition, viewport: { version: 8 }, custom: 42 }
  const initial = { ...saved(), unknown: 1, previous: [foreign] }
  disk.set(key, JSON.stringify(initial))
  patch.update(next)
  expect(saved()).toEqual({ ...initial, viewport: { ...initial.viewport, hint: next } })
})

it('drops only the removed memory-only visit on a peer history event, even if Undo already ran', async () => {
  const { records, setItem, disk } = await setup()
  const events = new EventTarget()
  vi.stubGlobal('window', events)
  records.restoreLibrary(new AbortController().signal)
  const history = historyKey
  const all = JSON.stringify([entry, elsewhere])
  disk.set(history, all)
  const full = () => { throw new DOMException('Quota', 'QuotaExceededError') }
  setItem.mockImplementationOnce(full)
  records.rememberLastRead('a', elsewhere, edition, visit)
  setItem.mockImplementationOnce(full)
  const patch = records.rememberLastRead('a', entry, edition, visit)!
  expect(records.lastReadFor('a')).toEqual(entry)
  const remaining = JSON.stringify([elsewhere])
  events.dispatchEvent(Object.assign(new Event('storage'), { key: history, oldValue: all, newValue: remaining }))
  events.dispatchEvent(Object.assign(new Event('storage'), { key: history, oldValue: remaining, newValue: all }))
  patch.update(next)
  expect(records.lastReadFor('a')).toEqual(elsewhere)
  expect(records.readViewportVisit('a', entry.path, edition, binding)).toBeUndefined()
  expect(records.readViewportVisit('a', elsewhere.path, edition, binding)?.hint).toEqual(hint)
  expect(disk.has(key)).toBe(false)
})

it('does not recover an erased scene on a fresh navigation before the peer event arrives', async () => {
  const { records, disk } = await setup()
  records.remember(entry)
  records.rememberLastRead('a', entry, edition, visit)
  records.remember(second)
  records.rememberLastRead('a', second, edition, visit)
  expect(records.readViewportVisit('a', entry.path, edition, binding)?.hint).toEqual(hint)
  disk.set(historyKey, JSON.stringify([second]))
  records.remember(entry)
  expect(records.readViewportVisit('a', entry.path, edition, binding)).toBeUndefined()
  expect(records.readViewportVisit('a', second.path, edition, binding)?.hint).toEqual(hint)
})

it('a tab exit can only refine its stored visit while the history lock is pending', async () => {
  const { records, saved, setItem } = await setup()
  const patch = records.rememberLastRead('a', entry, edition, visit)!
  const first = saved()
  const locks = delayLocks()
  let raw: string | null = null
  const store = vi.fn((name: string, value: string) => { expect(name).toBe(exitKey); raw = value })
  vi.stubGlobal('sessionStorage', { getItem: (name: string) => name === exitKey ? raw : null, setItem: store })
  const frame = { ...hint, video: { time: 17, rate: 1.5 } }
  patch.update({ ...frame, video: { ...frame.video, muted: true, volume: .25 }, path: 'private' } as ViewportHint, 'exit')
  expect(store).toHaveBeenCalledOnce()
  expect(JSON.parse(raw!)).toEqual({ token: patch.token, hint: frame })
  expect(saved()).toEqual(first)
  expect(locks.request).toHaveBeenCalledOnce()
  const reload = await tab()
  const read = () => reload.readViewportVisit('a', entry.path, edition, binding)?.hint
  expect(read()).toEqual(frame)
  expect(reload.readViewportVisit('b', entry.path, edition, binding)).toBeUndefined()
  expect(reload.readViewportVisit('a', entry.path, edition, { ...binding, sceneVersion: 3 })).toBeUndefined()
  const held = raw
  for (const invalid of ['{', JSON.stringify({ token: patch.token, hint: { ...frame, x: -1 } })]) {
    raw = invalid
    expect(read()).toEqual(hint)
  }
  raw = held
  vi.stubGlobal('window', {})
  const remove = reload.prepareRemoval('a', () => true)
  expect(await remove(() => true)).toBe('done')
  expect(read()).toBeUndefined()
  expect(await remove(() => true)).toBe('done')
  expect(saved().viewport.token).not.toBe(patch.token)
  setItem.mockClear()
  await locks.release()
  expect(setItem).not.toHaveBeenCalled()
  expect(read()).toEqual(hint)
})

it('does not start a fresh history lock while freezing a tab with a valid exit sample', async () => {
  const { records, saved } = await setup()
  const patch = records.rememberLastRead('a', entry, edition, visit)!
  const locks = delayLocks()
  let raw: string | null = null
  vi.stubGlobal('sessionStorage', {
    getItem: (name: string) => name === exitKey ? raw : null,
    setItem: (name: string, value: string) => { expect(name).toBe(exitKey); raw = value },
  })
  patch.update(next, 'freeze')
  expect(locks.request).not.toHaveBeenCalled()
  expect(saved().viewport.hint).toEqual(hint)
  expect(records.readViewportVisit('a', entry.path, edition, binding)?.hint).toEqual(next)
  vi.stubGlobal('sessionStorage', {
    getItem() { throw new DOMException('Blocked', 'SecurityError') },
    setItem() { throw new DOMException('Full', 'QuotaExceededError') },
  })
  expect(records.readViewportVisit('a', entry.path, edition, binding)?.hint).toEqual(hint)
  patch.update(next, 'freeze')
  await locks.release()
  expect(saved().viewport.hint).toEqual(next)
})
