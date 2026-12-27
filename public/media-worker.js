// No keys, CIDs or storage. Only the document that issued the opaque video
// URL can supply its bytes. All other requests stay on the normal network.
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()))
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url)
  if (url.origin !== self.location.origin || !url.pathname.startsWith('/_media/')) return
  event.respondWith(serve(event, url).catch(() => Response.error()))
})

async function serve({request, clientId}, url) {
  const token = url.pathname.slice('/_media/'.length)
  if (!clientId || request.destination !== 'video' || url.search || !/^[a-f0-9-]{36}$/.test(token)
      || !['GET','HEAD'].includes(request.method)) return Response.error()
  const owner = await self.clients.get(clientId)
  if (!owner || owner.type !== 'window' || request.signal.aborted) return Response.error()

  const {port1: port, port2} = new MessageChannel()
  let timer, rejectPending
  function finish() {
    clearTimeout(timer)
    request.signal.removeEventListener('abort', cancel)
    port.close()
  }
  function cancel() {
    port.postMessage('cancel')
    rejectPending?.(Error('Video request stopped.'))
    finish()
  }
  function receive() {
    return new Promise((resolve, reject) => {
      rejectPending = reject
      timer = setTimeout(cancel, 35_000)
      port.onmessage = ({data}) => {
        if (!data) return cancel()
        clearTimeout(timer)
        if (data === 'offline') {
          timer = setTimeout(cancel, 120_000)
          return
        }
        rejectPending = undefined
        resolve(data)
      }
    })
  }
  request.signal.addEventListener('abort', cancel, {once:true})
  owner.postMessage({type:'media:1',token,range:request.headers.get('range'),head:request.method === 'HEAD'},[port2])
  const {status, headers, length} = await receive()
  if (!length) {
    finish()
    return new Response(null,{status,headers})
  }

  // Advertise the requested interval, including open-ended ranges. Shortening
  // Content-Range to our chunk size breaks tail-index seeking in WebKit.
  let remaining = length
  const body = new ReadableStream({
    async pull(controller) {
      request.signal.throwIfAborted()
      port.postMessage('pull')
      const bytes = await receive()
      controller.enqueue(bytes)
      remaining -= bytes.byteLength
      if (!remaining) { controller.close(); finish() }
    },
    cancel,
  },{highWaterMark:0})
  return new Response(body,{status,headers})
}
