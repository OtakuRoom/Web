import { peerIdFromString } from '@libp2p/peer-id'
import { base36 } from 'multiformats/bases/base36'
import { CID } from 'multiformats/cid'
import type { PublicAlbum, PublicScene } from './metadata'

/** A signed album can reuse a scene CID. Its grant is still edition-specific. */
export function readingEdition(album: PublicAlbum, scene: PublicScene) {
  return JSON.stringify([album.identity, album.signer ?? '', album.ipfsHash, album.version, scene.version, scene.kind])
}

/** Canonical keys are shared by Operation, subscriptions, signed manifests and links. */
export function canonicalSource(input: string): string {
  const name = input.trim().replace(/^\/ipns\//, '')
  if (!/^[a-z0-9]{1,256}$/i.test(name)) throw Error('Invalid IPNS name.')
  const peer = peerIdFromString(name)
  if (peer.type === 'url') throw Error('An IPNS key is required.')
  return peer.toCID().toString(base36)
}

/** Only immutable files and directories validated by the block reader can be published. */
export function contentKey(input: string): string {
  const name = input.replace(/^\/ipfs\//, '')
  if (name.length > 160 || name.includes('/')) throw Error('Expected an IPFS root.')
  const cid = CID.parse(name)
  const { multihash, code } = cid
  if ((code !== 0x70 && code !== 0x55) || multihash.code !== 0x12 || multihash.size !== 32) {
    throw Error('Unsupported content identifier.')
  }
  return cid.toV1().toString()
}
