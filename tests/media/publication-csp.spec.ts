import {expect,test} from '@playwright/test'
import {readFile} from 'node:fs/promises'
import {Root,parse} from 'protobufjs'
import {generateKeyPair,publicKeyToProtobuf} from '@libp2p/crypto/keys'
import {base36} from 'multiformats/bases/base36'
import {CID} from 'multiformats/cid'
import {sha256} from 'multiformats/hashes/sha2'

// Independent Node-only canonical encoder produces a self-owned signed fixture.
// The browser uses only the actual generated static production readers under CSP.
test('strict CSP permits real static publication and authorized attachment protobuf decoding',async({page})=>{
  const proto=new Root()
  for(const name of ['common/base.proto','album/filter.proto','album/album.proto','p2p/common.proto','p2p/source.proto','album/file_tree.proto']) {
    parse(await readFile(new URL('../../src/content/schema/'+name,import.meta.url),'utf8'),proto)
  }
  proto.resolveAll()
  const encode=(name:string,value:object)=>Array.from(proto.lookupType(name).encode(value).finish())
  const utf=new TextEncoder()
  const cid=async(label:string,codec=0x55)=>CID.createV1(codec,await sha256.digest(utf.encode(label))).toString()
  const key=await generateKeyPair('Ed25519')
  const sourceName=key.publicKey.toCID().toString(base36)
  const [sourceCid,manifestCid,extendCid,albumCid,sceneCid,attachmentRoot]=await Promise.all(['source','manifest','extend','album','scene','attachment'].map((x)=>cid(x,x==='attachment'?0x70:0x55)))
  const signedPath=`/ipfs/${sourceCid}`
  const album={identity:'self-owned-album',name:'Fixture album',version:1,ipfsHash:albumCid,publicKey:publicKeyToProtobuf(key.publicKey),
    signature:await key.sign(utf.encode('self-owned-album')),ipfsHashSignature:await key.sign(utf.encode(`${albumCid}@1`)),sceneNum:1,systemTagIds:[0],size:456}
  const invalidManifests = [{ identity: 'another-album' }, { version: 2 }].map(change =>
    encode('album.AlbumMetaList', { albums: [{ ...album, ...change }] }))
  const resources={
    [signedPath]:encode('p2p.Source',{name:'Fixture source',tagIds:[0],manifests:[{sourceAddress:sourceName,metaIpfsHash:manifestCid,extendIpfsHash:extendCid,albumNum:1,sceneNum:1}]}),
    [manifestCid]:encode('album.AlbumMetaList',{albums:[album]}),
    [extendCid]:encode('album.AlbumExtendList',{albums:[{identity:album.identity,rating:4.5,ratingNum:3}]}),
    [`/ipfs/${albumCid}/scene_meta_list`]:encode('album.SceneMetaList',{scenes:[{identity:'self-owned-attachment',ipfsHash:sceneCid,version:1,type:1,thumbnailSize:{width:32,height:24},encryptionDataBytes:Uint8Array.of(1,2,3)}]}),
    [`/ipfs/${sceneCid}/sharing_box.hive`]:[1],
    [`/ipfs/${sceneCid}/data_box.hive`]:[2],
    [`/ipfs/${attachmentRoot}/note.txt`]:Array.from(utf.encode('hello')),
  }
  const tree=Buffer.from(encode('album.FileTree',{root:{name:'attachment',type:0,children:[{name:'note.txt',type:2,size:5}]}})).toString('base64')
  const nativeResult={layout:'attachment',actions:[],attachmentPacket:'BAUG',attachmentTree:tree}
  // Only the Dart output is stubbed. FileTree decoding, verified provenance,
  // both authorization steps and attachment size/path checks are production code.
  await page.route('**/_native-test/codec.js',route=>route.fulfill({contentType:'text/javascript',body:`window.decodeNativeTestScene=()=>${JSON.stringify(JSON.stringify(nativeResult))};window.resolveNativeTestAttachment=()=>${JSON.stringify(attachmentRoot)}`}))
  await page.route('**/__publication_csp_fixture.html',route=>route.fulfill({contentType:'text/html',headers:{'content-security-policy':"default-src 'none'; script-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'"},body:'<!doctype html><html><body><output id="result">pending</output><script type="module" src="/__publication_csp_fixture.js"></script></body></html>'}))
  await page.route('**/__publication_csp_fixture.js',route=>route.fulfill({contentType:'text/javascript',body:`
import {PublicationReader} from '/src/catalog/publications.ts';
import {decodeScenePackets,loadNativeScene} from '/src/media/native-scene.ts';
const data=${JSON.stringify(resources)};
const sourceName=${JSON.stringify(sourceName)}, signedPath=${JSON.stringify(signedPath)}, manifestCid=${JSON.stringify(manifestCid)}, sceneCid=${JSON.stringify(sceneCid)}, attachmentRoot=${JSON.stringify(attachmentRoot)};
let evalBlocked=false;try{new Function('return 1')()}catch{evalBlocked=true}
const calls=[];
const network={resolveName:async(name)=>{if(name!==sourceName)throw Error('unexpected source');return signedPath},readFile:async(path)=>{calls.push(path);if(!Object.hasOwn(data,path))throw Error('unknown fixture path');return Uint8Array.from(data[path])},listDirectory:async(path)=>{calls.push('list:'+path);return [{name:'sharing_box.hive'},{name:'data_box.hive'}]}};
try {
  const reader=new PublicationReader(network,{nativeTestSourceNames:[sourceName],decodeScenePackets});
  const source = await reader.readSource(sourceName);
  const original = data[manifestCid];
  const refused = [];
  for (const altered of ${JSON.stringify(invalidManifests)}) {
    data[manifestCid] = altered;
    await reader.readAlbums(source, manifestCid).then(
      () => refused.push(false),
      error => refused.push(error instanceof Error && /signature/i.test(error.message))
    );
  }
  data[manifestCid] = original;
  const [album] = await reader.readAlbums(source, manifestCid);
  const [scene] = await reader.readScenes(album);
  const result=await loadNativeScene({network,access:reader.createNativeSceneAccess(scene),authorize:async(request)=>{calls.push('authorize:'+request.kind+':'+request.packet);return '0123456789abcdef'}});
  document.querySelector('#result').textContent=JSON.stringify({evalBlocked,refused,source:source.name,album:album.name,size:album.sizeBytes,rating:album.rating,scene:scene.identity,thumbnail:scene.thumbnailSize,path:result.actions[0].path,content:await result.actions[0].media.text(),calls});
} catch(error) {document.querySelector('#result').textContent='error: '+error.message}
`}))
  await page.goto('/__publication_csp_fixture.html')
  const output=page.locator('#result')
  await expect(output).not.toHaveText('pending')
  await expect(output).not.toHaveText(/^error:/)
  const result=JSON.parse((await output.textContent())!)
  expect(result.refused).toEqual([true, true])
  expect(result).toMatchObject({evalBlocked:true,source:'Fixture source',album:'Fixture album',size:456,rating:4.5,scene:'self-owned-attachment',thumbnail:{width:32,height:24},path:['note.txt'],content:'hello'})
  expect(result.calls).toEqual([signedPath,manifestCid,manifestCid,manifestCid,extendCid,`/ipfs/${albumCid}/scene_meta_list`,'authorize:scene:AQID',`list:/ipfs/${sceneCid}`,`/ipfs/${sceneCid}/sharing_box.hive`,`/ipfs/${sceneCid}/data_box.hive`,'authorize:attachment:BAUG',`/ipfs/${attachmentRoot}/note.txt`])
})
