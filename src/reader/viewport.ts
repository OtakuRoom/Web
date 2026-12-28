import type { ViewportHint } from '../records/storage'
import type { ReadingDirection } from './state'
import { paintedBox, paintedRegion } from './visibility'

const clamp = (fraction: number) => Math.min(1, Math.max(0, fraction))

type Point = Pick<ViewportHint, 'x' | 'y'>

function readingArea(frame: Element) {
  if (frame instanceof HTMLImageElement || frame instanceof HTMLCanvasElement) return frame
  return frame.closest<HTMLElement>('[data-page]')
}

function place(stage: HTMLElement, page: HTMLElement, point?: Point) {
  const clip = stage.getBoundingClientRect()
  const box = paintedBox(page)
  if (!clip.width || !clip.height || !box.width || !box.height) return
  const x = box.left - clip.left + box.width * (point?.x ?? .5) - clip.width / 2
  const y = box.top - clip.top + (point ? box.height * point.y : Math.min(clip.height, box.height) / 2) - clip.height / 2
  if (Math.abs(x) >= 1 || Math.abs(y) >= 1) stage.scrollBy(x, y)
}

// On a page turn or repair at high zoom the previous offsets may show
// only an image's margins. Do not disturb an already usable position.
export function revealImage(stage: HTMLElement, frame: Element) {
  if (!(frame instanceof HTMLImageElement || frame instanceof HTMLCanvasElement)) return
  if (!paintedRegion(stage.getBoundingClientRect(), paintedBox(frame))) place(stage, frame)
}

// A rotation can put the entire picture outside the old scroll window.
// Track the visible point through user pans and zooms, but reposition only
// when the stage changes size, leaving pointer-directed zoom in control.
export function followImage(stage: HTMLElement, image: HTMLImageElement | HTMLCanvasElement, aligned: () => void) {
  let width = stage.clientWidth, height = stage.clientHeight
  let point = centerPoint(stage, image)
  function update() {
    if (!image.isConnected || !stage.clientWidth || !stage.clientHeight) return
    if (stage.clientWidth !== width || stage.clientHeight !== height) {
      width = stage.clientWidth
      height = stage.clientHeight
      if (point) place(stage, image, point)
      // A narrower stage can clamp scrollLeft even before this callback.
      // Neither that scroll nor our alignment is a manual page change.
      aligned()
    }
    point = centerPoint(stage, image)
  }
  const observer = new ResizeObserver(update)
  observer.observe(stage)
  observer.observe(image)
  stage.addEventListener('scroll', update, { passive: true })
  return () => {
    observer.disconnect()
    stage.removeEventListener('scroll', update)
  }
}

export function centerPoint(stage: HTMLElement, page: Element) {
  const clip = stage.getBoundingClientRect()
  const box = paintedBox(page)
  if (!box.width || !box.height) return
  return {
    x: clamp((clip.left + clip.width / 2 - box.left) / box.width),
    y: clamp((clip.top + clip.height / 2 - box.top) / box.height),
  }
}

/** Only the current page's relative geometry survives a new document. */
export function viewportAt(stage: HTMLElement, frame: Element, action: string, direction: ReadingDirection, zoom: number) {
  const page = readingArea(frame)
  const point = page && centerPoint(stage, page)
  if (!point) return
  const hint: ViewportHint = { action, direction, zoom, ...point }
  if (!(frame instanceof HTMLVideoElement)) return hint
  if (frame.seeking || frame.error || frame.readyState < 2) return
  return { ...hint, video: { time: frame.currentTime, rate: frame.playbackRate } }
}

// An earlier page can change height after a jump. Start a tall page at its
// top, then keep the point under the reader's center across layout changes.
export function followPage(stage: HTMLElement, page: HTMLElement, initial?: Point | 'current') {
  let point = initial === 'current' ? centerPoint(stage, page) : initial
  let left: number, top: number, width: number, height: number
  let verification = 0
  function position() {
    place(stage, page, point)
    left = stage.scrollLeft
    top = stage.scrollTop
    width = stage.clientWidth
    height = stage.clientHeight
  }
  function cancelVerification() {
    if (verification) cancelAnimationFrame(verification)
    verification = 0
  }
  function align() {
    position()
    // A transient reflow may return to its previous observed size before
    // ResizeObserver runs. Check the chosen point once on the next frame.
    if (!verification) verification = requestAnimationFrame(() => {
      verification = 0
      position()
    })
  }
  const resize = new ResizeObserver(align)
  resize.observe(stage)
  if (page.parentElement) resize.observe(page.parentElement)
  resize.observe(page)
  align()
  return {
    align,
    displayed() { point ??= centerPoint(stage, page) },
    scrolled() {
      if (stage.scrollLeft === left && stage.scrollTop === top) return false
      if (stage.clientWidth !== width || stage.clientHeight !== height) {
        align()
        return false
      }
      cancelVerification()
      left = stage.scrollLeft
      top = stage.scrollTop
      point = centerPoint(stage, page)
      return true
    },
    stop() {
      resize.disconnect()
      cancelVerification()
    },
  }
}

// Share the same scroll tracker with the stage. Reflow during a restore
// must not count as a horizontal pan onto the neighboring page.
export function restoreViewport(stage: HTMLElement, frame: Element, hint: ViewportHint) {
  if (hint.video || frame instanceof HTMLVideoElement) return
  const page = readingArea(frame)
  if (page) return followPage(stage, page, hint)
}

// A timeupdate may report a pending seek. The caller rechecks the decoded
// frame and ownership before saving. Bound work during playback or panning.
export function observeViewport(
  stage: HTMLElement, frame: Element, save: () => void, signal: AbortSignal, settling = false,
) {
  let timer: ReturnType<typeof setTimeout> | undefined
  let last = performance.now()
  function commit() {
    clearTimeout(timer)
    timer = undefined
    last = performance.now()
    if (!signal.aborted) save()
  }
  function scroll() {
    clearTimeout(timer)
    timer = setTimeout(commit, 180)
  }
  signal.addEventListener('abort', () => clearTimeout(timer), { once: true })
  stage.addEventListener('scroll', scroll, { signal, passive: true })
  if (settling) scroll()
  if (frame instanceof HTMLVideoElement) {
    for (const name of ['pause', 'seeked', 'ratechange']) frame.addEventListener(name, commit, { signal })
    frame.addEventListener('timeupdate', () => {
      if (performance.now() - last >= 2000) commit()
    }, { signal })
  }
  return commit
}
