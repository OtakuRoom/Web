import { createSSRApp, h } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { afterEach, expect, it, vi } from 'vitest'
import { emptyAlbumQuery, type AlbumEntry } from '../../src/album-query'
import type { PublicationSource } from '../../src/content/publications'

const source: PublicationSource = {
  sourceName: 'fixture', signedPath: '', name: 'Fixture source', publisherName: '',
  description: '', manifests: [], tagIds: [], tags: {}, filters: [],
}
const entry: AlbumEntry = {
  source, album: {
    identity: 'fixture', ipfsHash: 'fixture', name: 'Fixture album', version: 1,
    sceneNum: 1, thumbnailPath: '', sourceName: source.sourceName,
    systemTagIds: [200, 201], customTagKeys: [],
  },
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.resetModules()
})

it('keeps system language tag identities while translating labels in all four locales', async () => {
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {} })
  vi.stubGlobal('navigator', { languages: ['en'], language: 'en' })
  vi.stubGlobal('document', { documentElement: { lang: '' } })
  const { locale } = await import('../../src/i18n')
  const { default: AlbumFilters } = await import('../../src/AlbumFilters.vue')
  for (const [language, english, chinese] of [
    ['en', 'English', 'Chinese'],
    ['cn', '英文', '中文'],
    ['tw', '英文', '中文'],
    ['ja', '英語', '中国語'],
  ] as const) {
    locale.value = language
    const html = await renderToString(createSSRApp({
      render: () => h(AlbumFilters, {
        sources: [source], entries: [entry], modelValue: emptyAlbumQuery(),
      }),
    }))
    expect(html).toContain(`value="system:200">${english}</option>`)
    expect(html).toContain(`value="system:201">${chinese}</option>`)
  }
})
