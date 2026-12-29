import type { SourceView } from '../app/runtime'
import type { PublicAlbum } from '../catalog/publications'
import { normalizeTitle, titleMatcher, yieldToInput, type AlbumEntry } from './query'

export interface SimilarAlbum extends AlbumEntry {
  row: number
  index: number
}

function sameEdition(a: PublicAlbum, b: PublicAlbum) {
  return a.sourceName === b.sourceName && a.identity === b.identity && a.ipfsHash === b.ipfsHash &&
    a.version === b.version && a.signer === b.signer
}

export function stillListed(item: SimilarAlbum, directory: readonly SourceView[]) {
  const view = directory[item.row]
  const album = view?.albums[item.index]
  return view?.source === item.source && !!album && sameEdition(item.album, album) &&
    !view.conflictingIdentities?.has(album.identity)
}

function letters(text: string) {
  return new Set([...text].filter(c => c.codePointAt(0)! > 127 && /\p{L}/u.test(c)))
}

// The App also matches reordered non-ASCII titles. Keep ordinary Web search
// unchanged and weight shared letters by the length of the whole title.
function overlap(seed: Set<string>, title: string, length: number) {
  let shared = 0
  if (seed.size) for (const c of letters(title)) if (seed.has(c)) shared++
  return 100 * shared / length
}

// Web has no local Workshop index. Scan only the last verified gallery and
// never fetch more metadata. Undefined means insufficient evidence, not zero
// matches. Aborting rejects so a closed sheet cannot publish either outcome.
export async function findSimilarAlbums(seed: AlbumEntry, directory: readonly SourceView[], signal: AbortSignal) {
  signal.throwIfAborted()
  let count = 0
  for (const row of directory) {
    count += row.albums.length
    if (count > 4000) return
  }
  if (!count || seed.album.name.length > 160) return
  const term = normalizeTitle(seed.album.name)
  if (!term || term.length > 160) return
  const match = titleMatcher(term)
  const left = letters(term)
  const size = [...term].length
  const best: { item: SimilarAlbum; score: number }[] = []
  const identities = new Map<string, Map<string, PublicAlbum | null>>()
  let budget = 4_000_000 - term.length
  let batch = 0
  let deadline = performance.now() + 4
  let skipped = false
  // A later manifest can invalidate a high-scoring earlier edition. Resolve
  // the entire publisher's identities before filling even the first slot.
  for (const scoring of [false, true]) {
    for (const [row, view] of directory.entries()) {
      const { source, albums, conflictingIdentities } = view
      if (view.partial || !source.signedPath || source.tagIds.includes(100)) continue
      const name = source.sourceName
      const seen = identities.get(name) ?? new Map<string, PublicAlbum | null>()
      identities.set(name, seen)
      for (const [index, album] of albums.entries()) {
        if (batch >= 64 || performance.now() >= deadline) {
          await yieldToInput()
          signal.throwIfAborted()
          batch = 0
          deadline = performance.now() + 4
        }
        batch++
        const id = album.identity
        const prior = seen.get(id)
        if (!scoring) {
          if (album.sourceName !== name || conflictingIdentities?.has(id) || prior && !sameEdition(prior, album)) seen.set(id, null)
          else if (prior === undefined) seen.set(id, album)
          continue
        }
        if (prior !== album) continue
        seen.delete(id)
        if (album.systemTagIds.includes(100) || album.ipfsHash === seed.album.ipfsHash || id === seed.album.identity) continue
        if (album.name.length > 240) { skipped = true; continue }
        const title = normalizeTitle(album.name)
        if (!title || title.length > 240) { skipped = true; continue }
        const width = [...title].length
        const length = Math.max(size, width)
        if (Math.min(size, width) * 5 < length) continue
        // Reserve the full edit matrix and both linear set scans up front.
        budget -= size * width + size + width
        if (budget < 0) return
        const similarity = Math.max(match(title), overlap(left, title, length))
        if (similarity < 15) continue
        // Missing statistics give no ranking bonus. Never load a rating for this list.
        const score = similarity * (.5 + .1 * Math.max(1, Math.floor(album.rating ?? 0)))
        if (best.some(({ item }) => item.album.ipfsHash === album.ipfsHash || item.album.identity === id)) continue
        let position = best.length
        while (position) {
          const previous = best[position - 1]
          if (previous.score > score || previous.score === score && previous.item.album.name <= album.name) break
          position--
        }
        if (position < 8) {
          best.splice(position, 0, { item: { album, source, row, index }, score })
          if (best.length > 8) best.pop()
        }
      }
    }
  }
  if (!best.length && skipped) return
  return best.map(({ item }) => item)
}
