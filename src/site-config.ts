import { base36 } from 'multiformats/bases/base36'
import { CID } from 'multiformats/cid'
import { canonicalSource } from './content/source-identity'
import { abortScope } from './network/abort-scope'

export type SiteConfig = { readonly sources?: readonly string[] }

const maxBytes = 64 * 1024
const libp2pKey = 0x72

/** Only an explicit empty object enables the default, editable catalog. */
export function parseSiteConfig(value: unknown): SiteConfig {
  if (!value || typeof value !== 'object' || Array.isArray(value) ||
      Object.getPrototypeOf(value) !== Object.prototype || Object.keys(value).some(key => key !== 'sources')) {
    throw Error('Invalid site configuration.')
  }
  if (!('sources' in value)) return {}
  return { sources: parseSourceList(value.sources) }
}

/** Fixed and locally saved sources must resolve to the same bounded set of IPNS keys. */
export function parseSourceList(sources: unknown): readonly string[] {
  if (!Array.isArray(sources) || !sources.length || sources.length > 128) {
    throw Error('Expected 1 to 128 site sources.')
  }
  const names = new Set<string>()
  for (const source of sources) {
    if (typeof source !== 'string' || source.length > 256) throw Error('Invalid site source.')
    const name = canonicalSource(source.trim())
    // libp2p also accepts URL peer IDs. IPNS publications require a key.
    if (CID.parse(name, base36).code !== libp2pKey) throw Error('Expected an IPNS identity.')
    names.add(name)
  }
  return [...names]
}

/** Configuration must be available before selecting sources or restoring saved content. */
export async function loadSiteConfig(signal?: AbortSignal): Promise<SiteConfig> {
  const scope = abortScope(10_000, signal)
  try {
    scope.signal.throwIfAborted()
    const response = await fetch('/config.json', {
      mode: 'same-origin', credentials: 'omit', cache: 'no-store', redirect: 'error',
      signal: scope.signal,
    })
    scope.signal.throwIfAborted()
    const type = response.headers.get('content-type')?.split(';', 1)[0].trim().toLowerCase()
    if (response.status !== 200 || response.redirected || type !== 'application/json' || !response.body ||
        Number(response.headers.get('content-length')) > maxBytes) {
      // A stalled cancellation must not reclassify a known bad response as a timeout.
      void response.body?.cancel().catch(() => {})
      // Do not retry a bad deployment, a redirect, or a server's explicit backoff.
      if (!response.redirected && [408, 502, 503, 504].includes(response.status) && !response.headers.has('retry-after')) {
        throw new DOMException('Site configuration is temporarily unavailable.', 'NetworkError')
      }
      throw Error('Expected /config.json as a small JSON response.')
    }

    // Check the decoded stream too. A compressed or chunked response can omit its true size.
    const bytes = new Uint8Array(maxBytes)
    const reader = response.body.getReader()
    let offset = 0
    for (;;) {
      const { done, value } = await reader.read()
      scope.signal.throwIfAborted()
      if (done) break
      if (offset + value.length > maxBytes) {
        void reader.cancel().catch(() => {})
        throw Error('Site configuration exceeds 64 KiB.')
      }
      bytes.set(value, offset)
      offset += value.length
    }
    const json = new TextDecoder('utf-8', { fatal: true }).decode(bytes.subarray(0, offset))
    return parseSiteConfig(JSON.parse(json))
  } catch (error) {
    // Some browsers report AbortError instead of the reason on fetch or body reads.
    scope.signal.throwIfAborted()
    throw error
  } finally { scope.dispose() }
}
