import { describe, expect, it } from 'vitest'
import { nativeShare, parseShare } from '../../src/share'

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
