// This worker never resolves a path or keeps a media cache. A private URL is
// meaningful only to its requesting document, and only while its grant is live.
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()))
// A browser can open a second same-origin window without attaching the
// already active worker. Claiming still leaves every grant in its own tab.
self.addEventListener('message', event => {
  if (event.data?.type === 'media:claim' && event.origin === self.location.origin &&
      event.source?.type === 'window' && new URL(event.source.url).origin === self.location.origin) {
    event.waitUntil(self.clients.claim())
  }
})
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url)
  if (url.origin !== self.location.origin || !url.pathname.startsWith('/_media/')) return
  // Private paths must never fall through to a network request, even when
  // the owner is gone or a message fails structured cloning.
  event.respondWith(serveVideo(event, url).catch(() => Response.error()))
})

async function serveVideo({ clientId, request }, url) {
  const token = url.pathname.slice('/_media/'.length)
  if (!clientId || request.destination !== 'video' || url.search ||
      !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(token) ||
      !['GET', 'HEAD'].includes(request.method)) return Response.error()
  const client = await self.clients.get(clientId)
  if (client?.type !== 'window' || new URL(client.url).origin !== url.origin || request.signal.aborted) {
    return Response.error()
  }

  const { port1: channel, port2 } = new MessageChannel()
  let ended = false
  let timer, pending
  function close() {
    if (ended) return
    ended = true
    clearTimeout(timer)
    request.signal.removeEventListener('abort', cancel)
    channel.close()
  }
  function cancel() {
    if (ended) return
    channel.postMessage('cancel')
    close()
    pending?.reject(new Error('Playback interrupted.'))
    pending = undefined
  }
  channel.onmessageerror = cancel
  channel.onmessage = ({ data }) => {
    if (!pending || data == null) return cancel()
    clearTimeout(timer)
    if (data === 'offline') {
      timer = setTimeout(cancel, 120_000)
      return
    }
    pending.resolve(data)
    pending = undefined
  }
  function receive() {
    if (ended) throw new Error('Playback stopped.')
    return new Promise((resolve, reject) => {
      pending = { resolve, reject }
      timer = setTimeout(cancel, 35_000)
    })
  }

  request.signal.addEventListener('abort', cancel, { once: true })
  try {
    client.postMessage({
      type: 'media:1', token, head: request.method === 'HEAD', range: request.headers.get('range'),
    }, [port2])
    const { status, headers, length } = await receive()
    if (length === undefined && [200, 204, 416].includes(status)) {
      close()
      return new Response(null, { status, headers })
    }
    if (![200, 206].includes(status) || !Number.isSafeInteger(length) || length <= 0 ||
        Number(headers['Content-Length']) !== length) throw new Error('Invalid video response.')

    // Preserve the browser's complete HTTP range, including a tail index.
    // Each pull admits just one bounded transfer from the owning page.
    let remaining = length
    const stream = new ReadableStream({
      async pull(controller) {
        try {
          channel.postMessage('pull')
          const bytes = await receive()
          if (!(bytes instanceof Uint8Array) || !bytes.byteLength || bytes.byteLength > Math.min(remaining, 262144)) {
            throw new Error('Invalid video chunk.')
          }
          controller.enqueue(bytes)
          remaining -= bytes.byteLength
          if (remaining === 0) {
            controller.close()
            close()
          }
        } catch (error) {
          cancel()
          throw error
        }
      },
      cancel,
    }, { highWaterMark: 0 })
    return new Response(stream, { status, headers })
  } catch (error) {
    cancel()
    throw error
  }
}
