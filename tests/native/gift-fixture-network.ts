// Test-only bridge: real signed local IPNS/Operation + PublicationReader, not the
// production account or deployment mode. The official production gate is unchanged.
import { shallowRef } from 'vue'
import { NetworkClient } from '../../src/network/client'
import { createPublicationReader, type PublicationReader } from '../../src/catalog/publications'
import { catalogSources, decodeSourcePolicy, type CatalogSources, type SourcePolicy } from '../../src/catalog/policy'

let network: NetworkClient | undefined
let reader: PublicationReader | undefined
let sourcePath: string | undefined
export const currentPolicy = shallowRef<SourcePolicy>()
// The standalone gift page never starts the account adapter or opens credentials.
export const initializeConfiguredAccount = async () => {}
export const sourceCatalogRevision = shallowRef(0)
export const isProductionReading = () => true // Enable the actual GiftPanel branch in this isolated UI fixture.
export function previewSourceNames(group: keyof CatalogSources = 'all'): readonly string[] {
  return currentPolicy.value ? catalogSources(currentPolicy.value,'Unknown')[group] : []
}
export async function refreshPolicy() {
  if (!network) throw Error('Fixture network is unavailable.')
  const previous = previewSourceNames()
  currentPolicy.value = decodeSourcePolicy(await network.readOperation())
  if (JSON.stringify(previous)!==JSON.stringify(previewSourceNames())) sourceCatalogRevision.value++
}
export async function initialize(bootstrapAddress: string, operationName: string) {
  network = new NetworkClient({isolated:true,bootstrapAddresses:[bootstrapAddress],isolatedOperationName:operationName})
  await network.start()
  await refreshPolicy()
  reader = createPublicationReader(network,{
    sourceAllowed:name=>previewSourceNames().includes(name),
    decodeScenePackets:()=>new Map(), // This fixture never reads or authorizes a scene.
  })
}
export async function loadSourceSummary(name: string, signal: AbortSignal) {
  if (!reader || !previewSourceNames('official').includes(name)) throw Error('Fixture Source is not currently allowed.')
  const source = await reader.readSource(name,signal)
  sourcePath = source.signedPath
  return source
}
export function evidence() { return {sourcePath,peers:network?.connectedPeers,official:previewSourceNames('official')} }
export async function close() { await network?.stop() }
