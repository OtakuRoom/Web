import type { CanvasConfig } from '@otakuroom/canvas-renderer'
import type { VideoFile } from '../media/video-range'
import type { ViewportHint } from '../records/viewport'

export type SceneLayout = 'stack' | 'tileLeft' | 'tileRight' | 'tileTop' | 'text' | 'attachment' | 'video'
export type ReaderPresentation = 'single' | 'cascade' | 'multiply'
export type ReadingDirection = ViewportHint['direction']
export type MediaProblem = 'unsupported' | 'assets' | 'corrupt' | 'decode' | 'read'

export function canRetryPage(issue?: MediaProblem | 'blank') {
  return issue === 'read' || issue === 'decode'
}

export interface ReadingPosition {
  action: string
  top: number
  left: number
  zoom: number
  direction: ReadingDirection
  spread?: { width: number; ratios: readonly number[] }
  video?: { time: number; rate: number; muted?: boolean; volume?: number }
}

export interface ReaderCanvas {
  config: CanvasConfig
  textures: readonly { id: string; source: Blob; width: number; height: number }[]
}

/** Each action is one independently selectable page, including failed files. */
export type ReaderAction = {
  id: string
  label?: string
  path?: readonly string[]
  thumbnail?: Blob
} & (
  | { media: Blob; video?: never; canvas?: never; problem?: never }
  | { video: VideoFile; media?: never; canvas?: never; problem?: never }
  | { canvas: ReaderCanvas; video?: never; media?: never; problem?: never }
  | { problem: MediaProblem; video?: never; canvas?: never; media?: never }
)

export function presentation(layout: SceneLayout, direction: ReadingDirection): ReaderPresentation {
  switch (layout) {
    case 'tileTop': return 'cascade'
    case 'tileLeft':
    case 'tileRight':
      return direction === 'cascade' || direction === 'single' ? direction : 'multiply'
    default: return 'single'
  }
}

export function rightToLeft(layout: SceneLayout, direction: ReadingDirection) {
  if (direction === 'left' || direction === 'right') return direction === 'right'
  return layout === 'tileRight'
}

export function moveAction(
  page: number, length: number, step: 1 | -1, index: number, scenes: number,
): { action: number } | { scene: 1 | -1 } | undefined {
  if (!Number.isInteger(page) || page < 0 || page >= length || index < 0 || index >= scenes) return
  if (step === 1 ? page + 1 < length : page > 0) return { action: page + step }
  if (step === 1 ? index + 1 < scenes : index > 0) return { scene: step }
}

const formats = new Map<string, 'image' | 'video' | 'text'>([
  ['image/jpeg', 'image'], ['image/png', 'image'], ['image/gif', 'image'],
  ['image/webp', 'image'], ['image/avif', 'image'],
  ['video/mp4', 'video'], ['video/x-m4v', 'video'], ['video/webm', 'video'],
  ['video/quicktime', 'video'], ['video/x-matroska', 'video'], ['video/matroska', 'video'],
  ['text/plain', 'text'], ['text/html', 'text'], ['text/markdown', 'text'],
])

export function visualMedia(mime: string) {
  return formats.get(mime.split(';', 1)[0].trim().toLowerCase()) ?? 'unsupported'
}

export interface AttachmentRow {
  key: string
  name: string
  folder: boolean
  depth: number
  action?: number
}

function displayPath(action: ReaderAction) {
  const path = action.path
  if (!path?.length || path.length > 32 ||
      path.some(part => !part || part === '.' || part === '..' || /[\\/\x00-\x1f\x7f]/.test(part))) {
    return [action.label || action.id]
  }
  return path
}

export function attachmentParentKeys(action?: ReaderAction) {
  const folders = new Set<string>()
  if (action) {
    const path = displayPath(action)
    for (let n = 1; n < path.length; n++) folders.add(JSON.stringify(path.slice(0, n)))
  }
  return folders
}

/** Rows keep publication order and original indices even for interleaved folders. */
export function attachmentRows(actions: readonly ReaderAction[], expanded: ReadonlySet<string>) {
  const children = new Map<string, AttachmentRow[]>([['', []]])
  actions.forEach((item, action) => {
    const parts = displayPath(item)
    let parent = ''
    for (const [depth, name] of parts.entries()) {
      const folder = depth + 1 < parts.length
      const key = folder ? JSON.stringify(parts.slice(0, depth + 1)) : 'item-' + action
      if (!children.has(key)) {
        children.get(parent)!.push({ key, name, depth, folder, action: folder ? undefined : action })
        if (folder) children.set(key, [])
      }
      if (!expanded.has(key)) break
      parent = key
    }
  })
  const rows: AttachmentRow[] = []
  function append(key: string) {
    for (const row of children.get(key) ?? []) {
      rows.push(row)
      if (row.folder) append(row.key)
    }
  }
  append('')
  return rows
}

export { frameInView, hasDisplayableText, readingPaused, onReadingPause } from './visibility'
