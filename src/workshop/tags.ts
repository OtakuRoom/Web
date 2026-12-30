import type { PublicationSource } from '../catalog/publications'
import { t, type Locale } from '../locales'
import { categoryOptions } from './labels'
import { gallery } from './galleryLabels'
import { displayLabel, sourceTitle } from './metadataFormat'
import { categories, sourceTag, systemTag, type AlbumEntry } from './query'

const index = { cn: 1, tw: 2, en: 0, ja: 3 }

export function tagName(source: PublicationSource, key: string, language: Locale) {
  const names = source.tags[key]?.l10nName
  return displayLabel(names?.[index[language]]) || displayLabel(names?.[0]) ||
    displayLabel(key.slice(key.lastIndexOf('/') + 1)) || displayLabel(key)
}

export function systemLabel(id: number) {
  if (id === 200) return t.value.english
  if (id === 201) return t.value.chinese
  if (id === 1000) return gallery.value.attachment
  if (id === 1001) return gallery.value.video
  return categoryOptions.value.find(option => option.id === id)?.name
}

const publicTags = new Set([...categories, 200, 201, 1000, 1001].map(systemTag))

// A custom key is opaque after its publisher separator. In particular,
// colons in the key are part of the signed name.
export function validTag(key: unknown, source?: string) {
  if (typeof key !== 'string' || key.length > 512) return false
  if (key.startsWith('system:')) return publicTags.has(key)
  if (!key.startsWith('source:')) return false
  const split = key.indexOf(':', 7)
  const owner = key.slice(7, split)
  const tag = key.slice(split + 1)
  // The source route has already canonicalized the publisher. An unscoped
  // saved condition must still match a real row through criteriaAvailable.
  return split > 7 && /^[a-z0-9]{1,256}$/.test(owner) && (!source || owner === source) &&
    !!tag.trim() && !/\p{Cc}/u.test(tag)
}

export function tagSearchTargets(key: string, source: string, allowed: readonly string[]) {
  if (!allowed.includes(source) || !validTag(key, source)) return []
  const paths = ['/source/view/' + source]
  // Custom labels can mean different things in different sources, even when the names match.
  if (key.startsWith('system:') && allowed.some(name => name !== source)) paths.push('/search')
  // Start a fresh search so hidden filters from the previous category cannot suppress matches.
  return paths.map(path => ({ path, query: { tag: key } }))
}

export function albumTagOptions(entries: readonly AlbumEntry[], language: Locale, distinguish = false) {
  const options = new Map<string, string>()
  const suffixes = distinguish ? new Map<string, string>() : undefined
  for (const { album, source } of entries) {
    for (const id of album.systemTagIds) {
      const key = systemTag(id)
      if (options.has(key)) continue
      const label = systemLabel(id)
      if (label) options.set(key, label)
    }
    if (suffixes && album.customTagKeys.length && !suffixes.has(source.sourceName)) {
      suffixes.set(source.sourceName, ' · ' + (sourceTitle(source.name) || source.sourceName))
    }
    const suffix = suffixes?.get(source.sourceName) ?? ''
    for (const tag of album.customTagKeys) {
      const key = sourceTag(source.sourceName, tag)
      if (options.has(key)) continue
      options.set(key, tagName(source, tag, language) + suffix)
    }
  }
  return options
}
