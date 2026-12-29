/** A pause invalidates any permission to advance. A cached video can still play offline. */
export function readingPaused() {
  return document.hidden || navigator.onLine === false || Boolean(document.querySelector('dialog[open], [aria-modal="true"]'))
}

export function onReadingPause(pause: () => void, signal: AbortSignal) {
  window.addEventListener('pagehide', pause, { signal })
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause() }, { signal })
  document.addEventListener('focusin', event => {
    if (event.target instanceof Element && event.target.closest('dialog, [aria-modal="true"]')) pause()
  }, { signal })
}

const sampleSize = 32

function samplePixels(source: CanvasImageSource, crop?: DOMRect) {
  const sample = document.createElement('canvas')
  const context = sample.getContext('2d')
  if (!context) return
  try {
    // A thin line can fall between every sample. Only an entirely transparent
    // first pass needs the finer grid, whose odd size also samples the center.
    for (const size of [sampleSize, 129]) {
      sample.width = sample.height = size
      if (crop) {
        // Never blend in pixels outside the crop or behind an overlay.
        context.imageSmoothingEnabled = false
        context.drawImage(source, crop.x, crop.y, crop.width, crop.height, 0, 0, size, size)
      } else context.drawImage(source, 0, 0, size, size)
      const pixels = context.getImageData(0, 0, size, size)
      for (let alpha = 3; alpha < pixels.data.length; alpha += 4) {
        if (pixels.data[alpha]) return pixels
      }
    }
  } catch {
    // A failed readback (e.g. a lost context or a tainted canvas) cannot
    // prove that any part of a paid page has actually been delivered.
    return
  }
}

/** A whole-frame decode check. Delivery also requires visible pixels. */
export function hasPixels(source: CanvasImageSource) {
  return !!samplePixels(source)
}

type Picture = HTMLImageElement | HTMLVideoElement | HTMLCanvasElement

function pixelsInView(frame: Picture, crop: DOMRect, visible: DOMRect) {
  const pixels = samplePixels(frame, crop)
  if (!pixels) return false
  const { width: size, data } = pixels
  // Keep the finer grid to at most one hit test per region, always at the
  // actual nontransparent sample rather than the center of the region.
  const tested = size > sampleSize ? new Uint8Array(16 * 16) : undefined
  for (let i = 0; i < size * size; i++) {
    if (!data[i * 4 + 3]) continue
    const x = (i % size + .5) / size
    const y = (Math.floor(i / size) + .5) / size
    if (tested) {
      const region = Math.floor(x * 16) + Math.floor(y * 16) * 16
      if (tested[region]) continue
      tested[region] = 1
    }
    if (document.elementFromPoint(visible.left + x * visible.width, visible.top + y * visible.height) === frame) return true
  }
  return false
}

const displayable = /[^\s\p{Cc}\p{Cf}\p{Cs}\p{Default_Ignorable_Code_Point}\u2800]/gu

export function hasDisplayableText(text?: string | null) {
  return !!text && text.search(displayable) >= 0
}

function visibleStyle(frame: Element) {
  let opacity = 1
  for (let el: Element | null = frame; el !== null; el = el.parentElement) {
    const style = getComputedStyle(el)
    opacity *= Number(style.opacity)
    if (style.visibility !== 'visible' || opacity < 0.1 || style.display === 'none') return false
  }
  return true
}

function caretAt(x: number, y: number) {
  if (document.caretPositionFromPoint) return document.caretPositionFromPoint(x, y)
  const range = document.caretRangeFromPoint?.(x, y)
  return range && { offsetNode: range.startContainer, offset: range.startOffset }
}

// A caret can snap to whitespace, either side of an RTL glyph or an adjacent
// line. Check the closest nonblank character on both sides of the caret.
function nearbyGlyphs(node: Text, offset: number) {
  const start = Math.max(0, offset - 96)
  let before, after
  for (const match of node.substringData(start, 192).matchAll(displayable)) {
    const index = start + match.index
    if (index < offset) before = { index, end: index + match[0].length }
    else {
      after = { index, end: index + match[0].length }
      break
    }
  }
  return [before, after]
}

// Keep work proportional to the visible page. A Range over the whole document
// could allocate a rectangle per line, even when all visible lines are blank.
function textInView(article: Element, left: number, top: number, width: number, height: number) {
  const right = left + width
  const bottom = top + height
  const range = document.createRange()
  // In a single long text node each browser caret lookup can be expensive.
  // Leading blank screens need only one range, even during a fast scroll.
  const text = article.firstChild
  if (text instanceof Text && !text.nextSibling) {
    const first = text.data.matchAll(displayable).next().value
    if (!first) return false
    range.setStart(text, first.index)
    range.setEnd(text, first.index + first[0].length)
    if (range.getBoundingClientRect().top >= bottom) return false
  }

  const rows = Math.min(96, Math.ceil((bottom - top) / 14))
  for (let row = 0; row < rows; row++) {
    const y = top + (row + .5) * (bottom - top) / rows
    for (const column of [.03, .5, .97]) {
      const caret = caretAt(left + column * (right - left), y)
      const node = caret?.offsetNode
      if (!caret || !(node instanceof Text) || !article.contains(node)) continue
      for (const glyph of nearbyGlyphs(node, caret.offset)) {
        if (!glyph) continue
        range.setStart(node, glyph.index)
        range.setEnd(node, glyph.end)
        const rect = range.getBoundingClientRect()
        const cx = rect.left + rect.width / 2
        const cy = rect.top + rect.height / 2
        const owner = node.parentElement
        if (rect.width >= 1 && rect.height >= 6 && cx >= left && cx < right && cy >= top && cy < bottom &&
            owner && document.elementFromPoint(cx, cy) === owner && visibleStyle(owner)) return true
      }
    }
  }
  return false
}

/** The rendered media, excluding any letterboxing around a contained image. */
export function paintedBox(frame: Element) {
  const box = frame.getBoundingClientRect()
  const media = frame instanceof HTMLImageElement || frame instanceof HTMLVideoElement ||
    frame instanceof HTMLCanvasElement ? frame : undefined
  const sourceWidth = media instanceof HTMLImageElement ? media.naturalWidth
    : media instanceof HTMLVideoElement ? media.videoWidth : media?.width
  const sourceHeight = media instanceof HTMLImageElement ? media.naturalHeight
    : media instanceof HTMLVideoElement ? media.videoHeight : media?.height
  let { width, height } = box
  if (media && sourceWidth && sourceHeight && getComputedStyle(media).objectFit === 'contain') {
    const scale = Math.min(width / sourceWidth, height / sourceHeight)
    width = scale * sourceWidth
    height = scale * sourceHeight
  }
  const left = box.left + (box.width - width) / 2
  const top = box.top + (box.height - height) / 2
  return { left, top, width, height, media, sourceWidth, sourceHeight }
}

/** A large element can intersect the stage while all its pixels are offscreen. */
export function paintedRegion(stage: DOMRect, box: ReturnType<typeof paintedBox>) {
  const { left: x, top: y, width, height } = box
  // Clip the centered picture to the stage and the visual viewport.
  const viewport = window.visualViewport
  const left = Math.max(x, stage.left, viewport?.offsetLeft ?? 0)
  const top = Math.max(y, stage.top, viewport?.offsetTop ?? 0)
  const across = Math.min(x + width, stage.right, viewport ? viewport.offsetLeft + viewport.width : innerWidth) - left
  const down = Math.min(y + height, stage.bottom, viewport ? viewport.offsetTop + viewport.height : innerHeight) - top
  if (across < Math.max(16, Math.min(stage.width, width) * 0.25) ||
      down < Math.max(16, Math.min(stage.height, height) * 0.25)) return
  return new DOMRect(left, top, across, down)
}

/** Use fresh geometry and hit tests at commit, never a cached intersection or a poster. */
export function frameInView(frame?: Element): boolean {
  if (!frame?.isConnected || document.hidden || document.querySelector('dialog[open], [aria-modal="true"]')) return false
  const stage = frame.closest('.reader-stage')?.getBoundingClientRect()
  if (!stage || Math.min(stage.width, stage.height) < 64 || !visibleStyle(frame)) return false
  const box = paintedBox(frame)
  const { left: x, top: y, width, height, media, sourceWidth, sourceHeight } = box
  if (media instanceof HTMLVideoElement && (media.seeking || media.error || media.readyState < 2)) return false
  const region = paintedRegion(stage, box)
  if (!region) return false
  const { left, top, width: across, height: down } = region
  let hits = 0
  grid: for (const col of [0.25, 0.5, 0.75]) {
    for (const row of [0.25, 0.5, 0.75]) {
      const target = document.elementFromPoint(left + col * across, top + row * down)
      if (target && frame.contains(target)) hits++
      if (hits === 2) break grid
    }
  }
  if (hits < 2) return false
  if (frame.matches('article')) return textInView(frame, left, top, across, down)
  if (!media || !sourceWidth || !sourceHeight) return false
  const scaleX = sourceWidth / width
  const scaleY = sourceHeight / height
  const crop = new DOMRect((left - x) * scaleX, (top - y) * scaleY, across * scaleX, down * scaleY)
  return pixelsInView(media, crop, region)
}
