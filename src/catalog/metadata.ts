import { publicKeyFromProtobuf } from '@libp2p/crypto/keys'
import { p2p, album } from '../content/schema/publication.static.js'
import { canonicalSource, contentKey } from './identity'

export const maxAttachmentBytes = 32 * 1024 * 1024
const recognized = new Set([0, 1, 2, 3, 4, 5, 6, 100, 200, 201, 1000, 1001])
const restricted = 100
const utf8 = new TextEncoder()

export interface SourceFilter { identity: string; name: string; code: string }
export interface LocalizedSourceTag { l10nName: Readonly<Record<string, string>> }
export interface GiftAdvertisement { domain: string; weight: number }
interface Manifest { metaIpfsHash: string; extendIpfsHash?: string }

// The albums in a preview cannot establish a rating for the whole source.
export interface PublicationSource {
  sourceName: string
  signedPath: string
  name: string
  description: string
  publisherName: string
  manifests: readonly Manifest[]
  tagIds: readonly number[]
  tags: Readonly<Record<string, LocalizedSourceTag>>
  filters: readonly SourceFilter[]
  publishedTimestamp?: number
  sizeBytes?: number
  albumCount?: number
  sceneCount?: number
  giftAdvertisements?: readonly GiftAdvertisement[]
}

interface Statistics {
  rating?: number
  ratingNum?: number
  weight?: number
  totalRating?: number
  sceneRatingNumSum?: number
  sceneTotalRatingSum?: number
}

// Avoid an extra download for each album synopsis. The source description
// covers the whole catalog and cannot stand in for one work's introduction.
export interface PublicAlbum extends Statistics {
  sourceName: string
  name: string
  identity: string
  signer: string
  version: number
  ipfsHash: string
  sceneNum: number
  thumbnailPath: string
  systemTagIds: readonly number[]
  customTagKeys: readonly string[]
  sizeBytes?: number
  publisherRating?: number
  publishedTimestamp?: number
  firstPublishedTimestamp?: number
}

export interface ImageDimensions { width: number; height: number }

export interface PublicScene {
  identity: string
  version: number
  ipfsHash: string
  kind: number
  bookmark: string
  actionNum: number
  materialNum?: number
  sizeBytes?: number
  attachmentSizeBytes?: number
  thumbnailSize?: ImageDimensions
  attachmentTooLarge?: boolean
  missingPacket?: true
}

export function supportedSceneKind(kind: number) {
  return [0, 1, 2, 3].includes(kind)
}

// The proto3 projection stores defaults on the prototype. In particular, a
// zero omitted on the wire must not turn into an invented date or statistic.
function measure<T extends object>(record: T, field: keyof T, max = Number.MAX_SAFE_INTEGER, decimal = false) {
  if (!Object.hasOwn(record, field)) return
  const n = Number(record[field])
  if (n >= 0 && n <= max && (decimal || Number.isSafeInteger(n))) return n
}

function counts(parts: album.IManifest[], field: 'albumNum' | 'sceneNum' | 'size') {
  if (!parts.length) return
  let total = 0
  for (const part of parts) {
    const value = measure(part, field)
    if (value === undefined) return
    total += value
    if (!Number.isSafeInteger(total)) return
  }
  return total
}

function giftList(config?: p2p.ISourceAdvertisementConfig | null) {
  const result: GiftAdvertisement[] = []
  const local = /\.(?:local|localhost|localdomain|internal|lan|home|onion|test|invalid|example|arpa)$/i
  const label = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/
  if (config?.enabled) for (const ad of config.advertisements ?? []) {
    const weight = measure(ad, 'weight')
    if (ad.r18 || !weight || !ad.url || !/^https:\/\/[^\s\\]+$/i.test(ad.url)) continue
    let target: URL
    try { target = new URL(ad.url) } catch { continue }
    const domain = target.hostname
    const parts = domain.split('.')
    if (target.username || target.password || target.port || local.test(domain) || domain.length > 253 ||
        parts.length < 2 || !parts.every(part => label.test(part)) || !/^[a-z]/.test(parts.at(-1)!)) continue
    // Keep display text only. No destination, ad media or tracking hints enter the UI.
    result.push(Object.freeze({ domain, weight }))
  }
  return Object.freeze(result)
}

export function sourceMetadata(sourceName: string, signedPath: string, data: p2p.Source): PublicationSource {
  const ids = new Set(data.tagIds)
  for (const id of ids) if (!recognized.has(id)) throw Error('Unknown source classification.')
  if (ids.has(restricted)) throw Error('Source is restricted.')

  const tags: Record<string, LocalizedSourceTag> = Object.create(null)
  for (const [key, tag] of Object.entries(data.tags)) {
    if (!key) continue
    const names = Object.entries(tag.l10nName ?? {}).filter(([id, text]) => /^[0-3]$/.test(id) && text)
    tags[key] = Object.freeze({ l10nName: Object.freeze(Object.fromEntries(names)) })
  }
  const filters = data.filters.flatMap(({ name, identity, code }) =>
    name && identity ? [Object.freeze({ name, identity, code: code ?? '' })] : [])

  const parts = new Map<string, album.IManifest>()
  for (const part of data.manifests) {
    try {
      if (!part.sourceAddress || !part.metaIpfsHash || canonicalSource(part.sourceAddress) !== sourceName) continue
      const root = contentKey(part.metaIpfsHash)
      if (!parts.has(root)) parts.set(root, part)
    } catch { continue } // Isolate entries that do not identify this source and a file.
  }
  const manifests: Manifest[] = []
  for (const [metaIpfsHash, part] of parts) {
    const manifest: Manifest = { metaIpfsHash }
    if (part.extendIpfsHash) {
      try { manifest.extendIpfsHash = contentKey(part.extendIpfsHash) } catch { /* Optional statistics. */ }
    }
    manifests.push(Object.freeze(manifest))
  }
  const accepted = [...parts.values()]
  return Object.freeze({
    sourceName, signedPath, name: data.name, description: data.description, publisherName: data.publisherName,
    tagIds: Object.freeze([...ids]), tags: Object.freeze(tags), filters: Object.freeze(filters),
    manifests: Object.freeze(manifests), albumCount: counts(accepted, 'albumNum'), sceneCount: counts(accepted, 'sceneNum'),
    publishedTimestamp: measure(data, 'publishedTimestamp', 8_640_000_000_000, true),
    sizeBytes: counts(accepted, 'size'),
    // Only show gift information. Loading ads on entry or between scenes
    // would add traffic and could contact third parties during browsing.
    giftAdvertisements: giftList(data.giftAdvertisement),
  })
}

export function ratings(bytes: Uint8Array) {
  const result = new Map<string, Statistics>()
  const seen = new Set<string>()
  for (const item of album.AlbumExtendList.decode(bytes).albums) {
    const id = item.identity
    if (!id) continue
    if (seen.has(id)) {
      result.delete(id)
      continue
    }
    seen.add(id)
    result.set(id, {
      weight: measure(item, 'weight', Number.MAX_SAFE_INTEGER, true),
      rating: measure(item, 'rating', 5, true),
      ratingNum: measure(item, 'ratingNum'),
      totalRating: measure(item, 'totalRating'),
      sceneRatingNumSum: measure(item, 'sceneRatingNumSum'),
      sceneTotalRatingSum: measure(item, 'sceneTotalRatingSum'),
    })
  }
  return result
}

export async function albumMetadata(sourceName: string, item: album.IAlbumMeta): Promise<PublicAlbum | undefined> {
  const ids = new Set(item.systemTagIds)
  for (const id of ids) if (!recognized.has(id) || id === restricted) return
  const { identity, ipfsHash: wireRoot, publicKey, signature, ipfsHashSignature } = item
  const version = measure(item, 'version')
  const invalid = Error('Invalid album publication signature.')
  if (!identity || !version || !wireRoot || !publicKey?.length || !signature?.length || !ipfsHashSignature?.length) {
    throw invalid
  }
  const ipfsHash = contentKey(wireRoot)
  const key = publicKeyFromProtobuf(publicKey)
  // Signatures cover the original wire spelling, including any CIDv0 or /ipfs/ prefix.
  if (!(await key.verify(utf8.encode(identity), signature)) ||
      !(await key.verify(utf8.encode(wireRoot + '@' + version), ipfsHashSignature))) throw invalid
  return {
    sourceName, identity, version, ipfsHash, signer: key.toCID().toString(), name: item.name ?? '',
    sceneNum: measure(item, 'sceneNum') ?? 0,
    thumbnailPath: '/ipfs/' + ipfsHash + '/thumbnail',
    systemTagIds: Object.freeze([...ids]),
    customTagKeys: Object.freeze([...new Set(item.customTagKeys?.filter(Boolean))]),
    sizeBytes: measure(item, 'size'), publisherRating: measure(item, 'baseRating', 5),
    publishedTimestamp: measure(item, 'publishedTimestamp', 8_640_000_000_000, true),
    firstPublishedTimestamp: measure(item, 'firstPublishedTimestamp', 8_640_000_000_000, true),
  }
}

export function sceneDirectory(bytes: Uint8Array): PublicScene[] {
  const seen = new Set<string>()
  return album.SceneMetaList.decode(bytes).scenes.map(item => {
    const { identity, thumbnailSize } = item
    const version = measure(item, 'version')
    if (!identity || seen.has(identity) || !version || !item.ipfsHash) throw Error('Invalid or duplicate scene metadata.')
    seen.add(identity)
    const kind = item.type ?? 0
    const width = thumbnailSize && measure(thumbnailSize, 'width')
    const height = thumbnailSize && measure(thumbnailSize, 'height')
    const materials = measure(item, 'materialNum')
    const size = measure(item, 'size')
    const attachmentSize = measure(item, 'attachmentSize')
    const scene: PublicScene = {
      identity, version, kind, ipfsHash: contentKey(item.ipfsHash),
      bookmark: item.bookmark ?? '', actionNum: measure(item, 'actionNum') ?? 0,
    }
    if (materials) scene.materialNum = materials
    if (size) scene.sizeBytes = size
    if (attachmentSize) scene.attachmentSizeBytes = attachmentSize
    if (width && height) scene.thumbnailSize = Object.freeze({ width, height })
    if (kind === 1 && Number(item.attachmentSize) > maxAttachmentBytes) scene.attachmentTooLarge = true
    return Object.freeze(scene)
  })
}
