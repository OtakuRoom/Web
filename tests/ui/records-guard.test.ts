import { afterEach, expect, it, vi } from 'vitest'
import { CID } from 'multiformats/cid'
import { sha256 } from 'multiformats/hashes/sha2'

const source = 'k51qzi5uqu5diwt9jtoj58nc0scd99g9jo8qruewwx8xyiybpqmdgv4horfgm6'
const other = 'k51qzi5uqu5diawzktwy3wpi6urg11uya4ykceva88yde9j44fzcalo4nspjga'
const cid = CID.createV0(await sha256.digest(new TextEncoder().encode('records')))
const entry = (name: string, page = 'one') => ({
  path: '/album/view/' + cid.toV1().toString() + '/scene/' + page + '?source=' + name, title: page,
})
const edition = { signer: source, identity: 'one', version: 1 }
const historyKey = 'otakuroom-history:scope-v1:["account","a"]'
const progressKey = 'otakuroom-last-read-v1:"a"'
const otherKey = 'otakuroom-last-read-v1:"b"'
const allowed = (path: string) => path.endsWith('?source=' + source)

async function setup() {
  const current = entry(source)
  const hidden = { ...entry(other), custom: true }
  const original = {
    [historyKey]: JSON.stringify([current, hidden]),
    [progressKey]: JSON.stringify({ ...current, edition, previous: [{ ...hidden, edition }] }),
    [otherKey]: JSON.stringify({ ...current, edition }),
  }
  const disk = new Map(Object.entries(original))
  const setItem = vi.fn((name: string, raw: string) => { disk.set(name, raw) })
  const getItem = vi.fn((name: string) => disk.get(name) ?? null)
  vi.stubGlobal('localStorage', { getItem, setItem, removeItem: (key: string) => disk.delete(key) })
  vi.stubGlobal('window', { addEventListener: vi.fn() })
  const { setPersonalScope } = await import('../../src/account/personalScope')
  setPersonalScope('account', 'a')
  const records = await import('../../src/records/storage')
  records.restoreLibrary(new AbortController().signal)
  return { records, disk, original, hidden, current, setItem, getItem }
}

afterEach(() => { vi.unstubAllGlobals(); vi.resetModules() })

it('restores a scoped removal exactly, preserving unrelated accounts, source fields and order', async () => {
  const { records, original, disk, hidden, current } = await setup()
  const apply = records.prepareRemoval('a', allowed)
  expect(await apply(() => true)).toBe('done')
  expect(records.history.value).toEqual([hidden])
  expect(records.lastReadFor('a', allowed)).toBeUndefined()
  expect(records.lastReadFor('b')).toBeUndefined()
  expect(JSON.parse(disk.get(otherKey)!)).toEqual({ ...current, edition })
  expect(JSON.parse(disk.get(progressKey)!)).toEqual({ ...hidden, edition })
  expect(await apply(() => true)).toBe('done')
  expect(Object.fromEntries(disk)).toEqual(original)
  expect(records.lastReadFor('a')).toEqual(current)
  expect(records.history.value).toEqual([current, hidden])
})

it.each(['before', 'undo', 'retry'])('refuses a competing tab update during %s', async phase => {
  const { records, disk, setItem } = await setup()
  const apply = records.prepareRemoval('a', allowed)
  if (phase === 'undo') expect(await apply(() => true)).toBe('done')
  if (phase === 'retry') {
    setItem.mockImplementationOnce(() => { throw Error('quota') })
    expect(await apply(() => true)).toBe('history')
  }
  disk.set(progressKey, JSON.stringify({ ...entry(source, 'newer'), edition }))
  const concurrent = Object.fromEntries(disk)
  expect(await apply(() => true)).toBe('changed')
  expect(Object.fromEntries(disk)).toEqual(concurrent)
})

it('checks permission inside the lock and retries only the failed key', async () => {
  const { records, original, disk, setItem } = await setup()
  let live = true
  const apply = records.prepareRemoval('a', allowed)
  const request = vi.fn(async (_key: string, _options: LockOptions, action: () => unknown) => {
    live = false
    return action()
  })
  vi.stubGlobal('window', { navigator: { locks: { request } } })
  expect(await apply(() => live)).toBe('changed')
  expect(Object.fromEntries(disk)).toEqual(original)
  vi.stubGlobal('window', {})
  setItem.mockImplementationOnce(() => { throw Error('quota') })
  expect(await apply(() => true)).toBe('history')
  expect(await apply(() => true)).toBe('done')
  expect(setItem.mock.calls.map(([key]) => key)).toEqual([historyKey, progressKey, historyKey])
  expect(await apply(() => true)).toBe('done')
  expect(Object.fromEntries(disk)).toEqual(original)
})

it('canonicalizes equivalent saved CIDs without merging sources or storing sensitive material', async () => {
  const { records, current, disk } = await setup()
  const latest = { ...entry(source, 'latest'), grant: 'not-a-grant', token: 'not-a-token' }
  records.rememberLastRead('a', { ...latest, path: latest.path.replace(cid.toV1().toString(), cid.toString()) }, { ...edition, ...{ grant: 'private' } })
  const saved = JSON.parse(disk.get(progressKey)!)
  expect(saved.previous).toEqual([{ ...entry(other), custom: true, edition }])
  expect(Object.keys(saved).sort()).toEqual(['edition', 'path', 'previous', 'title'])
  expect(records.lastReadForAlbum('a', { sourceName: source, ipfsHash: cid.toV1().toString(), ...edition })?.title).toBe('latest')
  expect(records.lastReadFor('b')).toBeUndefined()
  expect(JSON.parse(disk.get(otherKey)!)).toEqual({ ...current, edition })
})

it('never replaces an unreadable history or position with an in-memory subset', async () => {
  const { records, disk, original, getItem, setItem } = await setup()
  getItem.mockImplementation(() => { throw Error('blocked') })
  records.remember(entry(source, 'next'))
  records.rememberLastRead('a', entry(source, 'next'), edition)
  expect(records.lastReadFor('a')?.title).toBe('next')
  expect(setItem).not.toHaveBeenCalled()
  expect(Object.fromEntries(disk)).toEqual(original)
})

it.each([
  { row: { ...entry(source), previous: [] }, description: 'a nested previous list' },
  { row: { extra: 1 }, description: 'no path' },
])('fails closed when promoting a sole retained row with $description', async ({ row }) => {
  const { records, disk, current } = await setup()
  const raw = JSON.stringify({ ...current, edition, previous: [row] })
  disk.set(progressKey, raw)
  records.refreshHistory('a')
  const remove = records.prepareRemoval('a', allowed)
  expect(await remove(() => true)).toBe('progress')
  expect(disk.get(progressKey)).toBe(raw)
  expect(records.lastReadFor('a')).toEqual(current)
})

it.each([historyKey, progressKey])('blocks a clear if an undelivered tab write already changed %s', async key => {
  const { records, disk, setItem } = await setup()
  records.lastReadFor('a')
  const newer = entry(source, 'concurrent')
  disk.set(key, JSON.stringify(key === historyKey ? [newer] : newer))
  const action = records.prepareRemoval('a', allowed)
  expect(await action(() => true)).toBe('changed')
  expect(setItem).not.toHaveBeenCalled()
})

it('rejects an old removal undo after returning to the same account', async () => {
  const { records, disk, original, hidden, current, setItem } = await setup()
  const personal = await import('../../src/account/personalScope')
  const apply = records.prepareRemoval('a', allowed)
  expect(await apply(() => true)).toBe('done')
  const retained = Object.fromEntries(disk)
  personal.retirePersonalScope()
  expect(records.history.value).toEqual([])
  personal.setPersonalScope('account', 'b')
  expect(records.history.value).toEqual([])
  expect(records.lastReadFor('a')).toBeUndefined()
  expect(records.lastReadFor('b')).toEqual(current)
  personal.retirePersonalScope()
  personal.setPersonalScope('account', 'a')
  expect(records.history.value).toEqual([hidden])
  setItem.mockClear()
  expect(await apply(() => true)).toBe('changed')
  expect(setItem).not.toHaveBeenCalled()
  expect(Object.fromEntries(disk)).toEqual(retained)
  expect(disk.get(otherKey)).toBe(original[otherKey])
})
