import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { appReleaseVersion, syncReleaseVersion } from './sync-release-version.mjs'

test('matches the App release, excluding only build metadata', () => {
  assert.equal(appReleaseVersion('version: 1.8.36+11\n'), '1.8.36')
  assert.equal(appReleaseVersion('version: "2.0.0-rc.2+99" # release\n'), '2.0.0-rc.2')
  assert.equal(appReleaseVersion('name: app\nversion: 2.0.0\n  version: nested\n'), '2.0.0')
})

test('rejects missing, ambiguous or invalid version declarations', () => {
  for (const invalid of ['name: app', 'version: 1.0.0\nversion: 1.0.1', 'version: 1', 'version: 01.0.0',
    'version: 1.0.0-01', 'version: 1.0.0+a_b', 'version: 1.0.0+']) {
    assert.throws(() => appReleaseVersion(invalid))
  }
})

test('version synchronization preserves the dependency contract and checks stale values', t => {
  const directory = mkdtempSync(join(tmpdir(), 'otakuroom-release-'))
  t.after(() => rmSync(directory, { recursive: true, force: true }))
  const pubspec = join(directory, 'pubspec.yaml')
  const manifest = join(directory, 'package.json')
  const original = {name:'otakuroom-web-app',version:'0.1.0',dependencies:{renderer:'https://example.invalid/fixed.tgz'}}
  writeFileSync(pubspec, 'version: 1.8.36+11\n')
  writeFileSync(manifest, JSON.stringify(original))
  assert.throws(() => syncReleaseVersion(pubspec, manifest, true), /not aligned/)
  assert.deepEqual(JSON.parse(readFileSync(manifest)), original)
  assert.equal(syncReleaseVersion(pubspec, manifest), '1.8.36')
  assert.deepEqual(JSON.parse(readFileSync(manifest)), {...original, version:'1.8.36'})
  const aligned = readFileSync(manifest)
  assert.equal(syncReleaseVersion(pubspec, manifest, true), '1.8.36')
  assert.equal(syncReleaseVersion(pubspec, manifest), '1.8.36')
  assert.deepEqual(readFileSync(manifest), aligned)
})
