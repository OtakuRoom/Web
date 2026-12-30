import { canonicalSource, contentKey } from '../catalog/identity'

const nativeOrigin = 'https://go.otakuroom.net'
const appOrigin = 'https://app.otakuroom.net'
const webOrigin = 'https://web.otakuroom.net'
const token = /^[a-zA-Z0-9_-]{1,160}$/
const locationPath = /^\/(source|album)\/view\/([a-zA-Z0-9_-]{1,160})(?:\/scene\/([a-zA-Z0-9_-]{1,160}))?\/?$/

function deploymentOrigin() {
  const site = globalThis.location
  if (site?.protocol !== 'https:') return webOrigin
  const hostname = site.hostname.toLowerCase().replace(/\.$/, '')
  if (/^(?:127\.|0\.|10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.|169\.254\.|\[)/.test(hostname) ||
      !hostname.includes('.') || /(?:^|\.)(localhost|local)$/.test(hostname)) return webOrigin
  return site.origin
}

export function parseSceneHint(input: unknown): string | undefined {
  return typeof input === 'string' && token.test(input) ? input : undefined
}

interface Location {
  section: 'source' | 'album'
  id: string
  page?: string
  source?: string
  selection?: string
}

function locationOf(value: string): Location | undefined {
  const input = value.trim()
  if (!/^(?:\/(?!\/)|https:\/\/)/.test(input) || /[\\\u0000-\u001f]/.test(input)) return
  const rawPath = input.split(/[?#]/, 1)[0]
  if (rawPath.includes('%') || /\/\.{1,2}(?:\/|$)/.test(rawPath)) return
  let url: URL
  try { url = new URL(input, appOrigin) } catch { return }
  if (url.username || url.password || ![nativeOrigin, appOrigin, webOrigin, deploymentOrigin()].includes(url.origin)) return
  const parts = locationPath.exec(url.pathname)
  if (!parts) return
  const [, section, id, page] = parts
  const sources = url.searchParams.getAll('source')
  const scenes = url.searchParams.getAll('scene')
  if (section === 'source') {
    if (page || sources.length || scenes.length) return
    return { section, id }
  }
  if (sources.length > 1 || scenes.length > 1 || (page && scenes.length)) return
  const source = sources[0]?.replace(/^\/ipns\//, '')
  if (sources.length && (url.origin === nativeOrigin || !token.test(source))) return
  const selection = parseSceneHint(scenes[0])
  if (scenes.length && !selection) return
  return { section: 'album', id, page, source, selection }
}

export function albumPath(cid: string, source: string, scene?: string): string {
  return '/album/view/' + cid + (scene ? '/scene/' + scene : '') + '?source=' + source
}

function pathOf({ section, id, page, source, selection }: Location) {
  const query = new URLSearchParams()
  if (source) query.set('source', source)
  if (selection) query.set('scene', selection)
  return '/' + section + '/view/' + id + (page ? '/scene/' + page : '') + (query.size ? '?' + query : '')
}

/** Drop unrelated fields, including invitation and account hints, at the route boundary. */
export function parseShare(input: string): string | null {
  const place = locationOf(input)
  return place ? pathOf(place) : null
}

export const shareInputLimit = 4096

/** Only the open-link form accepts Markdown. Ignore the label and keep scene hints on the album. */
export function parseShareInput(input: string): string | null {
  if (input.length > shareInputLimit) return null
  if (!input.startsWith('[')) return parseShare(input)
  if (/[\p{Cc}\p{Zl}\p{Zp}\p{Bidi_Control}]/u.test(input)) return null
  const match = /^\[((?:[^\[\]\\]|\\[\[\]\\])+)\]\(([^\s()]+)\)$/.exec(input)
  if (!match || !/[^\s\p{Cf}]/u.test(match[1]) || !match[2].startsWith(nativeOrigin + '/')) return null
  const place = locationOf(match[2])
  if (!place || place.page) return null
  try {
    if (place.section === 'source') canonicalSource(place.id)
    else contentKey(place.id)
  } catch {
    // IPNS and CID decoders throw different errors. No route is safe without a valid identity.
    return null
  }
  return pathOf(place)
}

export function nativeShare(input: string): string | undefined {
  const place = locationOf(input)
  if (place) return nativeOrigin + pathOf({ ...place, source: undefined, selection: place.page ?? place.selection, page: undefined })
}

/** A valid address can be offered for explicit approval. It cannot establish trust. */
export function sourceHintOf(input: string): string | undefined {
  const place = locationOf(input)
  if (!place) return
  const name = place.section === 'source' ? place.id : place.source
  if (!name) return
  try { return canonicalSource(name) } catch { return }
}

export function sharedSource(path: string | null): string | undefined {
  if (!path || path !== parseShare(path)) return
  const place = locationOf(path)!
  if (place.section === 'album') {
    try { contentKey(place.id) } catch { return }
  }
  return sourceHintOf(path)
}

export function historyAlbumKey(path: string): string | undefined {
  const place = locationOf(path)
  if (place?.section !== 'album' || !place.source) return
  try { return albumPath(contentKey(place.id), canonicalSource(place.source)) } catch { return }
}

export type PublicShareTarget =
  | { kind: 'source'; sourceName: string }
  | { kind: 'album'; sourceName: string; albumCid: string }
  | { kind: 'scene'; sourceName: string; albumCid: string; sceneIdentity: string }

export function publicShareUrl(target: PublicShareTarget, names: readonly string[]) {
  try {
    const name = canonicalSource(target.sourceName)
    if (!names.includes(name) || !token.test(name)) return
    if (target.kind === 'source') return deploymentOrigin() + '/source/view/' + name
    const page = target.kind === 'scene' ? parseSceneHint(target.sceneIdentity) : undefined
    if (target.kind === 'scene' && !page) return
    return deploymentOrigin() + albumPath(contentKey(target.albumCid), name, page)
  } catch { return }
}

// Opening a share site sends it the URL before the reader decides whether
// to post. Only include the public target, never the current browser address.
export function socialShareLinks(target: PublicShareTarget, names: readonly string[]) {
  const url = publicShareUrl(target, names)
  if (!url) return
  const link = encodeURIComponent(url)
  return {
    url,
    x: 'https://twitter.com/intent/tweet?url=' + link,
    telegram: 'https://t.me/share/url?url=' + link,
    facebook: 'https://www.facebook.com/sharer/sharer.php?u=' + link,
  }
}
