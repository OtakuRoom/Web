import { abortScope } from '../network/abort-scope'
import { isTransientRead, retryRead } from '../network/read-retry'
import { CorruptMediaError, UnsupportedMediaError } from './native-assets'
import { parseVideoRange, rangeBytes, type VideoFile, type VideoType } from './video-range'

type VideoRequest = { range: string | null; head: boolean }
type Handler = (request: VideoRequest, port: MessagePort) => void
const owners = new Map<string, Handler>()
const script = '/media-worker.js'
let verified: ServiceWorker | undefined

function dispatch(event: MessageEvent) {
  const port = event.ports[0]
  if (!port || event.origin !== location.origin || event.data?.type !== 'media:1' ||
      event.source !== navigator.serviceWorker.controller) return
  const owner = owners.get(event.data.token)
  if (owner) owner(event.data, port)
  else {
    port.postMessage(null)
    port.close()
  }
}

function publish(lifetime: AbortSignal, serve: Handler) {
  lifetime.throwIfAborted()
  const token = crypto.randomUUID()
  owners.set(token, serve)
  lifetime.addEventListener('abort', () => owners.delete(token), { once: true })
  return '/_media/' + token
}

function playbackType(player: HTMLVideoElement, type: VideoType) {
  if (player.canPlayType(type)) return type
  // Some engines report only the ISO BMFF MIME even when they demux
  // MP4-compatible QuickTime files. A real frame is still required.
  if (type === 'video/quicktime' && player.canPlayType('video/mp4')) return 'video/mp4'
  if (type === 'video/x-matroska' && player.canPlayType('video/matroska')) return 'video/matroska'
}

// A successful probe on a replacement controller cannot validate an older
// decision. This synchronous check also runs inside the final wallet guard.
function playbackCheck(controller: ServiceWorker, formats: VideoType[]) {
  const probe = document.createElement('video')
  return () => {
    try {
      return controller === verified && controller === navigator.serviceWorker?.controller &&
        controller.state !== 'redundant' && typeof crypto.randomUUID === 'function' &&
        formats.some(format => playbackType(probe, format))
    } catch {
      // A missing or inaccessible browser capability cannot authorize a debit.
      return false
    }
  }
}

/** Verify that this browser actually sends video requests to this page's worker before charging. */
export async function prepareVideo(signal: AbortSignal, type?: VideoType): Promise<() => boolean> {
  signal.throwIfAborted()
  const sw = navigator.serviceWorker
  const player = document.createElement('video')
  const formats: VideoType[] = type ? [type] : ['video/mp4', 'video/webm', 'video/quicktime', 'video/x-matroska']
  if (!sw || typeof crypto.randomUUID !== 'function' || !formats.some(format => playbackType(player, format))) {
    throw new UnsupportedMediaError('Native range playback is unavailable.')
  }
  if (sw.controller?.state === 'redundant') throw new DOMException('Video worker changed.', 'NetworkError')
  if (verified && verified === sw.controller) return playbackCheck(verified, formats)

  const done = new AbortController()
  const scope = abortScope(8_000, signal, done.signal)
  const stopped = new Promise<never>((_, reject) => {
    scope.signal.addEventListener('abort', () => reject(scope.signal.reason), { once: true })
  })
  const expected = new URL(script, location.origin).href
  try {
    const registration = await Promise.race([sw.getRegistration('/'), stopped])
    const existing = [sw.controller, registration?.active, registration?.waiting, registration?.installing]
    if (existing.some(worker => worker && worker.scriptURL !== expected)) {
      throw new UnsupportedMediaError('A different worker controls this site.')
    }
    sw.addEventListener('message', dispatch)
    if (!sw.controller) {
      const candidate = await Promise.race([sw.register(script, { scope: '/' }), stopped])
      if (!sw.controller) {
        const claimed = new Promise<void>(resolve => {
          sw.addEventListener('controllerchange', () => resolve(), { once: true, signal: scope.signal })
        })
        if (candidate.active?.scriptURL === expected) candidate.active.postMessage({ type: 'media:claim' })
        await Promise.race([claimed, stopped])
      }
    }
    scope.signal.throwIfAborted()
    const controller = sw.controller
    if (controller?.scriptURL !== expected) throw new UnsupportedMediaError('Video worker is unavailable.')
    const requested = new Promise<void>((resolve, reject) => {
      player.muted = player.playsInline = true
      player.preload = 'metadata'
      player.src = publish(scope.signal, ({ head, range }, port) => {
        port.postMessage({ status: 204 })
        port.close()
        if (head) return
        if (range !== null && !parseVideoRange(range, Number.MAX_SAFE_INTEGER)) reject(new UnsupportedMediaError())
        else resolve()
      })
      player.load()
    })
    await Promise.race([requested, stopped])
    scope.signal.throwIfAborted()
    if (controller !== sw.controller || controller.state === 'redundant') {
      throw new DOMException('Video worker changed.', 'NetworkError')
    }
    verified = controller
    return playbackCheck(controller, formats)
  } finally {
    done.abort()
    scope.dispose()
    player.removeAttribute('src')
    player.load()
  }
}

/**
 * Playback stays in the authorized tab because an external player cannot
 * inherit its reading permission.
 * Bind a single opaque URL to a verified file. A seek can overlap the old GET,
 * but browser reopens must not give a failed offset an unlimited retry budget.
 */
export function openVideo(file: VideoFile, signal: AbortSignal, failed: (error: unknown) => void): string {
  signal.throwIfAborted()
  const owner = new AbortController()
  const lifetime = owner.signal
  const stop = () => owner.abort()
  signal.addEventListener('abort', stop, { once: true })
  lifetime.addEventListener('abort', () => signal.removeEventListener('abort', stop), { once: true })
  window.addEventListener('pagehide', stop, { once: true, signal: lifetime })
  navigator.serviceWorker.addEventListener('controllerchange', stop, { once: true, signal: lifetime })
  const type = playbackType(document.createElement('video'), file.type) ?? file.type
  const active = new Set<() => void>()
  const pending = new Map<number, Promise<Uint8Array>>()
  const failures = new Map<number, number>()
  let delivered = false
  window.addEventListener('offline', () => failures.clear(), { signal: lifetime })

  function fail(error: unknown) {
    if (lifetime.aborted) return
    stop()
    failed(error)
  }

  async function chunk(offset: number, count: number, readSignal: AbortSignal) {
    const read = async () => {
      try {
        const bytes = await file.read(offset, count, readSignal)
        readSignal.throwIfAborted()
        if (bytes.byteLength !== count) throw new CorruptMediaError('Short video data.')
        failures.delete(offset)
        return bytes
      } catch (error) {
        if (!readSignal.aborted && navigator.onLine && isTransientRead(error)) {
          failures.set(offset, (failures.get(offset) ?? 0) + 1)
        }
        throw error
      }
    }
    return failures.has(offset) ? read() : retryRead(read, readSignal)
  }

  return publish(lifetime, ({ head, range }, port) => {
    const headers: Record<string, string> = {
      'Content-Type': type, 'Accept-Ranges': 'bytes', 'Content-Length': String(file.size),
      'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff',
    }
    const part = range === null ? { offset: 0, length: file.size } : parseVideoRange(range, file.size)
    if (head || !part) {
      if (!head) {
        headers['Content-Range'] = 'bytes */' + file.size
        headers['Content-Length'] = '0'
      }
      port.postMessage({ status: head ? 200 : 416, headers })
      port.close()
      return
    }

    if (active.size === 2) active.values().next().value!()
    const request = new AbortController()
    function close() {
      if (!active.delete(close)) return
      request.abort()
      lifetime.removeEventListener('abort', close)
      port.postMessage(null)
      port.close()
    }
    active.add(close)
    lifetime.addEventListener('abort', close, { once: true })
    let { offset, length } = part
    if (range !== null) headers['Content-Range'] = 'bytes ' + offset + '-' + (offset + length - 1) + '/' + file.size
    headers['Content-Length'] = String(length)
    port.postMessage({ status: range === null ? 200 : 206, headers, length })

    // Browsers may prefetch beyond the last cached block. Leave buffered
    // playback usable and resume this exact request only after reconnect.
    function reconnect() {
      port.postMessage('offline')
      window.addEventListener('online', pull, { once: true, signal: request.signal })
    }

    let reading = false
    async function pull() {
      if (request.signal.aborted || reading) return
      reading = true
      const scope = abortScope(30_000, request.signal)
      const start = offset
      let operation: Promise<Uint8Array> | undefined
      try {
        // Another GET owns its transferred bytes and reports its own errors.
        // Wait for its retry accounting before deciding whether we may read.
        while (pending.has(start)) {
          await pending.get(start)!.catch(() => {})
          scope.signal.throwIfAborted()
        }
        if ((failures.get(start) ?? 0) >= 2) return reconnect()
        const count = Math.min(rangeBytes, length)
        operation = chunk(start, count, scope.signal)
        pending.set(start, operation)
        const bytes = await operation
        scope.signal.throwIfAborted()
        // A transport may return a view of a cached block. Transfer only the
        // requested slice and never detach the backing cache or adjacent data.
        const transfer = new Uint8Array(bytes)
        port.postMessage(transfer, [transfer.buffer])
        delivered = true
        offset += count
        length -= count
        if (!length) close()
      } catch (error) {
        if (request.signal.aborted) return
        if (!navigator.onLine && (isTransientRead(error) ||
            (error instanceof Error && error.name === 'BlockNotFoundWhileOfflineError'))) return reconnect()
        if (isTransientRead(error)) {
          failures.set(start, 2)
          if (delivered && failures.size <= 32) return reconnect()
        }
        fail(error)
      } finally {
        if (pending.get(start) === operation) pending.delete(start)
        scope.dispose()
        reading = false
      }
    }
    port.onmessageerror = close
    port.onmessage = ({ data }) => data === 'pull' ? void pull() : close()
  })
}
