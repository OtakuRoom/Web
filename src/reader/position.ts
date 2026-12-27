import type { AlbumView, PublicScene } from '../app/runtime'
import type { ReadingPosition } from './state'

// In-memory viewport hints only. Neither a saved position nor a history link
// grants access. A new principal, policy or publication gets a different key.
export type Viewports = Map<string, ReadingPosition>
const ordinary: Viewports = new Map()
export function positionKey(view: AlbumView, scene: PublicScene, account: number, catalog: number) {
  const { album, source } = view
  return JSON.stringify([account, catalog, source.sourceName, source.signedPath, album.identity,
    album.signer, album.ipfsHash, album.version, scene.identity, scene.ipfsHash, scene.version])
}

export function recall(key: string, positions = ordinary) { return positions.get(key) }
export function keep(key: string, value: ReadingPosition, positions = ordinary) {
  positions.delete(key)
  positions.set(key, value)
  if (positions.size > 24) positions.delete(positions.keys().next().value!)
}

/** Preserve the point under the cursor when zooming a centered or clipped page. */
export function anchoredOffset(cursor: number, start: number, size: number, newStart: number, newSize: number) {
  if (size <= 0 || newSize <= 0) return 0
  const fraction = Math.min(1, Math.max(0, (cursor - start) / size))
  return newStart + fraction * newSize - cursor
}
