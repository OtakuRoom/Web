import { computed } from 'vue'
import { languageTag } from '../locales'

const date = computed(() => new Intl.DateTimeFormat(languageTag.value, { dateStyle: 'medium' }))
const number = computed(() => new Intl.NumberFormat(languageTag.value, { maximumFractionDigits: 1 }))

export function displayLabel(text?: string) {
  return text?.trim().replace(/\s+/g, ' ') ?? ''
}

export function sourceTitle(name?: string) {
  // Let subscription controls show the address instead of a potentially ambiguous title fragment.
  return name && name.length <= 160 ? displayLabel(name) : ''
}

export function publicationDate(stamp?: number) {
  if (stamp !== undefined) return date.value.format(stamp * 1000)
}

export function fileSize(bytes?: number) {
  if (bytes === undefined) return
  const unit = Math.min(4, Math.floor(Math.log2(Math.max(1, bytes)) / 10))
  return number.value.format(bytes / 1024 ** unit) + ' ' + ['B', 'KiB', 'MiB', 'GiB', 'TiB'][unit]
}
