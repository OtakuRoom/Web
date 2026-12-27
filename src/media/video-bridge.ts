import { abortScope } from '../network/abort-scope'
import { isTransientRead, retryRead } from '../network/read-retry'
import { UnsupportedMediaError } from './native-assets'
import { parseVideoRange, rangeBytes, type VideoFile, type VideoType } from './video-range'

type Request = {range: string | null; head: boolean}
type Handler = (request: Request, port: MessagePort) => void
const handlers = new Map<string, Handler>()
const path = '/media-worker.js'
let tested: ServiceWorker | undefined

function message(event: MessageEvent) {
  const port = event.ports[0]
  if (!port || event.origin !== location.origin || event.source !== navigator.serviceWorker.controller ||
      event.data?.type !== 'media:1') return
  const respond = handlers.get(event.data.token)
  if (respond) respond(event.data, port)
  else { port.postMessage(null); port.close() }
}

function register(handler: Handler, signal: AbortSignal) {
  signal.throwIfAborted()
  const token = crypto.randomUUID()
  handlers.set(token, handler)
  signal.addEventListener('abort', () => { handlers.delete(token) }, {once:true})
  return '/_media/' + token
}

// A service worker can be installed but unable to see native media requests.
// Exercise a real, empty video request before authorizing a paid scene.
export async function prepareVideo(signal: AbortSignal, type?: VideoType) {
  const sw = navigator.serviceWorker
  const player = document.createElement('video')
  const playable = type ? player.canPlayType(type) : player.canPlayType('video/mp4') || player.canPlayType('video/webm')
  if (!sw || !crypto.randomUUID || !playable) {
    throw new UnsupportedMediaError('Native range playback is unavailable.')
  }
  if (tested && tested === sw.controller) return
  const probe = new AbortController()
  const scope = abortScope(8_000, signal, probe.signal)
  try {
    const script = new URL(path, location.origin).href
    const cancelled = new Promise<never>((_,reject) => {
      scope.signal.throwIfAborted()
      scope.signal.addEventListener('abort', () => reject(scope.signal.reason), {once:true})
    })
    const owner = await Promise.race([sw.getRegistration(),cancelled])
    scope.signal.throwIfAborted()
    if ([sw.controller,owner?.installing,owner?.waiting,owner?.active].some(worker => worker && worker.scriptURL !== script)) {
      throw new UnsupportedMediaError('A different worker controls this site.')
    }
    sw.addEventListener('message', message)
    await Promise.race([sw.register(path, {scope:'/'}),cancelled])
    await new Promise<void>((resolve,reject) => {
      const {signal} = scope
      signal.throwIfAborted()
      signal.addEventListener('abort', () => reject(signal.reason), {once:true})
      const check = () => {
        const controller = sw.controller
        if (controller?.scriptURL !== script) return reject(new UnsupportedMediaError())
        player.muted = true
        player.playsInline = true
        player.preload = 'metadata'
        player.src = register(({range,head},port) => {
          port.postMessage({status:204})
          port.close()
          if (head) return
          if ((range !== null && !parseVideoRange(range, Number.MAX_SAFE_INTEGER)) || sw.controller !== controller) return reject(new UnsupportedMediaError())
          tested = controller
          resolve()
        }, signal)
        player.load()
      }
      if (sw.controller) check()
      else sw.addEventListener('controllerchange', check, {once:true,signal})
    })
  } finally {
    probe.abort()
    scope.dispose()
    player.removeAttribute('src')
    player.load()
  }
}

// Support a first GET without Range (WebKit) and explicit ranges (Chromium).
// The native consumer provides backpressure. A seek can briefly overlap the
// old request. Drop superseded readers before admitting another one.
export function openVideo(file: VideoFile, signal: AbortSignal, failed: (error: unknown) => void) {
  const pending = new Set<() => void>()
  // WebKit may cancel and reopen a GET during retry backoff. Charge only
  // actual failures to this URL and offset, never a cancelled request.
  let delivered = false
  const failures = new Map<number, 'retry' | 'reconnect' | 'permanent'>()
  const reads = new Map<number, Promise<Uint8Array>>()
  window.addEventListener('offline', () => {
    for (const [offset,reason] of failures) if (reason !== 'permanent') failures.delete(offset)
  }, {signal})
  function readChunk(offset: number, count: number, signal: AbortSignal) {
    const attempt = async () => {
      try {
        const bytes = await file.read(offset,count,signal)
        failures.delete(offset)
        return bytes
      } catch (error) {
        if (navigator.onLine && !signal.aborted && isTransientRead(error)) {
          failures.set(offset, failures.has(offset) ? 'reconnect' : 'retry')
        }
        throw error
      }
    }
    return failures.has(offset) ? attempt() : retryRead(attempt,signal)
  }
  return register(({range,head}, port) => {
    const headers: Record<string,string> = {
      'Accept-Ranges':'bytes', 'Content-Type':file.type, 'Cache-Control':'no-store',
      'X-Content-Type-Options':'nosniff', 'Content-Length':String(file.size),
    }
    const part = range === null ? {offset:0,length:file.size} : parseVideoRange(range,file.size)
    if (head || !part) {
      if (!head) {
        headers['Content-Range'] = 'bytes */' + file.size
        headers['Content-Length'] = '0'
      }
      port.postMessage({status:head ? 200 : 416,headers})
      port.close()
      return
    }
    if (pending.size >= 2) pending.values().next().value!()
    const request = new AbortController()
    function close() {
      if (!pending.delete(close)) return
      signal.removeEventListener('abort',close)
      request.abort()
      port.postMessage(null)
      port.close()
    }
    pending.add(close)
    signal.addEventListener('abort',close,{once:true})
    let {offset,length} = part
    if (range) headers['Content-Range'] = 'bytes ' + offset + '-' + (offset+length-1) + '/' + file.size
    headers['Content-Length'] = String(length)
    port.postMessage({status:range ? 206 : 200,headers,length})
    function awaitConnection() {
      port.postMessage('offline')
      window.addEventListener('online',pull,{once:true,signal:request.signal})
    }
    async function pull() {
      const start = offset
      let read: Promise<Uint8Array> | undefined
      const scope = abortScope(30_000,request.signal)
      try {
        const count = Math.min(rangeBytes,length)
        const prior = reads.get(offset)
        if (prior) {
          // Wait for the outcome, never reuse a transferred or stale buffer.
          await prior.catch(() => {})
          scope.signal.throwIfAborted()
        }
        const reason = failures.get(offset)
        if (reason && reason !== 'retry') return awaitConnection()
        read = readChunk(offset,count,scope.signal)
        reads.set(offset,read)
        const bytes = await read
        scope.signal.throwIfAborted()
        delivered = true
        port.postMessage(bytes,[bytes.buffer])
        offset += count
        length -= count
        if (!length) close()
      } catch (error) {
        if (request.signal.aborted) return
        // Prefetch can pass the end of an offline cache while the player has
        // usable frames. Keep its request pending until reconnect or teardown.
        if (!navigator.onLine && error instanceof Error &&
            (error.name === 'BlockNotFoundWhileOfflineError' || isTransientRead(error))) return awaitConnection()
        if (isTransientRead(error)) {
          failures.set(offset,'reconnect')
          if (delivered) return awaitConnection()
        } else if (!(error instanceof Error && error.name === 'AbortError')) {
          failures.set(offset,'permanent')
        }
        failed(error)
        close()
      } finally {
        if (reads.get(start) === read) reads.delete(start)
        scope.dispose()
      }
    }
    port.onmessage = ({data}) => data === 'pull' ? void pull() : close()
  }, signal)
}
