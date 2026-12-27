// A view change can put a second action under the same tap. The target is
// a new element, so click.detail can restart at one. Keep keyboard activation.
export function createPressGuard() {
  let previous: { time:number; x:number; y:number; action?:string | Element } | undefined
  return (event: MouseEvent, action?:string | Element) => {
    if (!event.detail) return
    const { timeStamp:time, clientX:x, clientY:y } = event
    if (action !== undefined && previous && previous.action !== action && time - previous.time < 400 &&
        Math.hypot(x - previous.x, y - previous.y) < 16) {
      previous.time = time
      event.preventDefault()
      event.stopPropagation()
      return
    }
    previous = { time, x, y, action }
  }
}

/** Track the actual control across row removal and dialog open/close. */
export function guardListPress() {
  const guard = createPressGuard()
  return (event:MouseEvent) => {
    const target = event.target instanceof Element && event.target.closest('a, button, summary, dialog')
    if (target) guard(event, target)
  }
}
