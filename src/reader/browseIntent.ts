import { watch } from 'vue'
import type { RouteLocationNormalized, Router } from 'vue-router'
import { accountRevision, accountState } from '../account/browser'
import { albumPath, historyAlbumKey, parseShare, sourceHintOf } from '../app/links'
import { canReadScenes, pendingPolicy, previewSourceNames, sourceCatalogRevision, type AlbumView, type PublicScene } from '../app/runtime'
import { readingEdition } from '../catalog/identity'
import { currentPath, observedPublication } from '../catalog/snapshots'
import { readingPaused } from './visibility'

export function isOrdinaryScene(scene?: PublicScene) {
  return !!scene && (scene.kind === 0 || scene.kind === 3) && !scene.missingPacket && !scene.attachmentTooLarge
}

function binding(view: AlbumView, scene: PublicScene) {
  return JSON.stringify([view.source.sourceName, view.source.signedPath, view.album.sourceName,
    readingEdition(view.album, scene), scene.identity, scene.ipfsHash])
}

function ready() {
  const state = accountState.value
  return state.status === 'signed-in' && state.coin !== undefined && !pendingPolicy.value &&
    !document.hidden && navigator.onLine && canReadScenes()
}
function publication(view: AlbumView, scene: PublicScene) {
  const { source, album, scenes } = view
  return isOrdinaryScene(scene) && scenes.includes(scene) && source.sourceName === album.sourceName &&
    previewSourceNames().includes(source.sourceName) && currentPath(source.sourceName, source.signedPath)
}

interface Intent {
  from: RouteLocationNormalized
  path: string
  target?: string
  source: string
  signedPath?: string
  stop?: () => void
  owner: string
  principal: number
  catalog: number
  route?: RouteLocationNormalized
  admitted: boolean
  claimed: boolean
}
let pending: Intent | undefined
let repeating = false
interface Press {
  route: RouteLocationNormalized
  control: Element | null
  pointerId: number
}
let press: Press | undefined

function retireBrowse() {
  const previous = pending
  pending = undefined
  previous?.stop?.()
}

export function revokeBrowse() {
  press = undefined
  retireBrowse()
}

function sameScope(intent: Intent) {
  const state = accountState.value
  return ready() && state.status === 'signed-in' && state.userId === intent.owner &&
    accountRevision.value === intent.principal && sourceCatalogRevision.value === intent.catalog
}

function explicitPress(router: Router, event?: Event) {
  const input = press
  press = undefined
  if (!(event instanceof MouseEvent)) return event instanceof KeyboardEvent && event.type === 'keydown' && !event.repeat
  const pointer = event instanceof PointerEvent ? event : undefined
  // Keyboard/assistive activation has no pointer press. A pointer's click
  // must come from a fresh press on that very control in the same navigation,
  // not merely a release retargeted onto newly mounted content.
  if (event.type === 'click' && !event.detail && !pointer?.pointerType) return true
  if (!input || input.route !== router.currentRoute.value) return false
  if (event.type === 'pointerup') return !!pointer?.isPrimary && pointer.pointerId === input.pointerId
  return event.type === 'click' && !!input.control && event.target instanceof Element &&
    input.control === event.target.closest('button,a')
}

function begin(router: Router, path: string, source: string, signedPath: string | undefined,
    target: string | undefined, event?: Event) {
  const activated = explicitPress(router, event)
  revokeBrowse()
  const state = accountState.value
  if (!activated || !event?.isTrusted || event.defaultPrevented || !ready() || state.status !== 'signed-in' ||
      !previewSourceNames().includes(source) || (event instanceof KeyboardEvent && event.repeat) ||
      (event instanceof MouseEvent && (event.button !== 0 || event.ctrlKey || event.metaKey ||
        event.altKey || event.shiftKey || (!event.detail && repeating)))) return
  if (router.currentRoute.value.fullPath === path) return
  const intent: Intent = pending = {
    from: router.currentRoute.value, path, target, source, signedPath,
    owner: state.userId, principal: accountRevision.value, catalog: sourceCatalogRevision.value,
    admitted: false, claimed: false,
  }
  // Once a signed head was known, a newer observation (even one still being
  // verified) invalidates consent. A cold saved record may bind only its first
  // observed path, and still needs verification; a refusal or later head
  // cannot revive the click.
  intent.stop = watch(() => observedPublication(source), head => {
    if (pending !== intent) return
    if (!head || (intent.signedPath !== undefined && head.path !== intent.signedPath)) revokeBrowse()
    else intent.signedPath ??= head.path
  }, { flush: 'sync' })
  return () => { if (pending === intent) revokeBrowse() }
}

/** A real, explicit scene selection in this document. No history or cache
 * state grants consent. The normal navigation guard binds the route object. */
export function beginBrowse(router: Router, view: AlbumView, scene: PublicScene, event?: Event) {
  if (!publication(view, scene)) { revokeBrowse(); return }
  return begin(router, albumPath(view.album.ipfsHash, view.album.sourceName, scene.identity),
    view.source.sourceName, view.source.signedPath, binding(view, scene), event)
}

/** A saved row supplies only an explicit immutable target, not a signature.
 * Its unique scene, edition and publisher must be proved by the actual reader. */
export function beginBrowseRecord(router: Router, path: string, event?: Event) {
  const source = sourceHintOf(path)
  const album = historyAlbumKey(path)
  const scene = parseShare(path)?.split('?')[0].split('/scene/')[1]
  if (!source || !album || !scene || path !== album.split('?')[0] + '/scene/' + scene + '?source=' + source) {
    revokeBrowse()
    return
  }
  const head = observedPublication(source)
  if (head === null || (head && !head.verified)) { revokeBrowse(); return }
  return begin(router, path, source, head?.path, undefined, event)
}

export function openBrowseRecord(router: Router, path: string, event: MouseEvent) {
  const cancel = beginBrowseRecord(router, path, event)
  if (!cancel) return
  event.preventDefault()
  void router.push(path).then(failure => { if (failure) cancel() }, cancel)
}

export function browseNavigation(to: RouteLocationNormalized, from: RouteLocationNormalized, traversed: boolean) {
  const intent = pending
  if (!intent) return false
  if (traversed || intent.route || intent.from !== from || intent.path !== to.fullPath || !sameScope(intent)) {
    revokeBrowse()
    return false
  }
  intent.route = to
  return true
}

export function settleBrowse(to: RouteLocationNormalized, failed: boolean) {
  const intent = pending
  if (intent?.route !== to) return
  if (failed || !sameScope(intent)) revokeBrowse()
  else intent.admitted = true
}

export interface BrowsePermit { current(): boolean; finish(): void }

export function takeBrowse(router: Router, view: AlbumView, scene: PublicScene): BrowsePermit | undefined {
  const intent = pending
  if (!intent?.admitted || intent.claimed) return
  const matches = () => pending === intent && sameScope(intent) && !readingPaused() &&
    intent.route === router.currentRoute.value && publication(view, scene) &&
    intent.source === view.source.sourceName && intent.signedPath === view.source.signedPath &&
    intent.path === albumPath(view.album.ipfsHash, view.album.sourceName, scene.identity)
  if (!matches() || (intent.target !== undefined && intent.target !== binding(view, scene))) { revokeBrowse(); return }
  intent.target = binding(view, scene)
  intent.claimed = true
  const valid = () => matches() && intent.target === binding(view, scene)
  return {
    current: valid,
    finish() { if (pending === intent) revokeBrowse() },
  }
}

/** An intervening action isn't authorization to finish an earlier selection. */
export function observeBrowse(router: Router) {
  const interrupt = () => { press = undefined; revokeBrowse() }
  watch([accountRevision, sourceCatalogRevision, pendingPolicy], interrupt, { flush: 'sync' })
  watch(() => {
    const state = accountState.value
    return state.status === 'signed-in' && state.coin !== undefined ? state.userId : undefined
  }, interrupt, { flush: 'sync' })
  window.addEventListener('pointerdown', event => {
    repeating = false
    interrupt()
    if (event.isTrusted && event.isPrimary && event.button === 0 && event.target instanceof Element) {
      press = { route: router.currentRoute.value, control: event.target.closest('button,a'), pointerId: event.pointerId }
    }
  }, { capture: true, passive: true })
  // Touchstart follows pointerdown on current target browsers; it cannot
  // manufacture a press. In a browser without pointer evidence, fail closed.
  window.addEventListener('touchstart', retireBrowse, { capture: true, passive: true })
  window.addEventListener('wheel', interrupt, { capture: true, passive: true })
  for (const name of ['pointercancel', 'touchcancel']) window.addEventListener(name, interrupt, true)
  window.addEventListener('keydown', event => { repeating = event.repeat; interrupt() }, true)
  window.addEventListener('keyup', () => { repeating = false }, true)
  for (const name of ['pagehide', 'blur', 'offline']) window.addEventListener(name, interrupt)
  document.addEventListener('visibilitychange', () => { if (document.hidden) interrupt() })
  document.addEventListener('focusin', event => {
    if (event.target instanceof Element && event.target.closest('dialog[open], [aria-modal="true"]')) retireBrowse()
  })
}
