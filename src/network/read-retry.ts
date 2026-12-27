const recoverable = new Set([
  'ConnectionClosedError', 'ConnectionFailedError', 'DialError', 'NetworkError',
  'NotConnectedError', 'StreamResetError', 'TimeoutError', 'UnexpectedEOFError',
])

export function isTransientRead(error: unknown): error is Error {
  if (!(error instanceof Error)) return false
  // Helia aggregates broker errors. Never retry mixed failures that might
  // include a rejected CID or a format error.
  if (error instanceof AggregateError && error.name === 'LoadBlockFailedError') {
    return error.errors.length > 0 && error.errors.every(cause => cause instanceof Error && recoverable.has(cause.name))
  }
  return recoverable.has(error.name)
}

function backoff(signal: AbortSignal) {
  return new Promise<void>(resolve => {
    const timer = setTimeout(finish, 350 + 450 * Math.random())
    function finish() {
      signal.removeEventListener('abort', finish)
      clearTimeout(timer)
      resolve()
    }
    signal.addEventListener('abort', finish, {once: true})
  })
}

/** Retry just the failed read once. Authorizations and account writes must never enter here. */
export async function retryRead<T>(read: () => Promise<T>, signal: AbortSignal): Promise<T> {
  signal.throwIfAborted()
  const offline = () => globalThis.navigator?.onLine === false
  for (let attempt = 0; ; attempt++) {
    try {
      const value = await read()
      signal.throwIfAborted()
      return value
    } catch (error) {
      signal.throwIfAborted()
      if (attempt > 0 || offline() || !isTransientRead(error)) throw error
      await backoff(signal)
      signal.throwIfAborted()
      if (offline()) throw error
    }
  }
}
