import { describe, expect, it, vi } from 'vitest';
import { readFile } from 'node:fs/promises';
import { generateKeyPair, publicKeyToProtobuf } from '@libp2p/crypto/keys';
import { base36 } from 'multiformats/bases/base36';
import { CID } from 'multiformats/cid';
import { sha256 } from 'multiformats/hashes/sha2';
import { Root, parse } from 'protobufjs';
import { PublicationReader, isNativeSceneAccess } from '../../src/catalog/publications';
import { decodeScenePackets, loadNativeScene } from '../../src/media/native-scene';
import { UnsupportedMediaError } from '../../src/media/native-assets';
import { attachmentDirectory } from '../../src/media/attachments';
import type { VideoType } from '../../src/media/video-range';
import { abortScope } from '../../src/network/abort-scope';
import baseProto from '../../src/content/schema/common/base.proto?raw';
import filterProto from '../../src/content/schema/album/filter.proto?raw';
import fileTreeProto from '../../src/content/schema/album/file_tree.proto?raw';
import albumProto from '../../src/content/schema/album/album.proto?raw';
import commonProto from '../../src/content/schema/p2p/common.proto?raw';
import sourceProto from '../../src/content/schema/p2p/source.proto?raw';

const proto = new Root();
for (const schema of [baseProto, filterProto, albumProto, commonProto, sourceProto, fileTreeProto]) parse(schema, proto);
proto.resolveAll();
const encoder = new TextEncoder();
const cid = async (label: string) => CID.createV1(0x55, await sha256.digest(encoder.encode(label))).toString();

async function fixture(tampered = false, legacyAlbum = false, nativePrefix = false, nativeKind = 0, attachmentSize = 0) {
  const key = await generateKeyPair('Ed25519');
  const sourceName = key.publicKey.toCID().toString(base36);
  const foreignName = (await generateKeyPair('Ed25519')).publicKey.toCID().toString(base36);
  const [sourceCid, manifestCid, foreignManifest, rawAlbumCid, sceneCid] =
    await Promise.all(['source','manifest','foreign-manifest','album','scene'].map(cid));
  const albumCid = legacyAlbum ? CID.createV0(await sha256.digest(encoder.encode('album'))).toString() : rawAlbumCid;
  const canonicalAlbumCid = CID.parse(albumCid).toV1().toString();
  const albumWireHash = nativePrefix ? `/ipfs/${albumCid}` : albumCid;
  const wireRoot = (value: string) => nativePrefix ? `/ipfs/${value}` : value;
  const icon = await readFile(new URL('./fixtures/source-icon.jpg', import.meta.url));
  const cover = await readFile(new URL('./fixtures/cover.jpg', import.meta.url));
  const crop = await readFile(new URL('./fixtures/crop-thumbnail.jpg', import.meta.url));
  const sharing = await readFile(new URL('./fixtures/public-thumbnail.hive', import.meta.url));
  const type = (name: string) => proto.lookupType(name);
  const album = {
    publicKey: publicKeyToProtobuf(key.publicKey),
    identity: 'synthetic-album',
    signature: await key.sign(encoder.encode('synthetic-album')),
    ipfsHash: albumWireHash,
    ipfsHashSignature: await key.sign(encoder.encode(`${albumWireHash}@2`)),
    version: tampered ? 3 : 2,
    name: 'Synthetic album',
    sceneNum: 2,
  };
  const signedPath = `/ipfs/${sourceCid}`;
  const resources = new Map<string, Uint8Array>([
    [signedPath,type('p2p.Source').encode({
      name:'Test publisher',publisherName:'Test owner',iconBytes:icon,
      manifests:[{sourceAddress:`/ipns/${sourceName}`,metaIpfsHash:wireRoot(manifestCid),albumNum:1,sceneNum:2},
        {sourceAddress:sourceName,metaIpfsHash:`/ipfs/${foreignManifest}/child`},
        {sourceAddress:foreignName,metaIpfsHash:foreignManifest}],
    }).finish()],
    [manifestCid,type('album.AlbumMetaList').encode({albums:[album]}).finish()],
    [`/ipfs/${canonicalAlbumCid}/scene_meta_list`,type('album.SceneMetaList').encode({scenes:[
      {identity:'synthetic-scene',ipfsHash:wireRoot(sceneCid),version:1,type:nativeKind,attachmentSize,actionNum:2,bookmark:'Test',thumbnailSize:{width:384,height:384},encryptionDataBytes:new Uint8Array([1,2,3])},
      {identity:'synthetic-attachment',ipfsHash:foreignManifest,version:1,type:1},
    ]}).finish()],
    [`/ipfs/${canonicalAlbumCid}/thumbnail`,cover],
    [`/ipfs/${canonicalAlbumCid}/crop_thumbnail`,crop],
  ]);
  const network = {
    resolveName:vi.fn(async()=>signedPath),
    listDirectory:vi.fn(async(_path:string)=>['sharing_box.hive','data_box.hive'].map(name=>({name,cid:sceneCid,size:1n}))),
    readFile:vi.fn(async(path:string)=>{
      const data = resources.get(path);
      if (!data) throw new Error('Unexpected path');
      return data;
    }),
    readFileRange:vi.fn(async(path:string,options:{offset:number;length:number})=>{
      if (path!==`/ipfs/${sceneCid}/sharing_box.hive`) throw new Error('Unexpected scene range path');
      return new Uint8Array(sharing.subarray(options.offset,options.offset+options.length));
    }),
  };
  return {signer:key.publicKey.toCID().toString(),network,sourceName,foreignName,manifestCid,foreignManifest,albumCid,canonicalAlbumCid,sceneCid,icon,cover,crop};
}

describe('public publication metadata',()=>{
  it('resolves actual source identity and reads only its two-signature album and scenes',async()=>{
    const {signer,network,sourceName,manifestCid,foreignManifest,albumCid,sceneCid}=await fixture();
    const reader = new PublicationReader(network);
    const source = await reader.readSource(`/ipns/${sourceName}`);
    expect(network.resolveName).toHaveBeenCalledWith(sourceName,{signal:undefined});
    expect(source).toMatchObject({name:'Test publisher',publisherName:'Test owner',manifests:[{metaIpfsHash:manifestCid}],albumCount:1,sceneCount:2});
    await expect(reader.readAlbums(source,foreignManifest)).rejects.toThrow('verified publication');
    const [album]=await reader.readAlbums(source,manifestCid);
    expect(album).toMatchObject({signer,ipfsHash:albumCid,name:'Synthetic album',version:2,thumbnailPath:`/ipfs/${albumCid}/thumbnail`});
    const scenes=await reader.readScenes(album);
    expect(scenes[0]).toEqual({identity:'synthetic-scene',ipfsHash:sceneCid,version:1,kind:0,bookmark:'Test',actionNum:2,thumbnailSize:{width:384,height:384}});
    await expect(reader.readScenes({...album})).rejects.toThrow('verified');
    await expect(reader.readAlbums({...source},manifestCid)).rejects.toThrow('verified publication');
    expect(network.readFile).toHaveBeenCalledTimes(3);
  });

  it('reports only complete, owner-scoped source measurements in the signed wire snapshot', async () => {
    const {network,sourceName,foreignName,manifestCid,foreignManifest}=await fixture();
    const reader=new PublicationReader(network);
    const type=proto.lookupType('p2p.Source');
    const page={sourceAddress:sourceName,metaIpfsHash:manifestCid,size:4096,albumNum:12,sceneNum:95};
    const other={...page,metaIpfsHash:foreignManifest};
    const read=(manifests:object[],publishedTimestamp?:number)=>{
      network.readFile.mockResolvedValueOnce(type.encode({publishedTimestamp,manifests}).finish());
      return reader.readSource(sourceName);
    };
    const valid=await read([page,{...page,metaIpfsHash:'/ipfs/'+manifestCid},
      {...other,sourceAddress:foreignName}],1700000000.5);
    expect(valid).toMatchObject({sizeBytes:4096,albumCount:12,sceneCount:95,publishedTimestamp:1700000000.5});
    expect(valid.manifests).toHaveLength(1);
    // Proto3 drops zero-valued scalar fields, including the epoch sentinel.
    expect(await read([{...page,size:0}],0)).toMatchObject({sizeBytes:undefined,publishedTimestamp:undefined});
    expect(await read([page,other])).toMatchObject({sizeBytes:8192,publishedTimestamp:undefined});
    expect(await read([page,{...other,size:undefined}])).toMatchObject({sizeBytes:undefined,albumCount:24});
    expect(await read([page,{...other,size:Number.MAX_SAFE_INTEGER}])).toMatchObject({sizeBytes:undefined});
    for (const invalid of [-1,Infinity,NaN,8640000000001]) {
      expect(await read([{...page,size:-1}],invalid)).toMatchObject({sizeBytes:undefined,publishedTimestamp:undefined});
    }
  });

  it('keeps positive scene measurements separate and hides unknown values without relaxing attachment limits',async()=>{
    const {network,sourceName,manifestCid,sceneCid}=await fixture();
    const reader=new PublicationReader(network);
    const [album]=await reader.readAlbums(await reader.readSource(sourceName),manifestCid);
    const base={ipfsHash:sceneCid,version:1,type:1};
    network.readFile.mockResolvedValueOnce(proto.lookupType('album.SceneMetaList').encode({scenes:[
      {...base,identity:'measured',actionNum:2,materialNum:7,size:2048,attachmentSize:2**32},
      {...base,identity:'absent'},
      {...base,identity:'zero',actionNum:0,materialNum:0,size:0,attachmentSize:0},
      {...base,identity:'invalid',actionNum:-1,materialNum:-1,size:-1,attachmentSize:2**53},
    ]}).finish());
    const [measured,absent,zero,invalid]=await reader.readScenes(album);
    expect(measured).toMatchObject({actionNum:2,materialNum:7,sizeBytes:2048,attachmentSizeBytes:2**32});
    for (const scene of [absent,zero,invalid]) {
      expect(scene.actionNum).toBe(0);
      expect(scene.materialNum).toBeUndefined();
      expect(scene.sizeBytes).toBeUndefined();
      expect(scene.attachmentSizeBytes).toBeUndefined();
    }
    expect(invalid.attachmentTooLarge).toBe(true);
    expect(network.readFile).toHaveBeenCalledTimes(3);
    expect(network.listDirectory).not.toHaveBeenCalled();
    expect(network.readFileRange).not.toHaveBeenCalled();
  });

  it('retains the early limit for bulk attachments while videos can be read in ranges',async()=>{
    const limit=32*1024*1024;
    for (const kind of [1,2]) for (const size of [limit,limit+1,5*1024*1024*1024]) {
      const {network,sourceName,manifestCid}=await fixture(false,false,false,kind,size);
      const reader=new PublicationReader(network,{nativeTestSourceNames:[sourceName],decodeScenePackets});
      const [album]=await reader.readAlbums(await reader.readSource(sourceName),manifestCid);
      const [scene]=await reader.readScenes(album);
      if (kind===2 || size===limit) expect(reader.createNativeSceneAccess(scene).sceneKind).toBe(kind);
      else {
        expect(scene.attachmentTooLarge).toBe(true);
        expect(()=>reader.createNativeSceneAccess(scene)).toThrow('outside');
      }
      expect(network.readFile).toHaveBeenCalledTimes(3);
    }
  });

  it('rejects a tampered version with no scene reads',async()=>{
    const {network,sourceName,manifestCid}=await fixture(true);
    const reader=new PublicationReader(network);
    const source=await reader.readSource(sourceName);
    await expect(reader.readAlbums(source,manifestCid)).rejects.toThrow('signature');
    expect(network.readFile).toHaveBeenCalledTimes(2);
  });

  it('verifies the original native CIDv0 signature but binds access to the same canonical CIDv1 identity',async()=>{
    const {network,sourceName,manifestCid,canonicalAlbumCid,sceneCid}=await fixture(false,true);
    const reader=new PublicationReader(network,{nativeTestSourceNames:[sourceName],decodeScenePackets});
    const source=await reader.readSource(sourceName);
    const [album]=await reader.readAlbums(source,manifestCid);
    const [scene]=await reader.readScenes(album);
    expect(album.ipfsHash).toBe(canonicalAlbumCid);
    expect(reader.createNativeSceneAccess(scene).sceneIpfsHash).toBe(sceneCid);
  });

  it('accepts native root-only /ipfs references after checking the original signed string',async()=>{
    const {network,sourceName,manifestCid,canonicalAlbumCid,foreignManifest,sceneCid}=await fixture(false,true,true);
    const reader=new PublicationReader(network,{nativeTestSourceNames:[sourceName],decodeScenePackets});
    const source=await reader.readSource(sourceName);
    expect(source.manifests).toEqual([{metaIpfsHash:manifestCid}]);
    await expect(reader.readAlbums(source,foreignManifest)).rejects.toThrow('verified');
    const [album]=await reader.readAlbums(source,manifestCid);
    const [scene]=await reader.readScenes(album);
    expect(album.ipfsHash).toBe(canonicalAlbumCid);
    expect(scene.ipfsHash).toBe(sceneCid);
    expect(reader.createNativeSceneAccess(scene).sceneIpfsHash).toBe(sceneCid);
  });

  it('distinguishes transport failures from absent or malformed optional images', async () => {
    const {network,sourceName,manifestCid}=await fixture();
    const reader=new PublicationReader(network);
    const source=await reader.readSource(sourceName);
    const [album]=await reader.readAlbums(source,manifestCid);
    const [scene]=await reader.readScenes(album);
    const absent=Object.assign(new Error('missing'),{name:'NotFoundError'});
    const timeout=new DOMException('offline','TimeoutError');
    network.readFile.mockRejectedValueOnce(absent).mockRejectedValueOnce(absent);
    await expect(reader.readAlbumCover(album)).resolves.toBeUndefined();
    network.readFile.mockRejectedValueOnce(timeout).mockRejectedValueOnce(absent);
    await expect(reader.readAlbumCover(album)).rejects.toBe(timeout);
    network.readFileRange.mockRejectedValueOnce(timeout).mockRejectedValueOnce(absent).mockResolvedValueOnce(new Uint8Array([1]));
    await expect(reader.readSceneThumbnail(scene)).rejects.toBe(timeout);
    await expect(reader.readSceneThumbnail(scene)).resolves.toBeUndefined();
    await expect(reader.readSceneThumbnail(scene)).resolves.toBeUndefined();
  });

  it('shares the eight MiB preview budget and refills only the original signed source path',async()=>{
    const {network,sourceName,manifestCid,icon}=await fixture();
    const reader=new PublicationReader(network);
    const first=await reader.readSource(sourceName);
    const [album]=await reader.readAlbums(first,manifestCid);
    // A 2 MiB preview plus its offline copy weighs 4 MiB. Two fill the whole cache.
    const large=new Uint8Array(2*1024*1024);
    large.set(icon);
    const packet=proto.lookupType('p2p.Source').encode({iconBytes:large}).finish();
    const nextPath='/ipfs/'+await cid('next-source');
    network.resolveName.mockResolvedValueOnce(nextPath).mockResolvedValueOnce(nextPath);
    network.readFile.mockResolvedValueOnce(packet).mockResolvedValueOnce(packet).mockResolvedValueOnce(large);
    const next=await reader.readSource(sourceName);
    const duplicate=await reader.readSource(sourceName);
    expect((await reader.readAlbumCover(album))?.size).toBe(large.length);
    network.readFile.mockClear();
    network.resolveName.mockClear();
    const current=await reader.readSourceIcon(next);
    expect(current?.size).toBe(large.length);
    expect(await reader.readSourceIcon(duplicate)).toBe(current);
    expect(network.readFile).not.toHaveBeenCalled();
    const [a,b]=await Promise.all([reader.readSourceIcon(first),reader.readSourceIcon(first)]);
    expect(a?.size).toBe(icon.length);
    expect(b).toBe(a);
    expect(network.readFile).toHaveBeenCalledExactlyOnceWith(first.signedPath,{maxBytes:8*1024*1024,signal:expect.any(AbortSignal)});
    expect(network.resolveName).not.toHaveBeenCalled();
  });

  it('counts offline copies when priming spare space and refills a skipped icon on demand',async()=>{
    const {network,sourceName,icon}=await fixture();
    const reader=new PublicationReader(network);
    const first=await reader.readSource(sourceName);
    const large=new Uint8Array(2*1024*1024);
    large.set(icon);
    const packet=proto.lookupType('p2p.Source').encode({iconBytes:large}).finish();
    const summary=async(label:string)=>{
      const name=(await generateKeyPair('Ed25519')).publicKey.toCID().toString(base36);
      network.resolveName.mockResolvedValueOnce('/ipfs/'+await cid(label));
      network.readFile.mockResolvedValueOnce(packet);
      return reader.readSource(name,undefined,undefined,undefined,'if-space');
    };
    const accepted=await summary('fits');
    const skipped=await summary('over-budget');
    network.readFile.mockClear();
    expect((await reader.readSourceIcon(first))?.size).toBe(icon.length);
    expect(network.readFile).not.toHaveBeenCalled();
    expect((await reader.readSourceIcon(accepted))?.size).toBe(large.length);
    expect(network.readFile).not.toHaveBeenCalled();
    network.readFile.mockResolvedValueOnce(packet);
    expect((await reader.readSourceIcon(skipped))?.size).toBe(large.length);
    expect(network.readFile).toHaveBeenCalledExactlyOnceWith(skipped.signedPath,{maxBytes:8*1024*1024,signal:expect.any(AbortSignal)});
  });

  it('never refetches empty or invalid source icons',async()=>{
    const {network,sourceName}=await fixture();
    const reader=new PublicationReader(network);
    for (const iconBytes of [undefined,new Uint8Array([1,2,3])]) {
      network.readFile.mockResolvedValueOnce(proto.lookupType('p2p.Source').encode({iconBytes}).finish());
      const source=await reader.readSource(sourceName);
      reader.clearArtwork();
      expect(await reader.readSourceIcon(source)).toBeUndefined();
      expect(await reader.readSourceIcon(source)).toBeUndefined();
    }
    expect(network.readFile).toHaveBeenCalledTimes(2);
  });

  it('isolates departing icon consumers and prevents late priming or refills after clearing',async()=>{
    const {network,sourceName}=await fixture();
    const reader=new PublicationReader(network);
    const loading=reader.readSource(sourceName);
    reader.clearArtwork();
    const source=await loading;
    const controller=new AbortController();
    const one=reader.readSourceIcon(source,controller.signal);
    const two=reader.readSourceIcon(source);
    controller.abort();
    await expect(one).rejects.toMatchObject({name:'AbortError'});
    await expect(two).resolves.toBeInstanceOf(Blob);
    expect(network.readFile).toHaveBeenCalledTimes(2);
    reader.clearArtwork();
    const late=reader.readSourceIcon(source);
    reader.clearArtwork();
    await expect(late).rejects.toMatchObject({name:'AbortError'});
    await expect(reader.readSourceIcon(source)).resolves.toBeInstanceOf(Blob);
    expect(network.readFile).toHaveBeenCalledTimes(4);
  });

  it('drops a revoked source refill before caching even if transport still completes',async()=>{
    const {network,sourceName}=await fixture();
    let allowed=true;
    const reader=new PublicationReader(network,{sourceAllowed:()=>allowed,decodeScenePackets});
    const source=await reader.readSource(sourceName);
    reader.clearArtwork();
    const pending=reader.readSourceIcon(source);
    allowed=false;
    await expect(pending).rejects.toThrow('current signed catalog');
    allowed=true;
    await expect(reader.readSourceIcon(source)).resolves.toBeInstanceOf(Blob);
    expect(network.readFile).toHaveBeenCalledTimes(3);
  });

  it('loads verified public source/album images and only the public scene thumbnail lazily',async()=>{
    const {network,sourceName,manifestCid,albumCid,icon,crop,cover,sceneCid}=await fixture();
    const reader=new PublicationReader(network);
    const source=await reader.readSource(sourceName);
    expect(await reader.readSourceIcon({...source})).toBeUndefined();
    const image=await reader.readSourceIcon(source);
    expect(image?.type).toBe('image/jpeg');
    expect(await reader.readSourceIcon(source)).toBe(image);
    expect(new Uint8Array(await image!.arrayBuffer())).toEqual(new Uint8Array(icon));
    const [album]=await reader.readAlbums(source,manifestCid);
    const [scene]=await reader.readScenes(album);
    expect(network.readFile).toHaveBeenCalledTimes(3);
    expect(network.readFileRange).not.toHaveBeenCalled();
    const blob = await reader.readAlbumCover(album);
    expect(await reader.readAlbumCover(album)).toBe(blob);
    expect(network.readFile).toHaveBeenCalledTimes(4);
    expect(new Uint8Array(await blob!.arrayBuffer())).toEqual(new Uint8Array(crop));
    expect(network.readFile).toHaveBeenLastCalledWith(`/ipfs/${albumCid}/crop_thumbnail`,{maxBytes:2*1024*1024,signal:expect.any(AbortSignal)});
    await expect(reader.readAlbumCover({...album})).rejects.toThrow('verified');
    const controller = new AbortController();controller.abort();
    await expect(reader.readAlbumCover(album,controller.signal)).rejects.toThrow();
    reader.clearArtwork();
    network.readFile.mockImplementationOnce(async()=>new TextEncoder().encode('bad crop'));
    network.readFile.mockImplementationOnce(async()=>cover);
    const fallback=await reader.readAlbumCover(album);
    expect(new Uint8Array(await fallback!.arrayBuffer())).toEqual(new Uint8Array(cover));
    expect(network.readFile).toHaveBeenLastCalledWith(`/ipfs/${albumCid}/thumbnail`,{maxBytes:2*1024*1024,signal:expect.any(AbortSignal)});
    await expect(reader.readSceneThumbnail({...scene})).rejects.toThrow('verified');
    const thumb=await reader.readSceneThumbnail(scene);
    const ranges=network.readFileRange.mock.calls.length;
    expect(await reader.readSceneThumbnail(scene)).toBe(thumb);
    expect(network.readFileRange).toHaveBeenCalledTimes(ranges);
    expect(new Uint8Array(await thumb!.arrayBuffer())).toEqual(new Uint8Array(crop));
    expect(network.readFileRange.mock.calls.every(([path])=>path===`/ipfs/${sceneCid}/sharing_box.hive`)).toBe(true);
    expect(network.readFile.mock.calls.some(([path])=>/sharing_box|data_box|attachment/.test(path))).toBe(false);
  });

});

describe('explicit native fixture authorization',()=>{
  it('never exposes opaque packets in ordinary public or unrelated-source mode',async()=>{
    const {network,sourceName,foreignName,manifestCid}=await fixture();
    const ordinary=new PublicationReader(network);
    const source=await ordinary.readSource(sourceName);
    const [album]=await ordinary.readAlbums(source,manifestCid);
    const [scene]=await ordinary.readScenes(album);
    expect(()=>ordinary.createNativeSceneAccess(scene)).toThrow('outside');
    expect(JSON.stringify(scene)).not.toContain('encryptionData');
    const decode=vi.fn(decodeScenePackets);
    const unrelated=new PublicationReader(network,{nativeTestSourceNames:[foreignName],decodeScenePackets:decode});
    const otherSource=await unrelated.readSource(sourceName);
    const [otherAlbum]=await unrelated.readAlbums(otherSource,manifestCid);
    const [otherScene]=await unrelated.readScenes(otherAlbum);
    expect(decode).not.toHaveBeenCalled();
    expect(()=>unrelated.createNativeSceneAccess(otherScene)).toThrow('outside');
  });

  it.each([-1, 99])('does not grant native access to unknown original scene type %s',async(kind)=>{
    const {network,sourceName,manifestCid}=await fixture(false,false,false,kind);
    const reader=new PublicationReader(network,{nativeTestSourceNames:[sourceName],decodeScenePackets});
    const source=await reader.readSource(sourceName);
    const [album]=await reader.readAlbums(source,manifestCid);
    const [scene]=await reader.readScenes(album);
    expect(scene.kind).toBe(kind);
    expect(()=>reader.createNativeSceneAccess(scene)).toThrow('outside');
    expect(network.readFile).toHaveBeenCalledTimes(3);
  });

  it('invalidates previously verified metadata, thumbnails and native access when the current production source is revoked',async()=>{
    const {network,sourceName,manifestCid}=await fixture();
    let allowed=true;
    const reader=new PublicationReader(network,{sourceAllowed:name=>allowed && name===sourceName,decodeScenePackets});
    const source=await reader.readSource(sourceName);
    const [album]=await reader.readAlbums(source,manifestCid);
    const [scene]=await reader.readScenes(album);
    const access=reader.createNativeSceneAccess(scene);
    expect(access.sourceAddress).toBe(sourceName);
    await reader.readAlbumCover(album);
    await reader.readSceneThumbnail(scene);
    const ranges = network.readFileRange.mock.calls.length;
    allowed=false;
    expect(isNativeSceneAccess(access)).toBe(false);
    const authorize=vi.fn(async()=> '0123456789abcdef');
    await expect(loadNativeScene({network,authorize,access})).rejects.toThrow('provenance');
    expect(authorize).not.toHaveBeenCalled();
    await expect(reader.readSourceIcon(source)).rejects.toThrow('current signed catalog');
    await expect(reader.readSource(sourceName)).rejects.toThrow('current signed catalog');
    await expect(reader.readAlbums(source,manifestCid)).rejects.toThrow('current signed catalog');
    await expect(reader.readAlbumCover(album)).rejects.toThrow('current signed catalog');
    await expect(reader.readScenes(album)).rejects.toThrow('current signed catalog');
    await expect(reader.readSceneThumbnail(scene)).rejects.toThrow('current signed catalog');
    expect(()=>reader.createNativeSceneAccess(scene)).toThrow('current signed catalog');
    expect(network.resolveName).toHaveBeenCalledTimes(1);
    expect(network.readFile).toHaveBeenCalledTimes(4);
    expect(network.readFileRange).toHaveBeenCalledTimes(ranges);
  });

  it('binds the exact verified native scene packet and never reads its body when authorization is denied',async()=>{
    const {network,sourceName,manifestCid,sceneCid}=await fixture();
    const reader=new PublicationReader(network,{nativeTestSourceNames:[sourceName],decodeScenePackets});
    const source=await reader.readSource(sourceName);
    const [album]=await reader.readAlbums(source,manifestCid);
    const [scene,attachment]=await reader.readScenes(album);
    const access=reader.createNativeSceneAccess(scene);
    expect(access).toEqual({sourceAddress:sourceName,sceneIdentity:scene.identity,sceneIpfsHash:sceneCid,
      edition:JSON.stringify([album.identity,album.signer,album.ipfsHash,album.version,scene.version,scene.kind]),
      sceneEncryptionData:'AQID',sceneKind:0});
    expect(attachment.missingPacket).toBe(true);
    expect(scene.missingPacket).toBeUndefined();
    expect(isNativeSceneAccess(access)).toBe(true);
    expect(isNativeSceneAccess({...access})).toBe(false);
    expect(()=>reader.createNativeSceneAccess({...scene})).toThrow('outside');
    expect(()=>reader.createNativeSceneAccess(attachment)).toThrow('outside');
    const authorize=vi.fn(async()=>{ throw new Error('Native access denied.') });
    try {
      await expect(loadNativeScene({network,authorize,access:{...access}})).rejects.toThrow('provenance');
      expect(authorize).not.toHaveBeenCalled();
      await expect(loadNativeScene({network,authorize,access})).rejects.toThrow('denied');
      expect(authorize).toHaveBeenCalledExactlyOnceWith({sourceAddress:sourceName,sceneIdentity:scene.identity,sceneIpfsHash:sceneCid,kind:'scene',packet:'AQID'},undefined);
      expect(network.listDirectory).not.toHaveBeenCalled();
      expect(network.readFile).toHaveBeenCalledTimes(3);
      expect(network.readFile.mock.calls.some(([path])=>/sharing_box|data_box/.test(path))).toBe(false);
    } finally {
      vi.unstubAllGlobals();
    }
  });
  it('recovers a stalled directory once without replaying authorization or retrying cancellation',async()=>{
    const {network,sourceName,manifestCid,sceneCid}=await fixture();
    const reader=new PublicationReader(network,{nativeTestSourceNames:[sourceName],decodeScenePackets});
    const [album]=await reader.readAlbums(await reader.readSource(sourceName),manifestCid);
    const [scene]=await reader.readScenes(album);
    const access=reader.createNativeSceneAccess(scene);
    const authorize=vi.fn(async()=> '0123456789abcdef');
    const timeout=new AbortController();
    let cancelledWant=false;
    const listDirectory=vi.fn(async (_path:string,{signal}:{signal?:AbortSignal}={})=>{
      if (cancelledWant) throw Error('Reused cancelled Bitswap want');
      if (!timeout.signal.aborted) {
        timeout.abort(new DOMException('Timed out','TimeoutError'));
        cancelledWant=true;
        setTimeout(()=>{cancelledWant=false},10);
      }
      signal?.throwIfAborted();
      return [];
    });
    const options={network:{...network,listDirectory},authorize,access};
    const nativeTimeout=AbortSignal.timeout.bind(AbortSignal);
    const timer=vi.spyOn(AbortSignal,'timeout').mockImplementation(ms=>ms<30_000?timeout.signal:nativeTimeout(ms));
    try {
      await expect(loadNativeScene(options)).rejects.toThrow('Invalid native scene box directory');
      expect(authorize).toHaveBeenCalledOnce();
      expect(listDirectory.mock.calls.map(([path])=>path)).toEqual(Array(2).fill(`/ipfs/${sceneCid}`));
      const cancel=new AbortController();
      listDirectory.mockImplementationOnce(async()=>{setTimeout(()=>cancel.abort(),10);throw timeout.signal.reason});
      await expect(loadNativeScene({...options,signal:cancel.signal})).rejects.toThrow();
      expect(listDirectory).toHaveBeenCalledTimes(3);
      expect(network.readFile).toHaveBeenCalledTimes(3);
    } finally { timer.mockRestore() }
  });
  it.each(['backoff','in-flight','parent','success'] as const)('settles the authorized parallel Hive read as one operation on legacy signals: %s',async(mode)=>{
    vi.resetModules();
    const {PublicationReader:Reader}=await import('../../src/catalog/publications');
    const {loadNativeScene:load}=await import('../../src/media/native-scene');
    const {network,sourceName,manifestCid,sceneCid,icon}=await fixture();
    const reader=new Reader(network,{nativeTestSourceNames:[sourceName],decodeScenePackets});
    const source=await reader.readSource(sourceName);
    const [album]=await reader.readAlbums(source,manifestCid);
    const [scene]=await reader.readScenes(album);
    const access=reader.createNativeSceneAccess(scene);
    const sharing=new Uint8Array([1]), data=new Uint8Array([2]);
    const parent=new AbortController(), failure=new Error('Invalid sharing box'), cancelled=new Error('Reader left');
    const authorize=vi.fn(async()=> '0123456789abcdef');
    const decoder=vi.fn(()=>JSON.stringify({layout:'stack',actions:[{id:'0',bytes:Buffer.from(icon).toString('base64')}]}));
    class LegacyAbortSignal extends AbortSignal {}
    for (const name of ['any','timeout']) Object.defineProperty(LegacyAbortSignal,name,{value:undefined});
    vi.stubGlobal('AbortSignal',LegacyAbortSignal);
    vi.stubGlobal('navigator',{onLine:true});
    vi.stubGlobal('location',{origin:'http://127.0.0.1'});
    vi.stubGlobal('window',{decodeNativeTestScene:decoder,resolveNativeTestAttachment:vi.fn()});
    vi.stubGlobal('document',{createElement:()=>({}),head:{append:(script:{onload:()=>void})=>script.onload()}});
    vi.useFakeTimers();
    const signals:AbortSignal[]=[];
    let attempts=0;
    const read=vi.fn(async(path:string,{signal}:{signal?:AbortSignal})=>{
      const isSharing=path.endsWith('/sharing_box.hive');
      if (mode==='success') return isSharing?sharing:data;
      if (mode!=='parent' && isSharing) {
        await new Promise(resolve=>setTimeout(resolve,10));
        throw failure;
      }
      signals.push(signal!);
      if (!isSharing && mode==='backoff' && ++attempts===1) throw new DOMException('Transient sibling read','NetworkError');
      return new Promise<Uint8Array>((resolve,reject)=>{
        const cancel=()=>{clearTimeout(timer);reject(signal!.reason)};
        const timer=setTimeout(()=>{signal!.removeEventListener('abort',cancel);resolve(isSharing?sharing:data)},1000);
        signal!.addEventListener('abort',cancel,{once:true});
      });
    });
    const scope=abortScope(60_000,parent.signal);
    try {
      // Use the same ordering as the UI: the load exits its scope before the
      // owning scene recovery cancels the failed reader.
      const result=load({network:{...network,readFile:read},authorize,access,signal:scope.signal})
        .finally(()=>scope.dispose()).then(value=>({value}),error=>({error}));
      await vi.advanceTimersByTimeAsync(20);
      if(mode==='parent') parent.abort(cancelled);
      const outcome=await result;
      if(mode==='success') {
        expect(outcome).toMatchObject({value:{layout:'stack',actions:[{id:'0',media:{type:'image/jpeg'}}]}});
        expect(decoder).toHaveBeenCalledWith(sharing,data,'0123456789abcdef');
      } else {
        expect(outcome).toEqual({error:mode==='parent'?cancelled:failure});
        if(mode!=='parent') parent.abort(cancelled);
        expect(signals.length).toBeGreaterThan(0);
        expect(decoder).not.toHaveBeenCalled();
      }
      await vi.advanceTimersByTimeAsync(1_100);
      expect(read.mock.calls.map(([path])=>path)).toEqual([`/ipfs/${sceneCid}/sharing_box.hive`,`/ipfs/${sceneCid}/data_box.hive`]);
      expect(signals.every(signal=>signal.aborted)).toBe(true);
      expect(authorize).toHaveBeenCalledOnce();
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      scope.dispose();
      vi.useRealTimers();
      vi.unstubAllGlobals();
    }
  });
  it('accepts an absent material box only when the authorized directory proves it',async()=>{
    vi.resetModules();
    const image=new Blob([new Uint8Array([1,2,3])],{type:'image/png'});
    const decodeFrames=vi.fn(async()=>new Map([[0,image]]));
    vi.doMock('../../src/media/native-frame',()=>({decodeNativeFrames:decodeFrames}));
    const {PublicationReader:Reader}=await import('../../src/catalog/publications');
    const {loadNativeScene:load}=await import('../../src/media/native-scene');
    const {network,sourceName,manifestCid,sceneCid}=await fixture();
    const reader=new Reader(network,{nativeTestSourceNames:[sourceName],decodeScenePackets});
    const source=await reader.readSource(sourceName);
    const [album]=await reader.readAlbums(source,manifestCid);
    const [scene]=await reader.readScenes(album);
    const access=reader.createNativeSceneAccess(scene);
    const root=`/ipfs/${sceneCid}`;
    const sharing=new Uint8Array([1]), cipher=new Uint8Array([2]);
    const name='data_bg_64_64.mp4';
    const entry=(name:string)=>({name,cid:sceneCid,size:1n});
    const decode=vi.fn(()=>JSON.stringify({layout:'stack',actions:[{id:'0',frame:{filename:name,index:0,width:64,height:64}}],streams:{[name]:null}}));
    const authorize=vi.fn(async()=> '0123456789abcdef');
    vi.stubGlobal('location',{origin:'http://127.0.0.1'});
    vi.stubGlobal('window',{decodeNativeTestScene:decode,resolveNativeTestAttachment:vi.fn()});
    vi.stubGlobal('document',{createElement:()=>({}),head:{append:(script:{onload:()=>void})=>script.onload()}});
    try {
      const options={network,authorize,access};
      network.listDirectory.mockResolvedValueOnce([entry('sharing_box.hive'),entry(name)]);
      network.readFile.mockResolvedValueOnce(sharing).mockResolvedValueOnce(cipher);
      const result=await load(options);
      expect(network.listDirectory).toHaveBeenCalledExactlyOnceWith(root,{signal:expect.any(AbortSignal)});
      expect(network.readFile.mock.calls.slice(3).map(([path])=>path)).toEqual([`${root}/sharing_box.hive`,`${root}/${name}`]);
      expect(decode).toHaveBeenCalledWith(sharing,new Uint8Array(),'0123456789abcdef');
      expect(decodeFrames).toHaveBeenCalledWith(cipher,'0123456789abcdef',64,64,new Set([0]),undefined);
      expect(result.actions[0].media).toBe(image);

      // A real authorized file read can recover a transient failure once, not a new authorization.
      const beforeReads=network.readFile.mock.calls.length, beforeAuth=authorize.mock.calls.length;
      network.listDirectory.mockResolvedValueOnce([entry('sharing_box.hive'),entry(name)]);
      network.readFile.mockResolvedValueOnce(sharing).mockRejectedValueOnce(new DOMException('Disconnected','NetworkError')).mockResolvedValueOnce(cipher);
      vi.useFakeTimers();
      try {
        const pending=load(options);
        const checked=expect(pending).resolves.toMatchObject({actions:[{id:'0',media:image}]});
        await Promise.all([vi.advanceTimersByTimeAsync(1000),checked]);
      } finally {vi.useRealTimers()}
      expect(network.readFile.mock.calls.slice(beforeReads).map(([path])=>path)).toEqual([`${root}/sharing_box.hive`,`${root}/${name}`,`${root}/${name}`]);
      expect(authorize).toHaveBeenCalledTimes(beforeAuth+1);

      network.readFile.mockResolvedValueOnce(sharing).mockRejectedValueOnce(new Error('Material read timed out.'));
      await expect(load(options)).rejects.toThrow('Material read timed out.');
      expect(decode).toHaveBeenCalledTimes(2);

      network.listDirectory.mockRejectedValueOnce(new Error('Directory read timed out.'));
      const reads=network.readFile.mock.calls.length;
      await expect(load(options)).rejects.toThrow('Directory read timed out.');
      expect(network.readFile.mock.calls.length).toBe(reads);

      network.listDirectory.mockResolvedValueOnce([entry('sharing_box.hive'),entry('data_box.hivec')]);
      await expect(load(options)).rejects.toThrow('Invalid native scene box directory');
      expect(network.readFile.mock.calls.length).toBe(reads);

      network.listDirectory.mockResolvedValueOnce([entry('sharing_box.hive')]);
      network.readFile.mockResolvedValueOnce(sharing);
      // The unchanged Dart decoder rejects missing required embedded material.
      decode.mockImplementationOnce(()=>{throw new Error('Native scene value is missing.')});
      await expect(load(options)).rejects.toThrow('Unable to decode the authorized native scene');
      expect(decode).toHaveBeenLastCalledWith(sharing,new Uint8Array(),'0123456789abcdef');
      expect(decodeFrames).toHaveBeenCalledTimes(2);
      const errors=await import('../../src/media/native-assets');
      network.listDirectory.mockResolvedValueOnce([entry('sharing_box.hive')]);
      network.readFile.mockResolvedValueOnce(sharing);
      decode.mockReturnValueOnce(JSON.stringify({codecFailure:'unsupported'}));
      await expect(load(options)).rejects.toBeInstanceOf(errors.UnsupportedMediaError);

      const other='data_bg_32_32.mp4';
      const twoPages=JSON.stringify({layout:'stack',actions:[
        {id:'first',frame:{filename:name,index:0,width:64,height:64}},
        {id:'second',frame:{filename:other,index:0,width:32,height:32}},
      ],streams:{[name]:null,[other]:null}});
      decode.mockReturnValue(twoPages);
      network.listDirectory.mockResolvedValue([entry('sharing_box.hive'),entry(name),entry(other)]);
      network.readFile.mockResolvedValueOnce(sharing).mockResolvedValueOnce(cipher)
        .mockRejectedValueOnce(new DOMException('Connection closed','NetworkError')).mockRejectedValueOnce(new DOMException('Connection closed','NetworkError'));
      const partial=await load(options);
      expect(partial.actions).toMatchObject([{id:'first',media:image},{id:'second',problem:'read'}]);
      // The overall read deadline may expire during a later page. Keep the
      // first page, but never publish partial content after explicit cancellation.
      for (const reason of ['TimeoutError','AbortError']) {
        const controller=new AbortController();
        network.readFile.mockResolvedValueOnce(sharing).mockResolvedValueOnce(cipher)
          .mockImplementationOnce(async()=>{
            const error=new DOMException('Stopped during page two',reason);
            controller.abort(error);
            throw error;
          });
        const result=load({...options,signal:controller.signal});
        if (reason==='TimeoutError') await expect(result).resolves.toMatchObject({actions:partial.actions});
        else await expect(result).rejects.toThrow('Stopped during page two');
      }
      const mixed=JSON.parse(twoPages);
      mixed.actions[0]={id:'first',builtinIndex:-1};
      decode.mockReturnValueOnce(JSON.stringify(mixed));
      network.readFile.mockResolvedValueOnce(sharing).mockRejectedValueOnce(new DOMException('Retry later','NetworkError')).mockRejectedValueOnce(new DOMException('Retry later','NetworkError'));
      await expect(load(options)).rejects.toThrow('Retry later');
      // A decoder failure can be retried. An earlier unsupported page must not hide it.
      for (const order of [mixed.actions,[...mixed.actions].reverse()]) {
        const failure=new errors.DecodeMediaError('synthetic decoder failure');
        decode.mockReturnValueOnce(JSON.stringify({...mixed,actions:order}));
        network.readFile.mockResolvedValueOnce(sharing).mockResolvedValueOnce(cipher);
        decodeFrames.mockRejectedValueOnce(failure);
        await expect(load(options)).rejects.toBe(failure);
      }
      const offset=network.readFile.mock.calls.length;
      network.readFile.mockResolvedValueOnce(sharing).mockResolvedValueOnce(cipher);
      const repaired=await load({...options,retryId:'second'});
      expect(repaired.actions).toMatchObject([{id:'second',media:image}]);
      expect(network.readFile.mock.calls.slice(offset).map(([path])=>path)).toEqual([`${root}/sharing_box.hive`,`${root}/${other}`]);

      // Going offline during the original directory backoff must not start another read.
      const online={onLine:true};vi.stubGlobal('navigator',online);
      const directories=network.listDirectory.mock.calls.length, readsBeforeOffline=network.readFile.mock.calls.length;
      network.listDirectory.mockImplementationOnce(async()=>{
        setTimeout(()=>{online.onLine=false},10);
        throw new DOMException('Disconnected during directory read','NetworkError');
      });
      vi.useFakeTimers();
      try {
        const outcome=load(options).catch(error=>error);
        await vi.advanceTimersByTimeAsync(200);
        const failure=await outcome;
        expect(network.listDirectory.mock.calls.length).toBe(directories+1);
        expect(network.readFile.mock.calls.length).toBe(readsBeforeOffline);
        expect(failure).toHaveProperty('name','NetworkError');
      } finally {vi.useRealTimers()}
    } finally {
      vi.unstubAllGlobals();
      vi.doUnmock('../../src/media/native-frame');
    }
  });
  it('rejects unavailable bundled texture IDs after scene authorization without fetching or substituting art',async()=>{
    vi.resetModules();
    const {PublicationReader:Reader}=await import('../../src/catalog/publications');
    const {loadNativeScene:load}=await import('../../src/media/native-scene');
    const {network,sourceName,manifestCid}=await fixture();
    const reader=new Reader(network,{nativeTestSourceNames:[sourceName],decodeScenePackets});
    const source=await reader.readSource(sourceName);
    const [album]=await reader.readAlbums(source,manifestCid);
    const [scene]=await reader.readScenes(album);
    const access=reader.createNativeSceneAccess(scene);
    const decode=vi.fn();
    const authorize=vi.fn(async(_request:{kind:string;packet:string})=> '0123456789abcdef');
    vi.stubGlobal('location',{origin:'http://127.0.0.1'});
    vi.stubGlobal('window',{decodeNativeTestScene:decode,resolveNativeTestAttachment:vi.fn()});
    vi.stubGlobal('document',{createElement:()=>({}),head:{append:(script:{onload:()=>void})=>script.onload()}});
    try {
      for (const builtinIndex of [-1,-2,-3,99]) {
        decode.mockReturnValueOnce(JSON.stringify({layout:'stack',actions:[{id:'0',builtinIndex,width:64,height:64}]}));
        const before=network.readFile.mock.calls.length;
        network.readFile.mockResolvedValueOnce(new Uint8Array([1])).mockResolvedValueOnce(new Uint8Array([2]));
        await expect(load({network,authorize,access})).rejects.toThrow(
          builtinIndex===99?'Unknown native built-in texture.':'Native built-in texture is unavailable in Web.');
        expect(network.readFile.mock.calls.length).toBe(before+2);
      }
      expect(authorize).toHaveBeenCalledTimes(4);
      expect(authorize.mock.calls.every(([request])=>request.kind==='scene' && request.packet==='AQID')).toBe(true);
    } finally {
      vi.unstubAllGlobals();
    }
  });
  it('matches native scene-relative and legacy attachment-root-relative video paths without guessing',async()=>{
    vi.resetModules();
    const {PublicationReader:Reader}=await import('../../src/catalog/publications');
    const {loadNativeScene:load}=await import('../../src/media/native-scene');
    const {network,sourceName,manifestCid,sceneCid}=await fixture(false,false,false,2);
    const reader=new Reader(network,{nativeTestSourceNames:[sourceName],decodeScenePackets});
    const source=await reader.readSource(sourceName);
    const [album]=await reader.readAlbums(source,manifestCid);
    const [scene]=await reader.readScenes(album);
    const access=reader.createNativeSceneAccess(scene);
    const attachmentCid=CID.createV1(0x70,await sha256.digest(encoder.encode('video directory'))).toString();
    const video=await readFile(new URL('./fixtures/colors-vp9.mp4', import.meta.url));
    const file={type:2,name:'movie.mp4',size:video.length};
    const children=[{type:0,name:'Videos',children:[file]}];
    const tree=(nodes:object[],name='attachment')=>btoa(String.fromCharCode(...proto.lookupType('album.FileTree').encode({root:{type:0,name,children:nodes}}).finish()));
    const decode=vi.fn();
    const authorize=vi.fn(async(_request:{kind:string})=> '0123456789abcdef');
    const resolve=vi.fn(()=>attachmentCid);
    vi.stubGlobal('location',{origin:'http://127.0.0.1'});
    vi.stubGlobal('window',{decodeNativeTestScene:decode,resolveNativeTestAttachment:resolve});
    vi.stubGlobal('document',{createElement:()=>({}),head:{append:(script:{onload:()=>void})=>script.onload()}});
    try {
      const openVideo=vi.fn((_path:string,size:number,type:VideoType)=>({size,type,read:vi.fn()}));
      const prepareVideo=vi.fn(async()=>{});
      const options={network,authorize,access,video:{open:openVideo,prepare:prepareVideo}};
      const setVideo=(path:string,nodes:object[]=children,name='attachment')=>{
        decode.mockReturnValueOnce(JSON.stringify({layout:'video',actions:[{id:'0',videoPath:path}],attachmentPacket:'BAUG',attachmentTree:tree(nodes,name)}));
        network.readFile.mockResolvedValueOnce(new Uint8Array([1])).mockResolvedValueOnce(new Uint8Array([2]));
      };
      for (const path of ['attachment/Videos/movie.mp4','Videos/movie.mp4']) {
        setVideo(path);
        const result=await load(options);
        expect(result.actions[0]).toMatchObject({path:['Videos','movie.mp4'],video:{type:'video/mp4',size:video.length}});
        expect(openVideo).toHaveBeenLastCalledWith(`/ipfs/${attachmentCid}/Videos/movie.mp4`,video.length,'video/mp4');
      }
      for (const [name, type] of [
        ['clip.M4V','video/mp4'], ['clip.mov','video/quicktime'],
        ['clip.webm','video/webm'], ['clip.MKV','video/x-matroska'],
      ] as const) {
        setVideo(name,[{...file,name,size:5*1024**3}]);
        const {actions}=await load(options);
        expect(prepareVideo).toHaveBeenLastCalledWith(type);
        expect(actions[0].video).toMatchObject({type,size:5*1024**3});
        expect(openVideo).toHaveBeenLastCalledWith(`/ipfs/${attachmentCid}/${name}`,5*1024**3,type);
      }
      for (const path of ['wrong/Videos/movie.mp4','attachment/../Videos/movie.mp4','movie.mp4']) {
        const reads=network.readFile.mock.calls.length;
        setVideo(path);
        await expect(load(options)).rejects.toThrow('Native video is not uniquely present');
        expect(network.readFile.mock.calls.length).toBe(reads+2);
      }
      // Both the rooted and relative forms cannot designate different files.
      const reads=network.readFile.mock.calls.length;
      setVideo('attachment/Videos/movie.mp4',[...children,{type:0,name:'attachment',children}]);
      await expect(load(options)).rejects.toThrow('Native video is not uniquely present');
      expect(network.readFile.mock.calls.length).toBe(reads+2);
      setVideo('../Videos/movie.mp4',children,'..');
      await expect(load(options)).rejects.toThrow('Invalid attachment directory root');
      expect(network.readFile.mock.calls.length).toBe(reads+4);
      // Inspecting file metadata must never download the whole attachment.
      setVideo('movie.mp4',[{...file,size:5*1024**3}]);
      expect((await load(options)).actions[0].video?.size).toBe(5*1024**3);
      setVideo('movie.mp4',[file]);
      prepareVideo.mockResolvedValueOnce(undefined).mockRejectedValueOnce(Error('No video playback'));
      await expect(load(options)).rejects.toThrow('No video playback');
      setVideo('movie.mp4',[{...file,size:2**53}]);
      await expect(load(options)).rejects.toThrow('Attachment files exceed limit');
      setVideo('movie.mp4',[]);
      await expect(load(options)).rejects.toThrow('empty');
      for (const [name,size] of [['movie.avi',100],['movie.mp4',11],['movie.webm',3],['movie.mov',12],['movie.webm',4]] as const) {
        setVideo(name,[{...file,name,size}]);
        await expect(load(options)).rejects.toThrow('unsupported');
      }
      setVideo('movie.mp4',Array.from({length:129},(_,i)=>({...file,name:i+'.mp4'})));
      await expect(load(options)).rejects.toThrow('Attachment files exceed limit');
      expect(authorize.mock.calls.filter(([request])=>request.kind==='attachment')).toHaveLength(7);
      expect(resolve).toHaveBeenCalledTimes(7);
      expect(network.readFile.mock.calls.filter(([path])=>String(path).startsWith(`/ipfs/${attachmentCid}/`)).length).toBe(0);
      expect(network.readFile.mock.calls.some(([path])=>String(path)===`/ipfs/${sceneCid}/attachment/Videos/movie.mp4`)).toBe(false);
    } finally {
      vi.unstubAllGlobals();
    }
  });
  it('counts mixed files at the bulk size and file-count boundaries without loading their contents', () => {
    const entries = Array.from({ length: 128 }, (_, index) => ({
      type: 2, name: `file-${index}.${index === 0 ? 'mp4' : 'txt'}`, size: 256 * 1024,
    }))
    const directory = (children: typeof entries, streaming: boolean) => {
      const bytes = proto.lookupType('album.FileTree').encode({ root: { type: 0, name: 'attachment', children } }).finish()
      return attachmentDirectory(btoa(String.fromCharCode(...bytes)), streaming)
    }
    const bulk = directory(entries, false)
    expect(bulk.files).toHaveLength(128)
    expect(bulk.files[0]).toMatchObject({ format: 'video/mp4', size: 256 * 1024 })
    const oversized = entries.map((file, index) => index === 0 ? { ...file, size: file.size + 1 } : file)
    expect(() => directory(oversized, false)).toThrow('Attachment files exceed limit')
    expect(directory(oversized, true).files).toHaveLength(128)
    const tooMany = [...entries.map(file => ({ ...file, size: 1024 })), { type: 2, name: 'extra.txt', size: 1024 }]
    expect(() => directory(tooMany, false)).toThrow('Attachment files exceed limit')
    expect(() => directory(tooMany, true)).toThrow('Attachment files exceed limit')
  })

  it('keeps compact standalone files eligible for their separate attachment check', () => {
    const entries = [
      ['gray.jpg', 96, 'image'], ['tile.png', 67, 'image'], ['pixel.gif', 28, 'image'], ['alpha.webp', 28, 'image'],
      ['one.WebM', 128, 'video/webm'], ['one.mkv', 128, 'video/x-matroska'],
      ['one.mp4', 640, 'video/mp4'], ['one.M4V', 640, 'video/mp4'], ['one.mov', 640, 'video/quicktime'],
    ] as const
    const children = entries.map(([name, size]) => ({ type: 2, name, size }))
    const bytes = proto.lookupType('album.FileTree').encode({ root: { type: 0, name: 'attachment', children } }).finish()
    const { files } = attachmentDirectory(btoa(String.fromCharCode(...bytes)), false)
    expect(files.map(file => file.format)).toEqual(entries.map(([, , format]) => format))
  })

  it.each([
    ['tiny.jpg', 3], ['tiny.JPEG', 11], ['tiny.jfif', 12], ['tiny.jpg', 14], ['tiny.jpeg', 27], ['tiny.jpg', 95],
    ['tiny.gif', 13], ['tiny.gif', 27], ['tiny.webp', 25], ['tiny.webp', 27],
    ['tiny.png', 24], ['tiny.png', 66],
    ['tiny.mp4', 12], ['tiny.mp4', 256], ['tiny.mp4', 300], ['tiny.mp4', 400], ['tiny.mp4', 639],
    ['tiny.M4V', 255], ['tiny.M4V', 639], ['tiny.mov', 12], ['tiny.mov', 639],
    ['tiny.WebM', 4], ['tiny.webm', 64], ['tiny.webm', 127], ['tiny.mkv', 63], ['tiny.mkv', 127],
  ] as const)(
    'does not authorize the group for %s (%i bytes) without a readable sibling', async (name, size) => {
      vi.resetModules()
      const { PublicationReader } = await import('../../src/catalog/publications')
      const { loadNativeScene, decodeScenePackets } = await import('../../src/media/native-scene')
      const { network, sourceName, manifestCid } = await fixture(false, false, false, 1)
      const reader = new PublicationReader(network, { nativeTestSourceNames: [sourceName], decodeScenePackets })
      const source = await reader.readSource(sourceName)
      const [album] = await reader.readAlbums(source, manifestCid)
      const [scene] = await reader.readScenes(album)
      const access = reader.createNativeSceneAccess(scene)
      const directory = CID.createV1(0x70, await sha256.digest(encoder.encode('directory'))).toString()
      const resolve = vi.fn(() => directory)
      const video = { prepare: vi.fn(async () => {}), open: vi.fn() }
      const authorize = vi.fn(async (_request: { kind: string }) => '0123456789abcdef')
      const decode = vi.fn()
      vi.stubGlobal('location', { origin: 'http://127.0.0.1' })
      vi.stubGlobal('window', { decodeNativeTestScene: decode, resolveNativeTestAttachment: resolve })
      vi.stubGlobal('document', { createElement: () => ({}), head: { append: (script: { onload(): void }) => script.onload() } })

      function load(sibling?: string) {
        const children: { type: number; name: string; size: number }[] = [{ type: 2, name, size }]
        if (sibling) children.push({ type: 2, name: sibling, size: 5 })
        const files = proto.lookupType('album.FileTree').encode({ root: { type: 0, name: 'attachment', children } }).finish()
        decode.mockReturnValueOnce(JSON.stringify({ layout: 'attachment', actions: [], attachmentPacket: 'BAUG',
          attachmentTree: btoa(String.fromCharCode(...files)) }))
        authorize.mockClear()
        network.readFile.mockClear().mockResolvedValueOnce(new Uint8Array([1])).mockResolvedValueOnce(new Uint8Array([2]))
        if (sibling === 'note.txt') network.readFile.mockResolvedValueOnce(encoder.encode('hello'))
        return loadNativeScene({ network, authorize, access, video })
      }

      try {
        for (const sibling of [undefined, 'note.bin']) {
          await expect(load(sibling)).rejects.toThrow('unsupported')
          expect(authorize.mock.calls.map(([request]) => request.kind)).toEqual(['scene'])
          expect(video.prepare).not.toHaveBeenCalled()
          expect(resolve).not.toHaveBeenCalled()
          expect(network.readFile).toHaveBeenCalledTimes(2)
        }

        const { actions } = await load('note.txt')
        expect(authorize.mock.calls.map(([request]) => request.kind)).toEqual(['scene', 'attachment'])
        expect(video.prepare).not.toHaveBeenCalled()
        expect(actions[0].problem).toBe('unsupported')
        expect(await actions[1].media!.text()).toBe('hello')
        expect(network.readFile.mock.calls.slice(2).map(([path]) => path)).toEqual([`/ipfs/${directory}/note.txt`])
      } finally {
        vi.unstubAllGlobals()
      }
    },
  )

  it('requires the separate attachment packet before resolving or reading its root',async()=>{
    const {network,sourceName,manifestCid,sceneCid}=await fixture(false,false,false,1);
    const reader=new PublicationReader(network,{nativeTestSourceNames:[sourceName],decodeScenePackets});
    const source=await reader.readSource(sourceName);
    const [album]=await reader.readAlbums(source,manifestCid);
    const [scene]=await reader.readScenes(album);
    const access=reader.createNativeSceneAccess(scene);
    const attachmentCid=await cid('test attachment directory');
    const root=vi.fn(()=>attachmentCid);
    const tree=proto.lookupType('album.FileTree').encode({root:{type:0,name:'attachment',children:[
      {type:2,name:'note.txt',size:5},
    ]}}).finish();
    const decode=vi.fn(()=>JSON.stringify({layout:'attachment',actions:[],attachmentPacket:'BAUG',attachmentTree:btoa(String.fromCharCode(...tree))}));
    const authorize=vi.fn().mockResolvedValueOnce('0123456789abcdef').mockRejectedValueOnce(new Error('Native access denied.'));
    network.readFile.mockResolvedValueOnce(new Uint8Array([1])).mockResolvedValueOnce(new Uint8Array([2]));
    vi.stubGlobal('location',{origin:'http://127.0.0.1'});
    vi.stubGlobal('window',{decodeNativeTestScene:decode,resolveNativeTestAttachment:root});
    vi.stubGlobal('document',{createElement:()=>({}),head:{append:(script:{onload:()=>void})=>script.onload()}});
    try {
      await expect(loadNativeScene({network,authorize,access})).rejects.toThrow('denied');
      expect(authorize.mock.calls.map(([request])=>request)).toEqual([{sourceAddress:sourceName,sceneIdentity:scene.identity,sceneIpfsHash:sceneCid,kind:'scene',packet:'AQID'},{sourceAddress:sourceName,sceneIdentity:scene.identity,sceneIpfsHash:sceneCid,kind:'attachment',packet:'BAUG'}]);
      expect(root).not.toHaveBeenCalled();
      expect(network.readFile.mock.calls.slice(3).map(([path])=>path)).toEqual([`/ipfs/${sceneCid}/sharing_box.hive`,`/ipfs/${sceneCid}/data_box.hive`]);
      authorize.mockResolvedValueOnce('0123456789abcdef').mockResolvedValueOnce('fedcba9876543210');
      const directory=await sha256.digest(encoder.encode('directory'));
      root.mockReturnValueOnce(CID.createV1(0x70,directory).toString());
      network.readFile.mockResolvedValueOnce(new Uint8Array([1])).mockResolvedValueOnce(new Uint8Array([2])).mockResolvedValueOnce(encoder.encode('hello'));
      const result=await loadNativeScene({network,authorize,access});
      expect(result.layout).toBe('attachment');
      expect(result.actions[0].path).toEqual(['note.txt']);
      expect(await result.actions[0].media!.text()).toBe('hello');
      expect(root).toHaveBeenCalledWith(new Uint8Array([1]),'fedcba9876543210');
      expect(network.readFile).toHaveBeenLastCalledWith(`/ipfs/${CID.createV1(0x70,directory)}/note.txt`,{maxBytes:5,signal:undefined});
      root.mockReturnValueOnce(CID.createV1(0x70,directory).toString());
      authorize.mockResolvedValueOnce('0123456789abcdef').mockResolvedValueOnce('fedcba9876543210');
      network.readFile.mockResolvedValueOnce(new Uint8Array([1])).mockResolvedValueOnce(new Uint8Array([2])).mockResolvedValueOnce(encoder.encode('x'));
      await expect(loadNativeScene({network,authorize,access})).rejects.toHaveProperty('name','CorruptMediaError');
      for (const [name,size,reason] of [['../other',5,'Invalid attachment path.'],['tiny.jpg',2,'unsupported'],['large.txt',2*1024*1024+1,'unsupported']] as const) {
        const badTree=proto.lookupType('album.FileTree').encode({root:{type:0,name:'attachment',children:[{type:2,name,size}]}}).finish();
        decode.mockReturnValueOnce(JSON.stringify({layout:'attachment',actions:[],attachmentPacket:'BAUG',attachmentTree:btoa(String.fromCharCode(...badTree))}));
        authorize.mockClear().mockResolvedValueOnce('0123456789abcdef');
        network.readFile.mockResolvedValueOnce(new Uint8Array([1])).mockResolvedValueOnce(new Uint8Array([2]));
        const reads=network.readFile.mock.calls.length;
        await expect(loadNativeScene({network,authorize,access})).rejects.toThrow(reason);
        expect(authorize.mock.calls.map(([request])=>request.kind)).toEqual(['scene']);
        expect(root).toHaveBeenCalledTimes(2);
        expect(network.readFile.mock.calls.length).toBe(reads+2);
      }
      root.mockReturnValue(CID.createV1(0x70,directory).toString())
      // Native text attachments use the same inert reader as inline text.
      const docs = ['index.htm', 'story.HTML', 'notes.markdown', 'plain.txt']
      const textTree = proto.lookupType('album.FileTree').encode({ root: {
        type: 0, name: 'attachment', children: docs.map(name => ({type: 2, name, size: 5})),
      } }).finish()
      decode.mockReturnValueOnce(JSON.stringify({ layout: 'attachment', actions: [], attachmentPacket: 'BAUG',
        attachmentTree: btoa(String.fromCharCode(...textTree)) }))
      network.readFile.mockResolvedValueOnce(new Uint8Array([1])).mockResolvedValueOnce(new Uint8Array([2]))
      for (const _ of docs) network.readFile.mockResolvedValueOnce(encoder.encode('hello'))
      authorize.mockClear().mockResolvedValue('0123456789abcdef')
      const text = await loadNativeScene({ network, authorize, access })
      expect(text.actions.map(action => action.media?.type)).toEqual(['text/html', 'text/html', 'text/markdown', 'text/plain'])
      expect(authorize.mock.calls.map(([request]) => request.kind)).toEqual(['scene', 'attachment'])
      // An unsupported video cannot block an image or another playable
      // container, nor can a single-image retry depend on the video bridge.
      const video={
        prepare:vi.fn(async(type?:string)=>{if(type==='video/webm') throw new UnsupportedMediaError('WebM unavailable')}),
        open:vi.fn((_path:string,size:number,type:VideoType)=>({size,type,read:vi.fn()})),
      }
      const png=await readFile(new URL('./fixtures/red.png', import.meta.url));
      const clip=await readFile(new URL('./fixtures/colors-vp9.mp4', import.meta.url));
      for(const sibling of ['note.png','clip.mp4',undefined]) {
        const files=[{type:2,name:'bad.webm',size:1024}]
        if(sibling)files.push({type:2,name:sibling,size:sibling==='note.png'?png.length:clip.length})
        const list=proto.lookupType('album.FileTree').encode({root:{type:0,name:'attachment',children:files}}).finish()
        const fixture=()=>{
          decode.mockReturnValueOnce(JSON.stringify({layout:'attachment',actions:[],attachmentPacket:'BAUG',attachmentTree:btoa(String.fromCharCode(...list))}))
          authorize.mockClear().mockResolvedValue('0123456789abcdef')
          network.readFile.mockResolvedValueOnce(new Uint8Array([1])).mockResolvedValueOnce(new Uint8Array([2]))
          if(sibling==='note.png') network.readFile.mockResolvedValueOnce(png)
        }
        fixture()
        const read=loadNativeScene({network,access,authorize,video})
        if(!sibling) {
          await expect(read).rejects.toThrow('WebM unavailable')
          expect(authorize.mock.calls.map(([request])=>request.kind)).toEqual(['scene'])
          continue
        }
        const {actions}=await read
        expect(actions[0].problem).toBe('unsupported')
        expect(actions[1].video?.type??actions[1].media?.type).toBe(sibling==='note.png'?'image/png':'video/mp4')
        if (sibling==='note.png') {
          fixture()
          video.prepare.mockClear()
          expect((await loadNativeScene({network,access,authorize,video,retryId:'1'})).actions[0].media?.type).toBe('image/png')
          expect(video.prepare).not.toHaveBeenCalled()
        }
      }
    } finally {
      vi.unstubAllGlobals();
    }
  });

});

describe('published catalogue classifications and ratings',()=>{
  async function classifiedFixture(sourceTagIds: number[] = [], duplicateRating = false) {
    const key=await generateKeyPair('Ed25519');
    const sourceName=key.publicKey.toCID().toString(base36);
    const [sourceCid,manifestCid,extendCid,albumCid,restrictedCid]=await Promise.all(
      ['classified-source','classified-meta','classified-extend','allowed-album','restricted-album'].map(cid));
    const encode=(name:string,data:object)=>proto.lookupType(name).encode(data).finish();
    const signedAlbum=async(identity:string,hash:string,systemTagIds:number[])=>({
      publicKey:publicKeyToProtobuf(key.publicKey),identity,
      signature:await key.sign(encoder.encode(identity)),ipfsHash:hash,
      ipfsHashSignature:await key.sign(encoder.encode(`${hash}@1`)),
      version:1,name:identity,sceneNum:4,systemTagIds,customTagKeys:['c/example'],
      size:'10000',baseRating:3,firstPublishedTimestamp:1700000000,publishedTimestamp:1700005000,
    });
    const allowed=await signedAlbum('allowed',albumCid,[0,200]);
    const restricted=await signedAlbum('restricted',restrictedCid,[100]);
    const unclassified=await signedAlbum('unclassified',restrictedCid,[99999]);
    const extension=[{identity:'allowed',rating:4.5,ratingNum:2,totalRating:9,weight:5,sceneRatingNumSum:3,sceneTotalRatingSum:12},
      {identity:'restricted',rating:5,ratingNum:5}];
    if (duplicateRating) extension.push({identity:'allowed',rating:1,ratingNum:1});
    const signedPath=`/ipfs/${sourceCid}`;
    const icon=await readFile(new URL('./fixtures/source-icon.jpg',import.meta.url));
    const paths=new Map<string,Uint8Array>([
      [signedPath,encode('p2p.Source',{
        name:'Classified public source',tagIds:sourceTagIds,iconBytes:icon,
        tags:{'c/example':{l10nName:{0:'Example',1:'示例'}}},
        filters:[{name:'Published preset',identity:'preset-1',code:'*Example'}],
        manifests:[{sourceAddress:sourceName,metaIpfsHash:manifestCid,extendIpfsHash:`/ipfs/${extendCid}`}],
      })],
      [manifestCid,encode('album.AlbumMetaList',{albums:[allowed,restricted,unclassified]})],
      [extendCid,encode('album.AlbumExtendList',{albums:extension})],
    ]);
    const network={
      resolveName:vi.fn(async()=>signedPath),
      readFile:vi.fn(async(path:string)=>{const data=paths.get(path);if(!data)throw new Error('Unknown public path');return data}),
      readFileRange:vi.fn(async()=>new Uint8Array()),
    };
    return {network,sourceName,manifestCid,extendCid,albumCid,restrictedCid,paths};
  }

  it('uses genuine tags and publisher presets, matching ratings by identity and excluding restricted albums before images',async()=>{
    const {network,sourceName,manifestCid,extendCid}=await classifiedFixture([0]);
    const reader=new PublicationReader(network);
    const source=await reader.readSource(sourceName);
    expect(source.tagIds).toEqual([0]);
    expect(source.tags['c/example'].l10nName).toEqual({0:'Example',1:'示例'});
    expect(source.filters).toEqual([{name:'Published preset',identity:'preset-1',code:'*Example'}]);
    const albums=await reader.readAlbums(source,manifestCid);
    expect(albums).toHaveLength(1);
    expect(albums[0]).toMatchObject({
      identity:'allowed',systemTagIds:[0,200],customTagKeys:['c/example'],sizeBytes:10000,
      firstPublishedTimestamp:1700000000,publishedTimestamp:1700005000,publisherRating:3,
      rating:4.5,ratingNum:2,totalRating:9,weight:5,sceneRatingNumSum:3,sceneTotalRatingSum:12,
    });
    expect(network.readFile).toHaveBeenLastCalledWith(extendCid,{maxBytes:8*1024*1024,signal:undefined});
    await expect(reader.readAlbumCover({...albums[0],identity:'restricted'})).rejects.toThrow('verified');
    await expect(reader.readScenes({...albums[0],identity:'restricted'})).rejects.toThrow('verified');
    expect(network.readFile.mock.calls.some(([path])=>/thumbnail|sharing_box|data_box/.test(path))).toBe(false);
    expect(network.readFileRange).not.toHaveBeenCalled();
  });

  it('blocks R18 sources before an icon or album or media can be returned',async()=>{
    const {network,sourceName}=await classifiedFixture([100]);
    const reader=new PublicationReader(network);
    await expect(reader.readSource(sourceName)).rejects.toThrow('restricted');
    expect(network.readFile).toHaveBeenCalledTimes(1);
    expect(network.readFileRange).not.toHaveBeenCalled();
  });

  it('fails closed for malformed classification; no validated provenance escapes',async()=>{
    for (const tag of [-1,99999]) {
      const {network,sourceName}=await classifiedFixture([tag]);
      const reader=new PublicationReader(network);
      await expect(reader.readSource(sourceName)).rejects.toThrow('classification');
      expect(network.readFile).toHaveBeenCalledTimes(1);
    }
  });

  it('leaves duplicate community rating unknown rather than substituting publisher rating',async()=>{
    const {network,sourceName,manifestCid}=await classifiedFixture([],true);
    const reader=new PublicationReader(network);
    const source=await reader.readSource(sourceName);
    const [album]=await reader.readAlbums(source,manifestCid);
    expect(album.publisherRating).toBe(3);
    expect(album.rating).toBeUndefined();
    expect(album.ratingNum).toBeUndefined();
    expect(album.weight).toBeUndefined();
  });
  it('preserves verified album metadata if its optional rating catalogue cannot be read',async()=>{
    const {network,sourceName,manifestCid,extendCid,paths}=await classifiedFixture();
    paths.delete(extendCid);
    const reader=new PublicationReader(network);
    const source=await reader.readSource(sourceName);
    const [album]=await reader.readAlbums(source,manifestCid);
    expect(album.identity).toBe('allowed');
    expect(album.publisherRating).toBe(3);
    expect(album.rating).toBeUndefined();
    expect(network.readFile).toHaveBeenCalledTimes(3);
  });

});

it('does not authorize or fetch the paid scene when its production decoder is missing',async()=>{
  vi.resetModules();
  vi.stubEnv('VITE_NATIVE_CODEC_PRODUCTION','true');
  vi.stubEnv('VITE_NATIVE_CODEC_TEST','');
  vi.stubEnv('VITE_NATIVE_CODEC_ASSET_BASE','_native-production/'+'a'.repeat(64));
  const {PublicationReader:Reader}=await import('../../src/catalog/publications');
  const {loadNativeScene:load,decodeScenePackets:decode}=await import('../../src/media/native-scene');
  const {network,sourceName,manifestCid}=await fixture();
  const reader=new Reader(network,{sourceAllowed:name=>name===sourceName,decodeScenePackets:decode});
  const source=await reader.readSource(sourceName);
  const [album]=await reader.readAlbums(source,manifestCid);
  const [scene]=await reader.readScenes(album);
  const authorize=vi.fn(async()=> '0123456789abcdef');
  const missing={src:'',onerror:()=>{},remove:vi.fn()};
  vi.stubGlobal('location',{origin:'http://127.0.0.1'});
  vi.stubGlobal('document',{createElement:()=>missing,head:{append:(script:typeof missing)=>script.onerror()}});
  try {
    await expect(load({network,authorize,access:reader.createNativeSceneAccess(scene)})).rejects.toThrow('assets for this page are unavailable');
    expect(missing.src).toBe('http://127.0.0.1/_native-production/'+'a'.repeat(64)+'/codec.js');
    expect(authorize).not.toHaveBeenCalled();
    expect(network.listDirectory).not.toHaveBeenCalled();
    expect(network.readFile).toHaveBeenCalledTimes(3);
  }finally{vi.unstubAllGlobals();vi.unstubAllEnvs();vi.resetModules()}
});
