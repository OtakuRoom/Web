import { afterEach, expect, it, vi } from 'vitest'
import { CID } from 'multiformats/cid'
import { sha256 } from 'multiformats/hashes/sha2'
import { loadSource, loadSourceNames } from '../../src/app/runtime'
import { rememberArtwork, rememberSource } from '../../src/catalog/snapshots'
import { followChoice, previousEdition } from '../../src/records/edition'
import { favorites, type FavoriteEntry } from '../../src/records/storage'

vi.mock('../../src/app/runtime', () => ({ loadSource: vi.fn(), loadSourceNames: vi.fn() }))
vi.mock('../../src/catalog/snapshots', () => ({ rememberArtwork: vi.fn(), rememberSource: vi.fn() }))

const source = 'k51qzi5uqu5diwt9jtoj58nc0scd99g9jo8qruewwx8xyiybpqmdgv4horfgm6'
const other = 'k51qzi5uqu5diawzktwy3wpi6urg11uya4ykceva88yde9j44fzcalo4nspjga'
const [old, current, separate] = await Promise.all([1, 2, 3].map(async n =>
  CID.createV1(0x70, await sha256.digest(Uint8Array.of(n)))))
const path = (cid: CID, name = source) => '/album/view/' + cid + '?source=' + name
const metadata = { signer: 'publisher', identity: 'series', version: 3 }
const album = { path: path(current), title: 'Moon', album: metadata }
const previous = { path: path(old), title: 'First title', album: { ...metadata, version: 2 } }
const scene = { path: album.path.replace('?', '/scene/one?'), title: 'Moon · 1' }
const selection = { path: album.path + '&scene=one', title: 'Moon · 1' }
const sourceLink = { path: '/source/view/' + source, title: 'Moon' }
function choose(rows: FavoriteEntry[], target: FavoriteEntry = album) {
  favorites.value = rows
  const choice = followChoice(target)
  expect(favorites.value).toBe(rows)
  return choice
}

afterEach(() => {
  favorites.value = []
  for (const fn of [loadSource, loadSourceNames, rememberArtwork, rememberSource]) expect(fn).not.toHaveBeenCalled()
})

it('keeps source links, scenes, selected scenes and old plain links individually removable', () => {
  const links = [scene, selection, sourceLink, { path: '/album/view/old', title: 'Moon' }]
  expect(choose(links)).toEqual({ action: 'add' })
  for (const link of links) {
    expect(choose([album, ...links], link)).toEqual({ action: 'remove', saved: link })
    expect(choose([album], link)).toEqual({ action: 'add' })
    expect(choose([link, { ...link }], link)).toEqual({ action: 'conflict' })
  }
})

it('accepts one matching edition or one bare legacy link, including CIDv0 spelling', () => {
  for (const cid of [current, current.toV0()]) {
    const bare = { path: path(cid), title: 'Renamed' }
    for (const saved of [bare, { ...bare, album: metadata }]) {
      const choice = choose([sourceLink, saved, selection, scene])
      expect(choice).toEqual({ action: 'remove', saved })
      if (choice.action === 'remove') expect(choice.saved).toBe(saved)
    }
  }
})

it('does not mistake matching titles or identical content from another source for the same album', () => {
  const otherTitle = { ...album, path: path(separate), album: { ...metadata, identity: 'different' } }
  const otherSource = { ...album, path: path(current, other) }
  expect(choose([otherSource, otherTitle])).toEqual({ action: 'add' })
  expect(choose([album, otherSource, otherTitle])).toEqual({ action: 'remove', saved: album })
})

it('requires an exact signed binding for the same source and CID, even for aliases', () => {
  for (const cid of [current, current.toV0()]) {
    for (const change of [{ signer: 'another' }, { identity: 'another' }, { version: 2 }, { version: 4 },
      { version: NaN }, { version: 0 }, { signer: '' }, { identity: '' }]) {
      expect(choose([{ ...album, path: path(cid), album: { ...metadata, ...change } }])).toEqual({ action: 'conflict' })
    }
  }
  expect(choose([album], { path: album.path, title: album.title })).toEqual({ action: 'conflict' })
  expect(choose([{ ...album, album: null } as unknown as FavoriteEntry])).toEqual({ action: 'conflict' })
})

it('only offers the unique older signed edition with a different CID for confirmation', () => {
  expect(choose([scene, previous])).toEqual({ action: 'update', saved: previous })
  expect(previousEdition(album)).toBe(previous)
  for (const change of [{ signer: 'another' }, { version: 3 }, { version: 4 }, { version: 0 }]) {
    const incompatible = { ...previous, album: { ...previous.album, ...change } }
    expect(choose([incompatible])).toEqual({ action: 'conflict' })
    expect(previousEdition(album)).toBeUndefined()
  }
})

it('rejects ambiguous current and prior editions independently of row order', () => {
  const alias = { ...album, path: path(current.toV0()) }
  const oldAlias = { ...previous, path: path(old.toV0()), album: { ...metadata, identity: 'another' } }
  const bare = { path: album.path, title: album.title }
  for (const rows of [[album, alias], [album, previous], [bare, previous], [previous, oldAlias],
    [album, bare], [previous, { ...previous }]]) {
    for (const stored of [rows, [...rows].reverse()]) {
      expect(choose(stored)).toEqual({ action: 'conflict' })
      expect(previousEdition(album)).toBeUndefined()
    }
  }
})

it('never treats a malformed target or an invalid prior CID as an upgrade', () => {
  const broken = { ...album, path: '/album/view/broken?source=' + source }
  expect(choose([{ ...broken, album: previous.album }])).toEqual({ action: 'conflict' })
  for (const target of [broken, { ...album, path: scene.path }, { ...album, path: selection.path },
    { ...album, album: { ...metadata, signer: '' } }]) {
    expect(choose([], target)).toEqual({ action: 'conflict' })
  }
})

it('checks a batch of new editions without scanning every saved link per album', async () => {
  const count = 64
  let reads = 0
  const links = await Promise.all(Array.from({ length: 2 * count }, async (_, i) =>
    path(CID.createV1(0x70, await sha256.digest(Uint8Array.of(10, i))))))
  const saved = links.slice(0, count).map((value, i) => ({
    ...previous, album: { ...previous.album, identity: 'item-' + i },
    get path() { reads++; return value },
  }))
  favorites.value = saved
  const newer = links.slice(count).map((value, i) => ({
    ...album, path: value, album: { ...album.album, identity: 'item-' + i },
  }))
  for (let i = 0; i < count; i++) expect(previousEdition(newer[i])).toBe(saved[i])
  // Count link reads so the test is independent of CPU speed.
  expect(reads).toBeLessThan(count * 20)
  favorites.value = [newer[0], ...saved.slice(1)]
  expect(followChoice(newer[0])).toEqual({ action: 'remove', saved: newer[0] })
})
