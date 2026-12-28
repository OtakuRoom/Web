export const readingDirections = ['auto', 'left', 'right', 'single', 'cascade'] as const

export interface ViewportHint {
  readonly action: string
  readonly direction: (typeof readingDirections)[number]
  readonly zoom: number
  readonly x: number
  readonly y: number
  readonly video?: { readonly time: number; readonly rate: number }
}

export interface ViewportBinding {
  readonly signedPath: string
  readonly sceneCID: string
  readonly sceneVersion: number
  readonly kind: number
}

export interface SavedViewport extends ViewportBinding {
  readonly version: 1
  readonly token: string
  readonly hint: ViewportHint
}

function bounded(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && value >= min && value <= max
}

// Project both decoded positions and untrusted storage. Never persist paths
// to attachments, playback volume, decrypted content or renderer state.
export function viewportHint(value: unknown): ViewportHint | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return
  const { action, direction, zoom, x, y, video } = value as ViewportHint
  if (typeof action !== 'string' || !/^[a-zA-Z0-9_-]{1,96}$/.test(action) ||
      !readingDirections.includes(direction) ||
      !bounded(zoom, 1, 4) || !bounded(x, 0, 1) || !bounded(y, 0, 1)) return
  const hint = { action, direction, zoom, x, y }
  if (video === undefined) return hint
  if (!video || Array.isArray(video)) return
  const { time, rate } = video
  if (!bounded(time, 0, 604800) || !bounded(rate, 0.25, 2) || !Number.isInteger(rate * 4)) return
  return { ...hint, video: { time, rate } }
}

export function savedViewport(value: unknown): SavedViewport | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return
  const { version, token, signedPath, sceneCID, sceneVersion, kind, hint } = value as SavedViewport
  if (version !== 1 || typeof token !== 'string' || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(token) ||
      typeof signedPath !== 'string' || signedPath.length > 2048 ||
      !/^\/ipfs\/[a-zA-Z0-9_-]{1,160}(?:\/[^/\\\x00-\x1f\x7f?#]+)*$/.test(signedPath) ||
      signedPath.split('/').some(part => part === '.' || part === '..') ||
      typeof sceneCID !== 'string' || !/^[a-zA-Z0-9_-]{1,160}$/.test(sceneCID) ||
      !Number.isSafeInteger(sceneVersion) || sceneVersion < 1 || ![0, 1, 2, 3].includes(kind)) return
  const safe = viewportHint(hint)
  if (safe) return { version, token, signedPath, sceneCID, sceneVersion, kind, hint: safe }
}

export function sameBinding(saved: ViewportBinding, binding: ViewportBinding) {
  return saved.signedPath === binding.signedPath && saved.sceneCID === binding.sceneCID &&
    saved.sceneVersion === binding.sceneVersion && saved.kind === binding.kind
}
