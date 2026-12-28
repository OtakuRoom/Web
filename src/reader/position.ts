import type { AlbumView, PublicScene } from '../app/runtime'
import type { SavedViewport, ViewportBinding, ViewportHint } from '../records/viewport'
import type { ReadingPosition } from './state'

// In-memory viewport hints only. Neither a saved position nor a history link
// grants access. A new principal, policy or publication gets a different key.
export type StartingPosition = ReadingPosition | ViewportHint
export type Viewports = Map<string, ReadingPosition>
const ordinary: Viewports = new Map()
export function positionKey(view: AlbumView, scene: PublicScene, account: number, catalog: number) {
  const { album, source } = view
  return JSON.stringify([account, catalog, source.sourceName, source.signedPath, album.identity,
    album.signer, album.ipfsHash, album.version, scene.identity, scene.ipfsHash, scene.version, scene.kind])
}

export function viewportBinding(view: AlbumView, scene: PublicScene): ViewportBinding {
  return { signedPath: view.source.signedPath, sceneCID: scene.ipfsHash, sceneVersion: scene.version, kind: scene.kind }
}

export function recall(key: string, positions = ordinary) { return positions.get(key) }
export function keep(key: string, value: ReadingPosition, positions = ordinary) {
  positions.delete(key)
  positions.set(key, value)
  if (positions.size > 24) positions.delete(positions.keys().next().value!)
}

// Only the admitted visit can carry sound across a same-document return.
// Clearing (even with Undo) or replacing a bookmark invalidates its token.
interface Sound { token: string; action: string; muted: boolean; volume: number }
const sounds = new Map<string, Sound>()
export function keepSound(key: string, token: string, action: string, video: ReadingPosition['video']) {
  if (video?.muted === undefined || video.volume === undefined) return
  sounds.delete(key)
  sounds.set(key, { token, action, muted: video.muted, volume: video.volume })
  if (sounds.size > 24) sounds.delete(sounds.keys().next().value!)
}

export function resumeViewport(key: string, visit?: SavedViewport) {
  if (!visit) return
  const { hint, token } = visit
  const sound = sounds.get(key)
  if (!hint.video || !sound || sound.token !== token || sound.action !== hint.action) return hint
  return { ...hint, video: { ...hint.video, muted: sound.muted, volume: sound.volume } }
}

/** Preserve the point under the cursor when zooming a centered or clipped page. */
export function anchoredOffset(cursor: number, start: number, size: number, newStart: number, newSize: number) {
  if (size <= 0 || newSize <= 0) return 0
  const fraction = Math.min(1, Math.max(0, (cursor - start) / size))
  return newStart + fraction * newSize - cursor
}
