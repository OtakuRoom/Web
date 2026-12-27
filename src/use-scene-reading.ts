import { computed, onBeforeUnmount, ref, shallowRef, watch, watchEffect, type ShallowRef } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { accountRevision, accountSession, accountState } from './account/browser'
import { MissingAuthorization, PurchaseDenied, type ReadAccess, type ReadIntent, type ReadingTarget } from './account/session'
import { initializeConfiguredAccount, loadSceneContent, previewSourceNames, type AlbumView, type SceneContent } from './browse-content'
import { catalogAllowsStoredPath } from './content/source-policy'
import { frameInView, onReadingPause, readingPaused } from './reader-state'
import { rememberLastRead } from './library'
import { sceneEntryTitle } from './album-query'
import { t } from './i18n'
import { isTransientRead } from './network/read-retry'
import { NativeAssetUnavailableError, UnavailableAttachmentError, UnsupportedMediaError, CorruptMediaError, DecodeMediaError } from './media/native-assets'

type ReadState = ReadAccess | 'loading' | 'assets' | 'unsupported' | 'failed' | 'reload' | 'attachment' | 'unavailable-attachment' | 'attachment-limit'
  | 'insufficient' | 'attachment-insufficient' | 'denied' | 'limit' | 'blocked' | 'busy' | 'corrupt' | 'decode' | 'read'

// Reserve the scene before doing any remote work. A second tab must never
// queue its old click behind the first reader and buy again when it finishes.
function reserveScene(item: ReadingTarget, signal: AbortSignal) {
  const name = JSON.stringify(['otakuroom-reader', item.sourceAddress, item.sceneIdentity, item.sceneIpfsHash])
  return new Promise<boolean>((resolve, reject) => {
    navigator.locks.request(name, {ifAvailable: true}, async lock => {
      if (!lock || signal.aborted) return resolve(false)
      resolve(true)
      await new Promise<void>(done => signal.addEventListener('abort', () => done(), {once:true}))
    }).catch(reject)
  })
}

// Claim the target before fetching its directory. Once the reader loses the
// foreground, pending consent stays cancelled even if it becomes visible again.
// A debit already sent must still be allowed to return its actual receipt.
function reserve(item: ReadingTarget, controller: AbortController, automatic: boolean) {
  const {signal} = controller
  let cancelled = readingPaused()
  const pause = () => { cancelled = true }
  onReadingPause(pause, signal)
  // Between scenes there is no stage to observe. If the window changes size
  // during this gap, pause autoplay before sending a new purchase.
  const width = innerWidth, height = innerHeight
  if (automatic) window.addEventListener('resize', pause, {signal, once:true})
  const available = reserveScene(item, signal).catch(() => undefined)
  function canSend() {
    // The directory can arrive before the browser dispatches resize.
    if (automatic && (width !== innerWidth || height !== innerHeight)) pause()
    return !cancelled && !signal.aborted && !readingPaused()
  }
  return {controller, available, canSend}
}

// Navigation selects a target. Only an explicit read or a deliberate next/previous
// gesture may start a purchase. A reload is restricted again in AccountSession.
export function useSceneReading(album: ShallowRef<AlbumView | undefined>) {
  const route = useRoute()
  const router = useRouter()
  const content = shallowRef<SceneContent>()
  const state = ref<ReadState>('new')
  const sceneIndex = computed(() => album.value?.scenes.findIndex(s => s.identity === route.params.sceneIdentity) ?? -1)
  const user = computed(() => accountState.value.status === 'signed-in' ? accountState.value.userId : undefined)
  let active: AbortController | undefined
  let held: ReturnType<typeof reserve> | undefined
  let acknowledged = false
  const frameReady = shallowRef<Element>()
  const resumeSlides = ref(false)
  const foreground = ref(false)
  function updateForeground() {
    foreground.value = !document.hidden && !document.querySelector('dialog[open], .account-popover, .reader-options[open]') && frameInView(frameReady.value)
  }
  // A decoder can finish behind a dialog. Keep the grant protected until
  // this tab can actually present the frame, including after a popover closes.
  watch(frameReady, (pending, _, cleanup) => {
    if (!pending) { foreground.value = false; return }
    const overlays = new MutationObserver(updateForeground)
    overlays.observe(document.body, {subtree:true, childList:true, attributeFilter:['open','hidden','aria-expanded','class','style']})
    document.addEventListener('visibilitychange', updateForeground)
    // Intersection can change from a thin strip to a readable page without
    // crossing the observer's threshold. Capture both page and reader scrolling.
    let scheduled: number | undefined
    const onScroll = () => {
      if (scheduled !== undefined) return
      scheduled = requestAnimationFrame(() => { scheduled = undefined; updateForeground() })
    }
    window.addEventListener('scroll', onScroll, {capture:true, passive:true})
    cleanup(() => {
      overlays.disconnect()
      document.removeEventListener('visibilitychange', updateForeground)
      window.removeEventListener('scroll', onScroll, true)
      if (scheduled !== undefined) cancelAnimationFrame(scheduled)
    })
    updateForeground()
  }, {flush:'sync'})
  let unavailable = false

  function target(): ReadingTarget | undefined {
    const view = album.value
    const scene = view?.scenes[sceneIndex.value]
    if (route.name !== 'scene' || !view || !scene) return
    return {sourceAddress: view.source.sourceName, sceneIdentity: scene.identity, sceneIpfsHash: scene.ipfsHash}
  }
  function stop() {
    active?.abort()
    active = undefined
    held = undefined
    content.value = undefined
    acknowledged = false
    frameReady.value = undefined
    resumeSlides.value = false
    state.value = unavailable ? 'assets' : 'new'
  }
  function reserveReading(item: ReadingTarget, automatic = false) {
    stop()
    active = new AbortController()
    return held = reserve(item, active, automatic)
  }
  function assetsUnavailable() {
    unavailable = true
    stop()
  }
  function ready(frame?: Element) {
    if (!acknowledged) { frameReady.value = frame; updateForeground() }
  }
  // An identical signed catalog can temporarily disappear during revalidation.
  // Retain this frame until policy and visibility allow acknowledging it.
  watchEffect(() => {
    if (!foreground.value || !frameInView(frameReady.value)) return
    const item = target()
    const view = album.value
    if (!user.value || !content.value || !view || !item || active?.signal.aborted) return
    const path = router.resolve({
      name: 'scene', params: {cid:view.album.ipfsHash,sceneIdentity:item.sceneIdentity},
      query: {source:item.sourceAddress},
    }).fullPath
    if (!previewSourceNames().includes(item.sourceAddress)) return
    acknowledged = true
    frameReady.value = undefined
    // Failure to clear the marker must not trigger another purchase.
    void accountSession.confirmDisplayed(item).catch(() => {})
    if (catalogAllowsStoredPath(path, previewSourceNames())) {
      const index = sceneIndex.value
      rememberLastRead(user.value, {path, title:sceneEntryTitle(view.album.name, view.scenes[index], index, t.value.scene)})
    }
  })

  async function load(intent?: ReadIntent, reservation?: ReturnType<typeof reserve>, automatic = false, retryId?: string) {
    const item = target()
    const scene = album.value?.scenes[sceneIndex.value]
    if (!item || !scene || unavailable || state.value === 'loading') return
    if (reservation && reservation.controller !== active) return
    // Reuse this reader's lock while replacing a failed frame. Releasing and
    // immediately reacquiring with ifAvailable can race our own lock release.
    if (!reservation) {
      if (intent === 'reload' && content.value && held) reservation = held
      else if (intent) reservation = reserveReading(item)
      else stop()
    }
    const controller = active ??= new AbortController()
    const {signal} = controller
    state.value = 'loading'
    try {
      if (reservation) {
        const available = await reservation.available
        if (signal.aborted) return
        if (!available) {
          state.value = available === false ? 'busy' : 'blocked'
          return
        }
      }
      await initializeConfiguredAccount()
      if (!user.value || signal.aborted) return
      const access = await accountSession.readingAccess(item)
      if (signal.aborted) return
      if (scene.attachmentTooLarge && access === 'new') {
        state.value = 'attachment-limit'
        return
      }
      if (!intent || !reservation || (intent !== 'reload' && !reservation.canSend()) || access === 'pending' || access === 'interrupted') {
        state.value = access
        return
      }
      // Never fall through from a cached read to a fresh debit, even if the
      // key is evicted or policy changes while the scene is loading.
      // Entering a video may unlock its scene, but only an explicit Play
      // gesture can purchase an attachment that this account does not hold.
      const mode = intent === 'open' ? access === 'authorized' ? 'reload' : scene.kind === 2 ? 'scene' : 'open' : intent
      const result = await loadSceneContent(scene, signal, mode, () => {
        if (mode !== 'reload' && !reservation.canSend()) throw Error('Reader left the foreground.')
      }, retryId)
      if (signal.aborted) return
      if (!result.actions.length) throw new Error('No readable actions.')
      resumeSlides.value = automatic && reservation.canSend()
      const current = content.value
      if (retryId !== undefined && current) {
        const page = result.actions.find(action => action.id === retryId)
        if (!page || result.layout !== current.layout) throw Error('Missing native page.')
        content.value = {...current, actions: current.actions.map(action => action.id === retryId ? page : action)}
      } else content.value = result
      state.value = 'authorized'
    } catch (error) {
      if (signal.aborted || !user.value) return
      // A single page may fail permanently on the second attempt. Its
      // siblings are still readable and must not lose their media or grant.
      const displayed = content.value
      if (displayed && retryId !== undefined && (error instanceof UnsupportedMediaError || error instanceof NativeAssetUnavailableError || error instanceof CorruptMediaError || error instanceof DecodeMediaError || isTransientRead(error))) {
        const problem = error instanceof NativeAssetUnavailableError ? 'assets' : error instanceof CorruptMediaError ? 'corrupt' :
          error instanceof DecodeMediaError ? 'decode' : isTransientRead(error) ? 'read' : 'unsupported'
        content.value = {...displayed, actions: displayed.actions.map(page => page.id === retryId
          ? {id:page.id, path:page.path, label:page.label, problem} : page)}
        state.value = 'authorized'
        return
      }
      if (error instanceof NativeAssetUnavailableError) return assetsUnavailable()
      const access = await accountSession.readingAccess(item).catch(() => 'blocked' as const)
      if (signal.aborted) return
      if (access === 'pending' || access === 'interrupted' || access === 'blocked') state.value = access
      else if (reservation && !reservation.canSend()) state.value = access
      else if (error instanceof UnavailableAttachmentError) state.value = 'unavailable-attachment'
      else if (error instanceof UnsupportedMediaError) state.value = 'unsupported'
      else if (error instanceof CorruptMediaError) state.value = 'corrupt'
      else if (error instanceof DecodeMediaError && access === 'authorized') state.value = 'decode'
      else if (isTransientRead(error) && access === 'authorized') state.value = 'read'
      else if (error instanceof MissingAuthorization) state.value = error.kind === 'attachment' ? 'attachment' : 'interrupted'
      else if (error instanceof PurchaseDenied && error.code === 'not-enough-coin') {
        state.value = access === 'authorized' ? 'attachment-insufficient' : 'insufficient'
      }
      else if (error instanceof PurchaseDenied && error.code === 'daily-limit') state.value = 'limit'
      else if (access === 'authorized') state.value = 'reload'
      else if (error instanceof PurchaseDenied) state.value = 'denied'
      else state.value = 'failed'
    } finally {
      if (!content.value) controller.abort()
      if (active === controller && state.value === 'loading') state.value = 'new'
    }
  }
  function read(retryId?: string) {
    if (retryId !== undefined) {
      if (content.value && held) return load('reload', held, false, retryId)
      return
    }
    const current = state.value
    if (current === 'reload' || current === 'decode' || current === 'read' || current === 'authorized') return load('reload')
    if (current === 'attachment' || current === 'attachment-insufficient') return load('attachment')
    if (current === 'blocked' || current === 'busy' || current === 'interrupted') return load()
    if (['new','failed','insufficient','denied'].includes(current)) return load('open')
  }
  watch(accountRevision, stop, {flush:'sync'})
  watch(user, id => { if (id && state.value !== 'loading' && target()) void load() })
  onBeforeUnmount(stop)
  return {sceneIndex, content, state, stop, load, read, ready, resumeSlides, reserveReading, assetsUnavailable}
}
