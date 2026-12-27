import { expect, it } from 'vitest'
import type { AlbumView } from '../../src/app/runtime'
import { anchoredOffset, keep, positionKey, recall } from '../../src/reader/position'
import type { ReadingPosition } from '../../src/reader/state'

const view: AlbumView = {
  album: {
    sourceName: 'series', name: 'Day', identity: 'day', ipfsHash: 'edition', signer: 'signed', version: 2,
    sceneNum: 1, thumbnailPath: '', customTagKeys: [], systemTagIds: [],
  },
  source: {
    sourceName: 'series', signedPath: '/ipfs/published', name: 'Series', description: '', publisherName: 'Author',
    manifests: [], tagIds: [], tags: {}, filters: [],
  },
  scenes: [{ identity: 'clip', ipfsHash: 'content', version: 1, kind: 2, bookmark: 'Show', actionNum: 2 }],
}
const [scene] = view.scenes
const marker: ReadingPosition = {
  action: '2', direction: 'auto', zoom: 1.5, left: 48, top: 22, video: { time: 81.625, rate: 1.25 },
}

it('preserves the exact paused position only within the signed publication and current session', () => {
  const key = positionKey(view, scene, 4, 5)
  keep(key, marker)
  expect(recall(positionKey(view, scene, 4, 5))).toEqual(marker)
  const newSource = { ...view.source, signedPath: '/ipfs/updated' }
  const newAlbum = { ...view.album, signer: 'other' }
  for (const other of [
    positionKey(view, scene, 6, 5),
    positionKey(view, scene, 4, 6),
    positionKey(view, { ...scene, ipfsHash: 'other' }, 4, 5),
    positionKey(view, { ...scene, version: 2 }, 4, 5),
    positionKey({ ...view, source: newSource }, scene, 4, 5),
    positionKey({ ...view, album: newAlbum }, scene, 4, 5),
  ]) expect(recall(other)).toBeUndefined()
})

it('reviewing many scenes cannot replace or evict an ordinary paused video', () => {
  const key = positionKey(view, scene, 7, 8)
  const review = new Map<string, ReadingPosition>()
  keep(key, marker)
  expect(recall(key, review)).toBeUndefined()
  keep(key, { ...marker, video: { time: 1, rate: 2 } }, review)
  expect(recall(key, review)?.video?.time).toBe(1)
  for (let i = 0; i < 24; i++) keep(String(i), marker, review)
  expect(recall(key, review)).toBeUndefined()
  expect(review.size).toBe(24)
  expect(recall(key)).toEqual(marker)
})

it('evicts the least recently saved viewport without retaining any media', () => {
  for (let i = 0; i < 24; i++) keep(String(i), marker)
  keep('0', { ...marker, left: 73 })
  keep('next', marker)
  expect(recall('0')?.left).toBe(73)
  expect(recall('1')).toBeUndefined()
  expect(recall('next')).toEqual(marker)
})

it('anchors zoom to the same image point across a centered-to-clipped transition', () => {
  expect(anchoredOffset(300, 200, 400, 0, 1600)).toBe(100)
  expect(anchoredOffset(120, -40, 640, 0, 320)).toBe(-40)
  expect(anchoredOffset(0, 0, 0, 0, 0)).toBe(0)
})
