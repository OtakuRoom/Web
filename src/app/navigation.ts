import { nextTick, ref } from 'vue'
import { isNavigationFailure, NavigationFailureType, type RouteLocationNormalized, type Router } from 'vue-router'
import { beginBrowseRecord, browseNavigation, observeBrowse, revokeBrowse, settleBrowse } from '../reader/browseIntent'
import { fixedSources } from '../catalog/subscriptions'
import { historyAlbumKey } from './links'
import { roots, TabVisits, viewHints, type Destination, type Tab } from './tabs'

let router: Router
let cancelRestore: (() => void) | undefined
let position = -1

interface Place {
  route: string
  top: number
  partial: boolean
  focused?: string
  offset?: number
  row?: number
  shelves: Map<string, number>
  panel?: { name: string; top: number }
}
const visits = new TabVisits<Place>()
export const activeTab = ref<Tab>('workshop')
// The marker is shared so that a document returning from another site
// sees account changes it missed. It contains no account or visit data.
const resetKey = 'otakuroom-view-reset-v1'
export const viewRevision = ref('')

function startViewScope(reset = false) {
  const fresh = crypto.getRandomValues(new Uint32Array(2)).join('-')
  try {
    // Remove the obsolete marker before writing. If storage is full, the
    // next document must not recognize the previous account's entries.
    if (reset) localStorage.removeItem(resetKey)
    const saved = localStorage.getItem(resetKey)
    if (saved && /^\d{1,10}-\d{1,10}$/.test(saved)) return saved
    localStorage.setItem(resetKey, fresh)
  } catch { /* No durable marker. Filtering stays local to this document. */ }
  return fresh
}

interface OwnedEntry {
  position: number
  path: string
  token: number
  branch: number
}
interface TabMove {
  key: number
  target: Destination<Place>
  start?: OwnedEntry
  revision: string
}
interface Projection {
  key: number
  start: OwnedEntry
  path: string
  revision: string
  done: Promise<void>
  finish: () => void
  timer: ReturnType<typeof setTimeout>
  resetHints?: ReturnType<typeof viewHints>
}
let pendingTab: TabMove | undefined
let projection: Projection | undefined
let sequence = 0
const owned = new Map<number, OwnedEntry>()
const owner = crypto.getRandomValues(new Uint32Array(2)).join('-')
let entrySequence = 0
let branchSequence = 0

function historyPosition() {
  const value: unknown = history.state?.position
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : undefined
}

function owns(entry: OwnedEntry | undefined) {
  return !!entry && historyPosition() === entry.position && history.state?.current === entry.path &&
    history.state?.tabOwner === owner && history.state?.tabEntry === entry.token &&
    history.state?.tabBranch === entry.branch && router.options.history.location === entry.path
}

function startOfBranch() {
  const here = owned.get(position)
  if (!owns(here)) return
  let first = here!
  while (owned.has(first.position - 1)) first = owned.get(first.position - 1)!
  return first
}

function stamp(path: string, next: number, push: boolean) {
  if (historyPosition() !== next || history.state?.current !== path || router.options.history.location !== path) {
    owned.clear()
    visits.detachPositions()
    return
  }
  if (push) for (const key of owned.keys()) if (key > next) owned.delete(key)
  const entry = { position: next, path, token: ++entrySequence, branch: branchSequence }
  try {
    history.replaceState({ ...history.state, tabOwner: owner, tabEntry: entry.token, tabBranch: entry.branch }, '')
    owned.set(next, entry)
    // The same bounded history budget as logical visits. Outside this
    // retained range a traversal must be treated as unknown.
    if (owned.size > 48) owned.delete(Math.min(...owned.keys()))
  } catch {
    owned.clear()
    visits.detachPositions()
  }
}

// A record-only projection happens after the guarded destination committed.
// Only the known start entry may be replaced; intermediate routes never mount.
function rebuild(start: number) {
  const chain = visits.project(start)
  const state = history.state
  const browser = router.options.history
  owned.clear()
  if (!chain.length || chain.at(-1)?.path !== router.currentRoute.value.fullPath || historyPosition() !== start) return false
  // Discard unrelated fields from the overwritten entry, preserving only
  // RouterHistory's structural state and the selected visit's whitelisted hints.
  try {
    history.replaceState({
      back: state.back, current: state.current, forward: state.forward,
      replaced: state.replaced, position: state.position, scroll: null,
    }, '')
  } catch { return false }
  ++branchSequence
  for (const [index, visit] of chain.entries()) {
    const entry = { position: start + index, path: visit.path, token: ++entrySequence, branch: branchSequence }
    const hints = { ...viewHints(visit.hints), viewRevision: viewRevision.value, tabOwner: owner, tabEntry: entry.token, tabBranch: entry.branch }
    if (index === 0) browser.replace(visit.path, hints)
    else browser.push(visit.path, hints)
    if (!owns(entry)) {
      owned.clear()
      visits.detachPositions()
      return false
    }
    owned.set(entry.position, entry)
  }
  position = start + chain.length - 1
  return true
}

function abandonProjection() {
  owned.clear()
  visits.detachPositions()
  const here = historyPosition()
  if (here !== undefined && router.options.history.location === router.currentRoute.value.fullPath) {
    position = here
    stamp(router.currentRoute.value.fullPath, here, false)
  }
}

function endProjection(move: Projection) {
  if (projection?.key !== move.key) return false
  projection = undefined
  clearTimeout(move.timer)
  router.listening = true
  move.finish()
  return true
}

function completeProjection() {
  const move = projection
  if (!move || !endProjection(move)) return
  if (owns(move.start) && move.path === router.currentRoute.value.fullPath) {
    if (move.revision !== viewRevision.value) {
      // Invalidation retired the old target chain. The still-verified start
      // can hold only the current page under the new scope.
      const current = router.currentRoute.value
      visits.reanchor(current.fullPath, activeTab.value, move.start.position, move.resetHints ?? {})
    }
    if (!rebuild(move.start.position)) abandonProjection()
  } else {
    // A traversal or identity change must not overwrite an unverified entry.
    // Revalidate the address the browser actually reached through Vue Router.
    abandonProjection()
    const path = router.options.history.location
    if (path !== router.currentRoute.value.fullPath) {
      const { path: routePath, query, hash } = router.resolve(path)
      void router.replace({ path: routePath, query, hash, force: true, state: viewHints(viewState()) }).catch(() => {})
    }
  }
}

function project(move: TabMove, next: number) {
  const start = move.start
  if (!start || move.revision !== viewRevision.value || next < start.position) {
    // The current entry has no proved contiguous predecessor. Do not cross it.
    owned.clear()
    if (!rebuild(next)) abandonProjection()
    return
  }
  if (next === start.position) {
    if (!rebuild(next)) abandonProjection()
    return
  }
  let finish!: () => void
  const done = new Promise<void>(resolve => { finish = resolve })
  const transaction: Projection = {
    key: move.key, start, path: router.currentRoute.value.fullPath, revision: move.revision, done, finish,
    timer: setTimeout(() => {
      if (!endProjection(transaction)) return
      abandonProjection()
    }, 2000),
  }
  projection = transaction
  // Vue Router's public history listener can be suspended for exactly this
  // asynchronous traversal. Resume on the first event or the timeout; unlike
  // pausing a go() internally, a failed go cannot swallow a later user Back.
  router.listening = false
  router.options.history.go(start.position - next)
}
let returningFrom: string | undefined
let lastSwitch: { x: number; y: number; time: number } | undefined

export function previousPath() {
  return visits.parent?.path
}

export function returnOrigin(): string | undefined {
  return returningFrom ?? owned.get(position + 1)?.path
}

export function viewState() {
  const state = history.state ?? {}
  return (state.viewRevision ?? '') === viewRevision.value ? state : { ...state, ...emptyFilters() }
}

export function saveView(patch: Record<string, unknown>) {
  const state = { ...viewState(), ...patch, viewRevision: viewRevision.value }
  if (visits.current) visits.current.hints = viewHints(state)
  try { history.replaceState(state, '') }
  catch { /* A throttled history API must not interrupt filtering. */ }
}

function emptyFilters() {
  // Keep the guards on historical and resume links. Dropping them could
  // turn an expired review into a normal progress-writing reader.
  const { resumePath, sceneHistory, sceneHistoryScope } = history.state ?? {}
  return viewHints({ resumePath, sceneHistory, sceneHistoryScope })
}

export function resetVisits(revision = startViewScope(true)) {
  revokeBrowse()
  sceneCardsPending = sceneCardOverlap = undefined
  cancelRestore?.()
  visits.clear()
  ++sequence
  ++branchSequence
  if (pendingTab) {
    pendingTab = undefined
    openPage(router.currentRoute.value.fullPath, true)
  }
  viewRevision.value = revision
  const cleared = emptyFilters()
  if (projection) projection.resetHints = cleared
  saveView(cleared)
  const current = router.currentRoute.value
  const at = historyPosition()
  if (!projection && at !== undefined && router.options.history.location === current.fullPath) {
    position = at
    visits.reanchor(current.fullPath, activeTab.value, at, viewState())
    // Ownership proves the physical chain, not the old account's state.
    // Keep that proof so the next switch can discard the entire branch.
    stamp(current.fullPath, at, true)
  }
}

function transfer(target: Destination<Place>) {
  revokeBrowse()
  if (projection) {
    const key = ++sequence
    const revision = viewRevision.value
    void projection.done.then(() => {
      if (key === sequence && revision === viewRevision.value) transfer(target)
    })
    return
  }
  const to = target.saved?.path ?? roots[target.tab]
  const { path, query, hash } = router.resolve(to)
  const move = pendingTab = { key: ++sequence, target, start: startOfBranch(), revision: viewRevision.value }
  // Equal URLs can still change the parent of an account page or reset a
  // single-source gallery whose filter lives only on its history entry.
  const force = !!target.saved || (to === roots.workshop && !!viewState().gallery)
  const state = { ...viewHints(target.saved?.hints ?? {}), tabMove: move.key, viewRevision: viewRevision.value }
  void router.push({ path, query, hash, state, force, replace: !!move.start }).catch(() => {
    // router.onError owns the retry notice for all rejected navigations.
  }).finally(() => {
    if (pendingTab === move) pendingTab = undefined
  })
}

export function switchTab(event: MouseEvent, tab: Tab) {
  if (event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return false
  event.preventDefault()
  const { clientX: x, clientY: y, timeStamp: time } = event
  if (activeTab.value === tab && lastSwitch && event.detail && (x || y) && time - lastSwitch.time < 400 &&
      Math.hypot(x - lastSwitch.x, y - lastSwitch.y) < 16) return true
  lastSwitch = activeTab.value !== tab && event.detail && (x || y) ? { x, y, time } : undefined
  transfer(visits.target(tab))
  return true
}

function save(route: string) {
  const shelves = new Map<string, number>()
  for (const element of document.querySelectorAll<HTMLElement>('[data-shelf]')) {
    if (element.scrollLeft) shelves.set(element.dataset.shelf!, element.scrollLeft)
  }
  const item = document.activeElement?.closest<HTMLElement>('[data-place]')
  const region = item?.closest<HTMLElement>('[data-panel]')
  const panel = region && region.parentElement
    ? { name: region.dataset.panel!, top: region.parentElement.scrollTop } : undefined
  const focused = item?.dataset.place
  const partial = !!item?.closest('[data-loading=true]')
  const row = item ? [...document.querySelectorAll('main [data-place]')].indexOf(item) : -1
  const offset = item && item.closest('main') ? item.getBoundingClientRect().top : undefined
  if (visits.current) visits.current.place = { route, top: window.scrollY, partial, focused, offset, row, shelves, panel }
}

// A delayed visit can insert a shelf or move a keyed row after Back restored
// focus. Keep its visible position without overriding a new focus choice.
export async function preserveListFocus() {
  const item = document.activeElement
  if (!(item instanceof HTMLElement) || !item.matches('main [data-place]')) return
  const before = item.getBoundingClientRect()
  const shelf = item.closest('[data-shelf]')
  const strip = shelf?.getBoundingClientRect()
  await nextTick()
  if (!item.isConnected) return
  if (document.activeElement === document.body) item.focus({ preventScroll: true })
  if (document.activeElement !== item || before.top < 0 || before.top >= innerHeight) return
  // Horizontal scrolling can leave keyboard focus on an offscreen card.
  if (strip && (before.right <= strip.left || before.left >= strip.right)) return
  const after = item.getBoundingClientRect()
  window.scrollBy(0, after.top - before.top)
  if (shelf && after.left !== before.left) shelf.scrollBy({ left: after.left - before.left, behavior: 'instant' })
}

function restore(place: Place) {
  const lifetime = new AbortController()
  const signal = lifetime.signal
  // A verified directory can take substantially longer than a slow image.
  // Its own bounded read controls completion. A user gesture always wins.
  const observer = new ResizeObserver(() => attempt())
  const mutations = new MutationObserver(() => attempt())
  function stop() {
    lifetime.abort()
    observer.disconnect()
    mutations.disconnect()
  }
  function attempt() {
    if (signal.aborted) return
    const main = document.querySelector<HTMLElement>('#main')
    if (!main) return
    // Queued, offscreen artwork may remain busy permanently. Only collection
    // membership and the initial directory can delay restoration of a location.
    const destination = main.querySelector<HTMLElement>('[data-return-focus]')
    if (destination) {
      destination.focus({ preventScroll: true })
      destination.scrollIntoView({ block: 'center' })
      return stop()
    }
    // A detail panel can be in the page or teleported into a modal. Its own
    // scroll container and asynchronous preview are independent of the list.
    const region = place.panel && document.querySelector<HTMLElement>('[data-panel="' + CSS.escape(place.panel.name) + '"]')
    const waiting = region ? region.dataset.loading === 'true' && region : main.querySelector('[data-loading=true]')
    let target = place.focused ? document.querySelector<HTMLElement>('[data-place="' + CSS.escape(place.focused) + '"]') : null
    // Return to a partial list as soon as its card is usable. For a previously
    // complete list, focusing too early would freeze a different page boundary.
    if (waiting && place.focused && (!target || (!place.partial && waiting.contains(target)))) return
    if (place.panel && !target) {
      target = main.querySelector<HTMLElement>('[data-place="' + CSS.escape(place.panel.name) + '"]')
    }
    if (!target && !place.panel && place.row !== undefined && place.row >= 0) {
      const rows = main.querySelectorAll<HTMLElement>('[data-place]')
      target = rows[Math.min(place.row, rows.length - 1)] ?? main
    }
    for (const row of document.querySelectorAll<HTMLElement>('[data-shelf]')) {
      const x = place.shelves.get(row.dataset.shelf!)
      if (x !== undefined) row.scrollTo({ left: x, behavior: 'instant' })
    }
    if (waiting && place.top > 0 && (!target || !main.contains(target))) return
    if (region?.parentElement && place.panel && target && region.contains(target)) {
      window.scrollTo(0, place.top)
      region.parentElement.scrollTop = place.panel.top
      target.focus({ preventScroll: true })
      target.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' })
      return stop()
    }
    // The resume action, translated labels and a changed viewport can all
    // change header height. Preserve the card's position within the viewport.
    const anchor = target && place.offset !== undefined && target.dataset.place === place.focused &&
      place.offset >= 0 && place.offset < innerHeight ? target.getBoundingClientRect().top + scrollY - place.offset : place.top
    window.scrollTo(0, anchor)
    if (target) {
      target.focus({ preventScroll: true })
      if (!main.contains(target)) return stop()
      const rect = target.getBoundingClientRect()
      const top = document.querySelector('.site-header')?.getBoundingClientRect().bottom ?? 0
      const footer = document.querySelector('.site-nav')?.getBoundingClientRect()
      const bottom = footer && footer.width > innerWidth / 2 ? footer.top : innerHeight
      const tools = document.querySelector('.bottom-tools')?.getBoundingClientRect()
      const limit = Math.min(bottom, tools?.top ?? innerHeight)
      if (rect.bottom < top || rect.top > limit) target.scrollIntoView({ block: 'nearest', inline: 'nearest' })
      else if (rect.bottom > limit && rect.height < limit - top && rect.top >= top) window.scrollBy(0, rect.bottom - limit + 4)
    }
    stop()
  }
  cancelRestore = stop
  for (const event of ['pointerdown', 'wheel', 'keydown', 'touchstart']) {
    window.addEventListener(event, stop, { once: true, passive: true, signal })
  }
  observer.observe(document.body)
  mutations.observe(document.body, { childList: true, subtree: true, attributeFilter: ['data-loading'] })
  attempt()
}

// An interrupted lazy import can stay rejected in this document. Offer a fresh
// tab rather than reloading a reader with a live, tab-bound authorization.
export const pageWait = ref<'loading' | 'slow'>()
export const failedPage = ref('')
function observePageLoad() {
  let pending: RouteLocationNormalized | undefined
  let timer: ReturnType<typeof setTimeout> | undefined
  function clear() {
    clearTimeout(timer)
    pending = undefined
    pageWait.value = undefined
    failedPage.value = ''
  }
  router.beforeEach(to => {
    clear()
    pending = to
    timer = setTimeout(() => {
      pageWait.value = 'loading'
      timer = setTimeout(() => { pageWait.value = 'slow' }, 10_000)
    }, 350)
  })
  router.afterEach((to, _from, failure) => {
    if (!failure || pending === to || isNavigationFailure(failure, NavigationFailureType.duplicated)) clear()
  })
  router.onError((_error, to) => {
    settleBrowse(to, true)
    if (to !== pending) return
    clear()
    // History-only resume intent cannot travel in an href. Start from the
    // album so the saved edition is checked again before suggesting a scene.
    const parked = pendingTab?.target.saved
    // On a rejected push, history.state still belongs to the departure page.
    const hints = parked?.path === to.fullPath ? parked.hints
      : history.state?.current === to.fullPath ? history.state : undefined
    const path = hints?.sceneHistory ? '/history' : hints?.resumePath === to.fullPath
      ? historyAlbumKey(to.fullPath) ?? '/'
      : to.fullPath
    failedPage.value = location.origin + (path.startsWith('/') ? path : '/')
  })
}

// Keep the address copyable as an ordinary scene link. A normal activation
// carries its resume intent only on the history entry used by this tab.
export function resumeReading(event: MouseEvent, scene: string) {
  if (event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
  const cancel = beginBrowseRecord(router, scene, event)
  event.preventDefault()
  const { path, query } = router.resolve(scene)
  void router.push({ path, query, state: { resumePath: scene } }).then(failure => { if (failure) cancel?.() }).catch(() => {
    cancel?.()
    // On a rejected push, history.state still refers to the previous page.
    if (failedPage.value !== location.origin + scene) return
    failedPage.value = location.origin + (historyAlbumKey(scene) ?? '/')
  })
}

/** Programmatic equivalents of RouterLink. The load observer reports failures. */
export function openPage(path: string, replace = false) {
  revokeBrowse()
  void (replace ? router.replace(path) : router.push(path)).catch(() => {})
}

export function trackNavigation(instance: Router) {
  router = instance
  viewRevision.value = startViewScope()
  function syncScope() {
    const current = startViewScope()
    if (viewRevision.value !== current) resetVisits(current)
  }
  window.addEventListener('storage', event => {
    if (event.key === resetKey || event.key === null) syncScope()
  })
  window.addEventListener('pageshow', event => {
    if (event.persisted) syncScope()
  })
  window.addEventListener('popstate', () => {
    // A record-only projection may finish at its proved owned start; a
    // real/unknown traversal can never finish an earlier ordinary selection.
    if (!projection || !owns(projection.start)) revokeBrowse()
    completeProjection()
  })
  window.addEventListener('pagehide', () => {
    const move = projection
    if (move && endProjection(move)) {
      owned.clear()
      visits.detachPositions()
    }
  })
  observePageLoad()
  observeBrowse(router)
  history.scrollRestoration = 'manual'
  const traversals = new WeakSet<RouteLocationNormalized>()
  const departureStarts = new WeakMap<RouteLocationNormalized, OwnedEntry>()
  const routeTaps = new WeakMap<RouteLocationNormalized, TapInput>()
  router.beforeEach(async (to, from) => {
    if (projection) await projection.done
    const next = historyPosition()
    const pop = position >= 0 && next !== position
    const explicitEntry = browseNavigation(to, from, pop || !!pendingTab)
    const mustReturn = requiredBack
    requiredBack = undefined
    if (pop) {
      traversals.add(to)
      // A shorter new branch can leave stale Forward entries in the browser.
      // Reject our discarded records once through the router's normal guard.
      if (next !== undefined && next > position && history.state?.tabOwner === owner &&
          history.state?.tabBranch !== branchSequence) return false
      if (next !== undefined && next < position && owns(owned.get(next)) && !owns(mustReturn)) {
        const sheet = navigationSheet()
        const target = owned.get(next)
        const departing = owned.get(position)
        const adjacent = next === position - 1 && departing?.position === position && departing.path === from.fullPath &&
          target?.position === next && target.path === to.fullPath
        const state = router.options.history.state
        if (sheet?.dataset.backLayer === 'route') {
          // A split-view replace changes the departing URL, not the parent's
          // stored forward pointer. The actual owned entries and logical
          // parent prove this traversal; cancel would launch a second one.
          const parent = visits.parent
          if (!adjacent || !target || state.position !== next || state.current !== to.fullPath ||
              state.tabOwner !== owner || state.tabEntry !== target.token || state.tabBranch !== target.branch ||
              typeof state.forward !== 'string' || state.forward !== history.state?.forward ||
              from.name !== 'explore' || typeof from.query.preview !== 'string' ||
              parent?.tab !== activeTab.value || parent.position !== next || parent.path !== to.fullPath) return false
        } else if (closeNavigationLayer() &&
            !(adjacent && history.state?.forward === from.fullPath && state.forward === from.fullPath &&
              sheet?.dataset.backLayer === 'cancel-and-traverse' && to.path === from.path)) return false
      }
    } else {
      const start = startOfBranch()
      if (start) departureStarts.set(to, start)
      if (visits.current) visits.current.hints = viewHints(viewState())
    }
    const input = tapInput
    if (input && (input.sameTurn || (input.from === from &&
        (explicitEntry || input.destination === to.fullPath)))) {
      if (!pop) routeTaps.set(to, input)
      input.sameTurn = false
    }
  })
  router.afterEach((to, from, failure) => {
    const input = routeTaps.get(to)
    const departure = departureStarts.get(to)
    departureStarts.delete(to)
    routeTaps.delete(to)
    settleBrowse(to, !!failure)
    if (failure) return
    cancelRestore?.()
    const next = historyPosition() ?? -1
    const pop = traversals.has(to)
    let transition = !pop && pendingTab && history.state?.tabMove === pendingTab.key &&
      pendingTab.revision === viewRevision.value ? pendingTab : undefined
    const move = transition?.target
    pendingTab = undefined
    const sameView = !move && to.path === from.path && (next === position || to.name === 'explore')
    sceneCardOverlap = undefined
    sceneCardsPending = input && !pop && !move && (to.name === 'album' || to.name === 'scene') ? { route: to, input } : undefined
    if (position >= 0 && !sameView) save(from.fullPath)
    if (pop && !owns(owned.get(next))) {
      // Reloads or unknown entries have no proved parent chain.
      owned.clear()
      visits.clear()
    }
    const visit = visits.record(to.fullPath, to.name, next, viewState(), pop, move)
    // Opening a public Workshop link from Settings is also an actual branch
    // change, even though it did not originate from a bottom Tab control.
    if (!transition && !pop && from.name && visit.tab !== activeTab.value) {
      transition = { key: ++sequence, target: { tab: visit.tab }, start: departure, revision: viewRevision.value }
    }
    if (transition && next >= 0) project(transition, next)
    else if (!pop || !owns(owned.get(next))) stamp(to.fullPath, next, !pop && next > position)
    // Browser entries can only be rewritten once revisited. Do not leave
    // retired queries on the newly active entry after rejecting its hints.
    const state = history.state
    if (state?.viewRevision !== viewRevision.value &&
        (state?.gallery || state?.records || state?.sceneList)) saveView(emptyFilters())
    activeTab.value = visit.tab
    const previous = visit.place
    returningFrom = move?.saved ? from.fullPath : undefined
    if (!projection && !transition) position = next
    const scope = viewRevision.value
    const restoreDestination = () => {
      if (router.currentRoute.value !== to || visits.current !== visit || viewRevision.value !== scope || sameView) return
      // A lazy route can outlast the initial tap window. Its new actions
      // need the same protection when this click's destination renders.
      if (input && tapInput === input && !pop && !move) input.tap.time = performance.now()
      if (previous?.route === to.fullPath) restore(previous)
      else {
        window.scrollTo(0, 0)
        if (from.name && !document.querySelector('dialog[open]')) {
          const target = document.querySelector<HTMLElement>('.scene-reader') ?? document.querySelector<HTMLElement>('#main')
          target?.focus({ preventScroll: true })
        }
      }
    }
    if (projection) void projection.done.then(() => nextTick(restoreDestination))
    else void nextTick(restoreDestination)
  })
}

let readerBackLayer: (() => boolean | HTMLElement) | undefined

export function registerReaderBackLayer(close: () => boolean | HTMLElement) {
  readerBackLayer = close
  return () => { if (readerBackLayer === close) readerBackLayer = undefined }
}

function navigationSheet() {
  const sheets = document.querySelectorAll<HTMLDialogElement>('dialog[open]')
  return sheets[sheets.length - 1]
}

export function closeNavigationLayer() {
  const sheet = navigationSheet()
  if (sheet) {
    sheet.dispatchEvent(new Event('cancel', { cancelable: true }))
    return true
  }
  const reader = readerBackLayer?.()
  if (reader === true) return true
  // The reader's own native exit may still be settling after an explicit
  // close. Only that exact host stops consuming the next independent Back.
  if (document.fullscreenElement && document.fullscreenElement !== reader) {
    void document.exitFullscreen().catch(() => {})
    return true
  }
  return false
}

// An account switch retires browse hints, not a proved physical return
// from the account pages to the same contextual publication. Revisit the
// route normally so the new account and current directory must authorize it.
function contextualAccountBack() {
  const here = owned.get(position)
  const prior = owned.get(position - 1)
  const state = router.options.history.state
  if (position < 1 || !here || !prior || prior.position !== position - 1 || !owns(here) ||
      state.position !== position || state.current !== here.path || history.state?.back !== prior.path ||
      state.back !== prior.path || !prior.path.startsWith('/') || prior.path.startsWith('//')) return false
  const from = router.currentRoute.value
  const to = router.resolve(prior.path)
  if (to.fullPath !== prior.path || from.query.source !== to.query.source) return false
  if (from.name === 'security' && to.name === 'account') return true
  const source = from.query.source
  return from.name === 'account' && to.name === 'scene' && typeof source === 'string' && !!source &&
    !!historyAlbumKey(prior.path) && (!fixedSources.value || fixedSources.value.includes(source))
}

let requiredBack: OwnedEntry | undefined

export function goBack(fallback = '/', reason?: 'expired' | 'route-layer') {
  revokeBrowse()
  if (!reason && closeNavigationLayer()) return
  const parent = visits.parent
  const adjacent = parent?.position === position - 1 && owns(owned.get(position))
  const state = history.state
  const sameReviewScope = state?.sceneHistoryScope === viewRevision.value &&
    typeof state?.sceneHistory === 'string' && /^\d{1,10}(?:-\d{1,10}){3}$/.test(state.sceneHistory)
  if (reason === 'expired' && (!sameReviewScope || !adjacent || parent?.path !== fallback)) {
    // General browse hints can receive a fresh revision on account changes;
    // a review's original scope must never receive that new eligibility.
    // A same-scope reload retains only its explicit adjacent list origin.
    const at = historyPosition()
    if (sameReviewScope && state.current === router.currentRoute.value.fullPath &&
        state.back === fallback && router.options.history.state.back === fallback && at !== undefined) {
      const preceding = owned.get(at - 1)
      requiredBack = preceding?.path === fallback ? preceding : undefined
      router.back()
    } else {
      const { path, query, hash } = router.resolve(fallback)
      void router.replace({ path, query, hash, state: { sceneHistory: null, sceneHistoryScope: null, resumePath: null } }).catch(() => {})
    }
  } else if (parent && !adjacent) {
    transfer({ tab: parent.tab, saved: parent })
  } else if (parent) {
    if (reason === 'expired') requiredBack = owned.get(position - 1)
    router.back()
  } else if (!reason && contextualAccountBack()) router.back()
  else openPage(fallback, true)
}

/** A second tap after a route or sheet change must not confirm a different action. */
export function guardIntent(event: MouseEvent) {
  const waiting = sceneCardsPending
  const overlap = sceneCardOverlap ?? (waiting && { route: waiting.route, tap: waiting.input.tap, ready: undefined })
  sceneCardsPending = sceneCardOverlap = undefined
  tapInput = undefined
  if (!event.detail || !(event.target instanceof Element)) return
  const { clientX: x, clientY: y, timeStamp: time } = event
  const intent = event.target.closest<HTMLElement>('[data-intent]')?.dataset.intent
  const action = intent && router.currentRoute.value.fullPath + ' ' + intent
  // The first coincident activation of a newly exposed potential ordinary
  // purchase is ambiguous while the destination is loading, and briefly
  // after its controls settle. This is not purchase consent: the reader also
  // requires a fresh, trusted press on the actual control and exact edition.
  if (overlap?.route === router.currentRoute.value && event.target.closest('[data-browse-entry="true"]') &&
      (overlap.ready === undefined || time - overlap.ready < 1000) &&
      Math.hypot(x - overlap.tap.x, y - overlap.tap.y) < 16) {
    overlap.tap.time = time
    event.stopImmediatePropagation()
    event.preventDefault()
    return
  }
  if (action && tap && tap.action !== action && time - tap.time < 400 && Math.hypot(x - tap.x, y - tap.y) < 16) {
    tap.time = time
    event.stopImmediatePropagation()
    event.preventDefault()
    return
  }
  tap = { x, y, time, action }
  if (!event.isTrusted || event.button !== 0 || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
  const from = router.currentRoute.value
  const anchor = event.target.closest<HTMLAnchorElement>('a[href]')
  // Capture the actual local album/scene link, not a guessed previous URL.
  // A lazy guard may outlast the click's original microtask.
  let destination: string | undefined
  if (anchor?.origin === location.origin) {
    const target = router.resolve(anchor.pathname + anchor.search + anchor.hash)
    if (target.name === 'album' || target.name === 'scene') destination = target.fullPath
  }
  const input: TapInput = { tap, sameTurn: true, from, destination }
  tapInput = input
  // Include the click's form submission and router microtasks in this turn.
  setTimeout(() => { input.sameTurn = false }, 0)
}
interface IntentTap { x: number; y: number; time: number; action?: string }
interface TapInput { tap: IntentTap; sameTurn: boolean; from: RouteLocationNormalized; destination?: string }
let tap: IntentTap | undefined
let tapInput: TapInput | undefined
let sceneCardsPending: { route: RouteLocationNormalized; input: TapInput } | undefined
let sceneCardOverlap: { route: RouteLocationNormalized; ready: number; tap: IntentTap } | undefined
export function browseControlsReady() {
  const ready = sceneCardsPending
  sceneCardsPending = undefined
  if (ready?.route === router.currentRoute.value && tapInput === ready.input) {
    const now = performance.now()
    ready.input.tap.time = now
    sceneCardOverlap = { route: ready.route, ready: now, tap: ready.input.tap }
  }
}
