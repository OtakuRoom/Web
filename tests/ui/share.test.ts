import { afterEach, describe, expect, it, vi } from 'vitest'
import { nativeShare, parseSceneHint, parseShare, parseShareInput, publicShareUrl, sharedSource, socialShareLinks } from '../../src/app/links'
import { peerIdFromString } from '@libp2p/peer-id'
import { CID } from 'multiformats/cid'
import { sha256 } from 'multiformats/hashes/sha2'
import { createMemoryHistory, createRouter } from 'vue-router'
import { routes } from '../../src/app/routes'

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
  it('preserves a single scene selection on an album without opening the reader', () => {
    const link = 'https://go.otakuroom.net/album/view/abc?scene=page_27-A'
    expect(parseShare(link + '&_invitation=private&token=fake#ref')).toBe('/album/view/abc?scene=page_27-A')
    expect(parseShare('/album/view/abc?scene=page_27-A&source=%2Fipns%2Fxyz')).toBe('/album/view/abc?source=xyz&scene=page_27-A')
    expect(nativeShare('/album/view/abc?source=xyz&scene=page_27-A&token=private')).toBe(link)
    expect(parseSceneHint('page_27-A')).toBe('page_27-A')
    for (const hint of [null, undefined, '', 'abc/def', 'x'.repeat(161), ['page_27-A'], ['a', 'b']]) {
      expect(parseSceneHint(hint)).toBeUndefined()
    }
  })
  it('rejects ambiguous, misplaced, or invalid scene and source hints', () => {
    for (const value of [
      '/album/view/abc?scene', '/album/view/abc?scene=', '/album/view/abc?scene=a%2Fb',
      '/album/view/abc?scene=a&scene=a', '/album/view/abc?scene=a&%73cene=b',
      '/album/view/abc/scene/a?scene=a', '/album/view/abc/scene/a?scene=b',
      '/source/view/abc?scene=b', '/source/view/abc?source=xyz',
      'https://go.otakuroom.net/album/view/abc?scene=a&source=xyz',
    ]) {
      expect(parseShare(value)).toBeNull()
      expect(nativeShare(value)).toBeUndefined()
    }
  })
  it('passes a reader link to the native album with its exact scene identity', () => {
    expect(nativeShare('/album/view/abc/scene/def?source=xyz&_invitation=hello'))
      .toBe('https://go.otakuroom.net/album/view/abc?scene=def')
  })
})


const source = 'k51qzi5uqu5diwt9jtoj58nc0scd99g9jo8qruewwx8xyiybpqmdgv4horfgm6'
const albumDigest = await sha256.digest(new TextEncoder().encode('synthetic album'))
const cid = CID.createV1(0x55, albumDigest).toString()

describe('explicit share input', () => {
  const album = 'https://go.otakuroom.net/album/view/' + cid
  const publisher = 'https://go.otakuroom.net/source/view/' + source

  it('opens only the destination of a single labelled native link and leaves other callers unchanged', () => {
    const input = '[星 (🌙) \\[1\\] \\\\](' + album + '?scene=part-2&_invitation=ignored&sign_in_id=ignored#ref)'
    expect(parseShareInput(input)).toBe('/album/view/' + cid + '?scene=part-2')
    expect(parseShareInput('[源](' + publisher + ')')).toBe('/source/view/' + source)
    const v0 = CID.createV0(albumDigest).toString()
    expect(parseShareInput('[Album](https://go.otakuroom.net/album/view/' + v0 + ')')).toBe('/album/view/' + v0)
    expect(parseShare(input)).toBeNull()
    expect(nativeShare(input)).toBeUndefined()
    expect(sharedSource(input)).toBeUndefined()
    const plain = '/album/view/' + cid + '/scene/part-2?source=' + source
    expect(parseShareInput(plain)).toBe(plain)
  })

  it('rejects malformed or ambiguous labels and destinations before route normalization', () => {
    const valid = '[A](' + album + ')'
    const atLimit = '[' + 'a'.repeat(4096 - valid.length + 1) + '](' + album + ')'
    expect(parseShareInput(atLimit)).toBe('/album/view/' + cid)
    for (const text of [
      '!' + valid, valid + valid, 'See ' + valid, valid + ' tail', valid + '\n',
    ]) expect(parseShareInput(text)).toBeNull()
    for (const label of [
      '[]', '[　]', '[\u200b]', '[[A]]', '[A\\q]', '[A\\]',
      '[A\rB]', '[A\tB]', '[A\u0000B]', '[A\u2028B]', '[A\u202eB]',
    ]) expect(parseShareInput(label + '(' + album + ')')).toBeNull()
    expect(parseShareInput(atLimit.replace('[', '[x'))).toBeNull()
    for (const target of [
      album + ' "title"', ' ' + album, album + '?extra=(foo)', album + '?t=x y', album + '?x=\u007f',
      album + '/scene/one', album.replace('go.', 'web.'), album.replace('go.', 'user@go.'),
      album.replace('.net/', '.net.evil.test/'), album.replace('https:', 'http:'), '/album/view/' + cid,
      album.replace('view/', 'view/../view/'), album.replace('view/', 'view/%61'),
      album.replace(cid, source), publisher.replace(source, 'invalid'), publisher + '?scene=one',
      album + '?%73ource=' + source, album + '?scene=one&%73cene=two', album + '?scene=', album + '?scene=a%2Fb',
    ]) expect(parseShareInput('[A](' + target + ')')).toBeNull()
    expect(parseShareInput('[A](' + album + '?%73cene=one)')).toBe('/album/view/' + cid + '?scene=one')
  })
})

describe('public content routes', () => {
  const router = createRouter({ history: createMemoryHistory(), routes })

  it('routes retired Workshop addresses to the same view as any unknown path', () => {
    const unknown = router.resolve('/unknown-route').matched[0]
    expect(unknown.name).toBe('not-found')
    for (const path of ['/workshop', '/workshop/subscriptions', '/workshop/explore', '/workshop/categories/art',
      '/workshop/search', '/workshop/watchlist', '/workshop/history', `/workshop/subscriptions/sources/${source}`,
      `/workshop/explore/sources/${source}/albums/${cid}/scenes/one`, `/workshop/search/sections/new/albums/${cid}`]) {
      expect(router.resolve(path).matched).toEqual([unknown])
    }
  })

  it('resolves canonical source, album and scene links, including App scene selection', () => {
    const selection = parseShare(`https://go.otakuroom.net/album/view/${cid}?scene=one`)
    expect(selection).toBe(`/album/view/${cid}?scene=one`)
    expect(router.resolve(selection!)).toMatchObject({ name: 'album', params: { cid }, query: { scene: 'one' } })
    expect(router.resolve(`/source/view/${source}`)).toMatchObject({ name: 'source', params: { name: source } })
    expect(router.resolve(`/album/view/${cid}/scene/one?source=${source}`)).toMatchObject({
      name: 'scene', params: { cid, sceneIdentity: 'one' }, query: { source },
    })
  })
})

describe('public Web sharing', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('extracts an IPNS key from a valid source, album, album selection or scene link', () => {
    const alias = peerIdFromString(source).toString()
    for (const path of [
      '/source/view/' + alias,
      '/album/view/' + cid + '?source=' + source,
      '/album/view/' + cid + '?scene=cover&source=/ipns/' + alias,
      '/album/view/' + cid + '/scene/chapter-2?source=' + source,
    ]) {
      expect(sharedSource(parseShare('https://web.otakuroom.net' + path))).toBe(source)
    }
  })

  it('requires one IPNS key and a valid public location before offering to add a source', () => {
    const album = '/album/view/' + cid
    const hint = '?source=' + source
    for (const link of [
      album, album + '?source=invalid', album + '?source=' + cid, '/source/view/invalid',
      '/album/view/invalid' + hint, '/album/view/' + source + hint, album + '/scene/bad:id' + hint,
      '/album/view/' + CID.createV1(0x71, CID.parse(cid).multihash).toString() + hint,
      album + hint + '&source=' + source, '/source/view/' + source + hint,
      'https://unrelated.invalid' + album + hint,
    ]) expect(sharedSource(parseShare(link))).toBeUndefined()
  })

  it('uses the exact HTTPS deployment origin and only the verified public location on every platform', () => {
    const origin = 'https://shelf.example:8443'
    vi.stubGlobal('location', new URL(origin + '/search?sign_in_id=private#secret'))
    const target = { kind: 'scene', sourceName: source, albumCid: cid, sceneIdentity: 'page-two' } as const
    const path = `/album/view/${cid}/scene/page-two?source=${source}`
    const links = socialShareLinks(target, [source])!
    expect(links.url).toBe(origin + path)
    expect(publicShareUrl({ ...target, kind: 'album' }, [source])).toBe(`${origin}/album/view/${cid}?source=${source}`)
    expect(publicShareUrl({ kind: 'source', sourceName: source }, [source])).toBe(origin + '/source/view/' + source)
    for (const value of [links.x, links.telegram, links.facebook]) {
      expect([...new URL(value).searchParams.values()]).toEqual([origin + path])
    }
    expect(parseShare(links.url + '&token=private#skip')).toBe(path)
    expect(parseShare('https://web.otakuroom.net' + path)).toBe(path)
    expect(nativeShare(links.url)).toBe(`https://go.otakuroom.net/album/view/${cid}?scene=page-two`)
    for (const other of ['https://shelf.example', 'https://shelf.example.evil.test:8443',
      'https://abc@shelf.example:8443', 'http://shelf.example:8443']) {
      expect(parseShare(other + path)).toBeNull()
    }
  })

  it.each(['http://127.0.0.1:4179', 'http://insecure.example', 'https://localhost:5173',
    'https://[::1]', 'https://127.0.0.1'])('does not export a private preview or insecure origin (%s)', origin => {
    vi.stubGlobal('location', new URL(origin))
    const path = '/source/view/' + source
    expect(publicShareUrl({ kind: 'source', sourceName: source }, [source])).toBe('https://web.otakuroom.net' + path)
    expect(parseShare(origin + path)).toBeNull()
  })

  it('accepts the Web canonical share URL without carrying unrelated fields', () => {
    const shared = `https://web.otakuroom.net/album/view/${cid}/scene/example?source=${source}`
    expect(parseShare(shared + '&sign_in_id=fake&packet=fake&invite=fake#private')).toBe(`/album/view/${cid}/scene/example?source=${source}`)
    expect(nativeShare(shared)).toBe(`https://go.otakuroom.net/album/view/${cid}?scene=example`)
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
