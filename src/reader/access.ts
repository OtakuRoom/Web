import { watch } from 'vue'
import { accountRevision, accountSession, accountState } from '../account/browser'
import type { ReadIntent } from '../account/session'
import {
  canReadScenes, currentPolicy, isProductionReading, loadSourceNames, network, pendingPolicy, publicationReader,
  requireSource, sourceCatalogRevision,
} from '../app/connection'
import type { PublicScene } from '../catalog/publications'
import type { AttachmentCheck } from '../media/attachments'
import { NativeAssetUnavailableError } from '../media/native-assets'
import { prepareVideo } from '../media/video-bridge'
import { videoFile } from '../media/video-range'
import { abortScope, waitFor } from '../network/abort-scope'
import type { ReaderAction, SceneLayout } from './state'

export interface SceneContent { layout: SceneLayout; actions: readonly ReaderAction[] }

export interface AttachmentReview {
  check: AttachmentCheck
  current(): boolean
}

function readiness(probes: (() => boolean)[]) {
  let valid = true
  return () => valid &&= probes.every(current => current())
}

/** Pause protected ranges until the newer signed head is verified or the reader is closed. */
function waitForPolicy(reader: AbortSignal, range: AbortSignal) {
  return new Promise<void>(resolve => {
    const stop = watch([pendingPolicy, accountRevision, sourceCatalogRevision], finish, { flush: 'sync' })
    function finish() {
      stop()
      reader.removeEventListener('abort', finish)
      range.removeEventListener('abort', finish)
      resolve()
    }
    reader.addEventListener('abort', finish, { once: true })
    range.addEventListener('abort', finish, { once: true })
  })
}

export async function loadSceneContent(scene: PublicScene, lifetime: AbortSignal, intent: Exclude<ReadIntent, 'open'> = 'scene',
    beforeSend?: () => void, retryId?: string, onAttachmentCheck?: (review: AttachmentReview) => void): Promise<SceneContent> {
  lifetime.throwIfAborted()
  if ((import.meta.env.VITE_NATIVE_CODEC_PRODUCTION !== 'true' && import.meta.env.VITE_NATIVE_CODEC_TEST !== 'true') ||
      !canReadScenes()) throw Error('Scene access is not configured for this build.')
  const principal = accountRevision.value
  async function refresh(signal: AbortSignal) {
    if (!isProductionReading()) return
    if (globalThis.navigator?.onLine === false) {
      // Reload can only use a matching in-memory grant. A failed network poll
      // here would discard that grant before an offline cache hit was possible.
      if (intent === 'reload' && currentPolicy.value && !pendingPolicy.value) return
      throw new DOMException('Reading permission requires a connection.', 'NetworkError')
    }
    await loadSourceNames(signal, true)
  }
  // The deadline includes waiting for policy, the transport and lazy chunks.
  // After startup, seeks still belong to the lifetime of the reader itself.
  const { signal, dispose } = abortScope(60_000, lifetime)
  try {
    await waitFor(refresh(signal), signal)
    const revision = sourceCatalogRevision.value
    const [reader, client, { loadNativeScene }] = await waitFor(Promise.all([
      publicationReader(), network(), import('../media/native-scene').catch(() => { throw new NativeAssetUnavailableError() }),
    ]), signal)
    const access = reader.createNativeSceneAccess(scene)

    function identity() {
      lifetime.throwIfAborted()
      if (principal !== accountRevision.value || revision !== sourceCatalogRevision.value ||
          accountState.value.status !== 'signed-in') throw Error('Reading authorization changed.')
    }

    function validate() {
      signal.throwIfAborted()
      identity()
      requireSource(access.sourceAddress)
    }

    function videoAllowed(range: AbortSignal) {
      range.throwIfAborted()
      identity()
      if (pendingPolicy.value) return waitForPolicy(lifetime, range)
      requireSource(access.sourceAddress)
    }

    validate()
    const probes: (() => boolean)[] = []
    const prepared = readiness(probes)
    const authorize = accountSession.authorizer(item => {
      validate()
      if (item.sourceAddress !== access.sourceAddress || item.sceneIdentity !== access.sceneIdentity ||
          item.sceneIpfsHash !== access.sceneIpfsHash ||
          (item.kind === 'scene' && item.packet !== access.sceneEncryptionData)) throw Error('Mismatched reading target.')
      if (intent !== 'reload' && globalThis.navigator?.onLine === false) throw Error('Offline purchase blocked.')
      beforeSend?.()
      // This guard runs again after the receipt. Rejecting presentation then
      // leaves the key and receipt in the account for a grant-only reload.
      if (item.kind === intent && !prepared()) throw Error('Video readiness changed.')
    }, intent)
    const content = await waitFor(loadNativeScene({
      access, signal, retryId: intent === 'reload' ? retryId : undefined,
      network: {
        async readFile(path, options) {
          validate()
          const bytes = await client.readFile(path, options)
          validate()
          return bytes
        },
        async listDirectory(path, options) {
          validate()
          const entries = await client.listDirectory(path, options)
          validate()
          return entries
        },
      },
      async authorize(item, requestSignal) {
        // A scene receipt can reveal a separate attachment. Merely discovering
        // it must not trigger a second policy poll or authorize another debit.
        if (item.kind === 'attachment' && intent === 'attachment') await refresh(requestSignal ?? signal)
        validate()
        // Bind the grant to the catalog's verified album, never to a decoder hint.
        const result = await authorize({ ...item, edition: access.edition }, requestSignal ?? signal)
        validate()
        return result
      },
      onAttachmentCheck(check) {
        validate()
        onAttachmentCheck?.({ check, current: prepared })
      },
      video: {
        async prepare(type) {
          const current = await prepareVideo(signal, type)
          // The general scene probe is superseded by the per-format checks.
          if (type || intent === 'scene') probes.push(current)
        },
        // Only startup has a 60 second budget. Later seeks use the reader lifetime.
        open: (path, size, type) => videoFile(client, videoAllowed, path, size, type),
      },
    }), signal)
    validate()
    return content
  } finally { dispose() }
}
