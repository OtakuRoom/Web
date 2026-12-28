import type { HistoryState } from 'vue-router'

export type Tab = 'workshop' | 'settings'
export const roots: Record<Tab, string> = { workshop: '/', settings: '/settings' }

// Only hints the existing pages validate. In particular, never park forms,
// permission results, wallet data or live reader components in a tab.
export function viewHints(state: HistoryState): HistoryState {
  const { gallery, galleryScope, records, sourceVisits, sceneList, fromExplore, sceneHistory, resumePath } = state
  return { gallery, galleryScope, records, sourceVisits, sceneList, fromExplore, sceneHistory, resumePath }
}

interface Visit<T> {
  id: number
  tab: Tab
  path: string
  parent?: number
  position?: number
  hints: HistoryState
  place?: T
}

export interface Destination<T> {
  tab: Tab
  saved?: Visit<T>
}

// The browser records chronological visits. Each tab also has a logical
// parent chain, so its Back button never needs to replay intermediate pages.
export class TabVisits<T> {
  private sequence = 0
  private entries = new Map<number, Visit<T>>()
  private tips = new Map<Tab, Visit<T>>()
  current?: Visit<T>

  target(tab: Tab): Destination<T> {
    return { tab, saved: tab === this.current?.tab ? undefined : this.tips.get(tab) }
  }

  get parent() {
    return this.entries.get(this.current?.parent ?? -1)
  }

  clear() {
    this.current = undefined
    this.entries.clear()
    this.tips.clear()
  }

  record(path: string, name: unknown, position: number, state: HistoryState,
         pop: boolean, move?: Destination<T>) {
    const prior = this.current
    const replace = !pop && prior?.position === position
    let visit: Visit<T> | undefined
    for (const item of this.entries.values()) {
      if (item.position === undefined) continue
      if (pop && item.position === position && item.path === path) visit = item
      // A new push after Back discards Forward, but the other tab may
      // still own that page. Its parent survives independently of position.
      else if (item.position === position || (!pop && !replace && item.position > position)) item.position = undefined
    }

    if (!visit) {
      const shared = ['account', 'security', 'invitations', 'gifts'].includes(String(name))
      const tab = move?.tab ?? (name === 'settings' ? 'settings' : shared && !pop && prior ? prior.tab : 'workshop')
      const parent = move ? move.saved?.parent : pop || prior?.tab !== tab ? undefined
        : replace ? prior.parent : prior.id
      visit = { id: ++this.sequence, tab, path, parent, position, hints: viewHints(state), place: move?.saved?.place }
    } else {
      this.entries.delete(visit.id)
    }
    this.entries.set(visit.id, visit)
    this.tips.set(visit.tab, visit)
    this.current = visit
    if (this.entries.size > 48) {
      // Prefer old copies left behind by switching. They cost a slot but
      // are no longer part of either Back path.
      const parents = new Set(Array.from(this.entries.values(), item => item.parent))
      let oldest: number | undefined
      for (const [id, entry] of this.entries) {
        if (this.tips.get(entry.tab) === entry) continue
        oldest ??= id
        if (!parents.has(id)) {
          oldest = id
          break
        }
      }
      if (oldest !== undefined) this.entries.delete(oldest)
    }
    return visit
  }
}
