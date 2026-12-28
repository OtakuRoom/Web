import { effectScope, shallowRef, type EffectScope } from 'vue'
import { afterEach, expect, it, vi } from 'vitest'
import type { AccountAdapter, AccountState } from '../../src/account/session'
import type { AlbumView } from '../../src/app/runtime'
import { readingEdition } from '../../src/catalog/identity'
import { album } from '../../src/content/schema/scene-access.static.js'
import type { ReaderPhase } from '../../src/reader/session'

const source = 'k51qzi5uqu5diwt9jtoj58nc0scd99g9jo8qruewwx8xyiybpqmdgv4horfgm6'
const root = 'bafybeidb5ab6uyemabuut4zlmmzpbbmdd5vnbopnp6wriwrlqmavplglky'
const origin = 'https://reader.invalid'
const view: AlbumView = {
  source: { sourceName: source, signedPath: '/ipfs/catalog', name: 'Series', description: '', publisherName: 'Publisher',
    manifests: [], tagIds: [], tags: {}, filters: [] },
  album: { sourceName: source, signer: source, identity: 'album', version: 1, ipfsHash: root, name: 'Album',
    thumbnailPath: '', customTagKeys: [], systemTagIds: [], sceneNum: 1 },
  scenes: [{ identity: 'page', kind: 1, ipfsHash: 'scene', version: 1, bookmark: 'Page', actionNum: 1 }],
}
const [scene] = view.scenes
const access = { sourceAddress: source, sceneIdentity: scene.identity, sceneIpfsHash: scene.ipfsHash,
  edition: readingEdition(view.album, scene), sceneKind: 1, sceneEncryptionData: 'AQID' }
let scope: EffectScope

afterEach(() => {
  scope?.stop()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  vi.doUnmock('../../src/account/browser')
  vi.doUnmock('../../src/catalog/publications')
  vi.doUnmock('../../src/app/connection')
  vi.resetModules()
})

// Run the real directory decoder, controller probe, session and ledger. Only
// the signed metadata boundary, browser APIs and transport are synthetic.
async function fixture(names = ['note.txt', 'movie.mp4']) {
  const { AccountSession } = await import('../../src/account/session')
  const state = shallowRef<AccountState>({ status: 'idle' })
  const revision = shallowRef(0)
  const disk = new Map<string, string>()
  const login = { userId: 'reader', signInId: 'x'.repeat(32), coin: 10 }
  const sent: string[] = []
  const hooks = {
    probe: () => {},
    wallet: async () => {},
    sending: async () => {},
    reply: async () => {},
  }
  const adapter: AccountAdapter = {
    peerIdentity: async () => 'fixture', disconnect: async () => {},
    createTemporary: async () => login, signIn: async () => login, reauthenticate: async () => login,
    async userDetail() { await hooks.wallet(); return { coin: 10 - sent.length } },
    async purchase(item, _, guard) {
      await hooks.sending()
      guard!()
      sent.push(item.kind)
      await hooks.reply()
      return { coin: 10 - sent.length, costCoin: 1, key: '0123456789abcdef' }
    },
  }
  const account = new AccountSession({
    adapter: () => adapter, newInstallationId: () => 'fixture', exclusive: run => run(),
    onState: value => { state.value = value },
    storage: { getItem: async key => disk.get(key) ?? null, setItem: async (key, value) => { disk.set(key, value) } },
  })
  await account.start()
  const reads = vi.fn(async () => new TextEncoder().encode('plain text bytes'))
  const client = {
    listDirectory: async () => [{ name: 'sharing_box.hive' }],
    readFile: async (path: string) => path === '/ipfs/scene/sharing_box.hive' ? Uint8Array.of(1) : reads(),
  }
  vi.doMock('../../src/account/browser', () => ({
    accountSession: account, accountState: state, accountRevision: revision, receiptRevision: shallowRef(0),
  }))
  vi.doMock('../../src/catalog/publications', () => ({
    maxAttachmentBytes: 32 * 1024 ** 2, isNativeSceneAccess: (value: unknown) => value === access,
  }))
  vi.doMock('../../src/app/connection', () => ({
    canReadScenes: () => true, isProductionReading: () => false, previewSourceNames: () => [source],
    sourceCatalogRevision: shallowRef(0), pendingPolicy: shallowRef(false), requireSource: vi.fn(),
    publicationReader: () => ({ createNativeSceneAccess: () => access }), network: () => client,
  }))
  const resolve = vi.fn(() => root)
  const decode = vi.fn(() => {
    const children = names.map(name => ({ name, size: name.endsWith('.txt') ? 16 : 1024, type: 2 }))
    const tree = album.FileTree.encode({ root: { name: 'directory', type: 0, children } }).finish()
    return JSON.stringify({ layout: 'attachment', actions: [], attachmentPacket: 'BAUG',
      attachmentTree: btoa(String.fromCharCode(...tree)) })
  })
  vi.stubEnv('VITE_NATIVE_CODEC_TEST', 'true')
  vi.stubGlobal('window', Object.assign(new EventTarget(), {
    decodeNativeTestScene: decode, resolveNativeTestAttachment: resolve,
  }))
  const controller = () => ({ scriptURL: origin + '/media-worker.js' })
  const sw = Object.assign(new EventTarget(), { controller: controller(), getRegistration: async () => ({}) })
  vi.stubGlobal('navigator', { serviceWorker: sw, onLine: true, locks: {
    request: async (_: string, _options: LockOptions, run: (lock: object) => Promise<void>) => run({}),
  } })
  vi.stubGlobal('location', { origin })
  const supported = new Set(['video/mp4'])
  const unknown = new Set<string>()
  vi.stubGlobal('document', {
    querySelector: () => null, head: { append: (script: {onload(): void}) => script.onload() },
    createElement: () => ({
      src: '',
      canPlayType(type: string) {
        if (unknown.has(type)) throw Error('Private browser diagnostics')
        return supported.has(type) ? 'maybe' : ''
      },
      removeAttribute() { this.src = '' },
      load() {
        if (!this.src) return
        sw.dispatchEvent(Object.assign(new Event('message'), {
          source: sw.controller, origin, ports: [{ postMessage() {}, close() {} }],
          data: { type: 'media:1', token: this.src.split('/').at(-1), range: null },
        }))
        hooks.probe()
      },
    }),
  })
  const { useReaderSession } = await import('../../src/reader/session')
  scope = effectScope()
  const reader = scope.run(() => useReaderSession({ view, scene }, () => false))!
  const wait = (phase: ReaderPhase) => vi.waitFor(() => expect(reader.phase.value).toBe(phase), { interval: 5 })
  await wait('scene')
  expect(sent).toEqual([])
  expect(decode).not.toHaveBeenCalled()
  reader.confirm('scene')
  return { reader, wait, sent, reads, resolve, hooks, sw, controller, account, revision, supported, unknown, disk }
}

it('exposes ordered format hints without file metadata, then rechecks without buying or reading any file', async () => {
  const f = await fixture(['secret.txt', 'private.webm', 'one.mp4', 'two.mp4', 'secret.bin'])
  f.unknown.add('video/webm')
  f.supported.clear()
  await f.wait('attachment')
  expect(f.reader.attachmentCheck.value).toEqual([
    { format: 'text/plain', status: 'candidate' }, { format: 'video/webm', status: 'unknown' },
    { format: 'video/mp4', status: 'unavailable' }, { format: 'video/mp4', status: 'unavailable' },
    { format: 'unsupported', status: 'unavailable' },
  ])
  f.unknown.clear()
  f.reader.retry()
  f.reader.retry()
  await f.wait('attachment')
  expect(f.reader.attachmentCheck.value?.[1].status).toBe('unavailable')
  expect(f.sent).toEqual(['scene'])
  expect(f.resolve).not.toHaveBeenCalled()
  expect(f.reads).not.toHaveBeenCalled()
  expect([...f.disk.values()].join()).not.toMatch(/secret|private|candidate|video\//)
})

it.each(['reorder', 'support', 'controller'])('requires fresh consent after a %s change even with the same file count', async change => {
  const names = ['a.txt', 'b.mp4', 'c.webm']
  const f = await fixture(names)
  await f.wait('attachment')
  if (change === 'reorder') names.reverse()
  if (change === 'support') { f.supported.clear(); f.supported.add('video/webm') }
  if (change === 'controller') f.sw.controller = f.controller()
  f.reader.confirm('attachment')
  f.reader.confirm('attachment')
  await f.wait('attachment')
  expect(f.reader.notice.value).toBe('availabilityChanged')
  expect(f.sent).toEqual(['scene'])
  expect(f.resolve).not.toHaveBeenCalled()
  expect(f.reads).not.toHaveBeenCalled()
  f.reader.confirm('attachment')
  f.reader.confirm('attachment')
  await f.wait('ready')
  expect(f.sent).toEqual(['scene', 'attachment'])
  expect(f.reader.attachmentCheck.value).toBeUndefined()
  expect(f.account.readingGrants(access)?.attachment).toBe('unseen')
})

it.each(['wallet', 'sending'] as const)('blocks a lost capability during %s and clears only an unsent reservation', async when => {
  const f = await fixture()
  await f.wait('attachment')
  f.hooks[when] = async () => {
    if (when === 'wallet') f.supported.clear()
    else {
      f.sw.controller = f.controller()
      const { prepareVideo } = await import('../../src/media/video-bridge')
      await prepareVideo(new AbortController().signal, 'video/mp4')
    }
  }
  f.reader.confirm('attachment')
  await f.wait('reload')
  expect(f.reader.notice.value).toBe('availabilityChanged')
  expect(f.reader.attachmentCheck.value).toBeUndefined()
  expect(f.sent).toEqual(['scene'])
  expect(f.resolve).not.toHaveBeenCalled()
  expect(await f.account.readingAccess(access)).toBe('authorized')
  f.hooks[when] = async () => {}
  f.reader.retry()
  await f.wait('attachment')
  expect(f.sent).toEqual(['scene'])
  f.reader.confirm('attachment')
  await f.wait('ready')
  expect(f.sent).toEqual(['scene', 'attachment'])
})

it.each(['received', 'unknown'])('retains a late %s outcome instead of reopening consent', async outcome => {
  const f = await fixture()
  await f.wait('attachment')
  f.hooks.reply = async () => {
    f.sw.controller = f.controller()
    if (outcome === 'unknown') throw Error('Lost reply')
  }
  f.reader.confirm('attachment')
  await f.wait(outcome === 'received' ? 'reload' : 'pending')
  expect(f.reader.notice.value).not.toBe('availabilityChanged')
  expect(f.reader.attachmentCheck.value).toBeUndefined()
  expect(f.resolve).not.toHaveBeenCalled()
  expect(f.account.readingGrants(access)?.attachment).toBe(outcome === 'received' ? 'unseen' : undefined)
  f.reader.confirm('attachment')
  f.reader.retry()
  await f.wait(outcome === 'received' ? 'ready' : 'pending')
  expect(f.sent).toEqual(['scene', 'attachment'])
})

it('blocks an entirely unavailable directory and only offers a free retry on inconclusive probes', async () => {
  const f = await fixture(['bad.webm', 'retry.mp4'])
  await f.wait('attachment')
  f.unknown.add('video/mp4')
  f.reader.confirm('attachment')
  await f.wait('reload')
  f.unknown.clear()
  f.supported.clear()
  f.reader.retry()
  await f.wait('unsupported')
  f.reader.confirm('attachment')
  expect(f.reader.attachmentCheck.value).toBeUndefined()
  expect(f.sent).toEqual(['scene'])
  expect(f.resolve).not.toHaveBeenCalled()
})

it('drops a cancelled review and ignores stale approval after account invalidation', async () => {
  const f = await fixture()
  await f.wait('attachment')
  f.reader.cancelConsent()
  expect(f.reader.attachmentCheck.value).toBeUndefined()
  f.reader.confirm('attachment')
  expect(f.reader.phase.value).toBe('reload')
  f.reader.retry()
  await f.wait('attachment')
  f.hooks.wallet = async () => { f.revision.value++; scope.stop() }
  f.reader.confirm('attachment')
  await vi.waitFor(() => expect(f.revision.value).toBe(1))
  expect(f.reader.attachmentCheck.value).toBeUndefined()
  expect(f.sent).toEqual(['scene'])
  expect(f.resolve).not.toHaveBeenCalled()
})

it('allows a grant-only recheck after the controller changed during a probe', async () => {
  const f = await fixture(['only.mp4'])
  f.hooks.probe = () => { f.sw.controller = f.controller() }
  await f.wait('reload')
  expect(f.reader.attachmentCheck.value).toBeUndefined()
  f.hooks.probe = () => {}
  f.reader.retry()
  await f.wait('attachment')
  expect(f.reader.attachmentCheck.value).toEqual([{ format: 'video/mp4', status: 'candidate' }])
  expect(f.sent).toEqual(['scene'])
  expect(f.resolve).not.toHaveBeenCalled()
})

it('honors a concurrent attachment reservation before offering updated consent', async () => {
  const f = await fixture()
  await f.wait('attachment')
  const marker = JSON.stringify(['reader', source, scene.identity, scene.ipfsHash, 'attachment'])
  f.disk.set('otakuroom-pending-purchases-v1', JSON.stringify([marker]))
  f.supported.clear()
  f.reader.confirm('attachment')
  await f.wait('pending')
  expect(f.reader.notice.value).toBeUndefined()
  expect(f.reader.attachmentCheck.value).toBeUndefined()
  expect(f.sent).toEqual(['scene'])
  expect(f.resolve).not.toHaveBeenCalled()
})
