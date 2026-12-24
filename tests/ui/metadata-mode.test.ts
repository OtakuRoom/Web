import { afterEach, describe, expect, it, vi } from 'vitest'
import { peerIdFromString } from '@libp2p/peer-id'
import { spawnSync } from 'node:child_process'

const first = 'k51qzi5uqu5diwt9jtoj58nc0scd99g9jo8qruewwx8xyiybpqmdgv4horfgm6'
const second = 'k51qzi5uqu5diawzktwy3wpi6urg11uya4ykceva88yde9j44fzcalo4nspjga'
const unknown = 'k51qzi5uqu5dm1u7hn1h4n1d9zwc1yhr6wsajagmwssaz7elv3tkeh9gif1q3l'
const album = 'bafybeidb5ab6uyemabuut4zlmmzpbbmdd5vnbopnp6wriwrlqmavplglky'
const asBase58 = (name: string) => peerIdFromString(name).toString()
const signal = () => new AbortController().signal

afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); vi.doUnmock('../../src/network/client'); vi.doUnmock('../../src/content/publications'); vi.resetModules() })

describe('public metadata configuration', () => {
  it('does not start without an explicit source allowlist', async () => {
    vi.stubEnv('VITE_PUBLIC_METADATA_ONLY', 'true')
    vi.stubEnv('VITE_PREVIEW_ISOLATED', '')
    vi.stubEnv('VITE_PREVIEW_SOURCES', '')
    const content = await import('../../src/browse-content')
    expect(content.previewSourceNames()).toEqual([])
    expect(content.isPublicMetadataOnly()).toBe(false)
    await expect(content.loadSourceSummary('unconfigured', new AbortController().signal)).rejects.toThrow()
  })

  it('cannot enable public directory mode and full isolated access simultaneously', async () => {
    vi.stubEnv('VITE_PUBLIC_METADATA_ONLY', 'true')
    vi.stubEnv('VITE_PREVIEW_ISOLATED', 'true')
    vi.stubEnv('VITE_PREVIEW_SOURCES', first)
    vi.stubEnv('VITE_PREVIEW_PEERS', '/ip4/127.0.0.1/udp/1')
    const content = await import('../../src/browse-content')
    expect(content.previewSourceNames()).toEqual([])
    expect(content.isPublicMetadataOnly()).toBe(false)
    await expect(content.loadSourceSummary(first, new AbortController().signal)).rejects.toThrow()
  })

  it('rejects scene access in public directory mode before any fetch', async () => {
    vi.stubEnv('VITE_PUBLIC_METADATA_ONLY', 'true')
    vi.stubEnv('VITE_PREVIEW_ISOLATED', '')
    vi.stubEnv('VITE_PREVIEW_SOURCES', first)
    vi.stubEnv('VITE_PREVIEW_SERVER', 'http://127.0.0.1:1234')
    const fetch = vi.spyOn(globalThis, 'fetch')
    const content = await import('../../src/browse-content')
    expect(content.previewSourceNames()).toEqual([first])
    expect(content.isPublicMetadataOnly()).toBe(true)
    await expect(content.loadSceneContent(
      {} as Parameters<typeof content.loadSceneContent>[0],
      new AbortController().signal,
    )).rejects.toThrow('Scene access is not configured')
    expect(fetch).not.toHaveBeenCalled()
  })
  it('obsolete native build flags cannot authorize scene access even in a configured public directory', async () => {
    vi.stubEnv('VITE_NATIVE_SCENE_TEST', 'true')
    vi.stubEnv('VITE_PUBLIC_METADATA_ONLY', 'true')
    vi.stubEnv('VITE_PREVIEW_ISOLATED', '')
    vi.stubEnv('VITE_PREVIEW_SOURCES', first)
    const content = await import('../../src/browse-content')
    expect(content.previewSourceNames()).toEqual([first])
    expect(content.isPublicMetadataOnly()).toBe(true)
    const fetch = vi.spyOn(globalThis, 'fetch')
    await expect(content.loadSceneContent(
      {} as Parameters<typeof content.loadSceneContent>[0],
      new AbortController().signal,
    )).rejects.toThrow('Scene access is not configured')
    expect(fetch).not.toHaveBeenCalled()
    vi.resetModules()
    vi.stubEnv('VITE_PUBLIC_METADATA_ONLY', '')
    vi.stubEnv('VITE_PREVIEW_ISOLATED', 'true')
    vi.stubEnv('VITE_PREVIEW_PEERS', '/ip4/127.0.0.1/udp/1')
    vi.stubEnv('VITE_PREVIEW_SERVER', 'https://example.invalid')
    expect((await import('../../src/browse-content')).previewSourceNames()).toEqual([])
  })

  it('rejects IPv6 test peers in both browser and private build configuration', async () => {
    const env = {
      VITE_NATIVE_CODEC_TEST: 'true', VITE_PREVIEW_ISOLATED: 'true',
      VITE_PUBLIC_METADATA_ONLY: '', VITE_PREVIEW_SOURCES: first,
      VITE_PREVIEW_PEERS: '/ip6/::1/udp/1234/quic-v1/webtransport/certhash/uAAA',
      VITE_PREVIEW_SERVER: 'http://127.0.0.1:1234',
    }
    for (const [key, value] of Object.entries(env)) vi.stubEnv(key, value)
    const content = await import('../../src/browse-content')
    expect(content.previewSourceNames()).toEqual([])
    const result = spawnSync(process.execPath, ['native-scene-codec/build.mjs'], {
      env: {...process.env, ...env}, encoding: 'utf8',
    })
    expect(result.status).not.toBe(0)
    expect(result.stderr).toContain('explicitly authorized isolated loopback fixture')
  })

  // The real PeerId parser is deliberately not mocked; only transport and publication reads are isolated.
  function readerMock(sources: string) {
    vi.stubEnv('VITE_PUBLIC_METADATA_ONLY', 'true')
    vi.stubEnv('VITE_PREVIEW_ISOLATED', '')
    vi.stubEnv('VITE_NATIVE_SCENE_TEST', '')
    vi.stubEnv('VITE_PREVIEW_SOURCES', sources)
    const create = (name: string) => ({
      sourceName: name, name, manifests: [{metaIpfsHash: 'manifest-' + name}],
    })
    const readSource = vi.fn(async (name: string, _signal?: AbortSignal) => create(name))
    const readAlbums = vi.fn(async (source: ReturnType<typeof create>) =>
      source.sourceName === second ? [{ipfsHash: album}] : [])
    const readScenes = vi.fn(async (_album: unknown) => [])
    vi.doMock('../../src/network/client', () => ({NetworkClient: class {}}))
    vi.doMock('../../src/content/publications', () => ({
      createPublicationReader: () => ({readSource, readAlbums, readScenes}),
    }))
    return {readSource, readAlbums, readScenes}
  }

  it('deduplicates real base58, canonical CID and IPNS source aliases without permitting unknown or malformed sources', async () => {
    const network = readerMock(' invalid, ' + asBase58(second) + ',/ipns/' + second)
    const content = await import('../../src/browse-content')
    expect(content.previewSourceNames()).toEqual([second])
    const home = await content.loadSource(asBase58(second), signal())
    expect(home.source.sourceName).toBe(second)
    expect((await content.loadAlbum(album, home.source.sourceName, signal())).source.sourceName).toBe(second)
    await expect(content.loadSourceSummary('/ipns/' + asBase58(second), signal())).resolves.toMatchObject({sourceName:second})
    for (const bad of [unknown, asBase58(unknown), '', 'invalid']) {
      await expect(content.loadSourceSummary(bad, signal())).rejects.toThrow()
      await expect(content.loadAlbum(album, bad, signal())).rejects.toThrow()
    }
    expect(network.readSource.mock.calls.map(call => call[0])).toEqual([second,second,second])
  })

  it('accepts a base58 route alias when the source configuration uses the canonical CID', async () => {
    const network = readerMock(second)
    const content = await import('../../src/browse-content')
    await expect(content.loadAlbum(album, asBase58(second), signal())).resolves.toMatchObject({source:{sourceName:second}})
    expect(network.readSource.mock.calls.map(call => call[0])).toEqual([second])
  })

  it('continues to a healthy source only for links without an explicit source', async () => {
    const network = readerMock(first + ',' + second)
    const failure = new Error('First source unavailable.')
    network.readSource.mockRejectedValueOnce(failure)
    const content = await import('../../src/browse-content')
    await expect(content.loadAlbum(album, undefined, signal())).resolves.toMatchObject({source:{sourceName:second}})
    expect(network.readSource.mock.calls.map(call => call[0])).toEqual([first,second])
    network.readSource.mockClear().mockRejectedValueOnce(failure)
    await expect(content.loadAlbum(album, first, signal())).rejects.toBe(failure)
    expect(network.readSource.mock.calls.map(call => call[0])).toEqual([first])
    network.readSource.mockClear().mockRejectedValueOnce(failure)
    network.readAlbums.mockResolvedValueOnce([])
    await expect(content.loadAlbum(album, undefined, signal())).rejects.toThrow('Could not check all')
    network.readSource.mockClear()
    network.readAlbums.mockResolvedValueOnce([]).mockResolvedValueOnce([])
    await expect(content.loadAlbum(album, undefined, signal())).rejects.toThrow('not listed')
  })

  it('does not try another source on caller cancellation or hide a matching album scene-read failure', async () => {
    const network = readerMock(first + ',' + second)
    const controller = new AbortController()
    const aborted = new DOMException('Caller cancelled.', 'AbortError')
    network.readSource.mockImplementationOnce(async () => {
      controller.abort(aborted)
      throw new Error('Lookup stopped.')
    })
    const content = await import('../../src/browse-content')
    await expect(content.loadAlbum(album, undefined, controller.signal)).rejects.toBe(aborted)
    expect(network.readSource.mock.calls.map(call => call[0])).toEqual([first])
    network.readSource.mockClear()
    const failure = new Error('Matching album scenes unavailable.')
    network.readAlbums.mockResolvedValueOnce([{ipfsHash:album}])
    network.readScenes.mockRejectedValueOnce(failure)
    await expect(content.loadAlbum(album, undefined, signal())).rejects.toBe(failure)
    expect(network.readSource.mock.calls.map(call => call[0])).toEqual([first])
  })

})
