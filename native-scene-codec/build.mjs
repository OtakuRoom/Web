import { createHash } from 'node:crypto'
import { readFileSync, mkdirSync, copyFileSync, existsSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { resolve, join } from 'node:path'

const codec = fileURLToPath(new URL('.', import.meta.url))
const app = resolve(codec, '..')
const env = process.env
const peers = (env.VITE_PREVIEW_PEERS ?? '').split(',').map(peer => peer.trim()).filter(Boolean)
if (env.VITE_NATIVE_CODEC_TEST !== 'true' || env.VITE_PREVIEW_ISOLATED !== 'true' ||
    env.VITE_PUBLIC_METADATA_ONLY === 'true' || !(env.VITE_PREVIEW_SOURCES ?? '').trim() || !(env.VITE_TEST_OPERATION ?? '').trim() ||
    !peers.length || peers.some(peer => !/^\/ip4\/127\.0\.0\.1\//.test(peer))) {
  throw new Error('Native scene build requires an explicitly authorized isolated loopback fixture.')
}
const source = readFileSync(join(codec, 'lib/native_crypto_snapshot.dart'))
if (createHash('sha256').update(source).digest('hex') !== '3544836042d31c197a2994491ddb67b62f3353fe6b134769d44edd6f0ec0de02') {
  throw new Error('Native crypto source snapshot differs from its reviewed revision.')
}

function run(command, args, cwd) {
  const result = spawnSync(command, args, {cwd,env,stdio:'inherit'})
  if (result.error) throw result.error
  if (result.status !== 0) throw new Error(`Command failed: ${command}`)
}

const dart = env.OTAKU_NATIVE_DART || 'dart'
const version = spawnSync(dart,['--version'],{encoding:'utf8',env})
if (version.status !== 0 || !/Dart SDK version: 3\.13\.7\b/.test(version.stdout+version.stderr)) {
  throw new Error('Native scene compiler requires the pinned Dart SDK 3.13.7.')
}
run(dart,['pub','get','--enforce-lockfile'],codec)
// Windows Corepack is commonly a .cmd shim; only this fixed command needs cmd.
if (process.platform === 'win32') run('cmd.exe',['/d','/s','/c','corepack pnpm build'],app)
else run('corepack',['pnpm','build'],app)
const destination = join(app,'dist','_native-test')
if (!existsSync(destination)) mkdirSync(destination)
run(dart,['compile','js','-O2','-o',join(destination,'codec.js'),'lib/codec.dart'],codec)
copyFileSync(join(codec,'THIRD_PARTY_NOTICES.txt'),join(destination,'THIRD_PARTY_NOTICES.txt'))

// Only the explicit native test artifact gets the pinned LGPL demuxer files.
// Keep the versions/hash checked rather than dynamically fetching a CDN.
const libavFiles = {
  'libav-6.11.9.0.2-webcodecs.mjs': 'd468aed5b8efe25cb41a94348a35762e139e67544a3e1378bf55db7600640fb2',
  'libav-6.11.9.0.2-webcodecs.wasm.mjs': '04f12ed51216fc6b0398b2dfca9eb2bbe1dc6c773ff94a56519d2560d55d8c7e',
  'libav-6.11.9.0.2-webcodecs.wasm.wasm': '185bea2f65010d4b1d5cbf4fb0499126b5d886e7d9bce5287fc0e6b9ed99e7b1',
}
const libavSource = join(app,'node_modules','@libav.js','variant-webcodecs','dist')
const libavDestination = join(destination,'libav')
mkdirSync(libavDestination,{recursive:true})
for (const [name,digest] of Object.entries(libavFiles)) {
  const input = join(libavSource,name)
  if (createHash('sha256').update(readFileSync(input)).digest('hex') !== digest) {
    throw new Error('Pinned native test demuxer file differs from the reviewed artifact.')
  }
  copyFileSync(input,join(libavDestination,name))
}

copyFileSync(join(codec,'LIBAV-NOTICE.md'),join(libavDestination,'LIBAV-NOTICE.txt'))
