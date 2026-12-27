import { describe, expect, it } from 'vitest'
import { base36 } from 'multiformats/bases/base36'
import { CID } from 'multiformats/cid'
import { create } from 'multiformats/hashes/digest'
import { invitationFromLink, invitationLink, mayContainSignInId } from '../../src/account/invitation-link'

const code = 'io2r' + 'b'.repeat(26)
const source = CID.createV1(0x72, create(0x12, new Uint8Array(32).fill(65))).toString(base36)
const home = 'https://www.otakuroom.net'
const query = 'invitation=' + code

describe('explicit invitation links', () => {
  it('extracts just the code from each App link, including canonical optional sources', () => {
    const links = [
      home + '?' + query, home + '/?' + query,
      home + '/download_last?dl=installer&' + query,
      home + '/download_last?dl=portable&' + query,
    ]
    for (const link of links) {
      expect(invitationFromLink(link)).toBe(code)
      expect(invitationFromLink(link + '&source=' + source)).toBe(code)
    }
    expect(invitationFromLink(home + '/?source=' + source + '&' + query)).toBe(code)
    expect(invitationLink(code)).toBe(home + '/?' + query)
    expect(() => invitationLink('x'.repeat(32))).toThrow()
  })

  it('only exempts public keys in rejected App shares from the sign-in warning', () => {
    const album = CID.createV1(0x55, create(0x12, new Uint8Array(32).fill(62))).toString()
    const go = 'https://go.otakuroom.net/'
    const secret = 'x'.repeat(32)
    for (const path of ['album/view/' + album, 'source/view/' + source]) {
      const url = go + path + '?_invitation=' + code
      expect(invitationFromLink(url)).toBeUndefined()
      expect(mayContainSignInId(url)).toBe(false)
      expect(mayContainSignInId(url + '&extra=' + secret)).toBe(true)
      expect(mayContainSignInId(url + '#' + secret)).toBe(true)
    }
    for (const value of [secret, 'prefix-' + secret, go + 'album/view/' + secret,
      go + 'source/view/' + secret, go + 'album/view/' + album + '?scene=' + secret,
      home + '/?' + query + '&source=' + secret, home + '/?' + query + '&source=' + source + secret,
    ]) {
      expect(invitationFromLink(value)).toBeUndefined()
      expect(mayContainSignInId(value)).toBe(true)
    }
  })

  it('requires the literal public origin and path, without redirects, normalization or fragments', () => {
    for (const address of [
      'http://www.otakuroom.net', 'https://otakuroom.net', 'https://go.otakuroom.net',
      'https://user@www.otakuroom.net', home + '@example.test', home + '.example.test', home + ':443',
      home + '/./', home + '//', home + '/other/../', home + '/%2e', home + '\\', ' ' + home,
    ]) expect(invitationFromLink(address + '?' + query)).toBeUndefined()
    for (const tail of ['#', '#more', '\n', ' ', '&', '?', '&source=/ipns/' + source]) {
      expect(invitationFromLink(invitationLink(code) + tail)).toBeUndefined()
    }
  })

  it('rejects unknown, malformed, repeated and misplaced query parameters and any sign-in token', () => {
    for (const suffix of [
      '?', '?invitation=', '?invitation=' + 'x'.repeat(32), '?invitation=' + code + 'z',
      '?invitation=' + code.toUpperCase(), '?invit%61tion=' + code, '?invitation=%69' + code.slice(1),
      '?' + query + '&' + query, '?' + query + '&invitation=' + 'io2r' + 'a'.repeat(26),
      '?' + query + '&unknown=1', '?' + query + '&source=', '?' + query + '&source=invalid',
      '?' + query + '&source=' + 'x'.repeat(32), '?' + query + '&source=' + source + '&source=' + source,
      '?' + query + '&signInId=' + 'x'.repeat(32), '?' + query + '&dl=installer',
      'download_last?' + query, 'download_last?dl=other&' + query,
      'download_last?dl=portable&dl=installer&' + query, 'download_last?dl=portable&&' + query,
      'download_last?dl=installer&' + query + '&source=' + source + '&extra=1',
      '?' + query + '&source=' + 'k'.repeat(600),
    ]) expect(invitationFromLink(home + '/' + suffix)).toBeUndefined()
  })
})
