import { album, p2p } from '../content/schema/publication.static.js'
import { type ArtworkAdmission, createArtworkCache, previewImage } from './artwork'
import { imageLimit, readThumbnailFrame } from './thumbnail'
import { canonicalSource, readingEdition } from './identity'
import {
  albumMetadata, ratings, sceneDirectory, sourceMetadata, supportedSceneKind,
  type PublicAlbum, type PublicScene, type PublicationSource,
} from './metadata'

export type {
  GiftAdvertisement, ImageDimensions, LocalizedSourceTag, PublicAlbum, PublicScene, PublicationSource, SourceFilter,
} from './metadata'
export { maxAttachmentBytes } from './metadata'

export interface PublicationNetwork {
  resolveName(name: string, options?: { signal?: AbortSignal }): Promise<string>
  readFile(path: string, options: { maxBytes: number; signal?: AbortSignal }): Promise<Uint8Array>
  readFileRange?(path: string, options: { offset: number; length: number; signal?: AbortSignal }): Promise<Uint8Array>
}

export interface NativeSceneAccess {
  sourceAddress: string
  sceneIdentity: string
  sceneIpfsHash: string
  sceneKind: number
  sceneEncryptionData: string
  edition: string
}

interface PacketDecoder {
  decodeScenePackets(bytes: Uint8Array): ReadonlyMap<string, string>
}
export interface NativeProductionReaderOptions extends PacketDecoder { sourceAllowed(name: string): boolean }
export interface NativeTestReaderOptions extends PacketDecoder { nativeTestSourceNames: readonly string[] }
export type NativeReaderOptions = NativeProductionReaderOptions | NativeTestReaderOptions

const verified = new WeakMap<NativeSceneAccess, () => boolean>()
export function isNativeSceneAccess(value: NativeSceneAccess): boolean {
  return verified.get(value)?.() === true
}

function absent(error: unknown) {
  return error instanceof RangeError ||
    (error instanceof Error && ['NotFoundError', 'NotAFileError', 'NoContentError'].includes(error.name))
}

function iconKey(source: PublicationSource) {
  return source.sourceName + '/icon/' + source.signedPath
}

/** Verified object identity binds every request to this reader and its original publication. */
export class PublicationReader {
  // Keep provenance and icon availability here. Only the bounded preview cache owns the bytes.
  private readonly sources = new WeakMap<PublicationSource, boolean>()
  private artworkRevision = 0
  private readonly albums = new WeakMap<PublicAlbum, string | undefined>()
  private readonly scenes = new WeakMap<PublicScene, { source: string; access?: NativeSceneAccess }>()
  private readonly artwork = createArtworkCache()
  private readonly testNames: ReadonlySet<string>

  constructor(private readonly network: PublicationNetwork, private readonly native?: NativeReaderOptions) {
    this.testNames = new Set(native && 'nativeTestSourceNames' in native ? native.nativeTestSourceNames.map(canonicalSource) : [])
  }

  private allowed(name: string) {
    return !this.native || !('sourceAllowed' in this.native) || this.native.sourceAllowed(name)
  }

  private check(name: string, signal?: AbortSignal) {
    signal?.throwIfAborted()
    if (!this.allowed(name)) throw Error('Source is absent from the current signed catalog.')
  }

  private async metadata(name: string, path: string, signal?: AbortSignal) {
    this.check(name, signal)
    const data = await this.network.readFile(path, { maxBytes: 8 * 1024 * 1024, signal })
    this.check(name, signal)
    return data
  }

  async readSource(input: string, signal?: AbortSignal, previous?: PublicationSource,
      resolved?: (signedPath: string) => void, iconAdmission?: ArtworkAdmission): Promise<PublicationSource> {
    const revision = this.artworkRevision
    const name = canonicalSource(input)
    this.check(name, signal)
    const path = await this.network.resolveName(name, { signal })
    this.check(name, signal)
    resolved?.(path)
    if (previous?.sourceName === name && previous.signedPath === path && this.sources.has(previous)) return previous
    const data = p2p.Source.decode(await this.metadata(name, path, signal))
    const source = sourceMetadata(name, path, data)
    const icon = previewImage(data.iconBytes)
    this.sources.set(source, !!icon)
    if (icon && revision === this.artworkRevision) this.artwork.prime(iconKey(source), icon, iconAdmission)
    return source
  }

  async readSourceIcon(source: PublicationSource, signal?: AbortSignal) {
    const name = source.sourceName
    this.check(name, signal)
    if (!this.sources.get(source)) return
    const revision = this.artworkRevision
    const image = await this.artwork.read(iconKey(source), signal, async active => {
      const bytes = await this.metadata(name, source.signedPath, active)
      return previewImage(p2p.Source.decode(bytes).iconBytes)
    })
    this.check(name, signal)
    if (revision !== this.artworkRevision) throw new DOMException('Cancelled.', 'AbortError')
    return image
  }

  private async readRatings(name: string, hash: string, signal?: AbortSignal) {
    try { return ratings(await this.metadata(name, hash, signal)) }
    catch { this.check(name, signal) } // Optional statistics cannot invalidate a signed edition.
  }

  async readAlbumRating(item: PublicAlbum, signal?: AbortSignal) {
    if (!this.albums.has(item)) throw Error('Album has not been verified.')
    this.check(item.sourceName, signal)
    const hash = this.albums.get(item)
    if (!hash) return
    const stats = await this.readRatings(item.sourceName, hash, signal)
    this.check(item.sourceName, signal)
    return stats?.get(item.identity)
  }

  async readAlbums(source: PublicationSource, hash: string, signal?: AbortSignal,
    mode: 'gallery' | 'directory' = 'gallery'): Promise<PublicAlbum[]> {
    const name = source.sourceName
    this.check(name, signal)
    const part = source.manifests.find(item => item.metaIpfsHash === hash)
    if (!this.sources.has(source) || !part) throw Error('Manifest is outside the verified publication.')
    const bytes = await this.metadata(name, hash, signal)
    const accepted = new Map<string, PublicAlbum>()
    for (const item of album.AlbumMetaList.decode(bytes).albums) {
      this.check(name, signal)
      const record = await albumMetadata(name, item)
      if (!record) continue
      if (accepted.has(record.identity)) throw Error('Duplicate album identity.')
      accepted.set(record.identity, record)
    }
    const stats = mode === 'gallery' && accepted.size && part.extendIpfsHash
      ? await this.readRatings(name, part.extendIpfsHash, signal) : undefined
    this.check(name, signal)
    return [...accepted.values()].map(record => {
      const item = Object.freeze({ ...record, ...stats?.get(record.identity) })
      this.albums.set(item, part.extendIpfsHash)
      return item
    })
  }

  async readScenes(item: PublicAlbum, signal?: AbortSignal): Promise<PublicScene[]> {
    if (!this.albums.has(item)) throw Error('Album has not been verified.')
    const source = item.sourceName
    const bytes = await this.metadata(source, '/ipfs/' + item.ipfsHash + '/scene_meta_list', signal)
    const scenes = sceneDirectory(bytes)
    const packets = this.native && ('sourceAllowed' in this.native || this.testNames.has(source))
      ? this.native.decodeScenePackets(bytes) : undefined
    this.check(source, signal)
    return scenes.map(scene => {
      const packet = packets?.get(scene.identity)
      if (packets && !packet) scene = Object.freeze({ ...scene, missingPacket: true })
      let access: NativeSceneAccess | undefined
      if (packet && !scene.attachmentTooLarge && supportedSceneKind(scene.kind)) {
        access = Object.freeze({
          sourceAddress: source, sceneIdentity: scene.identity, sceneKind: scene.kind,
          sceneIpfsHash: scene.ipfsHash, sceneEncryptionData: packet,
          get edition() { return readingEdition(item, scene) },
        })
        verified.set(access, () => this.allowed(source))
      }
      this.scenes.set(scene, { source, access })
      return scene
    })
  }

  createNativeSceneAccess(scene: PublicScene): NativeSceneAccess {
    const record = this.scenes.get(scene)
    if (!record?.access) throw Error('Native reading is unavailable outside a verified scene.')
    this.check(record.source)
    return record.access
  }

  clearArtwork() {
    this.artworkRevision++
    this.artwork.clear()
  }

  async readAlbumCover(item: PublicAlbum, signal?: AbortSignal) {
    if (!this.albums.has(item)) throw Error('No verified album for this cover.')
    const source = item.sourceName
    this.check(source, signal)
    const image = await this.artwork.read(source + '/cover/' + item.ipfsHash, signal, async active => {
      let failure: unknown
      for (const file of ['crop_thumbnail', 'thumbnail']) {
        this.check(source, active)
        try {
          const path = '/ipfs/' + item.ipfsHash + '/' + file
          const image = previewImage(await this.network.readFile(path, { maxBytes: imageLimit, signal: active }))
          this.check(source, active)
          if (image) return image
        } catch (error) {
          if (!absent(error)) failure = error
        }
      }
      if (failure) throw failure
    })
    this.check(source, signal)
    return image
  }

  async readSceneThumbnail(scene: PublicScene, signal?: AbortSignal) {
    const source = this.scenes.get(scene)?.source
    if (!source) throw Error('No verified scene for this thumbnail.')
    this.check(source, signal)
    const range = this.network.readFileRange?.bind(this.network)
    if (!range) return
    const image = await this.artwork.read(source + '/thumbnail/' + scene.ipfsHash, signal, async active => {
      const path = '/ipfs/' + scene.ipfsHash + '/sharing_box.hive'
      let failure: unknown
      try {
        const data = await readThumbnailFrame(async (offset, length) => {
          this.check(source, active)
          try { return await range(path, { offset, length, signal: active }) }
          catch (error) {
            if (!absent(error)) failure = error
            throw error
          }
        })
        this.check(source, active)
        const photo = previewImage(data)
        if (photo?.type !== 'image/gif') return photo
      } catch {
        this.check(source, active)
        if (failure) throw failure
      }
    })
    this.check(source, signal)
    return image
  }
}

export function createPublicationReader(network: PublicationNetwork, native?: NativeReaderOptions) {
  return new PublicationReader(network, native)
}
