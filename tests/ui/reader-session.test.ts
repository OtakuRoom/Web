import { effectScope, nextTick, type EffectScope } from 'vue'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { accountRevision, accountSession, accountState } from '../../src/account/browser'
import { retirePersonalScope, setPersonalScope } from '../../src/account/personalScope'
import { MissingAuthorization } from '../../src/account/session'
import { loadSceneContent, pendingPolicy, type AlbumView, type SceneContent } from '../../src/app/runtime'
import { forgetPublication, readPublication, resetPublications } from '../../src/catalog/snapshots'
import { viewportBinding } from '../../src/reader/position'
import { useReaderSession } from '../../src/reader/session'
import { albumEntry } from '../../src/records/edition'
import { rememberLastRead, type ViewportHint } from '../../src/records/storage'

vi.mock('../../src/account/browser', async () => {
  const { shallowRef } = await import('vue')
  return {
    accountRevision: shallowRef(1),
    accountState: shallowRef({ status: 'signed-in', userId: 'reader', coin: 90 }),
    accountSession: { readingAccess: vi.fn(), displayConfirmation: vi.fn() },
  }
})
vi.mock('../../src/app/runtime', async () => {
  const { shallowRef } = await import('vue')
  return {
    canReadScenes: () => true, previewSourceNames: () => [source],
    sourceCatalogRevision: shallowRef(1), pendingPolicy: shallowRef(false), loadSceneContent: vi.fn(),
  }
})
vi.mock('../../src/records/storage', async original => {
  const records = await original<typeof import('../../src/records/storage')>()
  return { ...records, rememberLastRead: vi.fn(records.rememberLastRead) }
})
vi.mock('../../src/reader/visibility', () => ({ frameInView: () => true, readingPaused: () => false }))

const source = 'k51qzi5uqu5diwt9jtoj58nc0scd99g9jo8qruewwx8xyiybpqmdgv4horfgm6'
const key = 'otakuroom-last-read-v1:"reader"'
const view: AlbumView = {
  album: {
    sourceName: source, signer: source, name: 'Day', identity: 'day', ipfsHash: 'bafybeidb5ab6uyemabuut4zlmmzpbbmdd5vnbopnp6wriwrlqmavplglky', version: 2, sceneNum: 1,
    thumbnailPath: '', customTagKeys: [], systemTagIds: [],
  },
  source: {
    sourceName: source, signedPath: '/ipfs/published', name: 'Series', description: '', publisherName: 'Author',
    manifests: [], tagIds: [], tags: {}, filters: [],
  },
  scenes: [{ identity: 'clip', ipfsHash: 'content', version: 1, kind: 2, bookmark: 'Show', actionNum: 1 }],
}
const [scene] = view.scenes
const point: ViewportHint = { action: 'clip', direction: 'auto', zoom: 1, x: .5, y: .5, video: { time: 17, rate: 1 } }
const content: SceneContent = { layout: 'video', actions: [
  { id: 'still', media: new Blob([], { type: 'image/jpeg' }) }, { id: 'clip', media: new Blob([], { type: 'video/mp4' }) },
] }
const access = vi.mocked(accountSession.readingAccess)
const displayed = vi.mocked(accountSession.displayConfirmation)
const read = vi.mocked(loadSceneContent)
let active: EffectScope
let available = true

beforeEach(async () => {
  vi.resetAllMocks()
  setPersonalScope('account', 'reader')
  const disk = new Map<string, string>()
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => disk.get(key) ?? null,
    setItem: (key: string, value: string) => disk.set(key, value),
    removeItem: (key: string) => disk.delete(key),
  })
  resetPublications()
  await readPublication(source, async () => view.source, new AbortController().signal)
  access.mockResolvedValue('new')
  displayed.mockReturnValue(async () => {})
  available = true
  pendingPolicy.value = false
  active = effectScope()
  vi.stubGlobal('window', new EventTarget())
  vi.stubGlobal('navigator', { locks: {
    request: async (_: string, options: LockOptions, use: (lock: object | null) => Promise<void>) => {
      expect(options.ifAvailable).toBe(true)
      await use(available ? {} : null)
    },
  } })
})
afterEach(() => { active.stop(); retirePersonalScope(); vi.unstubAllGlobals() })

async function mount(publication = view) {
  const session = active.run(() => useReaderSession({ view: publication, scene }, () => false))!
  await vi.waitFor(() => expect(session.phase.value).not.toBe('loading'))
  return session
}

it('requires separate consent, ignores repeated taps and does not re-enter on a wallet update', async () => {
  read.mockImplementationOnce(async () => {
    access.mockResolvedValue('authorized')
    accountState.value = { status: 'signed-in', userId: 'reader', coin: 85 }
    throw new MissingAuthorization('attachment')
  }).mockResolvedValueOnce(content)
  const reader = await mount()
  expect(read).not.toHaveBeenCalled()
  reader.confirm('scene')
  reader.confirm('scene')
  await vi.waitFor(() => expect(reader.phase.value).toBe('attachment'))
  expect(read).toHaveBeenCalledTimes(1)
  expect(rememberLastRead).not.toHaveBeenCalled()
  reader.confirm('attachment')
  reader.confirm('attachment')
  await vi.waitFor(() => expect(reader.phase.value).toBe('ready'))
  expect(read.mock.calls.map(call => call[2])).toEqual(['scene', 'attachment'])
  const [still, clip] = content.actions
  reader.visible(still, {} as Element)
  expect(displayed).not.toHaveBeenCalled()
  reader.visible(clip, {} as Element)
  reader.visible(clip, {} as Element)
  expect(displayed).toHaveBeenCalledTimes(1)
  expect(displayed).toHaveBeenCalledWith({
    sourceAddress: source, sceneIdentity: 'clip', sceneIpfsHash: 'content',
    edition: JSON.stringify(['day', source, view.album.ipfsHash, 2, 1, 2]),
  }, undefined)
  expect(rememberLastRead).toHaveBeenCalledTimes(1)
})

it.each([false, true])('records the still-visible viewport after its pending owner is confirmed, with movement: %s', async moved => {
  retirePersonalScope()
  access.mockResolvedValue('authorized')
  read.mockResolvedValue(content)
  const reader = await mount()
  await vi.waitFor(() => expect(reader.phase.value).toBe('ready'))
  const clip = content.actions[1]
  const frame = {} as Element
  reader.visible(clip, frame, point)
  const expected = moved ? { ...point, video: { time: 21, rate: 1.25 } } : point
  if (moved) reader.progress(clip, frame, expected)
  expect(displayed).toHaveBeenCalledOnce()
  expect(rememberLastRead).not.toHaveBeenCalled()
  expect(localStorage.getItem(key)).toBeNull()

  setPersonalScope('account', 'reader')
  await vi.waitFor(() => expect(localStorage.getItem(key)).not.toBeNull())
  const saved = JSON.parse(localStorage.getItem(key)!)
  expect(saved.path).toBe(albumEntry(view.album, scene).path)
  expect(saved.viewport.hint).toEqual(expected)
  expect(rememberLastRead).toHaveBeenCalledOnce()
  expect(displayed).toHaveBeenCalledOnce()
  expect(read.mock.calls.map(call => call[2])).toEqual(['reload'])
})

it('discards a pending visible sample for a different personal owner, even if the old owner returns', async () => {
  retirePersonalScope()
  access.mockResolvedValue('authorized')
  read.mockResolvedValue(content)
  const reader = await mount()
  await vi.waitFor(() => expect(reader.phase.value).toBe('ready'))
  reader.visible(content.actions[1], {} as Element, point)
  expect(displayed).toHaveBeenCalledOnce()
  expect(rememberLastRead).not.toHaveBeenCalled()

  setPersonalScope('account', 'other-reader')
  await nextTick()
  retirePersonalScope()
  setPersonalScope('account', 'reader')
  await nextTick()
  expect(localStorage.getItem(key)).toBeNull()
  expect(localStorage.getItem('otakuroom-last-read-v1:"other-reader"')).toBeNull()
  expect(rememberLastRead).not.toHaveBeenCalled()
  expect(displayed).toHaveBeenCalledOnce()
  expect(read.mock.calls.map(call => call[2])).toEqual(['reload'])
})

it.each(['video', 'attachment'] as const)('keeps only eligible frames after a clip in a %s scene', async layout => {
  const patch = vi.fn()
  vi.mocked(rememberLastRead).mockReturnValue({ token: 'test-visit', update: patch })
  access.mockResolvedValue('authorized')
  read.mockResolvedValue({ ...content, layout })
  const current = { ...scene, kind: layout === 'video' ? 2 : 1 }
  const reader = active.run(() => useReaderSession({ view, scene: current }, () => false))!
  await vi.waitFor(() => expect(reader.phase.value).toBe('ready'))
  const [still, clip] = content.actions
  const frame = {} as Element
  const point = { action: still.id, direction: 'auto' as const, zoom: 1, x: .5, y: .5 }
  const playback = { ...point, action: clip.id, video: { time: 21, rate: 1.25 } }
  reader.visible(clip, frame, playback)
  reader.visible(still, frame, point)
  reader.progress(still, frame, { ...point, zoom: 2 })
  if (layout === 'video') expect(patch).not.toHaveBeenCalled()
  else expect(patch).toHaveBeenLastCalledWith({ ...point, zoom: 2 })
  reader.progress(clip, frame, playback)
  expect(patch).toHaveBeenLastCalledWith(playback)
  expect(displayed).toHaveBeenCalledTimes(1)
  expect(read).toHaveBeenCalledTimes(1)
})

it('retries the original local display confirmation without opening another authorization', async () => {
  const confirm = vi.fn().mockRejectedValueOnce(Error('Storage unavailable')).mockResolvedValue(undefined)
  displayed.mockReturnValue(confirm)
  access.mockResolvedValue('authorized')
  read.mockResolvedValue(content)
  const reader = await mount()
  reader.visible(content.actions[1], {} as Element)
  await vi.waitFor(() => expect(reader.receiptFailed.value).toBe(true))
  reader.retryReceipt()
  reader.retryReceipt()
  await vi.waitFor(() => expect(reader.receiptFailed.value).toBe(false))
  expect(confirm).toHaveBeenCalledTimes(2)
  expect(displayed).toHaveBeenCalledTimes(1)
  expect(read).toHaveBeenCalledTimes(1)
  expect(rememberLastRead).toHaveBeenCalledTimes(1)
})

it('does not offer or auto-confirm a scene with no usable packet', async () => {
  const advance = vi.fn(() => true)
  const reader = active.run(() => useReaderSession({ view, scene: { ...scene, missingPacket: true } }, advance))!
  await nextTick()
  expect(reader.phase.value).toBe('readerMissing')
  reader.confirm('scene')
  expect(advance).not.toHaveBeenCalled()
  expect(access).not.toHaveBeenCalled()
  expect(read).not.toHaveBeenCalled()
})

it('only recovers an existing grant, including an isolated failed file', async () => {
  access.mockResolvedValue('authorized')
  read.mockRejectedValueOnce(Error('lost network')).mockResolvedValue(content)
  const reader = await mount()
  expect(reader.phase.value).toBe('reload')
  reader.retry()
  await vi.waitFor(() => expect(reader.phase.value).toBe('ready'))
  const [still, clip] = content.actions
  await reader.repair(clip)
  expect(read.mock.calls.map(call => [call[2], call[4]])).toEqual([
    ['reload', undefined], ['reload', undefined], ['reload', 'clip'],
  ])
  expect(reader.content.value?.actions[0]).toBe(still)
})

it.each(['pending', 'interrupted'] as const)('cannot turn a %s receipt into a new purchase', async result => {
  access.mockResolvedValue(result)
  const reader = await mount()
  reader.confirm('scene')
  reader.confirm('attachment')
  reader.retry()
  expect(reader.phase.value).toBe(result)
  expect(read).not.toHaveBeenCalled()
})

it('does not queue a purchase behind another tab holding this publication', async () => {
  available = false
  const reader = await mount()
  reader.confirm('scene')
  await vi.waitFor(() => expect(reader.phase.value).toBe('busy'))
  available = true
  reader.retry()
  await vi.waitFor(() => expect(reader.phase.value).toBe('scene'))
  expect(read).not.toHaveBeenCalled()
})

it('invalidates consent at policy suspension and aborts the old account before a late result', async () => {
  let release!: (value: SceneContent) => void
  read.mockImplementationOnce(() => new Promise(resolve => { release = resolve }))
  const reader = await mount()
  reader.confirm('scene')
  await vi.waitFor(() => expect(read).toHaveBeenCalledTimes(1))
  const [, signal, , beforeSend] = read.mock.calls[0]
  pendingPolicy.value = true
  await nextTick()
  expect(beforeSend).toThrow()
  pendingPolicy.value = false
  expect(beforeSend).toThrow()
  retirePersonalScope()
  accountRevision.value++
  expect(signal.aborted).toBe(true)
  release(content)
  await vi.waitFor(() => expect(reader.phase.value).toBe('scene'))
  expect(reader.content.value).toBeUndefined()
  expect(displayed).not.toHaveBeenCalled()
})

it.each(['access', 'content', 'frame'] as const)('does not overwrite a peer while waiting for %s, but still confirms delivery', async stage => {
  const entry = albumEntry(view.album, scene, view.source.signedPath)
  rememberLastRead('reader', entry, view.album, { binding: viewportBinding(view, scene), hint: point, current: () => true })
  const initial = JSON.parse(localStorage.getItem(key)!)
  let release!: () => void
  const blocked = new Promise<void>(resolve => { release = resolve })
  access.mockImplementation(async () => {
    if (stage === 'access') await blocked
    return 'authorized'
  })
  read.mockImplementation(async () => {
    if (stage === 'content') await blocked
    return content
  })
  const reader = active.run(() => useReaderSession({ view, scene }, () => false))!
  if (stage === 'access') expect(access).toHaveBeenCalledOnce()
  if (stage === 'content') await vi.waitFor(() => expect(read).toHaveBeenCalledOnce())
  if (stage === 'frame') {
    await vi.waitFor(() => expect(reader.phase.value).toBe('ready'))
    expect(reader.savedViewport()?.hint).toEqual(point)
    localStorage.removeItem(key)
  } else {
    expect(reader.savedViewport()).toBeUndefined()
    initial.viewport.token = crypto.randomUUID()
    initial.viewport.hint.zoom = 2
    localStorage.setItem(key, JSON.stringify(initial))
  }
  const expected = localStorage.getItem(key)
  release()
  await vi.waitFor(() => expect(reader.phase.value).toBe('ready'))
  expect(reader.savedViewport()).toBeUndefined()
  const frame = {} as Element
  reader.visible(content.actions[1], frame, point)
  reader.progress(content.actions[1], frame, { ...point, zoom: 3 })
  expect(reader.visitToken.value).toBeUndefined()
  expect(localStorage.getItem(key)).toBe(expected)
  expect(displayed).toHaveBeenCalledOnce()
  expect(read).toHaveBeenCalledOnce()
})

function holdHistoryLock() {
  let release!: () => void
  const blocked = new Promise<void>(resolve => { release = resolve })
  const request = vi.fn(async (_key: string, _options: LockOptions, edit: () => Promise<void>) => {
    await blocked
    return edit()
  })
  Object.assign(window, { navigator: { locks: { request } } })
  return async () => {
    release()
    expect(request).toHaveBeenCalledOnce()
    await request.mock.results[0].value
  }
}

for (const write of ['admission', 'patch', 'without a viewport'] as const) {
  it.each(['unchanged', 'withdrawn', 'replaced'] as const)('rechecks a queued ' + write + ' after leaving with a %s publication', async change => {
    access.mockResolvedValue('authorized')
    read.mockResolvedValue(content)
    const reader = await mount()
    const clip = content.actions[1]
    const frame = {} as Element
    if (write === 'patch') reader.visible(clip, frame, point)
    const before = localStorage.getItem(key)
    const unlock = holdHistoryLock()
    if (write === 'patch') reader.progress(clip, frame, { ...point, zoom: 2 })
    else reader.visible(clip, frame, write === 'without a viewport' ? undefined : point)
    active.stop()
    if (change === 'withdrawn') forgetPublication(source, view.source.signedPath)
    if (change === 'replaced') {
      await readPublication(source, async () => ({ ...view.source, signedPath: '/ipfs/next' }), new AbortController().signal)
    }
    await unlock()
    const saved = localStorage.getItem(key)
    if (change !== 'unchanged') expect(saved).toBe(before)
    else if (write === 'without a viewport') expect(JSON.parse(saved!)).toEqual({
      ...albumEntry(view.album, scene),
      edition: { signer: view.album.signer, identity: view.album.identity, version: view.album.version },
    })
    else expect(JSON.parse(saved!).viewport.hint.zoom).toBe(write === 'patch' ? 2 : 1)
    expect(displayed).toHaveBeenCalledOnce()
    expect(read).toHaveBeenCalledOnce()
  })
}
