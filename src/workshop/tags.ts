import type { PublicationSource } from '../catalog/publications'
import { t, type Locale } from '../locales'
import { categoryOptions } from './labels'
import { gallery } from './galleryLabels'
import { sourceTag, systemTag, type AlbumEntry } from './query'

const index = { cn: 1, tw: 2, en: 0, ja: 3 }

export function tagName(source: PublicationSource, key: string, language: Locale) {
  const names = source.tags[key]?.l10nName
  return names?.[index[language]] || names?.[0] || key.split('/').at(-1) || key
}

function systemLabel(id: number) {
  if (id === 200) return t.value.english
  if (id === 201) return t.value.chinese
  if (id === 1000) return gallery.value.attachment
  if (id === 1001) return gallery.value.video
  return categoryOptions.value.find(option => option.id === id)?.name
}

export function albumTagOptions(entries: readonly AlbumEntry[], language: Locale, distinguish = false) {
  const options = new Map<string, string>()
  for (const { album, source } of entries) {
    for (const id of album.systemTagIds) {
      const key = systemTag(id)
      if (options.has(key)) continue
      const label = systemLabel(id)
      if (label) options.set(key, label)
    }
    for (const tag of album.customTagKeys) {
      const key = sourceTag(source.sourceName, tag)
      if (options.has(key)) continue
      const name = tagName(source, tag, language)
      options.set(key, distinguish ? name + ' · ' + source.name : name)
    }
  }
  return options
}
