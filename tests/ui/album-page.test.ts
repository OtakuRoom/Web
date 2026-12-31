import { CID } from 'multiformats/cid'
import { base36 } from 'multiformats/bases/base36'
import { create } from 'multiformats/hashes/digest'
import { effectScope, nextTick, ref } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { albumPath } from '../../src/app/links'
import { retirePersonalScope, setPersonalScope } from '../../src/account/personalScope'
import {
  loadAlbum, pendingPolicy, previewSourceNames, sourceCatalogRevision, type AlbumView,
} from '../../src/app/runtime'
import { configureSite } from '../../src/catalog/subscriptions'
import { albumLocation, useAlbum } from '../../src/workshop/albumDetails'

vi.mock('../../src/app/runtime', async () => {
  const { shallowRef } = await import('vue')
  return {
    currentPolicy: shallowRef({}), pendingPolicy: shallowRef(false), sourceCatalogRevision: shallowRef(1),
    previewSourceNames: vi.fn(), isProductionReading: () => true, loadAlbum: vi.fn(),
  }
})

const digest = (n: number) => create(0x12, new Uint8Array(32).fill(n))
const source = CID.createV1(0x72, digest(1)).toString(base36)
const other = CID.createV1(0x72, digest(2)).toString(base36)
const root = CID.createV1(0x70, digest(3))
const cid = root.toString()
const base = '/album/view/' + cid
const path = albumPath(cid, source)
const view: AlbumView = {
  source: { sourceName: source, signedPath: '/ipfs/' + cid, name: 'Garden', publisherName: 'A', description: '',
    manifests: [], tags: {}, tagIds: [], filters: [] },
  album: { sourceName: source, signer: source, ipfsHash: cid, name: 'Winter', sceneNum: 2, identity: 'book', version: 1,
    thumbnailPath: '', systemTagIds: [], customTagKeys: [] },
  scenes: ['snow', 'ice'].map((identity, index) => ({
    identity, ipfsHash: CID.createV1(0x55, digest(4 + index)).toString(),
    kind: 0, version: 1, bookmark: identity, actionNum: 1,
  })),
}
const read = vi.mocked(loadAlbum)
const names = vi.mocked(previewSourceNames)
let scope: ReturnType<typeof effectScope>

beforeEach(() => {
  vi.stubGlobal('window', new EventTarget())
  vi.stubGlobal('navigator', { onLine: true })
  vi.resetAllMocks()
  scope = effectScope()
  pendingPolicy.value = false
  sourceCatalogRevision.value = 1
  names.mockReturnValue([source])
  read.mockResolvedValue(view)
})
afterEach(() => {
  scope.stop()
  retirePersonalScope()
  configureSite({})
  vi.unstubAllGlobals()
})

function start(initial: string) {
  const url = ref(initial)
  const page = scope.run(() => useAlbum(() => url.value))!
  return { ...page, url }
}

describe('album and scene links', () => {
  it('opens App bookmarks as selections, Web reader paths as scenes, and drops invitation hints', () => {
    expect(albumLocation('https://go.otakuroom.net' + base + '?scene=ice&_invitation=test')).toEqual({
      cid, reading: false, scene: 'ice', source: undefined,
    })
    expect(albumLocation('https://app.otakuroom.net' + base + '/scene/snow?source=/ipns/' + source)).toEqual({
      cid, reading: true, source, scene: 'snow',
    })
  })

  it.each(['?source=', '?source=unknown', '?source=' + source + '&source=' + source,
    '?scene=', '?scene=ice&scene=snow', '/scene/ice?scene=ice', '/scene/%2F'])(
    'rejects an ambiguous or malformed location before a catalog read (%s)', suffix => {
      expect(start(base + suffix).phase.value).toBe('blocked')
      expect(read).not.toHaveBeenCalled()
    })

  it('rejects an external source until approval and excludes it in dedicated mode even if previously saved', () => {
    expect(start(albumPath(cid, other)).phase.value).toBe('blocked')
    names.mockReturnValue([source, other])
    configureSite({ sources: [source] })
    expect(start(albumPath(cid, other, 'snow')).phase.value).toBe('blocked')
    expect(read).not.toHaveBeenCalled()
  })

  it('preserves the exact verified directory when entering the reader and moving between scenes', async () => {
    const page = start('/album/view/' + root.toV0() + '?scene=ice')
    await vi.waitFor(() => expect(page.phase.value).toBe('ready'))
    const directory = page.current.value!
    expect(directory.view).toBe(view)
    expect(directory.index.get('ice')).toBe(1)
    for (const id of ['ice', 'snow']) {
      page.url.value = albumPath(cid, source, id)
      await nextTick()
      expect(page.location.value?.reading).toBe(true)
      expect(page.current.value).toBe(directory)
      expect(page.current.value?.view.scenes[0]).toBe(view.scenes[0])
    }
    expect(read).toHaveBeenCalledTimes(1)
  })

  it('requests ratings only on the album page and discards late scores after entering the reader', async () => {
    // This runtime-only fixture has no account startup; establish its anonymous scope.
    setPersonalScope('anonymous')
    let finish!: (score: { rating: number; ratingNum: number }) => void
    const loadRating = vi.fn(async (_signal: AbortSignal) => ({ rating: 4, ratingNum: 2 }))
      .mockImplementationOnce(() => new Promise(resolve => { finish = resolve }))
    read.mockResolvedValue({ ...view, loadRating })
    const page = start(albumPath(cid, source, 'ice'))
    await vi.waitFor(() => expect(page.phase.value).toBe('ready'))
    expect(loadRating).not.toHaveBeenCalled()
    const directory = page.current.value
    page.url.value = path
    await nextTick()
    expect(loadRating).toHaveBeenCalledTimes(1)
    page.url.value = albumPath(cid, source, 'snow')
    await nextTick()
    expect(loadRating.mock.calls[0][0].aborted).toBe(true)
    finish({ rating: 1, ratingNum: 1 })
    page.url.value = path
    await vi.waitFor(() => expect(page.score.value).toMatchObject({ rating: 4, ratingNum: 2 }))
    expect(page.current.value).toBe(directory)
    expect(read).toHaveBeenCalledTimes(1)
  })

  it('drops the old directory immediately and ignores a late read from the previous source', async () => {
    let finish!: (value: AlbumView) => void
    read.mockImplementationOnce(() => new Promise(resolve => { finish = resolve }))
    const page = start(path)
    page.url.value = albumPath(cid, other)
    await nextTick()
    expect(read.mock.calls[0][2].aborted).toBe(true)
    finish(view)
    await nextTick()
    expect(page.current.value).toBeUndefined()
    expect(page.phase.value).toBe('blocked')
    expect(read).toHaveBeenCalledTimes(1)
  })

  it.each([
    { ...view, album: { ...view.album, sourceName: other } },
    { ...view, album: { ...view.album, ipfsHash: CID.createV1(0x70, digest(8)).toString() } },
    { ...view, scenes: [view.scenes[0], view.scenes[0]] },
    { ...view, scenes: [{ ...view.scenes[0], identity: 'ice/snow' }] },
  ])('never exposes a mismatched publication or ambiguous scene list %#', async result => {
    read.mockResolvedValue(result)
    const page = start(path)
    await vi.waitFor(() => expect(page.phase.value).toBe('blocked'))
    expect(page.current.value).toBeUndefined()
  })

  it('suspends visibility on revocation and rechecks membership before another read', async () => {
    const page = start(path)
    await vi.waitFor(() => expect(page.current.value?.view).toBe(view))
    names.mockReturnValue([])
    sourceCatalogRevision.value++
    expect(page.current.value).toBeUndefined()
    await nextTick()
    expect(page.phase.value).toBe('blocked')
    expect(read).toHaveBeenCalledTimes(1)
    names.mockReturnValue([source])
    sourceCatalogRevision.value++
    await vi.waitFor(() => expect(page.current.value?.view).toBe(view))
    expect(read).toHaveBeenCalledTimes(2)
  })

  it('cancels an interrupted public read and reconnects once, keeping a loaded directory offline', async () => {
    read.mockImplementationOnce(() => new Promise(() => {}))
    const page = start(path)
    window.dispatchEvent(new Event('offline'))
    expect(page.phase.value).toBe('failed')
    expect(read.mock.calls[0][2].aborted).toBe(true)
    window.dispatchEvent(new Event('online'))
    await vi.waitFor(() => expect(page.current.value?.view).toBe(view))
    window.dispatchEvent(new Event('offline'))
    expect(page.current.value?.view).toBe(view)
    window.dispatchEvent(new Event('online'))
    expect(read).toHaveBeenCalledTimes(2)
  })
})
