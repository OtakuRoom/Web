import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { join } from 'node:path'
import { createHash, randomBytes } from 'node:crypto'
import { generateKeyPair, publicKeyToProtobuf } from '@libp2p/crypto/keys'
import { Root, parse } from 'protobufjs'
import type { createFixtureNetwork } from '../network/fixture'

type FixturePublisher = Awaited<ReturnType<typeof createFixtureNetwork>>

/** Only an explicitly supplied self-created native fixture is accepted. Never copy authority keys. */
export async function publishNativeFixture(network: FixturePublisher, input: string) {
  const root = new Root()
  for (const name of ['common/base.proto','album/filter.proto','album/album.proto','p2p/common.proto','p2p/source.proto']) {
    parse(await readFile(new URL(`../../src/content/schema/${name}`, import.meta.url), 'utf8'), root)
  }
  for (const name of ['operation-enums.proto','operation.proto']) {
    parse(await readFile(new URL(`../media/fixtures/${name}`, import.meta.url), 'utf8'), root)
  }
  root.resolveAll()
  const encode = (name: string, value: object) => root.lookupType(name).encode(value).finish()
  const dir = join(network.root,'native-publication')
  await mkdir(dir)
  const sceneType = root.lookupType('album.SceneMeta')
  const manifestBytes = await readFile(join(input,'fixture-publication.json'),'utf8').catch(error=>{
    if (error.code==='ENOENT') return undefined
    throw error
  })
  const scenes: Record<string,unknown>[] = []
  const packetDigests: string[] = []
  const addScene = async (sourceDir:string,identity:string) => {
    const sceneDir = join(dir,identity)
    await mkdir(sceneDir)
    for (const name of ['sharing_box.hive','data_box.hive']) await copyFile(join(sourceDir,name),join(sceneDir,name))
    // Keep distinct test CIDs even when fixtures share the same body.
    await writeFile(join(sceneDir,'fixture.txt'),identity)
    return network.addDirectory(sceneDir)
  }
  const recordPacket = (scene: Record<string,unknown>) => {
    const packet=scene.encryptionDataBytes
    if (!(packet instanceof Uint8Array) || !packet.length || packet.length>1024) throw new Error('Invalid native test packet encoding.')
    packetDigests.push(createHash('sha256').update(packet).digest('hex'))
    scenes.push(scene)
  }
  if (manifestBytes !== undefined) {
    const manifest=JSON.parse(manifestBytes) as {scenes: Array<Record<string,unknown>>}
    if (!Array.isArray(manifest.scenes) || !manifest.scenes.length || manifest.scenes.length>32) throw new Error('Invalid native publication fixture manifest.')
    const identities=new Set<string>()
    for (const entry of manifest.scenes) {
      const identity=entry.identity
      if (typeof identity!=='string' || !/^synthetic-[a-z0-9-]+$/.test(identity) || identities.has(identity) ||
          entry.scene_dir!==`scenes/${identity}` || entry.scene_meta!==`meta/${identity}.pb`) {
        throw new Error('Invalid native fixture scene identity or path.')
      }
      identities.add(identity)
      const scene=sceneType.toObject(sceneType.decode(await readFile(join(input,entry.scene_meta)))) as Record<string,unknown>
      const kind=scene.type ?? 0
      if (scene.identity!==identity || kind!==entry.type || typeof kind!=='number' || ![0,1,2,3].includes(kind)) throw new Error('Native fixture scene metadata mismatch.')
      if (kind===1 || kind===2) {
        const attachmentDir=entry.attachment_dir
        if (typeof attachmentDir!=='string' || !/^[a-z0-9-]+-attachment$/.test(attachmentDir) || typeof entry.attachment_cid!=='string') {
          throw new Error('Invalid native fixture attachment declaration.')
        }
        // Verify the same content-addressed directory the original native fixture authorized.
        const attachment=join(input,attachmentDir)
        const result=await promisify(execFile)(process.env.OTAKU_IPFS_TEST_BINARY ?? 'ipfs',
          ['add','--only-hash','-Q','-r','--cid-version=1','--raw-leaves=true',attachment],
          {env:{...process.env,IPFS_PATH:join(network.root,'provider')},timeout:30000})
        if (result.stdout.trim()!==entry.attachment_cid) throw new Error('Native fixture attachment hash differs from the authorized root.')
        if (await network.addDirectory(attachment)!==entry.attachment_cid) throw new Error('Published test attachment differs from its verified root.')
      }
      const cid=await addScene(join(input,entry.scene_dir),identity)
      recordPacket({...scene,type:kind,ipfsHash:`/ipfs/${cid}`})
    }
  } else {
    const packets: unknown=JSON.parse(await readFile(join(input,'web-scene-test-packets.json'),'utf8'))
    if (!Array.isArray(packets) || packets.length !== 1 || typeof packets[0] !== 'string') {
      throw new Error('Expected exactly one self-created native test access packet.')
    }
    const packet=Buffer.from(packets[0],'base64')
    if (packet.toString('base64')!==packets[0]) throw new Error('Invalid native test packet encoding.')
    for (const [index,identity] of ['native-synthetic-two-actions','native-synthetic-denied'].entries()) {
      const cid=await addScene(input,identity)
      recordPacket({identity,ipfsHash:`/ipfs/${cid}`,version:1,type:0,actionNum:2,materialNum:2,
        thumbnailSize:{width:96,height:64},encryptionDataBytes:index===0?packet:randomBytes(packet.length)})
    }
  }
  const albumDir = join(dir,'album')
  await mkdir(albumDir)
  await copyFile(join(input,'thumbnail'),join(albumDir,'thumbnail'))
  // A native publication without a custom crop uses its actual ordinary thumbnail.
  await copyFile(join(input,'crop_thumbnail'),join(albumDir,'crop_thumbnail')).catch(error=>{
    if (error.code!=='ENOENT') throw error
  })
  await writeFile(join(albumDir,'scene_meta_list'),encode('album.SceneMetaList',{scenes}))
  const albumCid = await network.addDirectory(albumDir)
  const albumIdentity = 'native-synthetic-album'
  const key = await generateKeyPair('Ed25519')
  const encoder = new TextEncoder()
  const albumIpfsHash = `/ipfs/${albumCid}`
  const albums = [{identity:albumIdentity,ipfsHash:albumIpfsHash,version:1,
    name:'Native synthetic album',sceneNum:scenes.length,publicKey:publicKeyToProtobuf(key.publicKey),
    signature:await key.sign(encoder.encode(albumIdentity)),
    ipfsHashSignature:await key.sign(encoder.encode(`${albumIpfsHash}@1`))}]
  const albumListPath = join(dir,'album_meta_list')
  await writeFile(albumListPath,encode('album.AlbumMetaList',{albums}))
  const albumListCid = await network.addFile(albumListPath)
  const sourcePath = join(dir,'source')
  await writeFile(sourcePath,encode('p2p.Source',{
    name:'Native synthetic test source',publisherName:'Local test author',
    iconBytes:await readFile(join(input,'thumbnail')),
    manifests:[{sourceAddress:`/ipns/${network.sourceName}`,metaIpfsHash:`/ipfs/${albumListCid}`,
      albumNum:1,sceneNum:scenes.length}],
  }))
  const sourceName = await network.publishSource(sourcePath)
  if (sourceName !== network.sourceName) throw new Error('Fixture publisher identity changed.')
  const operationPath = join(dir,'operation')
  await writeFile(operationPath,encode('p2p.Operation',{source:{}}))
  const operationCid = await network.addFile(operationPath)
  const operationAlias = 'native-test-operation'
  await network.generateKey(operationAlias)
  const operationIpns = await network.publishName(operationCid,operationAlias)
  return {sourceName,albumCid,albumIdentity,albumListCid,sceneIds:scenes.map(scene=>String(scene.identity)),sceneCids:scenes.map(scene=>String(scene.ipfsHash)),
    operationIpns,packetSha256:packetDigests[0],actionNum:Number(scenes[0]?.actionNum??0)}
}
