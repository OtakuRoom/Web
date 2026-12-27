import type { RouteLocationResolved } from 'vue-router'
import { canonicalSource } from '../catalog/identity'

type AccountPath = '/account' | '/account/security' | '/account/invitations' | '/gifts'
type Origin = Pick<RouteLocationResolved, 'name' | 'params' | 'query'>

// An empty hint means the current publication has no usable source. Preserve
// that fact across account links so a different publisher is never selected.
function hint(route: Origin, readerSource?: string) {
  const fromSource = route.name === 'source'
  const value = fromSource ? route.params.name : route.query.source
  if (fromSource && route.query.source !== undefined) return ''
  if (value === undefined) {
    if (readerSource !== undefined) return readerSource
    if (fromSource || route.name === 'album' || route.name === 'scene') return ''
    return
  }
  if (typeof value !== 'string') return ''
  try {
    const key = canonicalSource(value)
    return readerSource === undefined || readerSource === key ? key : ''
  } catch { return '' }
}

export function accountLink(route: Origin, path: AccountPath) {
  const key = hint(route)
  return key === undefined ? path : path + '?source=' + key
}

/** Candidates have already passed the signed policy and site configuration. */
export function giftSource(route: Origin, candidates: readonly string[], readerSource?: string) {
  const key = hint(route, readerSource)
  if (key === undefined) return candidates.length === 1 ? candidates[0] : undefined
  return key && candidates.includes(key) ? key : undefined
}
