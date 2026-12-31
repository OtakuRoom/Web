import { computed, nextTick, onScopeDispose, ref, shallowRef, watch } from 'vue'
import { useRouter } from 'vue-router'
import { takeBrowse, type BrowsePermit } from './browseIntent'
import { accountRevision, accountSession, accountState, receiptRevision } from '../account/browser'
import { personalScope } from '../account/personalScope'
import { MissingAuthorization, PurchaseBlockedBeforeSend, PurchaseDenied, type ReadingTarget } from '../account/session'
import {
  canReadScenes, loadSceneContent, pendingPolicy, previewSourceNames, sourceCatalogRevision,
  type AlbumView, type PublicScene, type SceneContent,
} from '../app/runtime'
import { readingEdition } from '../catalog/identity'
import { supportedSceneKind } from '../catalog/metadata'
import { currentPath } from '../catalog/snapshots'
import { CorruptMediaError, mediaIssue, UnavailableAttachmentError } from '../media/native-assets'
import { abortScope, waitFor } from '../network/abort-scope'
import { albumEntry } from '../records/edition'
import type { SceneHistory } from '../records/sceneHistory'
import { beginLastRead, readViewportVisit, rememberLastRead, type ViewportHint } from '../records/storage'
import { viewportHint } from '../records/viewport'
import type { AttachmentReview } from './access'
import { viewportBinding } from './position'
import { frameInView, readingPaused, visualMedia, type ReaderAction } from './state'

export type Purchase = 'scene' | 'attachment'
export type ReaderPhase = Purchase | 'loading' | 'ready' | 'pending' | 'interrupted' | 'login' | 'retry' | 'reload'
  | 'busy' | 'limit' | 'readerMissing' | 'assets' | 'unavailable' | 'corrupt' | 'unsupported'
export type ReaderNotice = 'insufficient' | 'denied' | 'dailyLimit' | 'read' | 'decode' | 'availabilityChanged'
interface Publication { view: AlbumView; scene: PublicScene; visits?: SceneHistory }

class AttachmentCheckChanged extends Error {}

function sameCheck(previous: AttachmentReview | undefined, next: AttachmentReview) {
  return previous?.current() && previous.check.length === next.check.length &&
    previous.check.every(({ format, status }, i) => format === next.check[i].format && status === next.check[i].status)
}

export function videoAction(item: ReaderAction) {
  return !!item.video || (!!item.media && visualMedia(item.media.type) === 'video')
}

/** Hold the reservation for this reader's lifetime. A second tab never queues
 * a purchase behind another tab. AccountSession owns any dispatched receipt. */
function reserve(target: ReadingTarget, signal: AbortSignal) {
  const key = JSON.stringify(['otakuroom-reader', target.sourceAddress, target.sceneIdentity, target.sceneIpfsHash])
  return new Promise<boolean>((accept, reject) => {
    navigator.locks.request(key, { ifAvailable: true }, async lock => {
      if (!lock || signal.aborted) return accept(false)
      accept(true)
      await new Promise<void>(done => signal.addEventListener('abort', () => done(), { once: true }))
    }).catch(reject)
  })
}

function openProgress(owner: string, view: AlbumView, scene: PublicScene, signal: AbortSignal) {
  const personal = personalScope.value
  if (personal?.kind !== 'account' || personal.key !== owner) return
  const { album, source } = view
  const { sourceName: name, signedPath } = source
  const revision = accountRevision.value
  const catalog = sourceCatalogRevision.value
  const entry = albumEntry(album, scene, signedPath)
  // A final sample can outlive the component, but not its principal or
  // publication. An IPNS head can move without a catalog revision.
  const current = () => personalScope.value === personal && accountRevision.value === revision && sourceCatalogRevision.value === catalog &&
    accountState.value.status === 'signed-in' && accountState.value.userId === owner &&
    !pendingPolicy.value && previewSourceNames().includes(name) && currentPath(name, signedPath)
  return { owner, entry, binding: viewportBinding(view, scene), current, unchanged: beginLastRead(owner, entry.path, signal) }
}

function makeSession({ view, scene, visits }: Publication, owner: string) {
  const controller = new AbortController()
  const target: ReadingTarget = {
    sourceAddress: view.album.sourceName,
    sceneIdentity: scene.identity,
    sceneIpfsHash: scene.ipfsHash,
    edition: readingEdition(view.album, scene),
  }
  const progress = visits ? undefined : openProgress(owner, view, scene, controller.signal)
  return { controller, target, scene, view, owner, progress, progressReported: false, reserved: false, reported: false, attachmentShown: false }
}
type Session = ReturnType<typeof makeSession>

export function useReaderSession(props: Publication, allowSlide: (scene: PublicScene) => boolean, snapshot?: () => void) {
  const router = useRouter()
  const phase = ref<ReaderPhase>('loading')
  const notice = ref<ReaderNotice>()
  const content = shallowRef<SceneContent>()
  const review = shallowRef<AttachmentReview>()
  const attachmentCheck = computed(() => review.value?.check)
  const repairing = ref<string>()
  const receiptFailed = ref(false)
  const savingReceipt = ref(false)
  let checkpoint: ReturnType<typeof rememberLastRead>
  let pendingProgress: { session: Session; item: ReaderAction; frame: Element; hint?: ViewportHint } | undefined
  const visitToken = ref<string>()
  let confirmation: (() => Promise<void>) | undefined
  const user = computed(() => accountState.value.status === 'signed-in' ? accountState.value.userId : undefined)
  const allowed = computed(() => !pendingPolicy.value && previewSourceNames().includes(props.view.album.sourceName))
  let leaving: 'exit' | 'freeze' | undefined
  const activation = ref(0)
  const current = shallowRef<Session>()
  let intent = 0

  // A receipt can arrive before the reader finishes loading. A display
  // confirmation can also finish after this same tab has reopened the scene.
  const grants = computed(() => {
    void receiptRevision.value
    if (current.value && allowed.value && accountState.value.status === 'signed-in') {
      return accountSession.readingGrants(current.value.target)
    }
  })
  const sceneOnly = computed(() => !!grants.value?.scene && !grants.value.attachment)
  const awaitingDisplay = computed(() => !savingReceipt.value && !receiptFailed.value &&
    (grants.value?.scene === 'unseen' || grants.value?.attachment === 'unseen'))

  function cancelConsent() {
    intent++
    review.value = undefined
    if (phase.value === 'attachment') {
      notice.value = undefined
      phase.value = 'reload'
    }
  }
  function stop() {
    cancelConsent()
    current.value?.controller.abort()
    current.value = undefined
    checkpoint = undefined
    pendingProgress = undefined
    visitToken.value = undefined
    confirmation = undefined
    receiptFailed.value = savingReceipt.value = false
    content.value = undefined
    repairing.value = undefined
    notice.value = undefined
  }

  function active(session: Session) {
    return session === current.value && !session.controller.signal.aborted &&
      session.scene === props.scene && session.view === props.view && !!user.value
  }

  async function access(session: Session) {
    const scope = abortScope(15_000, session.controller.signal)
    try {
      return await waitFor(accountSession.readingAccess(session.target), scope.signal)
    } finally { scope.dispose() }
  }

  async function inspect() {
    stop()
    if (leaving || pendingPolicy.value) { phase.value = 'loading'; return }
    if (!allowed.value || !canReadScenes() || props.scene.missingPacket || !supportedSceneKind(props.scene.kind)) {
      phase.value = 'readerMissing'
      return
    }
    if (props.scene.attachmentTooLarge) { phase.value = 'limit'; return }
    if (!user.value) {
      phase.value = ['idle', 'connecting'].includes(accountState.value.status) ? 'loading' : 'login'
      return
    }
    const session = current.value = makeSession(props, user.value)
    const browse = takeBrowse(router, props.view, props.scene)
    phase.value = 'loading'
    try {
      const result = await access(session)
      if (!active(session)) return
      if (result === 'new' && browse?.current()) return await load(session, 'scene', false, browse)
      if (result === 'authorized') return load(session, 'reload')
      if (result === 'new' && allowSlide(session.scene)) return load(session, 'scene', true)
      phase.value = result === 'new' ? 'scene' : result
    } catch {
      if (active(session)) phase.value = 'retry'
    } finally { browse?.finish() }
  }

  async function refused(session: Session, error: unknown, request: Purchase | 'reload', ticket: number,
      checked?: AttachmentReview) {
    // Check the durable outcome even if the visible page failed for a different reason.
    let grant
    try { grant = await access(session) }
    catch {
      if (active(session)) phase.value = 'retry'
      return
    }
    if (!active(session)) return
    if (grant === 'pending' || grant === 'interrupted') { phase.value = grant; return }
    function offerAttachment() {
      if (ticket !== intent || !allowed.value || readingPaused() || (checked && !checked.current())) {
        phase.value = 'reload'
        return
      }
      review.value = checked
      phase.value = 'attachment'
    }
    if (error instanceof MissingAuthorization) {
      if (error.kind === 'attachment' && grant === 'authorized') return offerAttachment()
      phase.value = 'interrupted'
      return
    }
    if (request === 'attachment' && (error instanceof AttachmentCheckChanged ||
        (error instanceof PurchaseBlockedBeforeSend && checked && !checked.current()))) {
      if (grant !== 'authorized') { phase.value = 'interrupted'; return }
      if (accountSession.readingGrants(session.target)?.attachment) { phase.value = 'reload'; return }
      notice.value = 'availabilityChanged'
      return offerAttachment()
    }
    if (error instanceof UnavailableAttachmentError) { phase.value = 'unavailable'; return }
    if (error instanceof PurchaseDenied) {
      notice.value = error.code === 'not-enough-coin' ? 'insufficient'
        : error.code === 'daily-limit' ? 'dailyLimit' : 'denied'
      if (request === 'attachment' && grant === 'authorized') return offerAttachment()
      phase.value = request === 'scene' ? 'scene' : 'interrupted'
      return
    }
    const problem = mediaIssue(error)
    if (problem !== 'read' && problem !== 'decode') { phase.value = problem; return }
    notice.value = problem
    // A failure before the attachment debit (for example a balance check)
    // leaves only a scene grant. Require fresh consent for the separate cost.
    if (grant === 'authorized' && request === 'attachment' && checked &&
        !accountSession.readingGrants(session.target)?.attachment) return offerAttachment()
    phase.value = grant === 'authorized' ? 'reload' : request === 'scene' ? 'scene' : 'interrupted'
  }

  async function load(session: Session, request: Purchase | 'reload', automatic = false, browse?: BrowsePermit) {
    if (!active(session) || !allowed.value || (request !== 'reload' && readingPaused())) {
      if (active(session)) phase.value = 'retry'
      return
    }
    const { signal } = session.controller
    const ticket = ++intent
    const expected = review.value
    review.value = undefined
    let checked: AttachmentReview | undefined
    const beforeSend = () => {
      signal.throwIfAborted()
      if (!active(session) || !allowed.value || (request !== 'reload' &&
          (ticket !== intent || readingPaused() || (automatic && !allowSlide(session.scene)) || (browse && !browse.current())))) {
        throw Error('Reading permission changed.')
      }
    }
    phase.value = 'loading'
    notice.value = undefined
    try {
      if (!session.reserved) {
        session.reserved = await reserve(session.target, signal)
        if (!active(session)) return
        if (!session.reserved) { phase.value = 'busy'; return }
      }
      beforeSend()
      const data = await loadSceneContent(session.scene, signal, request, beforeSend, undefined, next => {
        beforeSend()
        checked = next
        // Reaching this point means the verified directory has been probed,
        // but no attachment authorization or protected read has been attempted.
        if (request === 'attachment' && !sameCheck(expected, next)) throw new AttachmentCheckChanged()
      })
      if (!active(session)) return
      if (!data.actions.length) throw new CorruptMediaError()
      content.value = data
      phase.value = 'ready'
    } catch (error) {
      if (active(session)) await refused(session, error, request, ticket, checked)
    }
  }

  function confirm(kind: Purchase) {
    if (phase.value !== kind || !current.value || !allowed.value || readingPaused() ||
        accountState.value.status !== 'signed-in' || accountState.value.coin === undefined) return
    void load(current.value, kind)
  }

  function retry() {
    if ((phase.value === 'reload' || phase.value === 'attachment') && current.value) {
      return void load(current.value, 'reload')
    }
    if (phase.value === 'busy' || phase.value === 'retry') void inspect()
  }

  async function repair(item: ReaderAction) {
    const session = current.value
    const original = content.value
    if (!session || !original?.actions.includes(item) || repairing.value || !allowed.value) return
    repairing.value = item.id
    let replacement: ReaderAction
    try {
      const result = await loadSceneContent(session.scene, session.controller.signal, 'reload', undefined, item.id)
      const repaired = result.actions.find(page => page.id === item.id)
      if (!repaired || result.layout !== original.layout) throw new CorruptMediaError()
      replacement = repaired
    } catch (error) {
      replacement = { id: item.id, label: item.label, path: item.path, problem: mediaIssue(error) }
    }
    if (!active(session)) return
    repairing.value = undefined
    content.value = { ...original, actions: original.actions.map(page => page === item ? replacement : page) }
  }

  async function saveReceipt(save: () => Promise<void>) {
    // Preserve the exact grants visible at presentation. The retry button
    // never reads content or starts a new authorization.
    confirmation = save
    savingReceipt.value = true
    try {
      await save()
      if (confirmation !== save) return
      receiptFailed.value = savingReceipt.value = false
      confirmation = undefined
    } catch {
      if (confirmation !== save) return
      receiptFailed.value = true
      savingReceipt.value = false
    }
  }

  function retryReceipt() {
    if (confirmation && receiptFailed.value && !savingReceipt.value && allowed.value) void saveReceipt(confirmation)
  }

  function presentedScene(session: Session, item: ReaderAction, frame: Element) {
    const scene = content.value
    if (!active(session) || !allowed.value || !scene?.actions.includes(item) || item.problem) return
    // A still in a video scene cannot confirm delivery or replace a displayed clip's position.
    if ((scene.layout === 'video' || session.scene.kind === 2) && !videoAction(item)) return
    if (frameInView(frame)) return scene
  }

  // Account state can render before the identity command settles its personal scope.
  // Bind a visit at the first verified owner without reopening or restarting its reader.
  function bindProgress(session: Session) {
    if (!session.progress && !session.progressReported && !props.visits &&
        active(session) && user.value === session.owner && allowed.value) {
      session.progress = openProgress(session.owner, session.view, session.scene, session.controller.signal)
    }
    return session.progress
  }

  function savedViewport() {
    const session = current.value
    const visit = session && bindProgress(session)
    if (!session || !active(session) || !content.value || session.reported || !visit?.current()) return
    return readViewportVisit(visit.owner, visit.entry.path, session.view.album, visit.binding, visit.unchanged)
  }

  // Position callbacks only patch the admitted visit. They never present a
  // receipt, start a read or create a record for a hidden or failed page.
  function progress(item: ReaderAction, frame: Element, hint: ViewportHint) {
    const session = current.value
    const pending = pendingProgress
    const personal = personalScope.value
    if (pending && session && pending.session === session && user.value === session.owner &&
        (!personal || personal.kind === 'account' && personal.key === session.owner) &&
        pending.item === item && pending.frame === frame && item.id === hint.action &&
        presentedScene(session, item, frame)) {
      const sample = viewportHint(hint)
      if (sample) pending.hint = sample
    }
    if (checkpoint && session?.reported && item.id === hint.action && presentedScene(session, item, frame)) {
      if (leaving) checkpoint.update(hint, leaving)
      else checkpoint.update(hint)
    }
  }

  function recordProgress(session: Session, item: ReaderAction, frame: Element, hint?: ViewportHint) {
    if (props.visits) return
    const pending = pendingProgress
    const previous = pending && pending.session === session && pending.item === item &&
      pending.frame === frame ? pending.hint : undefined
    const sample = hint?.action === item.id ? viewportHint(hint) : undefined
    const latest = sample ?? previous
    const visit = bindProgress(session)
    if (!visit) {
      // Keep at most the current visible sample in memory. Recheck presentation
      // after the same owner is confirmed; it must still be this reader and visible.
      if (!personalScope.value && user.value === session.owner) {
        pendingProgress = { session, item, frame, hint: latest }
      }
      return
    }
    pendingProgress = undefined
    if (!session.progressReported) {
      session.progressReported = true
      const { owner, entry, binding, current, unchanged } = visit
      checkpoint = rememberLastRead(owner, entry, session.view.album, {
        binding, current, unchanged, hint: latest,
      })
      visitToken.value = checkpoint?.token
    } else if (hint && hint.action === item.id) checkpoint?.update(hint)
  }

  function visible(item: ReaderAction, frame: Element, hint?: ViewportHint) {
    const session = current.value
    if (!session || !user.value) return
    const scene = presentedScene(session, item, frame)
    if (!scene) return
    const attachment = scene.layout === 'attachment' || videoAction(item)
    recordProgress(session, item, frame, hint)

    // Reading history leaves normal progress alone. Delivery still needs
    // confirmation for this exact edition, including paid attachments.
    if (session.reported && (!attachment || session.attachmentShown)) return
    const kind = attachment ? undefined : 'scene'
    session.reported = true
    session.attachmentShown = attachment
    void saveReceipt(accountSession.displayConfirmation(session.target, kind))
    return true
  }

  watch(personalScope, personal => {
    const session = current.value
    if (!session) return
    if (personal && (personal.kind !== 'account' || personal.key !== session.owner)) {
      pendingProgress = undefined
      return
    }
    if (!personal) return
    // The records store must finish its synchronous owner reset before a new visit captures its baseline.
    void nextTick(() => {
      if (personalScope.value !== personal || current.value !== session || !bindProgress(session)) return
      const pending = pendingProgress
      pendingProgress = undefined
      if (pending?.session === session && presentedScene(session, pending.item, pending.frame))
        recordProgress(session, pending.item, pending.frame, pending.hint)
    })
  }, { flush: 'sync' })
  watch([accountRevision, sourceCatalogRevision], stop, { flush: 'sync' })
  // Watch getters only. A shallow source in this tuple would force a complete
  // reload whenever the same user receives a new balance.
  watch([() => props.scene, () => props.view, () => accountRevision.value, () => sourceCatalogRevision.value,
    () => accountState.value.status, user, activation], inspect, { immediate: true })
  watch(pendingPolicy, pending => {
    if (pending) cancelConsent()
    else if (!current.value && !leaving) activation.value++
  })
  const life = new AbortController()
  function snapshotBeforeSceneChange() {
    if (leaving) return
    // The current scene may disappear before its queued history edit runs.
    // Reuse the exact visit's tab-local exit hint; the new scene owns its grant.
    leaving = 'exit'
    try { snapshot?.() }
    finally { leaving = undefined }
  }
  function leave(event?: PageTransitionEvent) {
    leaving = event?.persisted ? 'freeze' : 'exit'
    // A child pagehide listener can run after stop has discarded its visit.
    // Sample the still-visible frame before tearing down the reader.
    try { snapshot?.() }
    finally {
      stop()
      phase.value = 'loading'
    }
  }
  window.addEventListener('pagehide', leave, { signal: life.signal })
  window.addEventListener('pageshow', () => {
    if (!leaving) return
    leaving = undefined
    // A fast history restore may hide and reveal in one event-loop turn.
    // A monotonically changing activation survives Vue's batched updates.
    activation.value++
  }, { signal: life.signal })
  onScopeDispose(() => { life.abort(); leave() })
  return {
    phase, content, notice, allowed, repairing, confirm, retry, repair, visible, progress, cancelConsent, visitToken, savedViewport,
    snapshotBeforeSceneChange,
    receiptFailed, savingReceipt, retryReceipt, awaitingDisplay, sceneOnly, attachmentCheck,
  }
}
