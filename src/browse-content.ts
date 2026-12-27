import type { PublicationReader, PublicAlbum, PublicationSource, PublicScene } from './content/publications'
import type { ReaderAction, SceneLayout } from './reader-state'
import type { NetworkClient } from './network/client'
import { abortScope } from './network/abort-scope'
import { isTransientRead, retryRead } from './network/read-retry'
import { canonicalSource } from './content/source-identity'
import { accountRevision, accountSession, accountState, installAccountAdapter, observeInvitationRules } from './account/browser'
import { CID } from 'multiformats/cid'
import { base36 } from 'multiformats/bases/base36'
import { base32 } from 'multiformats/bases/base32'
import { base58btc } from 'multiformats/bases/base58'
import { shallowRef, watch } from 'vue'
import { buildCatalog, fixedSources, customSources } from './source-preferences'
import { decodeSourcePolicy, type CatalogSources, type SourcePolicy } from './content/source-policy'
import { prepareVideo } from './media/video-bridge'
import { videoFile } from './media/video-range'
import { NativeAssetUnavailableError } from './media/native-assets'
import type { ReadIntent } from './account/session'

const allowedSources = [...new Set<string>((import.meta.env.VITE_PREVIEW_SOURCES ?? '').split(',').flatMap((value: string) => {
  try { return [canonicalSource(value.trim())] } catch { return [] }
}))]
const publicMetadataOnly = import.meta.env.VITE_PUBLIC_METADATA_ONLY === 'true'
const isolated=import.meta.env.VITE_PREVIEW_ISOLATED==='true'
const bootstrapAddresses: string[]=(import.meta.env.VITE_PREVIEW_PEERS ?? '').split(',').map((entry:string)=>entry.trim()).filter(Boolean)
let isolatedOperationName: string|undefined
try { if (isolated && import.meta.env.VITE_TEST_OPERATION) isolatedOperationName=canonicalSource(import.meta.env.VITE_TEST_OPERATION) } catch { /* invalid fixture */ }
const isolatedConfigured=isolated && !!isolatedOperationName && bootstrapAddresses.length>0 &&
  bootstrapAddresses.every(peer=>/^\/ip4\/127\.0\.0\.1\//.test(peer))
// Production is a separate distribution mode, never a way to enable the isolated fixture.
const productionRequested = import.meta.env.VITE_NATIVE_CODEC_PRODUCTION === 'true'
const testRequested = import.meta.env.VITE_NATIVE_CODEC_TEST === 'true'
const productionConfigured = productionRequested && !testRequested && !isolated && !publicMetadataOnly &&
  !import.meta.env.VITE_TEST_OPERATION && !import.meta.env.VITE_PREVIEW_SOURCES && !import.meta.env.VITE_PREVIEW_SERVER && !bootstrapAddresses.length
const previewConfigured = !productionRequested && (!isolated || isolatedConfigured)
const accountConfigured = productionConfigured ||
  (previewConfigured && !publicMetadataOnly && allowedSources.length > 0)
const enabled = productionConfigured ||
  (previewConfigured && allowedSources.length > 0 && (publicMetadataOnly ? !isolated : accountConfigured))
const nativeReaderConfigured = productionConfigured || (accountConfigured && testRequested && isolatedConfigured)

export const currentPolicy = shallowRef<SourcePolicy>()
const signedCatalog = shallowRef<CatalogSources>()
let catalogInitialized = false
const catalogUsable = shallowRef(false)
let catalogRefresh: Promise<readonly string[]> | undefined
export const sourceCatalogRevision = shallowRef(0)
export function isProductionReading(): boolean { return productionConfigured }
export function previewSourceNames(group: keyof CatalogSources = 'all'): readonly string[] {
  if (!enabled) return []
  if (!productionConfigured) {
    if (group !== 'all') return []
    return fixedSources.value?.filter(name => allowedSources.includes(name)) ?? allowedSources
  }
  if (!catalogUsable.value || !signedCatalog.value) return []
  return signedCatalog.value[group]
}
export function isPublicMetadataOnly(): boolean { return enabled && publicMetadataOnly }
export function canReadScenes(): boolean { return nativeReaderConfigured }

function updateCatalog(sources: CatalogSources | undefined) {
  const changed = JSON.stringify(signedCatalog.value?.all) !== JSON.stringify(sources?.all)
  signedCatalog.value = sources
  catalogUsable.value = sources !== undefined
  if (catalogInitialized && changed) sourceCatalogRevision.value++
  catalogInitialized = true
}

watch([fixedSources, customSources], () => {
  if (currentPolicy.value) updateCatalog(buildCatalog(currentPolicy.value, 'Unknown'))
}, {flush:'sync'})

// The App's location lookup falls back to "Unknown". Do not invent a browser
// country from locale/timezone or query an unapproved third-party service.
export async function loadSourceNames(signal: AbortSignal, refresh = false): Promise<readonly string[]> {
  signal.throwIfAborted()
  if (!productionConfigured) return previewSourceNames()
  if (catalogUsable.value && !refresh) return previewSourceNames()
  catalogRefresh ??= (async () => {
    try {
      // Load local reader code in parallel with the signed catalog. Construction
      // does no publication I/O, and each read still checks the current policy.
      if (!reader) void getReader().catch(() => {})
      await (await getNetwork()).readOperation()
      if (!catalogUsable.value) throw Error('No current verified source catalog.')
      return previewSourceNames()
    } finally {
      // NetworkClient's observer owns invalidation. This request may have
      // failed because a newer verified Operation already replaced its head.
      catalogRefresh = undefined
    }
  })()
  const result = await catalogRefresh
  signal.throwIfAborted()
  return result
}

function sourceAllowed(name: string) {
  return previewSourceNames().includes(name)
}

function requireCurrentSource(name: string) {
  if ((productionConfigured || fixedSources.value) && !sourceAllowed(name)) throw Error('Source is not in the current signed catalog.')
}

let network: Promise<NetworkClient>|undefined
let reader: Promise<PublicationReader>|undefined
function getNetwork() {
  if (!enabled) throw new Error('Preview network is not configured.')
  return network ??= import('./network/client').then(({NetworkClient})=>{
    const client = new NetworkClient(isolated ? {isolated:true,bootstrapAddresses,isolatedOperationName} : {})
    // Never reuse blocks from an invalidated account or signed catalog.
    watch([accountRevision, sourceCatalogRevision], () => client.clearMediaCache(), {flush:'sync'})
    if (accountConfigured) client.observeOperation(body=>{
      observeInvitationRules(body)
      if (!productionConfigured) return
      if (body === 'pending') {
        // Stop using the old policy immediately, but avoid resetting the reader
        // if the newly verified body preserves exactly the same source list.
        currentPolicy.value = undefined
        catalogUsable.value = false
      } else {
        const policy = body ? decodeSourcePolicy(body) : undefined
        currentPolicy.value = policy
        updateCatalog(policy ? buildCatalog(policy, 'Unknown') : undefined)
      }
    })
    return client
  }).catch(error=>{ network=undefined; throw error })
}
let initializingAccount:Promise<void>|undefined
export function initializeConfiguredAccount(retry = false) {
  // An explicit retry must retry loading a missing adapter as well as signing in.
  // Normal navigation always shares the initial attempt.
  if (retry && ['error', 'creation-uncertain'].includes(accountState.value.status)) initializingAccount = undefined
  return initializingAccount ??= (async()=>{
    if (accountConfigured) {
      try {
        const [{UserAccountClient},client]=await Promise.all([import('./network/user-account'),getNetwork()])
        installAccountAdapter(new UserAccountClient(client))
      } catch { /* account session will fail closed if the adapter is unavailable */ }
    }
    await accountSession.start()
  })()
}
async function createReader() {
  if (!enabled) throw new Error('Preview network is not configured.')
  const [client, publication, native] = await Promise.all([
    getNetwork(),
    import('./content/publications'),
    (import.meta.env.VITE_NATIVE_CODEC_TEST === 'true' || import.meta.env.VITE_NATIVE_CODEC_PRODUCTION === 'true') &&
      nativeReaderConfigured ? import('./media/native-scene') : undefined,
  ])
  const result = publication.createPublicationReader(client, !native ? undefined : productionConfigured
    ? {sourceAllowed, decodeScenePackets:native.decodeScenePackets}
    : {nativeTestSourceNames:previewSourceNames(), decodeScenePackets:native.decodeScenePackets})
  const clear = () => result.clearArtwork()
  watch([accountRevision, sourceCatalogRevision], clear, {flush:'sync'})
  if (typeof window !== 'undefined') window.addEventListener('pagehide', clear)
  return result
}

function getReader() {
  return reader ??= createReader().catch(error => { reader = undefined; throw error })
}

export async function loadSourceSummary(name: string, signal: AbortSignal, previous?: PublicationSource) {
  signal.throwIfAborted()
  const identity = canonicalSource(name.trim())
  await loadSourceNames(signal)
  if (!enabled || !sourceAllowed(identity)) throw new Error('Source is not in the allowed catalog.')
  const client = await getReader()
  signal.throwIfAborted()
  return client.readSource(identity, signal, previous)
}

export async function loadSourceIcon(source: PublicationSource): Promise<Blob | undefined> {
  return (await getReader()).readSourceIcon(source)
}

export async function loadAlbumCover(album: PublicAlbum, signal: AbortSignal): Promise<Blob | undefined> {
  return (await getReader()).readAlbumCover(album, signal)
}

export async function loadSceneThumbnail(scene: PublicScene, signal: AbortSignal): Promise<Blob | undefined> {
  return (await getReader()).readSceneThumbnail(scene, signal)
}

export interface SourceView {
  source: PublicationSource
  albums: PublicAlbum[]
  partial: boolean
  conflictingIdentities?: ReadonlySet<string>
}

// Keep only the active partial result's verified objects. PublicationReader
// rejects copies, and a fresh signed path or catalog cannot reuse these pages.
const partialPages = new WeakMap<SourceView, {revision: number; pages: Map<string, PublicAlbum[]>}>()

function checkCatalog(name: string, signal: AbortSignal, revision: number) {
  signal.throwIfAborted()
  if (revision !== sourceCatalogRevision.value) throw Error('Source catalog changed.')
  requireCurrentSource(name)
}

async function sourceAlbums(input: string | PublicationSource, signal: AbortSignal,
    {previous, limit, target}: {previous?: SourceView; limit?: number; target?: string} = {}): Promise<SourceView> {
  const revision = sourceCatalogRevision.value
  const saved = previous && partialPages.get(previous)
  const prior = saved?.revision === revision ? previous?.source : undefined
  const source = typeof input === 'string' ? await retryRead(() => loadSourceSummary(input, signal, prior), signal) : input
  const check = () => {
    checkCatalog(source.sourceName, signal, revision)
    if (limit && (fixedSources.value || !previewSourceNames('great').includes(source.sourceName))) throw Error('Invalid source preview.')
  }
  check()
  const client = await getReader()
  const pages = target || limit ? undefined : new Map<string, PublicAlbum[]>()
  const albums: PublicAlbum[] = []
  const seen = new Map<string, PublicAlbum>()
  const conflictingIdentities = new Set<string>()
  let failure: Error | undefined
  manifests: for (const hash of new Set(source.manifests.map(item => item.metaIpfsHash))) {
    let page = source === prior ? saved?.pages.get(hash) : undefined
    if (!page) {
      try {
        page = await retryRead(() => {
          check()
          return client.readAlbums(source, hash, signal)
        }, signal)
      } catch (error) {
        check()
        // A preview is a bounded prefix. Never scan past a missing preview page.
        if (!isTransientRead(error) || limit) throw error
        failure = error
        continue
      }
    }
    check()
    pages?.set(hash, page)
    for (const album of page) {
      if (target && album.ipfsHash !== target) continue
      const priorAlbum = seen.get(album.ipfsHash)
      if (priorAlbum) {
        // One card per CID. Conflicting signed identities cannot update a saved edition.
        if (priorAlbum.signer !== album.signer || priorAlbum.identity !== album.identity ||
            priorAlbum.version !== album.version) {
          conflictingIdentities.add(priorAlbum.identity)
          conflictingIdentities.add(album.identity)
        }
        continue
      }
      seen.set(album.ipfsHash, album)
      albums.push(album)
      if (target || (limit && albums.length >= limit)) break manifests
    }
  }
  check()
  const view = Object.freeze({source, albums, partial: !!failure, conflictingIdentities})
  if (failure && pages) {
    if (!pages.size) throw failure
    partialPages.set(view, {revision, pages})
  }
  return view
}

export async function loadSourcePreview(source: PublicationSource, limit: number, signal: AbortSignal) {
  if (!Number.isInteger(limit) || limit < 1 || limit > 24) throw Error('Invalid source preview.')
  return (await sourceAlbums(source, signal, {limit})).albums
}

export async function loadSource(name: string, signal: AbortSignal, previous?: SourceView) {
  return sourceAlbums(name, signal, {previous})
}

export async function loadAlbum(cid: string, sourceHint: string | undefined, signal: AbortSignal) {
  signal.throwIfAborted()
  if (!enabled) throw new Error('Preview network is not configured.')
  const decodeCID = base36.decoder.or(base32.decoder).or(base58btc.decoder)
  const target = CID.parse(cid, decodeCID).toV1().toString()
  const catalog = await loadSourceNames(signal)
  const candidates = sourceHint !== undefined ? [sourceHint] : catalog
  const revision = sourceCatalogRevision.value
  let incomplete = false
  for (const name of candidates) {
    signal.throwIfAborted()
    let view: SourceView
    try {
      view = await sourceAlbums(name, signal, {target})
    } catch (error) {
      signal.throwIfAborted()
      if (sourceHint !== undefined || revision !== sourceCatalogRevision.value) throw error
      incomplete = true
      continue
    }
    const {source, albums: [album]} = view
    if (album) {
      const client = await getReader()
      const scenes = await retryRead(() => {
        checkCatalog(source.sourceName, signal, revision)
        return client.readScenes(album, signal)
      }, signal)
      checkCatalog(source.sourceName, signal, revision)
      return {source, album, scenes}
    }
    if (view.partial) incomplete = true
  }
  if (incomplete) throw new Error('Could not check all authorized sources.')
  throw new Error('Album is not listed in an authorized source.')
}

export interface SceneContent { layout: SceneLayout; actions: readonly ReaderAction[] }

export async function loadSceneContent(scene: PublicScene, signal: AbortSignal, intent: ReadIntent = 'open', beforeSend?: () => void, retryId?: string): Promise<SceneContent> {
  signal.throwIfAborted()
  if ((import.meta.env.VITE_NATIVE_CODEC_TEST!=='true' && import.meta.env.VITE_NATIVE_CODEC_PRODUCTION!=='true') || !nativeReaderConfigured) {
    throw new Error('Scene access is not configured for this build.')
  }
  if (productionConfigured) await loadSourceNames(signal, true)
  const [{loadNativeScene},client,transport]=await Promise.all([import('./media/native-scene').catch(()=>{throw new NativeAssetUnavailableError()}),getReader(),getNetwork()])
  signal.throwIfAborted()
  if (accountState.value.status!=='signed-in') throw new Error('Account is not signed in.')
  const access=client.createNativeSceneAccess(scene)
  requireCurrentSource(access.sourceAddress)
  const authorize = accountSession.authorizer(request => {
    requireCurrentSource(request.sourceAddress)
    beforeSend?.()
  }, intent)
  const revision = accountRevision.value
  const catalog = sourceCatalogRevision.value
  const verifyVideo = (range: AbortSignal) => {
    range.throwIfAborted()
    signal.throwIfAborted()
    if (revision !== accountRevision.value || accountState.value.status !== 'signed-in' || catalog !== sourceCatalogRevision.value) {
      throw Error('Video authorization changed.')
    }
    // A newer signed record is being verified. Wait on that read, never start
    // another one, and let the reader lifetime or the range deadline cancel it.
    if (productionConfigured && !catalogUsable.value && signedCatalog.value) {
      return new Promise<void>(resolve => {
        const stop = watch([catalogUsable, sourceCatalogRevision, accountRevision], done, {flush:'sync'})
        function done() {
          stop()
          signal.removeEventListener('abort', done)
          range.removeEventListener('abort', done)
          resolve()
        }
        signal.addEventListener('abort', done, {once:true})
        range.addEventListener('abort', done, {once:true})
      })
    }
    requireCurrentSource(access.sourceAddress)
  }
  const currentNetwork = productionConfigured ? {
    readFile: (...args: Parameters<NetworkClient['readFile']>) => {
      requireCurrentSource(access.sourceAddress)
      return transport.readFile(...args)
    },
    listDirectory: (...args: Parameters<NetworkClient['listDirectory']>) => {
      requireCurrentSource(access.sourceAddress)
      return transport.listDirectory(...args)
    },
  } : transport
  const scope = abortScope(60_000, signal)
  try {
    const content = await loadNativeScene({
      network:currentNetwork, access, retryId: intent === 'reload' ? retryId : undefined,
      video: {
        prepare: type => prepareVideo(scope.signal, type),
        // Ranges live for the reader's own lifetime, beyond its startup deadline.
        open: (path, size, type) => videoFile(transport, verifyVideo, path, size, type),
      },
      authorize: async (request, requestSignal) => {
        if (productionConfigured) {
          // Scene access was just refreshed above; attachments are a separate decision.
          if (request.kind === 'attachment') await loadSourceNames(requestSignal ?? signal, true)
          requireCurrentSource(request.sourceAddress)
        }
        const key = await authorize(request, requestSignal)
        requireCurrentSource(request.sourceAddress)
        return key
      },
      signal:scope.signal,
    })
    signal.throwIfAborted()
    requireCurrentSource(access.sourceAddress)
    return content
  } finally { scope.dispose() }
}

export type AlbumView = Awaited<ReturnType<typeof loadAlbum>>
export type { PublicAlbum, PublicScene, PublicationSource } from './content/publications'

if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', () => { void network?.then(client=>client.stop()).catch(()=>{}) })
}
