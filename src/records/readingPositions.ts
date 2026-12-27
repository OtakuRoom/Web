import { historyAlbumKey, parseShare, sourceHintOf } from '../app/links'
import type { PublicAlbum } from '../catalog/publications'
import { sameBinding, savedViewport, type SavedViewport } from './viewport'

export type Edition = Pick<PublicAlbum, 'signer' | 'identity' | 'version'>

// A v1 position is a bookmark. Its optional viewport cannot authorize a scene.
export interface Position {
  path: string
  title: string
  edition?: Edition
  viewport?: SavedViewport
}

export function isPosition(value: unknown): value is Position {
  const row = value as Partial<Position> | null
  if (typeof row?.title !== 'string' || typeof row.path !== 'string' || parseShare(row.path) !== row.path ||
      !row.path.includes('/scene/') || !sourceHintOf(row.path)) return false
  const edition = row.edition
  // Legacy records have no edition. Never treat a damaged binding as legacy.
  return edition === undefined || (!!edition && typeof edition.signer === 'string' && !!edition.signer &&
    typeof edition.identity === 'string' && !!edition.identity && Number.isSafeInteger(edition.version) && edition.version > 0)
}

// Only copy known fields. An invalid viewport leaves the scene bookmark usable.
export function copyPosition({ path, title, edition, viewport }: Position): Position {
  if (!edition) return { path, title }
  const { signer, identity, version } = edition
  const row: Position = { path, title, edition: { signer, identity, version } }
  const safe = savedViewport(viewport)
  if (safe) row.viewport = safe
  return row
}

export function albumOf(path: string) {
  return historyAlbumKey(path) ?? path.replace(/\/scene\/[^/?]+\?/, '?')
}

/**
 * V1 stores the newest scene at the root and older entries in previous.
 * Project the latest valid bookmark for each of the 24 most recent albums.
 * For partial edits, validate all bookmarks and retain every row in order,
 * including unknown fields. Optional viewports still need separate validation.
 */
export function decodePositions(raw: string | null, mode: 'project' | 'preserve'): Position[] {
  if (raw === null) return []
  const { previous = [], ...latest } = JSON.parse(raw)
  if (!Array.isArray(previous)) throw Error('Invalid reading positions.')
  const entries: unknown[] = [latest, ...previous]
  if (mode === 'preserve') {
    if (!entries.every(isPosition)) throw Error('Invalid reading position.')
    return entries
  }
  const books = new Map<string, Position>()
  for (const entry of entries) {
    if (!isPosition(entry)) continue
    const key = albumOf(entry.path)
    if (!books.has(key)) books.set(key, copyPosition(entry))
    if (books.size === 24) break
  }
  if (!books.size) throw Error('Invalid reading positions.')
  return [...books.values()]
}

export function encodePositions([head, ...previous]: Position[]) {
  return JSON.stringify(previous.length ? { ...head, previous } : head)
}

export function sameEdition(a?: Edition, b?: Edition) {
  return a?.signer === b?.signer && a?.identity === b?.identity && a?.version === b?.version
}

// Moving within a scene changes the hint without starting a new visit.
export function sameVisit(a?: Position, b?: Position) {
  return a?.path === b?.path && a?.title === b?.title && sameEdition(a?.edition, b?.edition) &&
    a?.viewport?.token === b?.viewport?.token &&
    (!a?.viewport || (!!b?.viewport && sameBinding(a.viewport, b.viewport)))
}

// Undo restores the same position, but pre-clear tabs must not regain the
// ability to patch it. Preserve untouched visits and old v1 records exactly.
export function restoredProgress(original: string | null, remaining: string | null, newToken: () => string) {
  if (!original) return original
  const kept = new Set(decodePositions(remaining, 'preserve').map(row => row.path))
  const rows = decodePositions(original, 'preserve')
  let changed = false
  for (const row of rows) {
    if (!kept.has(row.path) && row.edition && row.viewport && savedViewport(row.viewport)) {
      row.viewport = { ...row.viewport, token: newToken() }
      changed = true
    }
  }
  return changed ? encodePositions(rows) : original
}
