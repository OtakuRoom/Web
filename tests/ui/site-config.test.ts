import { readFileSync } from 'node:fs'
import { peerIdFromString } from '@libp2p/peer-id'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { loadSiteConfig, parseSiteConfig } from '../../src/site-config'

const first = 'k51qzi5uqu5diwt9jtoj58nc0scd99g9jo8qruewwx8xyiybpqmdgv4horfgm6'
const second = 'k51qzi5uqu5diawzktwy3wpi6urg11uya4ykceva88yde9j44fzcalo4nspjga'
const json = { 'Content-Type': 'application/json; charset=utf-8' }

afterEach(() => { vi.unstubAllGlobals() })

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
