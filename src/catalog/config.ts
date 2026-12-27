import { abortScope } from '../network/abort-scope'
import { canonicalSource } from './identity'

export interface SiteConfig {
  readonly sources?: readonly string[]
}

export function parseSourceList(input: unknown): readonly string[] {
  if (!Array.isArray(input) || input.length < 1 || input.length > 128) throw Error('Expected 1 to 128 sources.')
  const sources = new Set<string>()
  for (const value of input) {
    if (typeof value !== 'string' || value.length > 256) throw Error('Invalid source.')
    sources.add(canonicalSource(value))
  }
  return Object.freeze([...sources])
}

export function parseSiteConfig(value: unknown): SiteConfig {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.getPrototypeOf(value) !== Object.prototype) {
    throw Error('Invalid site settings.')
  }
  if (Object.keys(value).some(key => key !== 'sources')) throw Error('Unknown site setting.')
  return 'sources' in value ? { sources: parseSourceList(value.sources) } : {}
}

const limit = 64 * 1024
const temporary = new Set([408, 502, 503, 504])

async function readConfig(response: Response, signal: AbortSignal): Promise<SiteConfig> {
  const { headers, body, status } = response
  const mime = headers.get('content-type')?.split(';', 1)[0].trim().toLowerCase()
  const length = Number(headers.get('content-length'))
  if (status !== 200 || response.redirected || !body || mime !== 'application/json' ||
      !Number.isSafeInteger(length) || length < 0 || length > limit) {
    // Cancellation may itself stall. Keep the original, permanent validation error.
    void body?.cancel().catch(() => {})
    if (temporary.has(status) && !headers.has('retry-after')) {
      throw new DOMException('Site settings temporarily unavailable.', 'NetworkError')
    }
    throw Error('Expected a small JSON file at /config.json.')
  }
  const reader = body.getReader()
  const bytes = new Uint8Array(limit)
  let size = 0
  const stop = () => { void reader.cancel().catch(() => {}) }
  signal.addEventListener('abort', stop, { once: true })
  try {
    for (;;) {
      signal.throwIfAborted()
      const part = await reader.read()
      signal.throwIfAborted()
      if (part.done) break
      if (part.value.length > limit - size) {
        stop()
        throw Error('Site settings exceed 64 KiB.')
      }
      bytes.set(part.value, size)
      size += part.value.length
    }
    const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes.subarray(0, size))
    return parseSiteConfig(JSON.parse(text))
  } finally {
    signal.removeEventListener('abort', stop)
    reader.releaseLock()
  }
}

/** Only an explicit empty object opts into an editable catalog. Errors never do. */
export async function loadSiteConfig(parent?: AbortSignal): Promise<SiteConfig> {
  const { signal, dispose } = abortScope(10_000, parent)
  try {
    signal.throwIfAborted()
    const response = await fetch('/config.json', {
      mode: 'same-origin', cache: 'no-store', credentials: 'omit', redirect: 'error', signal,
    })
    signal.throwIfAborted()
    return await readConfig(response, signal)
  } catch (error) {
    signal.throwIfAborted()
    throw error
  } finally {
    dispose()
  }
}
