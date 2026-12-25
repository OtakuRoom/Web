import { createHash } from 'node:crypto'
import { readFileSync, mkdirSync, copyFileSync, mkdtempSync, rmSync, cpSync, writeFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { resolve, join } from 'node:path'
import { tmpdir } from 'node:os'
import { assetVersion } from './asset-version.mjs'

const codec = fileURLToPath(new URL('.', import.meta.url))
const app = resolve(codec, '..')
const env = { ...process.env }
const production = process.argv[2] === '--production'
if (process.argv.length > (production ? 3 : 2)) throw new Error('Unknown native codec build mode.')
if (production) {
  const forbidden = ['VITE_NATIVE_CODEC_TEST', 'VITE_PREVIEW_ISOLATED', 'VITE_PREVIEW_SOURCES',
    'VITE_PREVIEW_PEERS', 'VITE_PREVIEW_SERVER', 'VITE_TEST_OPERATION', 'VITE_PUBLIC_METADATA_ONLY']
  if (forbidden.some(name => env[name]?.trim())) {
    throw new Error('Production codec build does not accept test/preview overrides.')
  }
  env.VITE_NATIVE_CODEC_PRODUCTION = 'true'
} else {
  const peers = (env.VITE_PREVIEW_PEERS ?? '').split(',').map(peer => peer.trim()).filter(Boolean)
  if (env.VITE_NATIVE_CODEC_PRODUCTION || env.VITE_NATIVE_CODEC_TEST !== 'true' ||
      env.VITE_PREVIEW_ISOLATED !== 'true' || env.VITE_PUBLIC_METADATA_ONLY === 'true' ||
      !(env.VITE_PREVIEW_SOURCES ?? '').trim() || !(env.VITE_TEST_OPERATION ?? '').trim() ||
      !peers.length || peers.some(peer => !/^\/ip4\/127\.0\.0\.1\//.test(peer))) {
    throw new Error('Native scene build requires an explicitly authorized isolated loopback fixture.')
  }
}

function hash(path) {
  return createHash('sha256').update(readFileSync(path)).digest('hex')
}

function verifyCopy(source, destination, expected) {
  if (hash(source) !== expected) throw new Error('Pinned native codec input differs from its reviewed checksum.')
  copyFileSync(source, destination)
}

const source = join(codec, 'lib/native_crypto_snapshot.dart')
if (hash(source) !== '3544836042d31c197a2994491ddb67b62f3353fe6b134769d44edd6f0ec0de02') {
  throw new Error('Native crypto source snapshot differs from its reviewed revision.')
}

function run(command, args, cwd) {
  const result = spawnSync(command, args, {cwd,env,stdio:'inherit'})
  if (result.error) throw result.error
  if (result.status !== 0) throw new Error(`Command failed: ${command}`)
}

const libavFiles = {
  'libav-6.11.9.0.2-webcodecs.mjs': 'd468aed5b8efe25cb41a94348a35762e139e67544a3e1378bf55db7600640fb2',
  'libav-6.11.9.0.2-webcodecs.wasm.mjs': '04f12ed51216fc6b0398b2dfca9eb2bbe1dc6c773ff94a56519d2560d55d8c7e',
  'libav-6.11.9.0.2-webcodecs.wasm.wasm': '185bea2f65010d4b1d5cbf4fb0499126b5d886e7d9bce5287fc0e6b9ed99e7b1',
}
const libavSources = {
  'libav.js-source-only.tar.xz': '0bcfae2c8d5a4543bbbf91d95d0ff491463ece3cfa3751330d609a73dc63e876',
  'ffmpeg-9.0.2.tar.xz': '8c3850283eb25fa026482078a04051e0be17347b09ef81a0849bec15a96e002e',
  'opus-1.6.1.tar.gz': '6ffcb593207be92584df15b32466ed64bbec99109f007c82205f0194572411a1',
  'emfiberthreads-1.3.tar.gz': '0fe933d7742de3b3213608e0fb087a1ae0d060604d5835f7c9cdfcee0fc8cbcb',
}

const sourcesRelease = 'https://github.com/OtakuRoom/Web/releases/download/codec-sources-libavjs-6.11.9.0.2-r1/'
const sourceNotice = {
  'LIBAV-NOTICE.md': '3d696a61c4c2777e82b8f0a70f21f58969679ae8fd4dc76927418da8e2747891',
  'prepare-libav-sources.py': '13ca76975a47a6e037b722b5799e04c6c1b92a1487275c0a1593c6e7b560d9eb',
}
const sourceManifestHash = 'f94a2f942cffc91250c2459d5c10f5927060be24e25132322387c48d3861fbe6'
const sourceSizes = {
  'libav.js-source-only.tar.xz':351688,
  'ffmpeg-9.0.2.tar.xz':12040788,
  'opus-1.6.1.tar.gz':10472813,
  'emfiberthreads-1.3.tar.gz':7802,
  'SHA256SUMS':529,
}

async function downloadSource(name, expected) {
  const response = await fetch(new URL(name,sourcesRelease),{signal:AbortSignal.timeout(120_000)})
  if (!response.ok || new URL(response.url).protocol !== 'https:') {
    throw new Error('Pinned corresponding source release is unavailable.')
  }
  const data = Buffer.from(await response.arrayBuffer())
  if (data.length !== sourceSizes[name] || createHash('sha256').update(data).digest('hex') !== expected) {
    throw new Error('Pinned corresponding source release failed checksum verification.')
  }
  return data
}

async function prepareSources(sources) {
  mkdirSync(sources)
  const manifest = Object.entries({...libavSources,...sourceNotice})
    .map(([name,digest]) => `${digest}  ${name}\n`).join('')
  if (createHash('sha256').update(manifest).digest('hex') !== sourceManifestHash) {
    throw new Error('Pinned source manifest differs from its reviewed revision.')
  }
  if (env.OTAKU_LIBAV_SOURCE_DIR?.trim()) {
    for (const [name,digest] of Object.entries(libavSources)) {
      verifyCopy(join(resolve(env.OTAKU_LIBAV_SOURCE_DIR),name),join(sources,name),digest)
    }
  } else {
    // The source-only release is downloaded at build time, never from the webpage.
    const released = await downloadSource('SHA256SUMS',sourceManifestHash)
    if (released.toString('utf8') !== manifest) throw new Error('Unexpected corresponding source manifest.')
    for (const [name,digest] of Object.entries(libavSources)) {
      writeFileSync(join(sources,name),await downloadSource(name,digest))
    }
  }
  for (const [name,digest] of Object.entries(sourceNotice)) {
    verifyCopy(join(codec,name),join(sources,name),digest)
  }
  writeFileSync(join(sources,'SHA256SUMS'),manifest)
}

const stage = mkdtempSync(join(tmpdir(), 'otaku-native-codec-'))
try {
  const assets = join(stage, 'assets')
  const libav = join(assets, 'libav')
  mkdirSync(libav, {recursive:true})
  const libavInput = join(app,'node_modules','@libav.js','variant-webcodecs','dist')
  for (const [name,digest] of Object.entries(libavFiles)) {
    verifyCopy(join(libavInput,name),join(libav,name),digest)
  }
  copyFileSync(join(codec,'LIBAV-NOTICE.md'),join(libav,'LIBAV-NOTICE.txt'))
  if (production) await prepareSources(join(libav,'sources'))

  const dart = env.OTAKU_NATIVE_DART || 'dart'
  const version = spawnSync(dart,['--version'],{encoding:'utf8',env})
  if (version.status !== 0 || !/Dart SDK version: 3\.13\.7\b/.test(version.stdout+version.stderr)) {
    throw new Error('Native scene compiler requires the pinned Dart SDK 3.13.7.')
  }
  const getArgs = ['pub','get','--enforce-lockfile']
  if (env.OTAKU_NATIVE_OFFLINE === 'true') getArgs.push('--offline')
  run(dart,getArgs,codec)
  // Only the reviewed JS output, not compiler intermediates or local path maps,
  // becomes a deployment artifact.
  const output = join(stage,'codec.js')
  run(dart,['compile','js','-O2','--no-source-maps','-o',output,'lib/codec.dart'],codec)
  copyFileSync(output,join(assets,'codec.js'))
  copyFileSync(join(codec,'THIRD_PARTY_NOTICES.txt'),join(assets,'THIRD_PARTY_NOTICES.txt'))
  copyFileSync(join(codec,'DART-SDK-LICENSE.txt'),join(assets,'DART-SDK-LICENSE.txt'))

  const directory = production ? `_native-production/${assetVersion(assets)}` : '_native-test'
  if (production) {
    env.OTAKU_NATIVE_CODEC_STAGE = assets
    env.VITE_NATIVE_CODEC_ASSET_BASE = directory
  }
  // Windows Corepack is commonly a .cmd shim; only this fixed command needs cmd.
  if (process.platform === 'win32') run('cmd.exe',['/d','/s','/c','corepack pnpm build'],app)
  else run('corepack',['pnpm','build'],app)
  cpSync(assets,join(app,'dist',directory),{recursive:true,errorOnExist:true,force:false})
} finally {
  rmSync(stage,{recursive:true,force:true})
}
