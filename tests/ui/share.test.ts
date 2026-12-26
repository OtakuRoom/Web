import { describe, expect, it } from 'vitest'
import { nativeShare, parseShare, publicShareUrl, socialShareLinks } from '../../src/share'
import { CID } from 'multiformats/cid'
import { sha256 } from 'multiformats/hashes/sha2'

describe('native sharing links', () => {
  it('preserves the app route without invitation rewards or unrelated URL data', () => {
    expect(parseShare('https://go.otakuroom.net/album/view/k51qzi5uqu5dabc?_invitation=test&tracker=x'))
      .toBe('/album/view/k51qzi5uqu5dabc')
    expect(parseShare('https://go.otakuroom.net/source/view/k51qzi5uqu5dabc'))
      .toBe('/source/view/k51qzi5uqu5dabc')
  })
  it('does not accept unrelated hosts, encoded paths, or non-content links', () => {
    for (const value of ['https://evil.test/album/view/a', 'https://go.otakuroom.net.evil.test/album/view/a',
      '//go.otakuroom.net/source/view/a', '/album/view/%2Fa', 'javascript:alert(1)', '/plugin/view/a']) {
      expect(parseShare(value)).toBeNull()
    }
  })
  it('preserves explicit IPNS hints and rejects empty, conflicting, or malformed source hints', () => {
    expect(parseShare('/album/view/abc?source=%2Fipns%2F12D3KooW')).toBe('/album/view/abc?source=12D3KooW')
    for (const query of ['source=', 'source', 'source=valid&source=other', 'source=%2Fbad%2Fvalue']) {
      expect(parseShare('/album/view/abc?' + query)).toBeNull()
    }
  })
  it('routes scene links to the canonical album link on the native client', () => {
    expect(nativeShare('/album/view/abc/scene/def?source=xyz&_invitation=hello'))
      .toBe('https://go.otakuroom.net/album/view/abc')
  })
})


const source = 'k51qzi5uqu5diwt9jtoj58nc0scd99g9jo8qruewwx8xyiybpqmdgv4horfgm6'
const cid = CID.createV1(0x55, await sha256.digest(new TextEncoder().encode('synthetic album'))).toString()

describe('public Web sharing', () => {
  it('accepts the Web canonical share URL without carrying unrelated fields', () => {
    const shared = `https://web.otakuroom.net/album/view/${cid}/scene/example?source=${source}`
    expect(parseShare(shared + '&sign_in_id=fake&packet=fake&invite=fake#private')).toBe(`/album/view/${cid}/scene/example?source=${source}`)
    expect(nativeShare(shared)).toBe(`https://go.otakuroom.net/album/view/${cid}`)
    for (const value of [shared.replace('https:', 'http:'), shared.replace('.net/', '.net.evil.test/'),
      shared.replace('web.', 'user@web.'), shared + '&source=other']) expect(parseShare(value)).toBeNull()
  })
  it('constructs source, album, and exact scene links only from current public identities', () => {
    const target = { kind: 'scene', sourceName: source, albumCid: cid, sceneIdentity: 'example' } as const
    expect(publicShareUrl({ kind: 'source', sourceName: source }, [source])).toBe(`https://web.otakuroom.net/source/view/${source}`)
    expect(publicShareUrl({ kind: 'album', sourceName: source, albumCid: cid }, [source])).toBe(`https://web.otakuroom.net/album/view/${cid}?source=${source}`)
    expect(publicShareUrl(target,[source])).toBe(`https://web.otakuroom.net/album/view/${cid}/scene/example?source=${source}`)
    expect(publicShareUrl(target,[])).toBeUndefined()
    for(const invalid of [{ ...target, sourceName: 'secret' },{ ...target, albumCid: 'bad' },{ ...target, sceneIdentity: 'example?key=secret' }]) {
      expect(publicShareUrl(invalid,[source])).toBeUndefined()
    }
    const extra = { ...target, signInId:'fake', encryptionPacket:'opaque', inviteCode:'fake' }
    expect(publicShareUrl(extra,[source])).toBe(publicShareUrl(target,[source]))
  })
  it('encodes only the complete canonical link as the compose URL parameter', () => {
    const target = {kind:'scene', sourceName:source, albumCid:cid, sceneIdentity:'example'} as const
    const links = socialShareLinks(target,[source])!
    const shared = links.url
    expect(socialShareLinks(target,[])).toBeUndefined()
    for (const [key,host,pathname,parameter] of [
      ['x','twitter.com','/intent/tweet','url'],
      ['telegram','t.me','/share/url','url'],
      ['facebook','www.facebook.com','/sharer/sharer.php','u'],
    ] as const) {
      const parsed = new URL(links[key])
      expect(parsed.protocol).toBe('https:')
      expect(parsed.host).toBe(host)
      expect(parsed.pathname).toBe(pathname)
      expect([...parsed.searchParams.entries()]).toEqual([[parameter,shared]])
    }
  })
})
