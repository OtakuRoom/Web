import { parseShare } from '../app/links'
import { canonicalSource, contentKey } from '../catalog/identity'
import { validInvitationCode } from './invitation'

const homepage = 'https://www.otakuroom.net'

// Share only the public code so an invitation cannot disclose a private
// sign-in ID or what the sender was reading.
export function invitationLink(code: string) {
  if (!validInvitationCode(code)) throw Error('Invalid invitation code.')
  return homepage + '/?invitation=' + code
}

/**
 * Parse public invitation links locally. Binding is permanent, so even on
 * first sign-in the reader must confirm redemption for the current account.
 * Source and download options never authorize a visit, download or subscription.
 */
export function invitationFromLink(value: string) {
  if (value.length > 512 || !value.startsWith(homepage)) return
  const [address, query, extra] = value.split('?')
  const download = address === homepage + '/download_last'
  if (!download && address !== homepage && address !== homepage + '/') return
  // Check the raw string before URL normalization can hide credentials, dot
  // segments, encoded parameters, empty fields or control characters.
  if (extra !== undefined || !query || !/^[a-z]+=[a-z0-9]+(?:&[a-z]+=[a-z0-9]+){0,2}$/.test(query)) return
  const params = new URLSearchParams(query)
  const code = params.get('invitation')
  if (!validInvitationCode(code)) return
  if (download && !['installer', 'portable'].includes(params.get('dl') ?? '')) return
  const source = params.get('source')
  // Every required key exists. Additional entries are duplicates or unknown.
  if (params.size !== 1 + Number(download) + Number(source !== null)) return
  if (source !== null) {
    try {
      if (source.length === 32 || canonicalSource(source) !== source) return
    } catch { return }
  }
  return code
}

// A regular App share is still rejected. Exclude its validated public key
// only from the warning check. Keep checking the original, unfiltered query.
export function mayContainSignInId(value: string) {
  const token = /[0-9A-Za-z]{32}/
  if (value.length > 512 || !value.startsWith('https://go.otakuroom.net/')) return token.test(value)
  const share = parseShare(value)
  if (!share) return token.test(value)
  const [, kind, , key] = share.split(/[/?]/)
  if (key.length <= 32) return token.test(value)
  try {
    if (kind === 'album') contentKey(key)
    else canonicalSource(key)
  } catch { return token.test(value) }
  return token.test(value.replace('/view/' + key, '/view/'))
}
