import { computed, onScopeDispose, ref, shallowRef, watch } from 'vue'
import { accountState } from '../account/browser'
import { personalScope } from '../account/personalScope'
import { parseSceneHint, parseShare, sourceHintOf } from '../app/links'
import { retainedPublications } from '../app/connection'
import {
  currentPolicy, isProductionReading, loadAlbum, pendingPolicy, previewSourceNames,
  sourceCatalogRevision, type AlbumRating, type AlbumView, type PublicScene,
} from '../app/runtime'
import { contentKey } from '../catalog/identity'
import { currentPublication, forgetPublication, matchedPublisher, readPublication } from '../catalog/snapshots'
import { fixedSources } from '../catalog/subscriptions'
import { abortScope } from '../network/abort-scope'

interface AlbumLocation {
  cid: string
  source?: string
  scene?: string
  reading: boolean
}

/** The App's scene query selects a card. Only a scene path enters the reader. */
export function albumLocation(path: string): AlbumLocation | undefined {
  const clean = parseShare(path)
  if (!clean?.startsWith('/album/view/')) return
  const [pathname, query] = clean.split('?')
  const [, , , cid, , scene] = pathname.split('/')
  const params = new URLSearchParams(query)
  const source = sourceHintOf(clean)
  if (params.has('source') && !source) return
  return { cid, source, scene: scene ?? params.get('scene') ?? undefined, reading: !!scene }
}

export function sameAlbum(location: AlbumLocation, view: AlbumView) {
  const { album, source } = view
  const publisher = location.source ?? matchedPublisher(album.ipfsHash)
  if (album.sourceName !== source.sourceName || publisher && publisher !== album.sourceName) return false
  if (location.cid === album.ipfsHash) return true
  // The reader canonicalizes CIDv0 links to CIDv1 before returning a publication.
  try { return contentKey(location.cid) === album.ipfsHash }
  catch { return false } // An unparseable spelling cannot identify this edition.
}

// Resolve scene hints across the whole album so the grid can show just
// the matching page of cards without starting a potentially paid read.
export function sceneIndex(scenes: readonly PublicScene[]) {
  const index = new Map<string, number>()
  for (const [n, scene] of scenes.entries()) {
    if (!parseSceneHint(scene.identity) || index.has(scene.identity)) return
    index.set(scene.identity, n)
  }
  return index
}

interface Directory { view: AlbumView; index: Map<string, number>; revision: number }

export function useAlbum(path: () => string) {
  const location = computed(() => albumLocation(path()))
  const directory = shallowRef<Directory>()
  const offline = ref(!navigator.onLine)
  const suspended = ref(false)
  const slow = ref(false)
  // Report this load's outcome. A count of peers reachable from the browser
  // cannot establish whether they can deliver this edition.
  const phase = ref<'loading' | 'blocked' | 'failed' | 'ready'>('loading')
  const life = new AbortController()
  let run: AbortController | undefined

  async function open() {
    run?.abort()
    const target = location.value
    const revision = sourceCatalogRevision.value
    const fixed = fixedSources.value
    const approved = (name: string) => (!fixed || fixed.includes(name)) && previewSourceNames().includes(name)
    const previous = directory.value
    if (target && previous?.revision === revision && (target.source || matchedPublisher(previous.view.album.ipfsHash)) &&
        sameAlbum(target, previous.view) &&
        (pendingPolicy.value || approved(previous.view.source.sourceName))) return

    directory.value = undefined
    slow.value = false
    if (!target || target.source && (
      (fixed && !fixed.includes(target.source)) ||
      ((currentPolicy.value || !isProductionReading()) && !approved(target.source))
    )) {
      phase.value = 'blocked'
      return
    }

    phase.value = 'loading'
    const attempt = run = new AbortController()
    const { signal, dispose } = abortScope(90_000, attempt.signal)
    const timer = setTimeout(() => { if (!signal.aborted) slow.value = true }, 4_000)
    try {
      // loadAlbum applies publisher verdicts at the source, manifest and scene
      // reads. An unlisted album or bad link alone cannot reject a publisher.
      const cid = contentKey(target.cid)
      const view = await readPublication({ cid, source: target.source }, () => loadAlbum(cid, target.source, signal), signal)
      signal.throwIfAborted()
      if (sourceCatalogRevision.value !== revision || !approved(view.source.sourceName) || !sameAlbum(target, view)) {
        phase.value = 'blocked'
        return
      }
      const index = sceneIndex(view.scenes)
      if (!index) {
        forgetPublication(view.source.sourceName, view.source.signedPath)
        phase.value = 'blocked'
        return
      }
      directory.value = { view, index, revision }
      phase.value = 'ready'
    } catch {
      // Network, signature and decode errors all leave the directory untrusted.
      // Retry only this public read and never surface raw provider errors.
      if (!attempt.signal.aborted) phase.value = 'failed'
    } finally {
      clearTimeout(timer)
      dispose()
      if (run === attempt) slow.value = false
    }
  }

  function withdraw(name: string, signedPath: string) {
    const source = directory.value?.view.source
    if (source?.sourceName !== name || source.signedPath !== signedPath) return
    run?.abort()
    directory.value = undefined
    phase.value = 'failed'
  }

  // Another surface (including gifts) can resolve this same publisher while
  // the router keeps the album mounted across scenes.
  watch(() => {
    const source = directory.value?.view.source
    return source && !currentPublication(source) ? source : undefined
  }, source => {
    if (source) withdraw(source.sourceName, source.signedPath)
  }, { flush: 'sync' })

  function disconnect() {
    offline.value = true
    if (phase.value === 'loading') {
      run?.abort()
      phase.value = 'failed'
    }
  }
  function reconnect() {
    offline.value = false
    if (phase.value === 'failed') void open()
  }
  // Only an already verified explicit public album may survive this revision.
  // Source-less publisher choices and reader admissions still revalidate normally.
  function retains(snapshot: Directory, target: AlbumLocation, revision: number) {
    const source = snapshot.view.source
    return phase.value === 'ready' && target.source === source.sourceName && !target.reading &&
      !fixedSources.value && !pendingPolicy.value && previewSourceNames().includes(source.sourceName) &&
      retainedPublications(revision)?.get(source.sourceName) === source.signedPath &&
      currentPublication(source) && sameAlbum(target, snapshot.view)
  }
  watch(sourceCatalogRevision, revision => {
    const snapshot = directory.value
    const target = location.value
    if (snapshot && target && retains(snapshot, target, revision)) snapshot.revision = revision
  }, { flush: 'sync' })
  watch([() => location.value?.cid, () => location.value?.source, sourceCatalogRevision, fixedSources], open,
    { immediate: true })
  watch(pendingPolicy, pending => {
    if (!pending && phase.value === 'failed' && currentPolicy.value && !offline.value) void open()
  })
  const { signal } = life
  window.addEventListener('offline', disconnect, { signal })
  window.addEventListener('online', reconnect, { signal })
  window.addEventListener('pagehide', () => {
    suspended.value = true
    run?.abort()
  }, { signal })
  window.addEventListener('pageshow', event => {
    if (event.persisted) {
      suspended.value = false
      offline.value = !navigator.onLine
      void open()
    }
  }, { signal })
  onScopeDispose(() => {
    run?.abort()
    life.abort()
  })

  const current = computed(() => {
    const snapshot = directory.value
    const target = location.value
    const revision = sourceCatalogRevision.value
    if (!snapshot || !target ||
        (snapshot.revision !== revision && !retains(snapshot, target, revision)) ||
        !sameAlbum(target, snapshot.view)) return
    if (!pendingPolicy.value && !previewSourceNames().includes(snapshot.view.source.sourceName)) return
    return snapshot
  })

  // Neither the album score nor a publishing default represents readers'
  // ratings of an individual scene.
  // Reading does not authorize submitting a rating.
  // Ratings belong to the album header. Keep the issued directory intact so
  // a late response cannot restart reading or move the current selection.
  const score = shallowRef<AlbumRating>()
  let completed = false
  // The initial catalog can gain private memberships when the account settles.
  // Do not start an optional rating against that incomplete revision.
  const initializingCatalog = () => isProductionReading() && !personalScope.value &&
    ['idle', 'connecting', 'signed-in'].includes(accountState.value.status)
  const paused = () => suspended.value || pendingPolicy.value || offline.value ||
    !!location.value?.reading || initializingCatalog()
  watch([current, paused, sourceCatalogRevision], async ([snapshot, hidden], [previous, wasHidden], onCleanup) => {
    if (snapshot !== previous) score.value = snapshot?.view.album
    if (snapshot !== previous || hidden !== wasHidden) completed = false
    if (hidden || !snapshot?.view.loadRating || score.value?.rating !== undefined || completed) return
    const request = new AbortController()
    onCleanup(() => request.abort())
    try {
      const stats = await snapshot.view.loadRating(request.signal)
      if (!request.signal.aborted && !paused() && current.value === snapshot) {
        score.value = stats
        completed = true
      }
    } catch { /* A missing score leaves the directory available. */ }
  })
  return { location, current, score, phase, offline, slow, open, withdraw }
}
