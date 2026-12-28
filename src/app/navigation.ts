import { nextTick, ref } from 'vue'
import { isNavigationFailure, NavigationFailureType, type RouteLocationNormalized, type Router } from 'vue-router'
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

let pendingTab: { key: number; target: Destination<Place> } | undefined
let sequence = 0
let returningFrom: string | undefined
let lastSwitch: { x: number; y: number; time: number } | undefined

export function previousPath() {
  if (visits.parent) return visits.parent.path
  if (visits.current?.parent !== undefined || history.state?.tabMove) return
  const previous = history.state?.back
  return typeof previous === 'string' && /^\/(?!\/)/.test(previous) ? previous : undefined
}

export function returnOrigin(): string | undefined {
  return returningFrom ?? history.state?.forward ?? undefined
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
  const { resumePath, sceneHistory } = history.state ?? {}
  return viewHints({ resumePath, sceneHistory })
}

export function resetVisits(revision = startViewScope(true)) {
  cancelRestore?.()
  visits.clear()
  if (pendingTab) {
    pendingTab = undefined
    openPage(router.currentRoute.value.fullPath, true)
  }
  viewRevision.value = revision
  saveView(emptyFilters())
}

function transfer(target: Destination<Place>, replace = false) {
  const to = target.saved?.path ?? roots[target.tab]
  const { path, query, hash } = router.resolve(to)
  const move = pendingTab = { key: ++sequence, target }
  // Equal URLs can still change the parent of an account page or reset a
  // single-source gallery whose filter lives only on its history entry.
  const force = !!target.saved || (to === roots.workshop && !!viewState().gallery)
  const state = { ...viewHints(target.saved?.hints ?? {}), tabMove: move.key, viewRevision: viewRevision.value }
  void router.push({ path, query, hash, state, force, replace }).catch(() => {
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
  event.preventDefault()
  const { path, query } = router.resolve(scene)
  void router.push({ path, query, state: { resumePath: scene } }).catch(() => {
    // On a rejected push, history.state still refers to the previous page.
    if (failedPage.value !== location.origin + scene) return
    failedPage.value = location.origin + (historyAlbumKey(scene) ?? '/')
  })
}

/** Programmatic equivalents of RouterLink. The load observer reports failures. */
export function openPage(path: string, replace = false) {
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
  observePageLoad()
  history.scrollRestoration = 'manual'
  const traversals = new WeakSet<RouteLocationNormalized>()
  const routeTaps = new WeakMap<RouteLocationNormalized, TapInput>()
  router.beforeEach(to => {
    const pop = position >= 0 && position !== history.state?.position
    if (pop) traversals.add(to)
    else if (visits.current) visits.current.hints = viewHints(viewState())
    if (tapInput?.sameTurn) {
      if (!pop) routeTaps.set(to, tapInput)
      tapInput.sameTurn = false
    }
  })
  router.afterEach((to, from, failure) => {
    const input = routeTaps.get(to)
    routeTaps.delete(to)
    if (failure) return
    cancelRestore?.()
    const next = Number(history.state?.position ?? 0)
    const pop = traversals.has(to)
    const move = !pop && pendingTab && history.state?.tabMove === pendingTab.key ? pendingTab.target : undefined
    pendingTab = undefined
    const sameView = !move && to.path === from.path && (next === position || to.name === 'explore')
    if (position >= 0 && !sameView) save(from.fullPath)
    const visit = visits.record(to.fullPath, to.name, next, viewState(), pop, move)
    // Browser entries can only be rewritten once revisited. Do not leave
    // retired queries on the newly active entry after rejecting its hints.
    const state = history.state
    if (state?.viewRevision !== viewRevision.value &&
        (state?.gallery || state?.records || state?.sourceVisits || state?.sceneList)) saveView(emptyFilters())
    activeTab.value = visit.tab
    const previous = visit.place
    returningFrom = move?.saved ? from.fullPath : undefined
    position = next
    void nextTick(() => {
      if (router.currentRoute.value !== to || sameView) return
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
    })
  })
}

export function goBack(fallback = '/') {
  const parent = visits.parent
  if (parent && (parent.position !== position - 1 || history.state?.back !== parent.path)) {
    transfer({ tab: parent.tab, saved: parent }, true)
  } else if (previousPath()) router.back()
  else openPage(fallback, true)
}

/** A second tap after a route or sheet change must not confirm a different action. */
export function guardIntent(event: MouseEvent) {
  tapInput = undefined
  if (!event.detail || !(event.target instanceof Element)) return
  const { clientX: x, clientY: y, timeStamp: time } = event
  const intent = event.target.closest<HTMLElement>('[data-intent]')?.dataset.intent
  const action = intent && router.currentRoute.value.fullPath + ' ' + intent
  if (action && tap && tap.action !== action && time - tap.time < 400 && Math.hypot(x - tap.x, y - tap.y) < 16) {
    tap.time = time
    event.stopImmediatePropagation()
    event.preventDefault()
    return
  }
  tap = { x, y, time, action }
  if (!event.isTrusted || event.button !== 0 || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
  const input: TapInput = { tap, sameTurn: true }
  tapInput = input
  // Include the click's form submission and router microtasks in this turn.
  setTimeout(() => { input.sameTurn = false }, 0)
}
interface IntentTap { x: number; y: number; time: number; action?: string }
interface TapInput { tap: IntentTap; sameTurn: boolean }
let tap: IntentTap | undefined
let tapInput: TapInput | undefined
