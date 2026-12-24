import { ref } from 'vue'
import { parseShare } from './share'

export interface LibraryEntry { path: string; title: string }

function read(key: string): LibraryEntry[] {
  try {
    const entries: unknown = JSON.parse(localStorage.getItem(key) ?? '[]')
    if (!Array.isArray(entries)) return []
    return entries.filter((entry): entry is LibraryEntry =>
      typeof entry?.path === 'string' && !!parseShare(entry.path) &&
      typeof entry?.title === 'string').slice(0, 100)
  } catch { return [] }
}

function save(key: string, entries: LibraryEntry[]) {
  try { localStorage.setItem(key, JSON.stringify(entries)) } catch { /* Browsing still works without storage. */ }
}

export const favorites = ref(read('otakuroom-favorites'))
export const history = ref(read('otakuroom-history'))

export function toggleFavorite(entry: LibraryEntry) {
  favorites.value = favorites.value.some(item => item.path === entry.path)
    ? favorites.value.filter(item => item.path !== entry.path)
    : [entry, ...favorites.value].slice(0, 100)
  save('otakuroom-favorites', favorites.value)
}

export function remember(entry: LibraryEntry) {
  history.value = [entry, ...history.value.filter(item => item.path !== entry.path)].slice(0, 100)
  save('otakuroom-history', history.value)
}

export function clearHistory() {
  history.value = []
  save('otakuroom-history', [])
}
