import { shallowRef, watch } from 'vue'
import { accountRevision, accountSession, accountState, configurePersonalAccount, installAccountAdapter, observeInvitationRules } from '../account/browser'
import { observeChatPolicy } from '../chat/provider'
import { canonicalSource } from '../catalog/identity'
import { decodeSourcePolicy, type CatalogSources, type SourcePolicy } from '../catalog/policy'
import { verifiedPublicationPaths } from '../catalog/snapshots'
import { buildCatalog, customSources, fixedSources, hydratingSubscriptions } from '../catalog/subscriptions'
import type { PublicationReader } from '../catalog/publications'
import type { NetworkClient } from '../network/client'
import { waitFor } from '../network/abort-scope'

function names(input?: string): readonly string[] {
  const keys = new Set<string>()
  for (const value of input?.split(',') ?? []) {
    try { keys.add(canonicalSource(value)) } catch { /* Ignore invalid preview entries. */ }
  }
  return [...keys]
}

function mode() {
  const preview = names(import.meta.env.VITE_PREVIEW_SOURCES)
  const isolated = import.meta.env.VITE_PREVIEW_ISOLATED === 'true'
  const metadata = import.meta.env.VITE_PUBLIC_METADATA_ONLY === 'true'
  const test = import.meta.env.VITE_NATIVE_CODEC_TEST === 'true'
  const peers: string[] = (import.meta.env.VITE_PREVIEW_PEERS ?? '').split(',').map((s: string) => s.trim()).filter(Boolean)
  const operation = import.meta.env.VITE_TEST_OPERATION
  const disabled = { production: false, account: false, read: false, metadata: false, preview: [], network: {} }
  if (import.meta.env.VITE_NATIVE_CODEC_PRODUCTION === 'true') {
    if (test || isolated || metadata || peers.length || operation || import.meta.env.VITE_PREVIEW_SOURCES ||
        import.meta.env.VITE_PREVIEW_SERVER) return disabled
    return { ...disabled, production: true, account: true, read: true }
  }
  if (!preview.length) return disabled
  if (!isolated) return { ...disabled, account: !metadata, metadata, preview }
  if (metadata || !operation || !peers.length || !peers.every(peer => peer.startsWith('/ip4/127.0.0.1/'))) return disabled
  try {
    const network = { isolated: true, bootstrapAddresses: peers, isolatedOperationName: canonicalSource(operation) }
    return { ...disabled, account: true, read: test, network, preview }
  } catch { return disabled }
}

const build = mode()
export const isProductionReading = () => build.production
export const isPublicMetadataOnly = () => build.metadata
export const canReadScenes = () => build.read
export const currentPolicy = shallowRef<SourcePolicy>()
export const sourceCatalogRevision = shallowRef(0)
export const pendingPolicy = shallowRef(false)
const catalog = shallowRef<CatalogSources>()
let transport: Promise<NetworkClient> | undefined
let publications: Promise<PublicationReader> | undefined
let refreshing: Promise<void> | undefined
let startup: Promise<void> | undefined

export function previewSourceNames(group: keyof CatalogSources = 'all'): readonly string[] {
  if (pendingPolicy.value) return []
  if (build.production) return catalog.value?.[group] ?? []
  if (group !== 'all') return []
  return fixedSources.value?.filter(name => build.preview.includes(name)) ?? build.preview
}

export function requireSource(name: string) {
  if (!previewSourceNames().includes(name)) throw Error('Source is outside the current signed catalog.')
}

type SubscriptionGrid = (eligible: readonly string[], revised: boolean) => ReadonlyMap<string, string> | undefined
let grid: SubscriptionGrid | undefined
let membership: { revision: number; paths?: ReadonlyMap<string, string>; publicPaths?: ReadonlyMap<string, string> } | undefined

export function bindSubscriptionGrid(select: SubscriptionGrid, signal: AbortSignal) {
  grid = select
  signal.addEventListener('abort', () => { if (grid === select) grid = undefined }, { once: true })
}

export function retainedSubscriptions(revision: number) {
  return membership?.revision === revision ? membership.paths : undefined
}

// Only a verified public head can survive this exact custom-membership revision.
export function retainedPublications(revision: number) {
  return membership?.revision === revision ? membership.publicPaths : undefined
}

function publish(policy?: SourcePolicy, previousCustom?: readonly string[]) {
  // The App uses Unknown without a trusted location. Browser locale is not a country.
  const next = policy && buildCatalog(policy, 'Unknown')
  const previous = catalog.value
  const samePublicPolicy = previousCustom !== undefined && hydratingSubscriptions() && policy && currentPolicy.value === policy && !pendingPolicy.value
  catalog.value = next
  currentPolicy.value = policy
  const changed = previous && (!next || next.all.length !== previous.all.length ||
    previous.all.some((key, i) => key !== next.all[i]))
  // Decide once before either synchronous observer invalidates its evidence.
  // Only the custom-list watcher can republish the same verified policy.
  let paths: ReadonlyMap<string, string> | undefined
  if (previousCustom && grid && next && build.production && !pendingPolicy.value) {
    const subscribed = new Set([...next.official, ...previousCustom])
    paths = grid(next.all.filter(name => subscribed.has(name)), !!changed)
  }
  if (changed) {
    if (!next) accountSession.revokeReadingGrants?.()
    else for (const key of previous.all) if (!next.all.includes(key)) accountSession.revokeReadingGrants?.(key)
    const publicPaths = samePublicPolicy && previous && next && build.production
      ? verifiedPublicationPaths([...next.official, ...next.great].filter(name => previous.all.includes(name))) : undefined
    if (paths || publicPaths) membership = { revision: sourceCatalogRevision.value + 1, paths, publicPaths }
    try { sourceCatalogRevision.value++ }
    finally { membership = undefined }
  }
  pendingPolicy.value = false
}

watch([customSources, fixedSources], ([, fixed], [previous, oldFixed]) => {
  if (currentPolicy.value) publish(currentPolicy.value, !fixed && !oldFixed ? previous : undefined)
}, { flush: 'sync' })

function operation(body: Uint8Array | 'pending' | undefined) {
  if (!build.production) return observeInvitationRules(body)
  if (body === 'pending') {
    observeChatPolicy(undefined)
    pendingPolicy.value = true
    currentPolicy.value = undefined
    observeInvitationRules(body)
    return
  }
  try {
    const policy = body ? decodeSourcePolicy(body) : undefined
    observeInvitationRules(body)
    publish(policy)
    observeChatPolicy(body)
  } catch (error) {
    observeChatPolicy(undefined)
    observeInvitationRules(undefined)
    publish()
    throw error
  }
}

// Use the browser's secure connections. Leave proxy and traffic settings to
// the system so the page never needs proxy credentials or a listening port.
// Views retry failed reads locally because resetting this client would affect other requests in the tab.
export function network() {
  if (!build.account && !build.metadata) throw Error('Network is not configured.')
  transport ??= import('../network/client').then(({ NetworkClient }) => {
    const client = new NetworkClient(build.network)
    if (build.account) client.observeOperation(operation)
    watch([accountRevision, sourceCatalogRevision], () => client.clearMediaCache(), { flush: 'sync' })
    return client
  }).catch(error => {
    transport = undefined
    throw error
  })
  return transport
}

export async function loadSourceNames(signal: AbortSignal, refresh = false) {
  signal.throwIfAborted()
  if (build.production && (refresh || !currentPolicy.value)) {
    // One signed head is shared by the account, search and gallery. Its observer
    // owns invalidation even when a prior read fails after a newer one succeeds.
    refreshing ??= network().then(client => client.readOperation()).then(() => {
      if (!currentPolicy.value) throw Error('No verified source catalog.')
    }).finally(() => { refreshing = undefined })
    await waitFor(refreshing, signal)
    signal.throwIfAborted()
  }
  return previewSourceNames()
}

export function initializeConfiguredAccount(retry = false) {
  if (retry && (['error', 'creation-uncertain'].includes(accountState.value.status) ||
      (accountState.value.status === 'signed-out' && !accountSession.canSignIn))) startup = undefined
  startup ??= (async () => {
    configurePersonalAccount(build.account)
    if (build.account) {
      try {
        const [client, { UserAccountClient }] = await Promise.all([network(), import('../network/user-account')])
        installAccountAdapter(new UserAccountClient(client))
      } catch { /* Session reports unavailable transport without creating a replacement account. */ }
    }
    await accountSession.start()
  })()
  return startup
}

async function openPublications() {
  const [client, { createPublicationReader }, codec] = await Promise.all([
    network(), import('../catalog/publications'),
    (import.meta.env.VITE_NATIVE_CODEC_PRODUCTION === 'true' || import.meta.env.VITE_NATIVE_CODEC_TEST === 'true') &&
      build.read ? import('../media/native-scene') : undefined,
  ])
  const reader = createPublicationReader(client, codec && {
    decodeScenePackets: codec.decodeScenePackets,
    ...build.production ? { sourceAllowed: (key: string) => previewSourceNames().includes(key) }
      : { nativeTestSourceNames: previewSourceNames() },
  })
  watch([accountRevision, sourceCatalogRevision], () => reader.clearArtwork(), { flush: 'sync' })
  return reader
}

export function publicationReader() {
  publications ??= openPublications().catch(error => {
    publications = undefined
    throw error
  })
  return publications
}

globalThis.window?.addEventListener('pagehide', () => {
  void publications?.then(reader => reader.clearArtwork()).catch(() => {})
  void transport?.then(client => client.stop()).catch(() => {})
})
