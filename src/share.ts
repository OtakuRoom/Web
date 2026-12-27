import { CID } from 'multiformats/cid'
import { canonicalSource } from './content/source-identity'
import { parseSourceList } from './site-config'

const shareOrigin = 'https://go.otakuroom.net'
const appOrigin = 'https://app.otakuroom.net'
const officialWeb = 'https://web.otakuroom.net'
const address = /^[a-zA-Z0-9_-]{1,160}$/

// Use only the deployment's own HTTPS origin, never its path, query or fragment.
// Local previews and non-browser clients produce the official, reachable URL.
function webOrigin(): string {
  const site = globalThis.location
  if (site?.protocol !== 'https:') return officialWeb
  const loopback = /^(?:127(?:\.\d+){3}|0\.0\.0\.0|\[::1\])$|(?:^|\.)localhost\.?$/i
  if (loopback.test(site.hostname)) return officialWeb
  return site.origin
}

// App links select a thumbnail in the album. Only the loaded album can confirm membership.
export function parseSceneHint(value: unknown): string | undefined {
  return typeof value === 'string' && address.test(value) ? value : undefined
}

export function parseShare(value: string): string | null {
  try {
    const input = value.trim()
    if (!input || (!input.startsWith('/') && !input.startsWith('https://'))) return null
    const url = new URL(input, appOrigin)
    if (url.username || url.password || ![shareOrigin, appOrigin, officialWeb, webOrigin()].includes(url.origin)) return null
    if (input.startsWith('//')) return null
    const parts = url.pathname.split('/').filter(Boolean)
    if (parts[1] !== 'view' || !address.test(parts[2] ?? '')) return null
    if (!(parts.length === 3 && ['source', 'album'].includes(parts[0])) &&
        !(parts.length === 5 && parts[0] === 'album' && parts[3] === 'scene' && address.test(parts[4]))) return null
    const query = new URLSearchParams()
    if (url.searchParams.has('source')) {
      // Only Web album and reader links carry a source hint. Never silently discard it.
      if (url.origin === shareOrigin || parts[0] !== 'album') return null
      const sources = url.searchParams.getAll('source')
      const source = sources[0].replace(/^\/ipns\//, '')
      if (sources.length !== 1 || !address.test(source)) return null
      query.set('source', source)
    }
    const scenes = url.searchParams.getAll('scene')
    if (scenes.length) {
      const scene = parseSceneHint(scenes[0])
      if (!scene || scenes.length !== 1 || parts[0] !== 'album' || parts.length !== 3) return null
      query.set('scene', scene)
    }
    const search = query.toString()
    return '/' + parts.join('/') + (search ? '?' + search : '')
  } catch {
    return null
  }
}

function albumCid(value: string) {
  const cid = CID.parse(value)
  if (![0x55, 0x70].includes(cid.code) || cid.multihash.code !== 0x12 || cid.multihash.digest.length !== 32) return
  return cid.toV1().toString()
}

function sharedLocation(link: string | null) {
  if (!link) return
  try {
    const url = new URL(link, appOrigin)
    const [,kind,,id] = url.pathname.split('/')
    const cid = kind === 'album' ? albumCid(id) : undefined
    if (kind === 'album' && !cid) return
    const name = kind === 'source' ? id : url.searchParams.get('source')
    if (name) return {source:parseSourceList([name])[0], cid}
  } catch { return undefined }
}

/** A normalized public link can identify a source, but never grant permission to add it. */
export function sharedSource(link: string | null): string | undefined {
  if (link && link === parseShare(link)) return sharedLocation(link)?.source
}

/** History may contain old or pasted links. Group only a validated source and edition. */
export function historyAlbumKey(path: string): string | undefined {
  const location = sharedLocation(parseShare(path))
  if (location?.cid) return '/album/view/'+location.cid+'?source='+location.source
}

export function nativeShare(path: string): string | undefined {
  const url = parseShare(path)
  if (!url) return undefined
  const parsed = new URL(url, shareOrigin)
  parsed.searchParams.delete('source')
  const parts = parsed.pathname.split('/')
  if (parts.length === 6 && parts[4] === 'scene') {
    parsed.pathname = parts.slice(0, 4).join('/')
    parsed.searchParams.set('scene', parts[5])
  }
  return parsed.href
}

export type PublicShareTarget =
  | { kind: 'source'; sourceName: string }
  | { kind: 'album'; sourceName: string; albumCid: string }
  | { kind: 'scene'; sourceName: string; albumCid: string; sceneIdentity: string }

/** The caller supplies the currently verified publication, not the browser URL or account. */
export function publicShareUrl(target: PublicShareTarget, allowedSources: readonly string[]): string | undefined {
  try {
    const source = canonicalSource(target.sourceName)
    if (!address.test(source) || !allowedSources.includes(source)) return undefined
    if (target.kind === 'source') return new URL('/source/view/' + source, webOrigin()).href
    if (target.kind !== 'album' && target.kind !== 'scene') return undefined
    const cid = albumCid(target.albumCid)
    if (!cid) return undefined
    const url = new URL('/album/view/' + cid, webOrigin())
    if (target.kind === 'scene') {
      if (!address.test(target.sceneIdentity)) return undefined
      url.pathname += '/scene/' + target.sceneIdentity
    }
    url.searchParams.set('source', source)
    return url.href
  } catch {
    return undefined
  }
}

/** These are user-activated compose links, not embedded social scripts or reward callbacks. */
export function socialShareLinks(target: PublicShareTarget, allowedSources: readonly string[]) {
  const url = publicShareUrl(target, allowedSources)
  if (!url) return undefined
  const x = new URL('https://twitter.com/intent/tweet')
  const telegram = new URL('https://t.me/share/url')
  // Meta's account-free legacy share link is best-effort; copying the link always remains available.
  const facebook = new URL('https://www.facebook.com/sharer/sharer.php')
  x.searchParams.set('url', url)
  telegram.searchParams.set('url', url)
  facebook.searchParams.set('u', url)
  return { url, x: x.href, telegram: telegram.href, facebook: facebook.href }
}
