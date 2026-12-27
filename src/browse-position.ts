import { watch } from 'vue'
import { accountRevision } from './account/browser'
import { sourceCatalogRevision } from './browse-content'
import type { AlbumQuery } from './album-query'
import type { ReadingDirection, ReadingPosition } from './reader-state'

export type SourceGroup = 'all' | 'official' | 'great' | 'subscribed'
export type CardPosition = { href:string; top:number }

// Account routes unmount the gallery and the reader. Keep only their visible
// position in this tab, and discard it on account or signed catalog changes.
export const lastAlbumQueries = new Map<string, {query: AlbumQuery; group: SourceGroup; search:string; card?:CardPosition}>()
export const albumDirections = new Map<string, ReadingDirection>()
export const lastSceneFilters = new Map<string, {query:string; kind:number|null; card?:CardPosition}>()
export const visit: {
  explore?: { index:number; search:string; address?:string; top?:number; expanded?:string; href?:string }
  reader?: {
    path: string; index:number; source:string; cid:string; position:ReadingPosition
  }
} = {}

watch([accountRevision,sourceCatalogRevision], () => {
  lastAlbumQueries.clear()
  lastSceneFilters.clear()
  albumDirections.clear()
  visit.explore = undefined
  visit.reader = undefined
}, {flush:'sync'})
