import type { CanvasConfig } from "@otakuroom/canvas-renderer"
import type { VideoFile } from './media/video-range'

export type SceneLayout = "stack" | "tileLeft" | "tileRight" | "tileTop" | "video" | "text" | "attachment"
export type ReadingDirection = "auto" | "left" | "right" | "single" | "cascade"
// Viewport only. Never carry an attachment URL, key, or media across routes.
export interface ReadingPosition {
  action: string
  direction: ReadingDirection
  zoom: number
  left: number
  top: number
  video?: { time: number; rate: number }
}
export type ReaderCanvas = {
  config: CanvasConfig
  textures: readonly { id: string; width: number; height: number; source: Blob }[]
}
export type MediaProblem = 'read' | 'decode' | 'corrupt' | 'unsupported' | 'assets'
export type ReaderAction = { id: string; thumbnail?: Blob; label?: string; path?: readonly string[] }
  & ({media: Blob; canvas?: never; video?: never; problem?: never} | {canvas: ReaderCanvas; media?: never; video?: never; problem?: never}
    | {video: VideoFile; media?: never; canvas?: never; problem?: never}
    | {problem: MediaProblem; media?: never; canvas?: never; video?: never})
export type ReaderPresentation = "single" | "multiply" | "cascade"

export function presentation(layout: SceneLayout, direction: ReadingDirection): ReaderPresentation {
  if (layout === "tileTop") return "cascade"
  if (layout !== "tileLeft" && layout !== "tileRight") return "single"
  return direction === "single" || direction === "cascade" ? direction : "multiply"
}

export function rightToLeft(layout: SceneLayout, direction: ReadingDirection): boolean {
  return direction === "right" || (direction !== "left" && layout === "tileRight")
}

/** Keep an explicit scene boundary distinct from an in-scene action selection. */
export function moveAction(index: number, count: number, offset: -1 | 1, sceneIndex: number, sceneCount: number): { action: number } | { scene: -1 | 1 } | undefined {
  if (count < 1) return undefined
  const next = index + offset
  if (next >= 0 && next < count) return { action: next }
  const nextScene = sceneIndex + offset
  return nextScene >= 0 && nextScene < sceneCount ? { scene: offset } : undefined
}

export function visualMedia(mime: string): "image" | "video" | "text" | "unsupported" {
  const type = mime.toLowerCase().split(";")[0].trim()
  if (["image/png", "image/jpeg", "image/webp", "image/gif"].includes(type)) return "image"
  if (["video/mp4", "video/webm"].includes(type)) return "video"
  if (["text/plain", "text/markdown", "text/html"].includes(type)) return "text"
  return "unsupported"
}

export type AttachmentRow = { key: string; name: string; depth: number; action?: number; folder: boolean }
type AttachmentNode = { key: string; name: string; action?: number; children?: Map<string, AttachmentNode> }

function attachmentPath(action: ReaderAction): readonly string[] {
  return action.path?.length && action.path.length <= 32 && action.path.every(component =>
    component.length > 0 && component !== '.' && component !== '..' && !/[\\/\0]/.test(component))
    ? action.path : [action.label || action.id]
}

export function attachmentParentKeys(action?: ReaderAction): Set<string> {
  if (!action) return new Set()
  const path = attachmentPath(action)
  return new Set(path.slice(0, -1).map((_, index) => JSON.stringify(path.slice(0, index + 1))))
}

/** Display-only tree: grouping never addresses the filesystem or creates network URLs. */
export function attachmentRows(actions: readonly ReaderAction[], expanded: ReadonlySet<string>): AttachmentRow[] {
  const root = new Map<string, AttachmentNode>()
  for (const [index, action] of actions.entries()) {
    const path = attachmentPath(action)
    let nodes = root
    for (let depth = 0; depth < path.length - 1; depth++) {
      const key = JSON.stringify(path.slice(0, depth + 1))
      if (!nodes.has(key)) nodes.set(key, {key, name: path[depth], children: new Map()})
      nodes = nodes.get(key)!.children!
    }
    const key = `file:${index}`
    nodes.set(key, {key, name: path[path.length - 1], action: index})
  }
  const rows: AttachmentRow[] = []
  const visit = (nodes: Map<string, AttachmentNode>, depth: number) => {
    for (const node of nodes.values()) {
      rows.push({key: node.key, name: node.name, depth, folder: !!node.children, action: node.action})
      if (node.children && expanded.has(node.key)) visit(node.children, depth + 1)
    }
  }
  visit(root, 0)
  return rows
}

export function hasDisplayableText(value?: string | null) {
  return !!value?.replace(/[\s\u200b-\u200d\ufeff]/g, '')
}

// Check the current geometry again at the decision point. A queued observer
// notification may predate a resize or the closing of a covering dialog.
export function frameInView(frame?: Element) {
  if (!frame?.isConnected) return false
  const reader = frame.closest('.reader-stage')
  const stage = reader?.getBoundingClientRect()
  // A strip shorter than a single reader control cannot show a usable page.
  if (!stage || stage.height < 44 || stage.width < 44) return false
  if (frame.matches('.reader-rich, .reader-text') && !hasDisplayableText(frame.textContent)) return false
  for (let element:Element|null = frame; element; element = element.parentElement) {
    const style = getComputedStyle(element)
    if (style.visibility !== 'visible' || Number(style.opacity) === 0) return false
  }
  const rect = frame.getBoundingClientRect()
  const intrinsic = frame instanceof HTMLImageElement ? [frame.naturalWidth, frame.naturalHeight]
    : frame instanceof HTMLVideoElement ? [frame.videoWidth, frame.videoHeight] : undefined
  let {left,top,width,height} = rect
  if (intrinsic) {
    if (!intrinsic[0] || !intrinsic[1]) return false
    // The reader uses centered object-fit:contain. Letterboxing is not content.
    if (getComputedStyle(frame).objectFit === 'contain') {
      const scale = Math.min(width / intrinsic[0], height / intrinsic[1])
      const contentWidth = intrinsic[0] * scale, contentHeight = intrinsic[1] * scale
      left += (width - contentWidth) / 2; top += (height - contentHeight) / 2
      width = contentWidth; height = contentHeight
    }
  }
  const x = Math.max(left, stage.left, 0), y = Math.max(top, stage.top, 0)
  const visibleWidth = Math.min(left + width, stage.right, innerWidth) - x
  const visibleHeight = Math.min(top + height, stage.bottom, innerHeight) - y
  // Require a useful portion of the smaller of the displayed media and the
  // reading viewport. A fully visible small image is not held to a large page's size.
  const minWidth = Math.max(16, Math.min(width,stage.width,innerWidth) / 4)
  const minHeight = Math.max(16, Math.min(height,stage.height,innerHeight) / 4)
  if (visibleWidth < minWidth || visibleHeight < minHeight) return false
  // A decoded frame behind other UI, or a tiny exposed sliver, is not a usable page.
  let visible = 0
  for (const dy of [.2,.5,.8]) for (const dx of [.2,.5,.8]) {
    if (frame.contains(document.elementFromPoint(x + visibleWidth * dx, y + visibleHeight * dy)) && ++visible >= 2) return true
  }
  return false
}

/** Leaving a reader cancels consent to future charges, including during a route change. */
export function readingPaused() {
  return document.hidden || !navigator.onLine || !!document.querySelector('dialog[open], .account-popover')
}

export function onReadingPause(pause: () => void, signal: AbortSignal) {
  const checkOverlay = (event: Event) => {
    if ((event.target as Element | null)?.closest('dialog[open], .site-tools')) pause()
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause() }, {signal})
  document.addEventListener('focusin', checkOverlay, {signal})
  document.addEventListener('click', checkOverlay, {capture:true,signal})
  window.addEventListener('pagehide', pause, {signal})
  window.addEventListener('offline', pause, {signal})
}
