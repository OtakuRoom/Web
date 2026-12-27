import { readFileSync } from 'node:fs'
import { peerIdFromString } from '@libp2p/peer-id'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { loadSiteConfig, parseSiteConfig } from '../../src/catalog/config'
import { retryRead } from '../../src/network/read-retry'
import { abortScope } from '../../src/network/abort-scope'

const first = 'k51qzi5uqu5diwt9jtoj58nc0scd99g9jo8qruewwx8xyiybpqmdgv4horfgm6'
const second = 'k51qzi5uqu5diawzktwy3wpi6urg11uya4ykceva88yde9j44fzcalo4nspjga'
const json = { 'Content-Type': 'application/json; charset=utf-8' }

const nativeAbortSignal = AbortSignal
function withLegacyAbortSignal(...missing: ('any' | 'timeout')[]) {
  class LegacyAbortSignal extends nativeAbortSignal {}
  for (const name of missing) Object.defineProperty(LegacyAbortSignal, name, { value: undefined, writable: true, configurable: true })
  vi.stubGlobal('AbortSignal', LegacyAbortSignal)
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  vi.useRealTimers()
})

describe('site sources', () => {
  it('ships the editable default and normalizes a fixed list in first-seen order', () => {
    const shipped = readFileSync(new URL('../../public/config.json', import.meta.url), 'utf8')
    expect(parseSiteConfig(JSON.parse(shipped))).toEqual({})
    const alias = '/ipns/' + peerIdFromString(second).toString()
    expect(parseSiteConfig({ sources: [alias, first, ' ' + second + ' '] })).toEqual({ sources: [second, first] })
    expect(parseSiteConfig({ sources: Array(128).fill(first) })).toEqual({ sources: [first] })
  })

  it('rejects invalid settings as a whole, including unknown keys and URL peer IDs', () => {
    const gateway = '1ApdnQysvrSoPt5EgRPhkBR1Djjw8WxtZZg' // identity multihash of https://example.invalid/
    expect(peerIdFromString(gateway).type).toBe('url')
    for (const value of [null, 1, false, '', [], { source: first }, { sources: [first], add: true },
      JSON.parse('{"__proto__":{}}'), { sources: undefined }, { sources: null }, { sources: first },
      { sources: [] }, { sources: Array(129).fill(first) }]) {
      expect(() => parseSiteConfig(value)).toThrow()
    }
    for (const bad of ['', '  ', 1, null, {}, first + '/more', gateway, 'https://example.invalid/', '1'.repeat(257)]) {
      expect(() => parseSiteConfig({ sources: [first, bad] })).toThrow()
    }
  })
})

describe('loading public site configuration', () => {
  it('only reads fresh same-origin JSON and reflects changes without a rebuild', async () => {
    const request = vi.fn()
      .mockResolvedValueOnce(new Response('{}', { headers: json }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ sources: [first] }), {
        headers: { 'Content-Type': 'Application/JSON; Charset=UTF-8' },
      }))
    vi.stubGlobal('fetch', request)
    await expect(loadSiteConfig()).resolves.toEqual({})
    await expect(loadSiteConfig()).resolves.toEqual({ sources: [first] })
    expect(request).toHaveBeenCalledTimes(2)
    expect(request).toHaveBeenCalledWith('/config.json', expect.objectContaining({
      credentials: 'omit', mode: 'same-origin', cache: 'no-store', redirect: 'error',
    }))
  })

  it('loads the explicit editable configuration when AbortSignal.any is absent', async () => {
    withLegacyAbortSignal('any')
    const request = vi.fn().mockResolvedValue(new Response('{}', { headers: json }))
    vi.stubGlobal('fetch', request)
    await expect(loadSiteConfig(new AbortController().signal)).resolves.toEqual({})
    expect(request).toHaveBeenCalledOnce()
    expect(request).toHaveBeenCalledWith('/config.json', expect.objectContaining({
      credentials: 'omit', mode: 'same-origin', cache: 'no-store', redirect: 'error',
    }))
  })

  it.each([{missing:['timeout'] as const}, {missing:['any','timeout'] as const}])(
    'loads fixed signed-source scope without $missing', async ({missing}) => {
    withLegacyAbortSignal(...missing)
    const request = vi.fn().mockResolvedValue(new Response(JSON.stringify({ sources: [first] }), { headers: json }))
    vi.stubGlobal('fetch', request)
    await expect(loadSiteConfig(new AbortController().signal)).resolves.toEqual({ sources: [first] })
    expect(request).toHaveBeenCalledOnce()
  })

  it('retains cancellation reason without static AbortSignal helpers', async () => {
    withLegacyAbortSignal('any', 'timeout')
    const controller = new AbortController()
    const reason = Error('cancelled by caller')
    vi.stubGlobal('fetch', (_path: string, options: RequestInit) => new Promise((_resolve, reject) => {
      options.signal!.addEventListener('abort', () => reject(options.signal!.reason), { once: true })
    }))
    const result = expect(loadSiteConfig(controller.signal)).rejects.toBe(reason)
    controller.abort(reason)
    await result
  })

  it('uses a ten-second deadline even without AbortSignal.timeout', async () => {
    withLegacyAbortSignal('any', 'timeout')
    vi.useFakeTimers()
    let captured: AbortSignal | undefined
    vi.stubGlobal('fetch', (_path: string, options: RequestInit) => new Promise((_resolve, reject) => {
      captured = options.signal!
      captured.addEventListener('abort', () => reject(captured!.reason), { once: true })
    }))
    await Promise.all([
      expect(loadSiteConfig(new AbortController().signal)).rejects.toHaveProperty('name', 'TimeoutError'),
      (async () => {
        await vi.advanceTimersByTimeAsync(9_999)
        expect(captured?.aborted).toBe(false)
        await vi.advanceTimersByTimeAsync(1)
      })(),
    ])
  })

  it('does not retry a generic fetch TypeError which may represent a prohibited redirect', async () => {
    const failure = new TypeError('Failed to fetch')
    const request = vi.fn().mockRejectedValueOnce(failure)
      .mockResolvedValueOnce(new Response('{}', { headers: json }))
    vi.stubGlobal('fetch', request)
    const controller = new AbortController()
    await expect(retryRead(() => loadSiteConfig(controller.signal), controller.signal)).rejects.toBe(failure)
    expect(request).toHaveBeenCalledOnce()
  })

  it.each(['headers', 'body', 'repeat'] as const)('bounds and normalizes a %s timeout before retry', async which => {
    withLegacyAbortSignal('any', 'timeout')
    vi.useFakeTimers()
    vi.stubGlobal('navigator', {onLine:true})
    const stalled = (_path:string, options:RequestInit) => {
      const signal = options.signal!
      const failure = new DOMException('Browser reported only AbortError', 'AbortError')
      if (which === 'body') {
        return Promise.resolve(new Response(new ReadableStream({
          start(controller) { signal.addEventListener('abort', () => controller.error(failure), {once:true}) },
        }), {headers:json}))
      }
      return new Promise<Response>((_resolve,reject) => signal.addEventListener('abort', () => reject(failure), {once:true}))
    }
    const request = vi.fn(stalled)
    if (which !== 'repeat') request.mockImplementationOnce(stalled).mockResolvedValueOnce(new Response('{}',{headers:json}))
    vi.stubGlobal('fetch',request)
    const parent = new AbortController()
    const read = retryRead(() => loadSiteConfig(parent.signal), parent.signal)
    await Promise.all([
      which === 'repeat' ? expect(read).rejects.toHaveProperty('name','TimeoutError') : expect(read).resolves.toEqual({}),
      (async () => {
        await vi.advanceTimersByTimeAsync(9_999)
        expect(request).toHaveBeenCalledOnce()
        await vi.advanceTimersByTimeAsync(801)
        expect(request).toHaveBeenCalledTimes(2)
        if (which === 'repeat') await vi.advanceTimersByTimeAsync(10_000)
      })(),
    ])
    expect(request).toHaveBeenCalledTimes(2)
    expect(vi.getTimerCount()).toBe(0)
  })

  it.each([408,502,503,504])('makes exactly one fresh GET after a retryable %s', async status => {
    withLegacyAbortSignal('any','timeout')
    vi.useFakeTimers()
    vi.stubGlobal('navigator',{onLine:true})
    const request=vi.fn().mockResolvedValueOnce(new Response('unavailable',{status}))
      .mockResolvedValueOnce(new Response(JSON.stringify({sources:[first]}),{headers:json}))
    vi.stubGlobal('fetch',request)
    const parent=new AbortController()
    await Promise.all([
      expect(retryRead(()=>loadSiteConfig(parent.signal),parent.signal)).resolves.toEqual({sources:[first]}),
      vi.advanceTimersByTimeAsync(800),
    ])
    expect(request).toHaveBeenCalledTimes(2)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('does not retry a permanent bad response or Retry-After under compatibility mode', async () => {
    withLegacyAbortSignal('any','timeout')
    vi.stubGlobal('navigator',{onLine:true})
    for (const response of [
      Response.redirect('https://example.invalid/'), new Response('{}',{status:503,headers:{'Retry-After':'60'}}),
      new Response('{}',{status:404,headers:json}),new Response('{}',{headers:{'Content-Type':'text/html'}}),
      new Response('{',{headers:json}),new Response(new Uint8Array([255]),{headers:json}),
      new Response('{}'.padEnd(65537),{headers:json}),new Response('{"sources":[]}',{headers:json}),
    ]) {
      const request=vi.fn().mockResolvedValueOnce(response).mockResolvedValueOnce(new Response('{}',{headers:json}))
      vi.stubGlobal('fetch',request)
      const parent=new AbortController()
      await expect(retryRead(()=>loadSiteConfig(parent.signal),parent.signal)).rejects.toThrow()
      expect(request).toHaveBeenCalledOnce()
    }
  })

  it.each(['mime','size'] as const)('never reclassifies known bad %s as a timeout while cancelling its body', async kind => {
    withLegacyAbortSignal('any','timeout')
    vi.useFakeTimers()
    vi.stubGlobal('navigator',{onLine:true})
    const cancel=vi.fn()
    const request=vi.fn<(_path:string, options:RequestInit)=>Promise<Response>>()
      .mockImplementationOnce((_path,options)=>Promise.resolve(new Response(new ReadableStream({
      start(controller) { if (kind==='size') controller.enqueue(new Uint8Array(65537)) },
      cancel() {
        cancel()
        return new Promise((_resolve,reject)=>options.signal!.addEventListener('abort',()=>
          reject(new DOMException('Body cancel aborted','AbortError')),{once:true}))
      },
    }),{headers:kind==='size'?json:{'Content-Type':'text/html'}})))
      .mockResolvedValueOnce(new Response('{}',{headers:json}))
    vi.stubGlobal('fetch',request)
    const parent=new AbortController()
    await Promise.all([
      expect(retryRead(()=>loadSiteConfig(parent.signal),parent.signal)).rejects.toThrow(kind==='size'?'64 KiB':'small JSON'),
      vi.advanceTimersByTimeAsync(10_800),
    ])
    expect(request).toHaveBeenCalledOnce()
    expect(cancel).toHaveBeenCalledOnce()
    expect(vi.getTimerCount()).toBe(0)
  })

  it.each([false,true])('does not make the second configuration request if cancellation/offline arrives during backoff (%s)', async offline => {
    withLegacyAbortSignal('any','timeout')
    vi.useFakeTimers()
    const connection={onLine:true}
    vi.stubGlobal('navigator',connection)
    const request=vi.fn().mockResolvedValueOnce(new Response('unavailable',{status:503}))
    vi.stubGlobal('fetch',request)
    const parent=new AbortController()
    await Promise.all([
      expect(retryRead(()=>loadSiteConfig(parent.signal),parent.signal)).rejects.toHaveProperty('name',offline?'NetworkError':'AbortError'),
      (async ()=>{
        await vi.advanceTimersByTimeAsync(100)
        expect(request).toHaveBeenCalledOnce()
        if (offline) connection.onLine=false
        else parent.abort()
        await vi.advanceTimersByTimeAsync(800)
      })(),
    ])
    expect(request).toHaveBeenCalledOnce()
    expect(vi.getTimerCount()).toBe(0)
  })

  it('does not silently enable editing after a server error, SPA rewrite or invalid JSON', async () => {
    const request = vi.fn().mockRejectedValueOnce(Error('offline'))
    vi.stubGlobal('fetch', request)
    await expect(loadSiteConfig()).rejects.toThrow('offline')
    for (const response of [
      Response.redirect('https://example.invalid/'), new Response(null, { headers: json }),
      new Response('{}', { status: 404, headers: json }), new Response('{}', { status: 503, headers: json }),
      new Response('{}', { status: 206, headers: json }), new Response('{}', { headers: { 'Content-Type': 'text/html' } }),
      new Response('<html></html>', { headers: json }), new Response('{"sources":[]}', { headers: json }),
      new Response('{}', { headers: { ...json, 'Content-Length': '65537' } }),
    ]) {
      request.mockResolvedValueOnce(response)
      await expect(loadSiteConfig()).rejects.toThrow()
    }
  })

  it('bounds the decoded stream even when no content length is sent', async () => {
    const cancel = vi.fn()
    const body = new ReadableStream({
      start(controller) {
        controller.enqueue(new TextEncoder().encode('{}'.padEnd(65536)))
        controller.enqueue(new Uint8Array([32]))
      },
      cancel,
    })
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(body, { headers: json })))
    await expect(loadSiteConfig()).rejects.toThrow('64 KiB')
    expect(cancel).toHaveBeenCalledOnce()
  })

  it('propagates cancellation to the request', async () => {
    const controller = new AbortController()
    vi.stubGlobal('fetch', (_path: string, options: RequestInit) => new Promise((_resolve, reject) => {
      options.signal!.addEventListener('abort', () => reject(options.signal!.reason))
    }))
    const pending = loadSiteConfig(controller.signal)
    controller.abort(Error('cancelled'))
    await expect(pending).rejects.toThrow('cancelled')
  })
})

describe('operation cancellation scope', () => {
  it('prefers the available native methods, and never replaces them', () => {
    const any=vi.spyOn(AbortSignal,'any')
    const timeout=vi.spyOn(AbortSignal,'timeout')
    const parent=new AbortController()
    const scope=abortScope(10_000,parent.signal)
    expect(any).toHaveBeenCalledOnce()
    expect(timeout).toHaveBeenCalledWith(10_000)
    const reason=new Error('parent')
    parent.abort(reason)
    expect(scope.signal.reason).toBe(reason)
    scope.dispose()
  })

  it('keeps the first pre-aborted reason and does not attach listeners or timers', () => {
    withLegacyAbortSignal('any','timeout')
    vi.useFakeTimers()
    const a=new AbortController(), b=new AbortController()
    const first=new Error('first'), second=new Error('second')
    b.abort(second)
    a.abort(first)
    const add=vi.spyOn(a.signal,'addEventListener')
    const scope=abortScope(100,a.signal,b.signal)
    expect(scope.signal.reason).toBe(first)
    expect(add).not.toHaveBeenCalled()
    expect(vi.getTimerCount()).toBe(0)
    scope.dispose()
  })

  it.each([false,true])('releases fallback listeners and timer on completion or cancellation (%s)', cancelled => {
    withLegacyAbortSignal('any','timeout')
    vi.useFakeTimers()
    const a=new AbortController(), b=new AbortController()
    const addA=vi.spyOn(a.signal,'addEventListener'), removeA=vi.spyOn(a.signal,'removeEventListener')
    const addB=vi.spyOn(b.signal,'addEventListener'), removeB=vi.spyOn(b.signal,'removeEventListener')
    const scope=abortScope(100,a.signal,b.signal,a.signal)
    expect(addA).toHaveBeenCalledOnce()
    expect(addB).toHaveBeenCalledOnce()
    const reason=new Error('later parent')
    if(cancelled) b.abort(reason)
    else scope.dispose()
    expect(scope.signal.aborted).toBe(cancelled)
    a.abort()
    expect(scope.signal.reason).toBe(cancelled?reason:undefined)
    expect(removeA).toHaveBeenCalledOnce()
    expect(removeB).toHaveBeenCalledOnce()
    expect(vi.getTimerCount()).toBe(0)
    scope.dispose()
  })
})
