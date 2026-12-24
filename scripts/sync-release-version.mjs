// Keep the Web release version aligned with the locally authorized App release.
// The Flutter build number is not part of the version sent to UserServer.
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

export function appReleaseVersion(pubspec) {
  const versions = pubspec.split(/\r?\n/).filter(line => /^version\s*:/.test(line))
  if (versions.length !== 1) throw new Error('Expected exactly one top-level App version.')
  const value = /^version\s*:\s*(?:"([^"]+)"|'([^']+)'|([^\s#]+))(?:\s+#.*)?\s*$/.exec(versions[0])
  if (!value) throw new Error('Invalid App version.')
  const match = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-([\w-]+(?:\.[\w-]+)*))?(?:\+([\w-]+(?:\.[\w-]+)*))?$/.exec(value[1] ?? value[2] ?? value[3])
  if (!match || /_/.test(match[0]) || match[4]?.split('.').some(part => /^0\d+$/.test(part))) {
    throw new Error('App version must be valid SemVer.')
  }
  return match.slice(1, 4).join('.') + (match[4] ? '-' + match[4] : '')
}

export function syncReleaseVersion(pubspecPath, manifestPath, check = false) {
  const version = appReleaseVersion(readFileSync(pubspecPath, 'utf8'))
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))
  if (manifest.name !== 'otakuroom-web-app') throw new Error('Unexpected Web package manifest.')
  if (manifest.version === version) return version
  if (check) throw new Error('Web release version is not aligned with App: ' + version)
  manifest.version = version
  writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n')
  return version
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [, , pubspecPath, option, ...extra] = process.argv
  if (!pubspecPath || option !== undefined && option !== '--check' || extra.length) {
    throw new Error('Usage: node scripts/sync-release-version.mjs <local App pubspec.yaml> [--check]')
  }
  const manifest = fileURLToPath(new URL('../package.json', import.meta.url))
  console.log('Web release version: ' + syncReleaseVersion(pubspecPath, manifest, option === '--check'))
}
