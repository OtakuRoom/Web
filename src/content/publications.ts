import { publicKeyFromProtobuf } from '@libp2p/crypto/keys';
import { CID } from 'multiformats/cid';
import { canonicalSource } from './source-identity';
import { p2p, album } from './schema/publication.static.js';
import { readThumbnailFrame } from './scene-thumbnail';
import { createArtworkCache } from '../artwork-cache';

const sourceType = p2p.Source;
const albumsType = album.AlbumMetaList;
const albumExtendType = album.AlbumExtendList;
const scenesType = album.SceneMetaList;
const maxMetadataBytes = 8 * 1024 * 1024;
export const maxAttachmentBytes = 32 * 1024 * 1024;
// Missing or oversized optional files will not improve on a second read.
// Surface other transport failures to the individual card's recovery UI.
function retryableArtwork(error: unknown) {
  return !(error instanceof RangeError || (error instanceof Error &&
    ['NotFoundError', 'NotAFileError', 'NoContentError'].includes(error.name)));
}

const maxThumbnailBytes = 2 * 1024 * 1024;
const restrictedTagId = 100;
const recognizedTagIds = new Set([0,1,2,3,4,5,6,restrictedTagId,200,201,1000,1001]);

export interface PublicationNetwork {
  resolveName(name: string, options?: { signal?: AbortSignal }): Promise<string>;
  readFile(path: string, options: { maxBytes: number; signal?: AbortSignal }): Promise<Uint8Array>;
  readFileRange?(path: string, options: { offset: number; length: number; signal?: AbortSignal }): Promise<Uint8Array>;
}

export interface SourceFilter { name: string; identity: string; code: string }
export interface LocalizedSourceTag { l10nName: Readonly<Record<string, string>> }

export interface GiftAdvertisement { domain: string; weight: number }

export interface PublicationSource {
  sourceName: string;
  signedPath: string;
  name: string;
  publisherName: string;
  description: string;
  manifests: { metaIpfsHash: string; extendIpfsHash?: string }[];
  tagIds: readonly number[];
  tags: Readonly<Record<string, LocalizedSourceTag>>;
  filters: readonly SourceFilter[];
  albumCount?: number;
  sceneCount?: number;
  giftAdvertisements?: readonly GiftAdvertisement[];
}

export interface PublicAlbum {
  identity: string;
  signer?: string;
  ipfsHash: string;
  name: string;
  version: number;
  sceneNum: number;
  thumbnailPath: string;
  sourceName: string;
  systemTagIds: readonly number[];
  customTagKeys: readonly string[];
  sizeBytes?: number;
  publishedTimestamp?: number;
  firstPublishedTimestamp?: number;
  publisherRating?: number;
  rating?: number;
  ratingNum?: number;
  weight?: number;
  totalRating?: number;
  sceneRatingNumSum?: number;
  sceneTotalRatingSum?: number;
}

export interface ImageDimensions { width: number; height: number }

export interface PublicScene {
  identity: string;
  ipfsHash: string;
  version: number;
  kind: number;
  bookmark: string;
  actionNum: number;
  thumbnailSize?: ImageDimensions;
  attachmentTooLarge?: boolean;
}

/** Opaque packet bound to a verified scene and its authorized source. */
export interface NativeSceneAccess {
  sourceAddress: string;
  sceneIdentity: string;
  sceneEncryptionData: string;
  sceneIpfsHash: string;
  sceneKind: number;
}
export interface NativeTestReaderOptions {
  nativeTestSourceNames: readonly string[];
  decodeScenePackets: (bytes: Uint8Array) => ReadonlyMap<string, string>;
}
/** Production uses the current signed catalog, not a build-time test allowlist. */
export interface NativeProductionReaderOptions {
  sourceAllowed: (name: string) => boolean;
  decodeScenePackets: (bytes: Uint8Array) => ReadonlyMap<string, string>;
}
export type NativeReaderOptions = NativeTestReaderOptions | NativeProductionReaderOptions;
const verifiedNativeAccesses = new WeakMap<NativeSceneAccess, () => boolean>();

export function isNativeSceneAccess(value: NativeSceneAccess): boolean {
  return verifiedNativeAccesses.get(value)?.() ?? false;
}

interface AlbumWire {
  publicKey: Uint8Array;
  identity: string;
  signature: Uint8Array;
  ipfsHash: string;
  ipfsHashSignature: Uint8Array;
  version: number;
  name: string;
  sceneNum: number;
  systemTagIds?: unknown;
  customTagKeys?: unknown;
  size?: unknown;
  baseRating?: unknown;
  firstPublishedTimestamp?: unknown;
  publishedTimestamp?: unknown;
}

interface PublishedAlbumRating {
  rating?: number;
  ratingNum?: number;
  weight?: number;
  totalRating?: number;
  sceneRatingNumSum?: number;
  sceneTotalRatingSum?: number;
}

function validateCid(value: string): string {
  const root = value.replace(/^\/ipfs\//, '');
  if (!root || root.includes('/')) throw new Error('Expected a publication root CID.');
  const cid = CID.parse(root);
  if ((cid.code !== 0x55 && cid.code !== 0x70) || cid.multihash.code !== 0x12 || cid.multihash.digest.length !== 32) {
    throw new Error('Unsupported publication CID.');
  }
  return cid.toV1().toString();
}

function stringField(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function numberField(value: unknown): number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : 0;
}

function optionalNonnegativeNumber(value: unknown, integer = false, maximum = Number.MAX_SAFE_INTEGER): number | undefined {
  if (typeof value !== 'number' && typeof value !== 'string') return undefined;
  if (typeof value === 'string' && !/^\d+$/.test(value)) return undefined;
  const v = Number(value);
  return Number.isFinite(v) && v >= 0 && v <= maximum && (!integer || Number.isSafeInteger(v)) ? v : undefined;
}

function tagIds(value: unknown): readonly number[] {
  if (!Array.isArray(value) || value.some(id => !Number.isSafeInteger(id) || !recognizedTagIds.has(id))) {
    throw new Error('Invalid publication classification.');
  }
  return Object.freeze([...new Set<number>(value)]);
}

function stringList(value: unknown): readonly string[] {
  return Object.freeze(Array.isArray(value) ? [...new Set<string>(value.filter(item=>typeof item === 'string' && item.length>0))] : []);
}

function localizedTags(value: unknown): Readonly<Record<string, LocalizedSourceTag>> {
  const tags: Record<string, LocalizedSourceTag> = Object.create(null);
  if (value == null || typeof value !== 'object') return Object.freeze(tags);
  for (const [identity, wire] of Object.entries(value)) {
    if (!identity || wire == null || typeof wire !== 'object') continue;
    const names = (wire as Record<string, unknown>).l10nName;
    if (names == null || typeof names !== 'object') continue;
    const l10nName: Record<string, string> = Object.create(null);
    for (const [locale, name] of Object.entries(names)) {
      if (/^[0-3]$/.test(locale) && typeof name === 'string' && name.length > 0) l10nName[locale] = name;
    }
    tags[identity] = Object.freeze({l10nName: Object.freeze(l10nName)});
  }
  return Object.freeze(tags);
}

function sourceFilters(value: unknown): readonly SourceFilter[] {
  if (!Array.isArray(value)) return Object.freeze([]);
  return Object.freeze(value.flatMap((item) => {
    if (item == null || typeof item !== 'object') return [];
    const identity = stringField(item.identity);
    const name = stringField(item.name);
    const code = stringField(item.code);
    return identity && name ? [Object.freeze({identity,name,code})] : [];
  }));
}

/** Gift inventory is display-only: do not retain editor notes, URLs or media references. */
function giftAdvertisements(value: p2p.ISourceAdvertisementConfig | undefined): readonly GiftAdvertisement[] {
  if (value?.enabled !== true) return Object.freeze([]);
  return Object.freeze((value.advertisements ?? []).flatMap(ad => {
    const weight = numberField(ad.weight);
    if (ad.r18 || !weight || !ad.url || !/^https:\/\/[^\s\\]+$/i.test(ad.url)) return [];
    try {
      const url = new URL(ad.url);
      const domain = url.hostname;
      if (url.protocol !== 'https:' || url.username || url.password || url.port ||
          !/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(domain) ||
          /\.(?:local|localhost|localdomain|internal|lan|home|onion|test|invalid|example)$/i.test(domain)) return [];
      return [Object.freeze({domain,weight})];
    } catch { return []; }
  }));
}

function publicImage(bytes: unknown): Blob | undefined {
  if (!(bytes instanceof Uint8Array) || bytes.byteLength === 0 || bytes.byteLength > maxThumbnailBytes) return undefined;
  const match = (offset: number, expected: number[]) =>
    expected.every((value, index) => bytes[offset + index] === value);
  const mime =
    match(0, [137,80,78,71,13,10,26,10]) ? 'image/png' :
    match(0, [255,216,255]) ? 'image/jpeg' :
    match(0, [82,73,70,70]) && match(8, [87,69,66,80]) ? 'image/webp' :
    match(0, [71,73,70,56,55,97]) || match(0, [71,73,70,56,57,97]) ? 'image/gif' :
    undefined;
  return mime ? new Blob([new Uint8Array(bytes).buffer], { type: mime }) : undefined;
}

async function albumSigner(album: AlbumWire): Promise<string | undefined> {
  if (!album.identity || !album.publicKey?.length || !album.signature?.length ||
      !album.ipfsHashSignature?.length || !Number.isSafeInteger(album.version) || album.version < 1) return;
  try {
    validateCid(album.ipfsHash);
    const publicKey = publicKeyFromProtobuf(album.publicKey);
    const encoder = new TextEncoder();
    if (await publicKey.verify(encoder.encode(album.identity), album.signature) &&
        await publicKey.verify(encoder.encode(`${album.ipfsHash}@${album.version}`), album.ipfsHashSignature)) {
      return publicKey.toCID().toString();
    }
  } catch { /* A malformed key or signature cannot establish identity. */ }
}

/** Reads only the publication directory obtained through verified IPNS and CID reads. */
export class PublicationReader {
  private readonly verifiedSources = new WeakSet<PublicationSource>();
  private readonly sourceIcons = new WeakMap<PublicationSource, Blob>();
  private readonly verifiedAlbums = new WeakSet<PublicAlbum>();
  private readonly artwork = createArtworkCache();
  private readonly verifiedScenes = new WeakMap<PublicScene, string>();
  private readonly nativeAccesses = new WeakMap<PublicScene, NativeSceneAccess>();
  private readonly nativeTestSources: ReadonlySet<string>;
  private readonly productionSourceAllowed?: (name: string) => boolean;
  private readonly decodeScenePackets?: NativeTestReaderOptions['decodeScenePackets'];

  constructor(private readonly network: PublicationNetwork, native?: NativeReaderOptions) {
    this.nativeTestSources = new Set(native && 'nativeTestSourceNames' in native ? native.nativeTestSourceNames.map(canonicalSource) : []);
    this.productionSourceAllowed = native && 'sourceAllowed' in native ? native.sourceAllowed : undefined;
    this.decodeScenePackets = native?.decodeScenePackets;
  }

  private requireSource(name: string) {
    if (this.productionSourceAllowed && !this.productionSourceAllowed(name)) {
      throw new Error('Source is not in the current signed catalog.');
    }
  }

  async readSource(sourceName: string, signal?: AbortSignal, previous?: PublicationSource): Promise<PublicationSource> {
    sourceName = canonicalSource(sourceName);
    this.requireSource(sourceName);
    const signedPath = await this.network.resolveName(sourceName, { signal });
    signal?.throwIfAborted();
    this.requireSource(sourceName);
    if (previous && this.verifiedSources.has(previous) &&
        previous.sourceName === sourceName && previous.signedPath === signedPath) return previous;
    const bytes = await this.network.readFile(signedPath, { maxBytes: maxMetadataBytes, signal });
    this.requireSource(sourceName);
    const source = sourceType.toObject(sourceType.decode(bytes), { arrays: true });
    const sourceTagIds = tagIds(source.tagIds);
    if (sourceTagIds.includes(restrictedTagId)) throw new Error('Source is restricted.');
    const manifests = (source.manifests as Record<string, unknown>[]).flatMap((manifest) => {
      try {
        if (canonicalSource(stringField(manifest.sourceAddress)) !== sourceName) return [];
        const metaIpfsHash = validateCid(stringField(manifest.metaIpfsHash));
        let extendIpfsHash: string | undefined;
        try {
          if (stringField(manifest.extendIpfsHash)) extendIpfsHash = validateCid(stringField(manifest.extendIpfsHash));
        } catch { /* Malformed optional statistics are not evidence against verified metadata. */ }
        return [{ metaIpfsHash, extendIpfsHash, albumNum: manifest.albumNum, sceneNum: manifest.sceneNum }];
      } catch {
        return [];
      }
    });
    const total = (key: 'albumNum' | 'sceneNum'): number | undefined => {
      if (!manifests.length) return undefined;
      let sum = 0;
      for (const manifest of manifests) {
        const count = manifest[key];
        if (typeof count !== 'number' || !Number.isSafeInteger(count) || count < 0) return undefined;
        sum += count;
        if (!Number.isSafeInteger(sum)) return undefined;
      }
      return sum;
    };
    const result = {
      sourceName,
      signedPath,
      name: stringField(source.name),
      publisherName: stringField(source.publisherName),
      description: stringField(source.description),
      manifests: manifests.map(({metaIpfsHash,extendIpfsHash}) => Object.freeze({metaIpfsHash,...(extendIpfsHash ? {extendIpfsHash} : {})})),
      tagIds: sourceTagIds,
      tags: localizedTags(source.tags),
      filters: sourceFilters(source.filters),
      albumCount: total('albumNum'),
      sceneCount: total('sceneNum'),
      giftAdvertisements: giftAdvertisements(source.giftAdvertisement),
    };
    Object.freeze(result.manifests);
    Object.freeze(result);
    this.verifiedSources.add(result);
    const icon = publicImage(source.iconBytes);
    if (icon) this.sourceIcons.set(result, icon);
    return result;
  }

  /** The icon is embedded in the current signed Source itself. */
  readSourceIcon(source: PublicationSource): Blob | undefined {
    this.requireSource(source.sourceName);
    return this.sourceIcons.get(source);
  }

  clearArtwork() { this.artwork.clear(); }

  // Recheck the current policy on hits as well as loads. No private scene data
  // or authorization packet enters this cache.
  private async readArtwork(source: string, key: string, signal: AbortSignal | undefined,
      read: (signal: AbortSignal) => Promise<Blob | undefined>) {
    this.requireSource(source);
    const image = await this.artwork.read(source + '/' + key, signal, read);
    signal?.throwIfAborted();
    this.requireSource(source);
    return image;
  }

  /** Reads only standalone public album metadata images, never scene bodies. */
  async readAlbumCover(album: PublicAlbum, signal?: AbortSignal): Promise<Blob | undefined> {
    if (!this.verifiedAlbums.has(album)) throw new Error('Album must be verified before reading its cover.');
    return this.readArtwork(album.sourceName, 'cover/' + album.ipfsHash, signal, active => this.loadCover(album, active));
  }

  private async loadCover(album: PublicAlbum, signal: AbortSignal) {
    let failure: unknown;
    for (const name of ['crop_thumbnail', 'thumbnail']) {
      signal?.throwIfAborted();
      try {
        const bytes = await this.network.readFile(`/ipfs/${album.ipfsHash}/${name}`, {
          maxBytes: maxThumbnailBytes, signal,
        });
        signal?.throwIfAborted();
        const image = publicImage(bytes);
        if (image) return image;
      } catch (error) {
        signal?.throwIfAborted();
        if (retryableArtwork(error)) failure = error;
      } finally {
        this.requireSource(album.sourceName);
      }
    }
    if (failure) throw failure;
    return undefined;
  }

  async readAlbums(source: PublicationSource, metaIpfsHash: string, signal?: AbortSignal): Promise<PublicAlbum[]> {
    this.requireSource(source.sourceName);
    const manifest = source.manifests.find((entry) => entry.metaIpfsHash === metaIpfsHash);
    if (!this.verifiedSources.has(source) || !manifest) {
      throw new Error('Manifest is not part of a verified publication.');
    }
    const bytes = await this.network.readFile(validateCid(metaIpfsHash), { maxBytes: maxMetadataBytes, signal });
    const albums = albumsType.toObject(albumsType.decode(bytes), { arrays: true, longs: String }).albums as AlbumWire[];
    const allowed = [];
    const identities = new Set<string>();
    for (const album of albums) {
      let systemTagIds: readonly number[];
      try { systemTagIds = tagIds(album.systemTagIds); }
      catch { continue; } // Unknown classification must not expose this album or its images.
      if (systemTagIds.includes(restrictedTagId)) continue;
      const signer = await albumSigner(album);
      if (!signer) throw new Error('Album publication signature is invalid.');
      if (identities.has(album.identity)) throw new Error('Duplicate album identity.');
      identities.add(album.identity);
      allowed.push({album,signer,systemTagIds});
    }
    const ratings = allowed.length && manifest.extendIpfsHash
      ? await this.readAlbumRatings(manifest.extendIpfsHash, signal)
      : new Map<string, PublishedAlbumRating>();
    this.requireSource(source.sourceName);
    const result: PublicAlbum[] = [];
    for (const {album,signer,systemTagIds} of allowed) {
      const entry: PublicAlbum = Object.freeze({
        identity: album.identity,
        signer,
        ipfsHash: validateCid(album.ipfsHash),
        name: stringField(album.name),
        version: album.version,
        sceneNum: numberField(album.sceneNum),
        thumbnailPath: `/ipfs/${validateCid(album.ipfsHash)}/thumbnail`,
        sourceName: source.sourceName,
        systemTagIds,
        customTagKeys: stringList(album.customTagKeys),
        sizeBytes: optionalNonnegativeNumber(album.size, true),
        publisherRating: optionalNonnegativeNumber(album.baseRating, true, 5),
        firstPublishedTimestamp: optionalNonnegativeNumber(album.firstPublishedTimestamp),
        publishedTimestamp: optionalNonnegativeNumber(album.publishedTimestamp),
        ...ratings.get(album.identity),
      });
      this.verifiedAlbums.add(entry);
      result.push(entry);
    }
    return result;
  }

  private async readAlbumRatings(hash: string, signal?: AbortSignal): Promise<Map<string, PublishedAlbumRating>> {
    const entries = new Map<string, PublishedAlbumRating>();
    try {
      signal?.throwIfAborted();
      const bytes = await this.network.readFile(hash, {maxBytes: maxMetadataBytes, signal});
      signal?.throwIfAborted();
      const albums = albumExtendType.toObject(albumExtendType.decode(bytes), {arrays: true, longs: String}).albums as Record<string, unknown>[];
      const duplicates = new Set<string>();
      for (const album of albums) {
        const identity = stringField(album.identity);
        if (!identity || duplicates.has(identity)) continue;
        if (entries.has(identity)) {
          entries.delete(identity);
          duplicates.add(identity);
          continue;
        }
        entries.set(identity,{
          rating: optionalNonnegativeNumber(album.rating, false, 5),
          ratingNum: optionalNonnegativeNumber(album.ratingNum, true),
          weight: optionalNonnegativeNumber(album.weight),
          totalRating: optionalNonnegativeNumber(album.totalRating, true),
          sceneRatingNumSum: optionalNonnegativeNumber(album.sceneRatingNumSum, true),
          sceneTotalRatingSum: optionalNonnegativeNumber(album.sceneTotalRatingSum, true),
        });
      }
    } catch {
      signal?.throwIfAborted();
      return new Map();
    }
    return entries;
  }

  /** Only the native publicly displayed thumbnail frame, not any protected asset values. */
  async readSceneThumbnail(scene: PublicScene, signal?: AbortSignal): Promise<Blob | undefined> {
    const sourceName = this.verifiedScenes.get(scene);
    if (!sourceName) throw new Error('Scene must be verified before reading its thumbnail.');
    return this.readArtwork(sourceName, 'scene/' + scene.ipfsHash, signal, active => this.loadThumbnail(scene, sourceName, active));
  }

  private async loadThumbnail(scene: PublicScene, sourceName: string, signal: AbortSignal) {
    const network = this.network;
    if (!network.readFileRange) return undefined;
    const range = network.readFileRange.bind(network);
    const path = `/ipfs/${scene.ipfsHash}/sharing_box.hive`;
    let failure: unknown;
    try {
      const bytes = await readThumbnailFrame(async (offset, length) => {
        signal?.throwIfAborted();
        this.requireSource(sourceName);
        try {
          return await range(path, {offset, length, signal});
        } catch (error) {
          if (retryableArtwork(error)) failure = error;
          throw error;
        }
      });
      signal?.throwIfAborted();
      const image = publicImage(bytes);
      return image?.type === 'image/gif' ? undefined : image;
    } catch {
      signal?.throwIfAborted();
      if (failure) throw failure;
      return undefined; // Missing or malformed optional thumbnail.
    } finally {
      this.requireSource(sourceName);
    }
  }

  createNativeSceneAccess(scene: PublicScene): NativeSceneAccess {
    const access = this.nativeAccesses.get(scene);
    if (!access) throw new Error('Native access is unavailable outside a verified authorized source.');
    this.requireSource(access.sourceAddress);
    return access;
  }

  async readScenes(album: PublicAlbum, signal?: AbortSignal): Promise<PublicScene[]> {
    if (!this.verifiedAlbums.has(album)) throw new Error('Album must be verified before reading its scenes.');
    this.requireSource(album.sourceName);
    const bytes = await this.network.readFile(`/ipfs/${album.ipfsHash}/scene_meta_list`, { maxBytes: maxMetadataBytes, signal });
    const scenes = scenesType.toObject(scenesType.decode(bytes), { defaults: true, arrays: true }).scenes as Record<string, unknown>[];
    this.requireSource(album.sourceName);
    const packets = (this.productionSourceAllowed || this.nativeTestSources.has(album.sourceName))
      ? this.decodeScenePackets?.(bytes) : undefined;
    const identities = new Set<string>();
    return scenes.map((scene) => {
      const identity = stringField(scene.identity);
      if (!identity || identities.has(identity) || numberField(scene.version) < 1) {
        throw new Error('Invalid or duplicate scene metadata.');
      }
      identities.add(identity);
      const dimensions = scene.thumbnailSize as Record<string, unknown> | undefined;
      const width = numberField(dimensions?.width);
      const height = numberField(dimensions?.height);
      const thumbnailSize = width > 0 && height > 0 ? Object.freeze({width, height}) : undefined;
      const kind = typeof scene.type === 'number' && Number.isSafeInteger(scene.type) ? scene.type : -1;
      // Older directories omit the size. The protected file tree is always
      // checked independently, even if this early warning was absent.
      // Only ordinary attachment galleries materialize their files in memory.
      const tooLarge = kind === 1 && Number(scene.attachmentSize) > maxAttachmentBytes;
      const entry = Object.freeze({
        identity,
        ipfsHash: validateCid(stringField(scene.ipfsHash)),
        version: numberField(scene.version),
        kind,
        bookmark: stringField(scene.bookmark),
        actionNum: numberField(scene.actionNum),
        ...(thumbnailSize ? {thumbnailSize} : {}),
        ...(tooLarge ? {attachmentTooLarge:true} : {}),
      });
      this.verifiedScenes.set(entry, album.sourceName);
      const packet = packets?.get(identity);
      if (!tooLarge && [0, 1, 2, 3].includes(kind) && packet) {
        const access = Object.freeze({sourceAddress: album.sourceName, sceneIdentity: entry.identity, sceneEncryptionData: packet, sceneIpfsHash: entry.ipfsHash, sceneKind: entry.kind});
        verifiedNativeAccesses.set(access, () => this.productionSourceAllowed?.(access.sourceAddress) ?? true);
        this.nativeAccesses.set(entry, access);
      }
      return entry;
    });
  }
}

export function createPublicationReader(network: PublicationNetwork, native?: NativeReaderOptions): PublicationReader {
  return new PublicationReader(network, native);
}
