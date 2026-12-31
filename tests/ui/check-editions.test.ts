import { effectScope, ref, type EffectScope } from 'vue'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { CID } from 'multiformats/cid'
import { sha256 } from 'multiformats/hashes/sha2'
import { accountRevision } from '../../src/account/browser'
import { retirePersonalScope, setPersonalScope } from '../../src/account/personalScope'
import { loadSource, loadSourceNames, pendingPolicy, previewSourceNames, sourceCatalogRevision, type SourceView } from '../../src/app/runtime'
import { forgetPublication, readPublication, rememberArtwork, saveDirectory, takeDirectory } from '../../src/catalog/snapshots'
import { recordPreview } from '../../src/records/artwork'
import { useEditionCheck } from '../../src/records/checkEditions'
import { verifyEdition } from '../../src/records/edition'
import { editFavorite, favorites, favoritesUnavailable, type FavoriteEntry } from '../../src/records/storage'

vi.mock('../../src/app/runtime', async () => {
  const { ref } = await import('vue')
  return {
    sourceCatalogRevision: ref(0), pendingPolicy: ref(false),
    previewSourceNames: vi.fn(), loadSourceNames: vi.fn(), loadSource: vi.fn(),
  }
})
vi.mock('../../src/account/browser', async () => ({ accountRevision: (await import('vue')).ref(0) }))
vi.mock('../../src/records/scope', async () => ({ inScope: () => true, waiting: (await import('vue')).ref(false) }))

const source = 'k51qzi5uqu5diwt9jtoj58nc0scd99g9jo8qruewwx8xyiybpqmdgv4horfgm6'
const other = 'k51qzi5uqu5diawzktwy3wpi6urg11uya4ykceva88yde9j44fzcalo4nspjga'
const cids = await Promise.all(Array.from({ length: 8 }, async (_, i) =>
  CID.createV1(0x70, await sha256.digest(Uint8Array.of(i))).toString()))
function book(index: number, name = source) {
  const edition = (version: number) => {
    const ipfsHash = cids[2 * index + version - 1]
    const title = 'Album ' + index + ' / ' + version
    const album = { identity: 'book-' + index, version, signer: 'publisher' }
    return { entry: { path: '/album/view/' + ipfsHash + '?source=' + name, title, album },
      published: { ...album, name: title, sourceName: name, ipfsHash, sceneNum: 1,
        thumbnailPath: '', systemTagIds: [], customTagKeys: [] } }
  }
  return { saved: edition(1).entry, next: edition(2).entry, published: edition(2).published }
}
const a = book(0), b = book(1), c = book(2, other), extra = book(3)
const directory = (name: string): SourceView => ({
  source: { sourceName: name, signedPath: '/ipfs/' + cids[0], name, publisherName: '', description: '',
    manifests: [], tagIds: [], tags: {}, filters: [] },
  albums: name === source ? [a.published, b.published] : [c.published], partial: false,
})

let scope: EffectScope
let state: ReturnType<typeof useEditionCheck>
const online = ref(true)
beforeEach(async () => {
  vi.resetAllMocks()
  setPersonalScope('account', 'a')
  favoritesUnavailable.value = pendingPolicy.value = false
  online.value = true
  favorites.value = [a.saved, b.saved, c.saved]
  vi.mocked(previewSourceNames).mockReturnValue([source, other])
  vi.mocked(loadSourceNames).mockResolvedValue([source, other])
  vi.mocked(loadSource).mockImplementation(async name => directory(name))
  scope = effectScope()
  state = scope.run(() => useEditionCheck(online))!
  await state.check()
  expect(state.updates.value.size).toBe(3)
})
afterEach(() => { scope.stop(); retirePersonalScope(); vi.unstubAllGlobals() })

for (const action of ['remove', 'replace']) {
  it('retains independent offers across the storage refresh and ' + action, async () => {
    const key = 'otakuroom-favorites:scope-v1:["account","a"]'
    let disk = JSON.stringify(favorites.value)
    vi.stubGlobal('localStorage', {
      getItem: (name: string) => name === key ? disk : null,
      setItem: (name: string, value: string) => { expect(name).toBe(key); disk = value },
    })
    const before = state.updates.value.get(b.saved.path)
    const after = action === 'replace' ? a.next : undefined
    if (after) expect(await verifyEdition(a.saved, state.updates.value.get(a.saved.path)!, new AbortController().signal)).toBe(true)
    expect(await editFavorite({ before: a.saved, after })).toBe('saved')
    expect([...state.updates.value.keys()]).toEqual([b.saved.path, c.saved.path])
    expect(state.updates.value.get(b.saved.path)).toBe(before)
    expect(state.checked.value).toBe(false)
    expect(loadSource).toHaveBeenCalledTimes(after ? 3 : 2)
    expect(loadSourceNames).toHaveBeenCalledTimes(after ? 2 : 1)
  })
}

it('drops changed, missing or ambiguous bindings and never revives them after another tab undoes its edit', async () => {
  const edits: FavoriteEntry[][] = [
    [], [{ ...b.saved, title: 'changed' }], [b.next], [b.saved, b.saved],
    [b.saved, { ...b.next, title: 'Another tab' }],
    [b.saved, { ...b.saved, path: b.saved.path.replace(cids[2], CID.parse(cids[2]).toV0().toString()) }],
    ...[{ signer: 'different' }, { identity: 'different' }, { version: 2 }].map(delta =>
      [{ ...b.saved, album: { ...b.saved.album, ...delta } }]),
  ]
  for (const rows of edits) {
    favorites.value = [a.saved, ...rows, c.saved]
    expect(state.updates.value.has(b.saved.path)).toBe(false)
    expect(state.updates.value.has(a.saved.path)).toBe(true)
    favorites.value = [a.saved, b.saved, c.saved]
    expect(state.updates.value.has(b.saved.path)).toBe(false)
    await state.check()
  }
})

it('withdraws only evidence for the rejected publication and retries that source explicitly', async () => {
  const path = directory(source).source.signedPath
  state.invalidate(a.saved, path)
  expect([...state.updates.value.keys()]).toEqual([c.saved.path])
  expect(state.incomplete.value).toEqual(new Set([source]))
  expect(loadSource).toHaveBeenCalledTimes(2)
  favorites.value = [...favorites.value, extra.saved]
  vi.mocked(loadSource).mockResolvedValueOnce({ ...directory(source), albums: [a.published, b.published, extra.published] })
  await state.check(true)
  expect(state.total.value).toBe(1)
  expect(state.done.value).toBe(1)
  expect(loadSource).toHaveBeenCalledTimes(3)
  expect(state.incomplete.value.size).toBe(0)
  expect(state.checked.value).toBe(false)
  expect(state.updates.value.has(c.saved.path)).toBe(true)
})

it('never reports all current after an unchecked addition or a changed list during a read', async () => {
  favorites.value = [extra.saved]
  expect(state.checked.value).toBe(false)
  expect(state.updates.value.size).toBe(0)
  favorites.value = [a.saved, b.saved]
  let finish!: (view: SourceView) => void
  vi.mocked(loadSource).mockImplementationOnce(() => new Promise(resolve => { finish = resolve }))
  const active = state.check()
  await vi.waitFor(() => expect(finish).toBeDefined())
  favorites.value = [b.saved]
  finish(directory(source))
  await active
  expect(state.checking.value).toBe(false)
  expect(state.checked.value).toBe(false)
  expect(state.updates.value.size).toBe(0)
})

it('clears all offers on a policy, account, connectivity, storage or page lifetime change', async () => {
  for (const change of [
    () => { sourceCatalogRevision.value++ }, () => { retirePersonalScope(); accountRevision.value++; setPersonalScope('account', 'a') },
    () => { pendingPolicy.value = true }, () => { favoritesUnavailable.value = true }, () => { online.value = false },
  ]) {
    change()
    expect(state.updates.value.size).toBe(0)
    expect(state.checked.value).toBe(false)
    pendingPolicy.value = favoritesUnavailable.value = false
    online.value = true
    await state.check()
    expect(state.updates.value.size).toBe(3)
  }
  scope.stop()
  expect(state.updates.value.size).toBe(0)
})

it('keeps newer evidence safe from an old retry and ignores a late result after rejection', async () => {
  const path = directory(source).source.signedPath
  state.invalidate(a.saved, '/ipfs/earlier')
  expect(state.updates.value.size).toBe(3)
  state.invalidate(c.saved, path)
  let finish!: (view: SourceView) => void
  vi.mocked(loadSource).mockImplementationOnce(() => new Promise(resolve => { finish = resolve }))
  const pending = state.check(true)
  await vi.waitFor(() => expect(finish).toBeDefined())
  state.invalidate(a.saved, path)
  finish(directory(other))
  await pending
  expect(state.updates.value.size).toBe(0)
  expect(state.incomplete.value).toEqual(new Set([source, other]))
})

it('a new source summary retires all older offers before the new pages finish', async () => {
  const pending = new AbortController()
  const view = directory(source)
  const offer = state.updates.value.get(a.saved.path)!
  vi.mocked(loadSource).mockImplementationOnce(async () => {
    await readPublication(source, async () => ({ ...view.source, signedPath: '/ipfs/next' }), pending.signal)
    throw new DOMException('New manifests unavailable', 'TimeoutError')
  })
  await expect(verifyEdition(a.saved, offer, pending.signal)).resolves.toBe(false)
  expect([...state.updates.value.keys()]).toEqual([c.saved.path])
  expect([...state.incomplete.value]).toEqual([source])
  expect(favorites.value).toEqual([a.saved, b.saved, c.saved])
  await state.check(true)
  expect(state.updates.value.size).toBe(3)
})

it.each(['refusal', 'replacement'])('a late read and a retained tile cannot undo a %s', async verdict => {
  const previous = directory(source)
  const active = new AbortController()
  let finish!: () => void
  const result = new Promise<SourceView>(resolve => { finish = () => resolve(previous) })
  const read = readPublication(source, () => result, active.signal)
  if (verdict === 'refusal') forgetPublication(source)
  else await readPublication(source, async () => ({ ...previous.source, signedPath: '/ipfs/next' }), active.signal)
  finish()
  await expect(read).rejects.toThrow('publication changed')
  rememberArtwork(a.published, undefined, previous.source.signedPath)
  expect(recordPreview(a.next.path)).toBeUndefined()
  await readPublication(source, async () => previous, active.signal)
  rememberArtwork(a.published, undefined, previous.source.signedPath)
  expect(recordPreview(a.next.path)).toEqual({ album: a.published })
})

it('only restores the remaining offline publishers after a refusal, a new publication or a timeout', async () => {
  vi.stubGlobal('navigator', { onLine: false })
  const views = [directory(source), directory(other)]
  const path = '/categories/manga'
  const signedPath = views[0].source.signedPath
  saveDirectory(path, views)
  forgetPublication(source, '/ipfs/unrelated')
  expect([...takeDirectory(path)!.keys()]).toEqual([source, other])
  expect(takeDirectory(path)).toBeUndefined()

  saveDirectory(path, views)
  await state.check()
  expect(recordPreview(a.next.path)).toBeDefined()
  expect(recordPreview(c.next.path)).toBeDefined()
  forgetPublication(source, signedPath)
  expect(recordPreview(a.next.path)).toBeUndefined()
  expect(recordPreview(c.next.path)).toBeDefined()
  expect([...takeDirectory(path)!.keys()]).toEqual([other])

  await readPublication(source, async () => views[0], new AbortController().signal)
  saveDirectory(path, views)
  vi.mocked(loadSource).mockRejectedValueOnce(new DOMException('Slow read', 'TimeoutError'))
  await state.check()
  expect([...takeDirectory(path)!.keys()]).toEqual([source, other])

  saveDirectory(path, views)
  vi.mocked(loadSource).mockResolvedValueOnce({
    ...views[0], source: { ...views[0].source, signedPath: '/ipfs/new-publication' },
  })
  await state.check()
  expect([...takeDirectory(path)!.keys()]).toEqual([other])
})

it('cannot revive a refused offer by changing another bookmark while a retry is running', async () => {
  vi.mocked(loadSource).mockImplementation(async name => {
    if (name === other) throw new DOMException('Missing page', 'TimeoutError')
    return { ...directory(name), albums: [a.published] }
  })
  await state.check()
  expect([...state.updates.value.keys()]).toEqual([a.saved.path])
  expect(state.incomplete.value).toEqual(new Set([source, other]))
  vi.mocked(loadSource).mockImplementation(async name => {
    if (name === other) return new Promise<SourceView>(() => {})
    throw Error('Source is restricted.')
  })
  const retry = state.check(true)
  await vi.waitFor(() => expect(state.done.value).toBe(1))
  favorites.value = [a.saved, c.saved]
  await retry
  expect(state.checking.value).toBe(false)
  expect(state.updates.value.size).toBe(0)
  expect(state.incomplete.value).toEqual(new Set([source, other]))
})
