// Own compatibility resources at the operation boundary, without changing
// browser globals or extending a caller's absolute timeout.
export function abortScope(timeoutMs: number | undefined, ...parents: (AbortSignal | undefined)[]) {
  const signals = [...new Set(parents.filter((parent): parent is AbortSignal => parent !== undefined))]
  let timer: ReturnType<typeof setTimeout> | undefined
  if (timeoutMs !== undefined) {
    if (typeof AbortSignal.timeout === 'function') signals.push(AbortSignal.timeout(timeoutMs))
    else {
      const deadline = new AbortController()
      timer = setTimeout(() => deadline.abort(new DOMException('Operation timed out.', 'TimeoutError')), timeoutMs)
      signals.push(deadline.signal)
    }
  }

  const cleanups: (() => void)[] = []
  function dispose() {
    clearTimeout(timer)
    for (const cleanup of cleanups.splice(0)) cleanup()
  }

  let signal: AbortSignal
  if (signals.length === 1) signal = signals[0]
  else if (typeof AbortSignal.any === 'function') signal = AbortSignal.any(signals)
  else {
    const controller = new AbortController()
    const alreadyAborted = signals.find(parent => parent.aborted)
    if (alreadyAborted) controller.abort(alreadyAborted.reason)
    else for (const parent of signals) {
      const cancel = () => controller.abort(parent.reason)
      parent.addEventListener('abort', cancel, {once: true})
      cleanups.push(() => parent.removeEventListener('abort', cancel))
    }
    signal = controller.signal
  }

  if (signal.aborted) dispose()
  else if (timer !== undefined || cleanups.length) {
    signal.addEventListener('abort', dispose, {once: true})
    cleanups.push(() => signal.removeEventListener('abort', dispose))
  }
  return {signal, dispose}
}
