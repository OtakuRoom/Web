import { peerIdFromString } from '@libp2p/peer-id'
import { base36 } from 'multiformats/bases/base36'

/** Use one IPNS identity across configured sources, signed metadata and links. */
export function canonicalSource(value: string): string {
  return peerIdFromString(value.replace(/^\/ipns\//, '')).toCID().toString(base36)
}
