import type { PublicationReader, PublicAlbum, PublicationSource, PublicScene } from './content/publications'
import type { ReaderAction, SceneLayout } from './reader-state'
import type { NetworkClient } from './network/client'
import { canonicalSource } from './content/source-identity'
import { accountSession, accountState, installAccountAdapter } from './account/browser'
import { CID } from 'multiformats/cid'
import { base36 } from 'multiformats/bases/base36'
import { base32 } from 'multiformats/bases/base32'
import { base58btc } from 'multiformats/bases/base58'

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
const accountConfigured=!publicMetadataOnly && allowedSources.length>0 && (!isolated || isolatedConfigured)
const enabled=allowedSources.length>0 && (publicMetadataOnly ? !isolated : accountConfigured)
const nativeReaderConfigured=accountConfigured && import.meta.env.VITE_NATIVE_CODEC_TEST==='true' && isolatedConfigured

export function previewSourceNames(): readonly string[] { return enabled ? allowedSources : [] }
export function isPublicMetadataOnly(): boolean { return enabled && publicMetadataOnly }
export function canReadScenes(): boolean { return nativeReaderConfigured }

let network: Promise<NetworkClient>|undefined
let reader: Promise<PublicationReader>|undefined
function getNetwork() {
  if (!enabled) throw new Error('Preview network is not configured.')
  return network ??= import('./network/client').then(({NetworkClient})=>new NetworkClient(isolated ? {
    isolated:true,bootstrapAddresses,isolatedOperationName,
  } : {})).catch(error=>{ network=undefined; throw error })
}
let initializingAccount:Promise<void>|undefined
export function initializeConfiguredAccount() {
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
async function getReader() {
  if (!reader) {
    if (!enabled) throw new Error('Preview network is not configured.')
    reader = Promise.all([getNetwork(),import('./content/publications')])
      .then(async ([client,publication])=>{
        if (import.meta.env.VITE_NATIVE_CODEC_TEST==='true' && nativeReaderConfigured) {
          const {decodeScenePackets}=await import('./media/native-scene')
          return publication.createPublicationReader(client,{nativeTestSourceNames:allowedSources,decodeScenePackets})
        }
        return publication.createPublicationReader(client)
      }).catch(error=>{reader=undefined; throw error })
  }
  return reader
}

export async function loadSourceSummary(name: string, signal: AbortSignal) {
  signal.throwIfAborted()
  const identity = canonicalSource(name.trim())
  if (!enabled || !allowedSources.includes(identity)) throw new Error('Source is not in the configured preview allowlist.')
  const client = await getReader()
  signal.throwIfAborted()
  return client.readSource(identity, signal)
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

export async function loadSource(name: string, signal: AbortSignal) {
  const source = await loadSourceSummary(name, signal)
  const client = await getReader()
  const albums: PublicAlbum[] = []
  for (const manifest of source.manifests) {
    albums.push(...await client.readAlbums(source, manifest.metaIpfsHash, signal))
  }
  return { source, albums }
}

export async function loadAlbum(cid: string, sourceHint: string | undefined, signal: AbortSignal) {
  signal.throwIfAborted()
  if (!enabled) throw new Error('Preview network is not configured.')
  const decodeCID = base36.decoder.or(base32.decoder).or(base58btc.decoder)
  const target = CID.parse(cid, decodeCID).toV1()
  const hasHint = sourceHint !== undefined
  const candidates = hasHint ? [sourceHint] : allowedSources
  let incomplete = false
  for (const name of candidates) {
    signal.throwIfAborted()
    let view: Awaited<ReturnType<typeof loadSource>>
    try { view = await loadSource(name, signal) }
    catch (error) {
      signal.throwIfAborted()
      if (hasHint) throw error
      incomplete = true
      continue
    }
    signal.throwIfAborted()
    const { source, albums } = view
    const album = albums.find(entry => CID.parse(entry.ipfsHash, decodeCID).toV1().equals(target))
    if (album) {
      const client = await getReader()
      signal.throwIfAborted()
      const scenes = await client.readScenes(album, signal)
      signal.throwIfAborted()
      return { source, album, scenes }
    }
  }
  if (incomplete) throw new Error('Could not check all authorized preview sources.')
  throw new Error('Album is not listed in an authorized preview source.')
}

export interface SceneContent { layout: SceneLayout; actions: readonly ReaderAction[] }

export async function loadSceneContent(scene: PublicScene, signal: AbortSignal): Promise<SceneContent> {
  signal.throwIfAborted()
  if (import.meta.env.VITE_NATIVE_CODEC_TEST!=='true' || !nativeReaderConfigured) throw new Error('Scene access is not configured for this build.')
  const [{loadNativeScene},client,transport]=await Promise.all([import('./media/native-scene'),getReader(),getNetwork()])
  signal.throwIfAborted()
  if (accountState.value.status!=='signed-in') throw new Error('Account is not signed in.')
  const access=client.createNativeSceneAccess(scene)
  return loadNativeScene({network:transport,access,authorize:accountSession.authorizer(),
    signal:AbortSignal.any([signal,AbortSignal.timeout(60_000)])})
}

export type SourceView = Awaited<ReturnType<typeof loadSource>>
export type AlbumView = Awaited<ReturnType<typeof loadAlbum>>
export type { PublicAlbum, PublicScene, PublicationSource } from './content/publications'

if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', () => { void network?.then(client=>client.stop()).catch(()=>{}) })
}
