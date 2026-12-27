// Prepare a static Pages deployment from the already-tested native-production
// build, then verify the exact artifact again before any publishing step.
import { createHash } from 'node:crypto'
import { readFile, readdir, stat, lstat, writeFile } from 'node:fs/promises'
import { resolve, relative, join, sep } from 'node:path'
import { pathToFileURL } from 'node:url'

const child404 = ['_native-production/404.html', 'assets/404.html', 'licenses/404.html']
const notFound = '<!doctype html>\n<html lang="en"><meta charset="utf-8"><title>Not Found</title><h1>Asset not found</h1><p>Reload the page before continuing.</p></html>\n'
const baseHeaders = `/*
  Content-Security-Policy: default-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'
  Cache-Control: no-cache
  X-Robots-Tag: noindex

https://web.otakuroom.net/*
  ! Content-Security-Policy
  Content-Security-Policy: default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; media-src 'self' blob:; font-src 'self'; connect-src 'self' https: wss:; worker-src 'self' blob:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'
  ! X-Robots-Tag

/config.json
  ! Cache-Control
  Cache-Control: no-store
`
const metadata = new Set(['_headers', ...child404])
const siteFiles = new Set(['index.html', 'config.json', 'media-worker.js'])
const versioned = /^_native-production\/[0-9a-f]{64}\//
const hashedAsset = /^assets\/[A-Za-z0-9_-]+-[A-Za-z0-9_-]{8}\.[A-Za-z0-9]+$/
const safePath = /^(?:[A-Za-z0-9_-][A-Za-z0-9._-]*\/)*[A-Za-z0-9_-][A-Za-z0-9._-]*$/
const hash = bytes => createHash('sha256').update(bytes).digest('hex')

async function inventory(root) {
  const files = []
  if (!(await lstat(root)).isDirectory()) throw Error('Expected a regular dist directory.')
  async function walk(directory) {
    for (const entry of await readdir(directory, { withFileTypes: true })) {
      const full = join(directory, entry.name)
      const path = relative(root, full).split(sep).join('/')
      if (!safePath.test(path)) throw Error('Unsupported deployment path: ' + path)
      if (entry.isDirectory()) await walk(full)
      else {
        if (!entry.isFile()) throw Error('Non-regular deployment file: ' + path)
        const { size } = await stat(full)
        if (size > 25 * 1024 * 1024) throw Error('Pages file exceeds 25 MiB: ' + path)
        files.push({ path, bytes: size, sha256: hash(await readFile(full)) })
      }
    }
  }
  await walk(root)
  if (files.length > 20_000) throw Error('Pages file count exceeds documented free limit.')
  return files.sort((a,b) => a.path < b.path ? -1 : a.path > b.path ? 1 : 0)
}

function headers(files) {
  const original = files.filter(f => !metadata.has(f.path))
  const versions = new Set(original.filter(f => versioned.test(f.path)).map(f => f.path.split('/')[1]))
  if (versions.size !== 1) throw Error('Expected one tested native-production version.')
  const prefix = '_native-production/' + [...versions][0] + '/'
  for (const path of [...siteFiles, prefix+'codec.js', prefix+'libav/sources/SHA256SUMS']) {
    if (!original.some(f=>f.path===path)) throw Error('Required production asset missing: ' + path)
  }
  for (const { path } of original) {
    if (!siteFiles.has(path) && !versioned.test(path) && !hashedAsset.test(path) && !path.startsWith('licenses/')) {
      throw Error('Unexpected production asset; review before publishing: ' + path)
    }
  }
  const cache = original.filter(f => versioned.test(f.path) || hashedAsset.test(f.path))
  if (cache.length + 3 > 100) throw Error('Pages _headers rule limit exceeded.')
  return baseHeaders + cache.map(f => '\n/' + f.path + '\n  ! Cache-Control\n  Cache-Control: public, max-age=31536000, immutable\n').join('')
}

export async function preparePages(root, manifest, commit) {
  validateArguments(root, manifest, commit)
  const original = await inventory(root)
  if (original.some(f => metadata.has(f.path))) throw Error('Prepare requires an unmodified test-passed dist.')
  await writeFile(join(root, '_headers'), headers(original), { flag: 'wx' })
  for (const path of child404) await writeFile(join(root, path), notFound, { flag: 'wx' })
  const files = await inventory(root)
  // The header/404 generator must never change a tested asset.
  if (JSON.stringify(files.filter(f=>!metadata.has(f.path))) !== JSON.stringify(original)) throw Error('Tested assets changed.')
  await writeFile(manifest, JSON.stringify({ commit, files })+'\n', { flag:'wx' })
  await verifyPages(root, manifest, commit)
}

function validateArguments(root, manifest, commit) {
  if (!/^[0-9a-f]{40}$/.test(commit) || resolve(manifest).startsWith(resolve(root)+sep) || resolve(manifest)===resolve(root)) {
    throw Error('Expected exact commit SHA and a manifest outside dist.')
  }
}

export async function verifyPages(root, manifest, commit) {
  validateArguments(root, manifest, commit)
  const expected = JSON.parse(await readFile(manifest,'utf8'))
  const files = await inventory(root)
  if (expected.commit !== commit || JSON.stringify(expected.files) !== JSON.stringify(files)) throw Error('Artifact manifest mismatch.')
  if (await readFile(join(root,'_headers'),'utf8') !== headers(files)) throw Error('Pages headers mismatch.')
  for (const path of child404) if (await readFile(join(root,path),'utf8') !== notFound) throw Error('Missing static 404: ' + path)
  console.log('Pages artifact verified: ' + commit + ' (' + files.length + ' files), manifest SHA256=' + hash(await readFile(manifest)))
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const [mode, root, manifest, commit] = process.argv.slice(2)
  if (!root || !manifest || !commit || !['prepare','verify'].includes(mode)) throw Error('Usage: prepare-pages.mjs prepare|verify dist manifest commit')
  await (mode==='prepare' ? preparePages : verifyPages)(root,manifest,commit)
}
