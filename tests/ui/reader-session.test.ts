import { effectScope, nextTick, type EffectScope } from 'vue'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { accountRevision, accountSession, accountState } from '../../src/account/browser'
import { MissingAuthorization } from '../../src/account/session'
import { loadSceneContent, pendingPolicy, type AlbumView, type SceneContent } from '../../src/app/runtime'
import { useReaderSession } from '../../src/reader/session'
import { rememberLastRead } from '../../src/records/storage'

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
    canReadScenes: () => true, previewSourceNames: () => ['series'],
    sourceCatalogRevision: shallowRef(1), pendingPolicy: shallowRef(false), loadSceneContent: vi.fn(),
  }
})
vi.mock('../../src/records/storage', () => ({ rememberLastRead: vi.fn() }))
vi.mock('../../src/records/edition', () => ({ albumEntry: () => ({ path: '/scene', title: 'Show' }) }))
vi.mock('../../src/reader/visibility', () => ({ frameInView: () => true, readingPaused: () => false }))

const view: AlbumView = {
  album: {
    sourceName: 'series', name: 'Day', identity: 'day', ipfsHash: 'edition', version: 2, sceneNum: 1,
    thumbnailPath: '', customTagKeys: [], systemTagIds: [],
  },
  source: {
    sourceName: 'series', signedPath: '/ipfs/published', name: 'Series', description: '', publisherName: 'Author',
    manifests: [], tagIds: [], tags: {}, filters: [],
  },
  scenes: [{ identity: 'clip', ipfsHash: 'content', version: 1, kind: 2, bookmark: 'Show', actionNum: 1 }],
}
const [scene] = view.scenes
const content: SceneContent = { layout: 'video', actions: [
  { id: 'still', media: new Blob([], { type: 'image/jpeg' }) }, { id: 'clip', media: new Blob([], { type: 'video/mp4' }) },
] }
const access = vi.mocked(accountSession.readingAccess)
const displayed = vi.mocked(accountSession.displayConfirmation)
const read = vi.mocked(loadSceneContent)
let active: EffectScope
let available = true

beforeEach(() => {
  vi.resetAllMocks()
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
afterEach(() => { active.stop(); vi.unstubAllGlobals() })

async function mount() {
  const session = active.run(() => useReaderSession({ view, scene }, () => false))!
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
    sourceAddress: 'series', sceneIdentity: 'clip', sceneIpfsHash: 'content',
    edition: JSON.stringify(['day', '', 'edition', 2, 1, 2]),
  }, undefined)
  expect(rememberLastRead).toHaveBeenCalledTimes(1)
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
  accountRevision.value++
  expect(signal.aborted).toBe(true)
  release(content)
  await vi.waitFor(() => expect(reader.phase.value).toBe('scene'))
  expect(reader.content.value).toBeUndefined()
  expect(displayed).not.toHaveBeenCalled()
})
