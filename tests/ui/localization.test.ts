import { createSSRApp, h, nextTick } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { afterEach, expect, it, vi } from 'vitest'
import { emptyAlbumQuery, type AlbumEntry } from '../../src/workshop/query'
import type { PublicationSource } from '../../src/catalog/publications'

const source: PublicationSource = {
  sourceName: 'fixture', signedPath: '', name: 'Fixture source', publisherName: '',
  description: '', manifests: [], tagIds: [], tags: {}, filters: [],
}
const entry: AlbumEntry = {
  source, album: {
    identity: 'fixture', signer: source.sourceName, ipfsHash: 'fixture', name: 'Fixture album', version: 1,
    sceneNum: 1, thumbnailPath: '', sourceName: source.sourceName,
    systemTagIds: [200, 201], customTagKeys: [],
  },
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.resetModules()
})

it.each([
  ['at the limit', ' Studio  A '.padEnd(160), 'Studio A'],
  ['over the limit', 'Studio A'.padEnd(161), 'fixture'],
  ['blank', '   ', 'fixture'],
])('keeps custom tag identities when the raw source name is %s', async (_, name, display) => {
  const { albumTagOptions } = await import('../../src/workshop/tags')
  const customTagKeys = ['/g/first:name', '/g/second  name', '/g/Third']
  const tags = {
    '/g/first:name': { l10nName: { 0: ' Night   sky ' } },
    '/g/second  name': { l10nName: { 0: 'Night sky' } },
    '/g/Third': { l10nName: { 0: '  ' } },
  }
  const album = { ...entry.album, systemTagIds: [], customTagKeys }
  const options = albumTagOptions([{ source: { ...source, name, tags }, album }], 'en', true)
  expect([...options]).toEqual([
    ['source:fixture:/g/first:name', 'Night sky · ' + display],
    ['source:fixture:/g/second  name', 'Night sky · ' + display],
    ['source:fixture:/g/Third', 'Third · ' + display],
  ])
})

it('keeps the current language on failed storage, reports only changes and clears on a successful save', async () => {
  const stored = new Map<string, string>()
  stored.set('otakuroom-language', 'en')
  const setItem = vi.fn<(key: string, value: string) => void>()
  setItem.mockImplementation(() => { throw Error('storage unavailable') })
  vi.stubGlobal('localStorage', { getItem: (key: string) => stored.get(key) ?? null, setItem })
  vi.stubGlobal('document', { documentElement: { lang: '' } })
  const { locale, languageTag, languageUnsaved, t } = await import('../../src/locales')
  expect(languageUnsaved.value).toBe(false)
  for (const [value, tag, notice] of [
    ['cn', 'zh-Hans', '无法保存语言，刷新后可能恢复原设置。'],
    ['tw', 'zh-Hant', '無法儲存語言，重新整理後可能恢復原設定。'],
    ['ja', 'ja', '言語を保存できません。再読み込みすると元の設定に戻る場合があります。'],
    ['en', 'en', 'Language could not be saved and may reset on reload.'],
  ] as const) {
    locale.value = value
    await nextTick()
    expect(languageTag.value).toBe(tag)
    expect(document.documentElement.lang).toBe(tag)
    expect(languageUnsaved.value).toBe(true)
    expect(t.value.languageUnsaved).toBe(notice)
    expect(stored.get('otakuroom-language')).toBe('en')
  }
  setItem.mockImplementation((key, value) => { stored.set(key, value) })
  locale.value = 'tw'
  await nextTick()
  expect(languageTag.value).toBe('zh-Hant')
  expect(stored.get('otakuroom-language')).toBe('tw')
  expect(languageUnsaved.value).toBe(false)
})

it('keeps system language tag identities while translating labels in all four locales', async () => {
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {} })
  vi.stubGlobal('navigator', { languages: ['en'], language: 'en' })
  vi.stubGlobal('document', { documentElement: { lang: '' } })
  const { locale } = await import('../../src/locales')
  const { default: AlbumFilters } = await import('../../src/workshop/AlbumFilters.vue')
  const { albumTagOptions } = await import('../../src/workshop/tags')
  for (const [language, english, chinese] of [
    ['en', 'English', 'Chinese'],
    ['cn', '英文', '中文'],
    ['tw', '英文', '中文'],
    ['ja', '英語', '中国語'],
  ] as const) {
    locale.value = language
    expect([...albumTagOptions([entry], language)]).toEqual([
      ['system:200', english], ['system:201', chinese],
    ])
    const html = await renderToString(createSSRApp({
      render: () => h(AlbumFilters, {
        sources: [source], entries: [entry], modelValue: emptyAlbumQuery(),
      }),
    }))
    expect(html).toContain('aria-haspopup="dialog"')
    expect(html).not.toContain('value="system:200"')
    expect(html).not.toContain('value="system:201"')
  }
})
