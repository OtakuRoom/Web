// Apply only to a read-only operation, never to account calls or a complete
// scene load. Permanent failures (including signatures and formats) propagate.
const transient = new Set([
  'TimeoutError', 'NetworkError', 'ConnectionClosedError', 'ConnectionFailedError',
  'StreamResetError', 'DialError', 'NotConnectedError', 'UnexpectedEOFError',
])

export function isTransientRead(error: unknown): error is Error {
  return error instanceof Error && transient.has(error.name)
}

const offline = () => globalThis.navigator?.onLine === false

export async function retryRead<T>(read: () => Promise<T>, signal: AbortSignal): Promise<T> {
  signal.throwIfAborted()
  let failure: Error
  try {
    return await read()
  } catch (error) {
    signal.throwIfAborted()
    if (!isTransientRead(error) || offline()) throw error
    failure = error
  }
  await new Promise<void>(resolve => {
    const timer = setTimeout(done, 350 + Math.random() * 450)
    function done() {
      clearTimeout(timer)
      signal.removeEventListener('abort', done)
      resolve()
    }
    signal.addEventListener('abort', done, {once:true})
  })
  signal.throwIfAborted()
  if (offline()) throw failure
  return read()
}
