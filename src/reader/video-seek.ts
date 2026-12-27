export interface SeekPreview { delta: number; time: number; duration: number }

export function seekClock(time: number) {
  const seconds = Math.floor(time)
  const two = (value: number) => String(value).padStart(2, '0')
  const minutes = Math.floor(seconds / 60)
  return (minutes < 60 ? minutes : Math.floor(minutes / 60) + ':' + two(minutes % 60)) + ':' + two(seconds % 60)
}

export function bindVideoSeek(video: HTMLVideoElement, signal: AbortSignal,
  available: () => boolean, show: (preview?: SeekPreview) => void) {
  let drag: { id: number; x: number; y: number; width: number; base: number; src: string; target?: number } | undefined
  let steps: { base: number; target: number; pending: boolean } | undefined
  let timer: ReturnType<typeof setTimeout> | undefined

  function reset() {
    clearTimeout(timer)
    steps = drag = undefined
    show()
  }
  function ready() {
    return available() && !signal.aborted && !document.hidden && !document.querySelector('dialog[open], [aria-modal="true"]') &&
      !video.error && video.readyState >= 1 && video.duration > 0 && Number.isFinite(video.duration)
  }
  const clamp = (time: number) => Math.max(0, Math.min(video.duration, time))
  function preview(base: number, time: number) {
    const delta = Math.round((time - base) * 10) / 10
    show(delta ? { delta, time, duration: video.duration } : undefined)
  }
  function nudge(amount: number) {
    if (!ready()) return
    if (drag) reset()
    // Accumulate from the first press even while playback is progressing.
    const base = steps?.base ?? video.currentTime
    const from = steps?.target ?? base
    const target = clamp(from + amount)
    if (target === from) return
    steps = { base, target, pending: true }
    video.currentTime = target
    if (target === base) return reset()
    preview(base, target)
    clearTimeout(timer)
    timer = setTimeout(reset, 1000)
  }

  // Never take shortcuts from native controls, speed selectors or other players.
  video.closest<HTMLElement>('.scene-reader')?.addEventListener('keydown', event => {
    const target = event.target
    const button = target instanceof HTMLButtonElement && target.matches('.video-extra button') &&
      video.parentElement?.contains(target)
    if ((target !== event.currentTarget && !button) || event.defaultPrevented || event.isComposing ||
        event.repeat || event.altKey || event.shiftKey || event.metaKey ||
        (event.key !== ',' && event.key !== '.') || !ready()) return
    event.preventDefault()
    nudge((event.key === '.' ? 1 : -1) * (event.ctrlKey ? 30 : 5))
  }, { signal })

  // A new native seek takes precedence over both a pending preview and a run of steps.
  const options = { signal, passive: true }
  video.addEventListener('seeking', () => {
    if (drag || (steps && (!steps.pending || Math.abs(video.currentTime - steps.target) > .1))) reset()
  }, options)
  video.addEventListener('seeked', () => { if (steps) steps.pending = false }, options)

  // Native controls retarget their events to the video. Leave the edges and
  // controls alone. Passive listeners preserve taps, scrolling and pinch zoom.
  video.addEventListener('touchstart', event => {
    reset()
    if (event.touches.length !== 1 || video.seeking || !ready() || video.closest('.multiply')) return
    const { clientX: x, clientY: y, identifier: id } = event.touches[0]
    const box = video.getBoundingClientRect()
    if (x < box.left + 24 || x > box.right - 24 || y < box.top + 48 || y > box.bottom - 88) return
    drag = { id, x, y, width: box.width, base: video.currentTime, src: video.currentSrc }
  }, options)
  video.addEventListener('touchmove', event => {
    if (!drag) return
    const finger = event.touches[0]
    if (event.touches.length !== 1 || finger.identifier !== drag.id) return reset()
    const dx = finger.clientX - drag.x
    const dy = Math.abs(finger.clientY - drag.y)
    if (dy >= 12 && dy > Math.abs(dx) * .55) return reset()
    if (Math.abs(dx) < 16 && drag.target === undefined) return
    const offset = Math.sign(dx) * Math.round(Math.abs(dx) * 90 / drag.width)
    drag.target = clamp(drag.base + offset)
    preview(drag.base, drag.target)
  }, options)
  video.addEventListener('touchend', event => {
    const gesture = drag
    reset()
    if (gesture?.target === undefined || event.touches.length || event.changedTouches[0]?.identifier !== gesture.id ||
        gesture.target === gesture.base || !ready() || video.seeking || video.currentSrc !== gesture.src) return
    video.currentTime = clamp(gesture.target)
  }, options)
  window.addEventListener('touchstart', event => {
    if (drag && event.touches.length > 1) reset()
  }, { ...options, capture: true })
  for (const name of ['touchcancel', 'emptied', 'error']) video.addEventListener(name, reset, options)
  for (const name of ['blur', 'resize', 'pagehide']) window.addEventListener(name, reset, options)
  signal.addEventListener('abort', reset, { once: true })
  return { nudge, reset }
}
