import { historyAlbumKey, parseShare } from '../app/links'
import type { PublicAlbum } from '../catalog/publications'
import { sameBinding, savedViewport, type SavedViewport } from './viewport'

export type Edition = Pick<PublicAlbum, 'signer' | 'identity' | 'version'>

export interface Position {
  path: string
  title: string
  edition: Edition
  viewport?: SavedViewport
}

export function isEdition(value: unknown): value is Edition {
  const edition = value as Partial<Edition> | null
  return typeof edition?.signer === 'string' && !!edition.signer.trim() &&
    typeof edition.identity === 'string' && !!edition.identity.trim() &&
    typeof edition.version === 'number' && Number.isSafeInteger(edition.version) && edition.version > 0
}

export function isPosition(value: unknown): value is Position {
  const row = value as Partial<Position> | null
  return typeof row?.title === 'string' && typeof row.path === 'string' && row.path.includes('/scene/') &&
    parseShare(row.path) === row.path && !!historyAlbumKey(row.path) && isEdition(row.edition)
}

function objectRow(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value)
}

// V1 stores the newest scene at the root and older rows in previous. Keep
// unrelated rows intact when editing the shared, account-scoped snapshot.
export function decodePositions(raw: string | null): unknown[] {
  if (raw === null) return []
  const value: unknown = JSON.parse(raw)
  if (!objectRow(value)) throw Error('Invalid reading positions.')
  const { previous = [], ...latest } = value
  if (!Array.isArray(previous) || (!Object.hasOwn(latest, 'path') && !previous.length)) {
    throw Error('Invalid reading positions.')
  }
  return [latest, ...previous]
}

export function encodePositions([head, ...previous]: unknown[]) {
  if (!objectRow(head) || Object.hasOwn(head, 'previous') || (!Object.hasOwn(head, 'path') && !previous.length)) {
    throw Error('Invalid reading positions.')
  }
  return JSON.stringify(previous.length ? { ...head, previous } : head)
}

export function sameEdition(a: Edition, b: Edition) {
  return a.signer === b.signer && a.identity === b.identity && a.version === b.version
}

// Moving within a scene changes the hint without starting a new visit.
export function sameVisit(a?: Position, b?: Position) {
  if (!a || !b) return a === b
  const first = savedViewport(a.viewport)
  const second = savedViewport(b.viewport)
  return a.path === b.path && a.title === b.title && sameEdition(a.edition, b.edition) &&
    first?.token === second?.token && (!first || (!!second && sameBinding(first, second)))
}

// Only checkpoints of retained visits may move during confirmation or Undo.
export function sameRemovalProgress(before: string | null, after: string | null, removes: (path: string) => boolean) {
  if (before === after) return true
  try {
    const expected = decodePositions(before)
    const current = decodePositions(after)
    if (expected.length !== current.length) return false
    return expected.every((row, i) => {
      const live = current[i]
      const checkpoint = isPosition(live) && live.viewport
      if (checkpoint && isPosition(row) && !removes(row.path) &&
          savedViewport(row.viewport) && savedViewport(checkpoint)) {
        return JSON.stringify({ ...row, viewport: { ...row.viewport, hint: checkpoint.hint } }) === JSON.stringify(live)
      }
      return JSON.stringify(row) === JSON.stringify(live)
    })
  } catch {
    // An unreadable or malformed snapshot cannot establish a safe edit.
    return false
  }
}

// Undo gives each removed viewport a fresh token and keeps later samples
// on retained rows, including when an unrelated row shares the same path.
export function restoredProgress(
  original: string | null, remaining: string | null, removes: (path: string) => boolean, newToken: () => string,
) {
  if (!original) return original
  const kept = decodePositions(remaining)
  let next = 0
  const rows = decodePositions(original).map(row => {
    if (!isPosition(row) || !removes(row.path)) return kept[next++]
    if (savedViewport(row.viewport)) return { ...row, viewport: { ...row.viewport, token: newToken() } }
    return row
  })
  if (next !== kept.length) throw Error('Unexpected reading position during Undo.')
  return encodePositions(rows)
}
