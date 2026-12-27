/** Compose the caller's lifetime with an optional deadline. Release on completion. */
export function abortScope(timeoutMs: number | undefined, ...parents: (AbortSignal | undefined)[]) {
  const sources = new Set(parents.filter((parent): parent is AbortSignal => !!parent))
  for (const signal of sources) {
    if (signal.aborted) return {signal, dispose() {}}
  }

  const nativeDeadline = typeof AbortSignal.timeout === 'function'
  if (timeoutMs !== undefined && nativeDeadline) sources.add(AbortSignal.timeout(timeoutMs))
  if (timeoutMs === undefined || nativeDeadline) {
    if (sources.size === 1) return {signal: [...sources][0], dispose() {}}
    if (typeof AbortSignal.any === 'function') return {signal: AbortSignal.any([...sources]), dispose() {}}
  }

  const controller = new AbortController()
  let timer: ReturnType<typeof setTimeout> | undefined
  function dispose() {
    clearTimeout(timer)
    for (const source of sources) source.removeEventListener('abort', forward)
    sources.clear()
  }
  function forward(this: AbortSignal) {
    dispose()
    controller.abort(this.reason)
  }
  for (const source of sources) source.addEventListener('abort', forward)
  if (timeoutMs !== undefined && !nativeDeadline) {
    timer = setTimeout(() => {
      dispose()
      controller.abort(new DOMException('Operation timed out.', 'TimeoutError'))
    }, timeoutMs)
  }
  return {signal: controller.signal, dispose}
}

/** Stop waiting without cancelling work shared with other readers. */
export function waitFor<T>(work: Promise<T>, signal: AbortSignal): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const cancel = () => reject(signal.reason)
    if (signal.aborted) cancel()
    else signal.addEventListener('abort', cancel, {once: true})
    work.then(value => {
      signal.removeEventListener('abort', cancel)
      resolve(value)
    }, error => {
      signal.removeEventListener('abort', cancel)
      reject(error)
    })
  })
}
