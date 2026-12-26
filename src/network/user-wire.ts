import { peerIdFromString } from '@libp2p/peer-id'
import { multiaddr, type Multiaddr } from '@multiformats/multiaddr'
import { base64url } from 'multiformats/bases/base64'
import { decode as decodeMultihash } from 'multiformats/hashes/digest'
import { sha256 } from 'multiformats/hashes/sha2'
import { p2p } from '../content/schema/user.static.js'

export const userProtocol = '/otaku-room/user-web/1.0.0'
// Same publisher identity as the native app; never use a source/link-supplied endpoint.
export const officialOperation = '/ipns/k51qzi5uqu5djoqaebkzgrn2c2j1zzystvbiaubc5uvqtk0wfe489wt3kwx0r9'
export const maxUserMessage = 256 * 1024

function validCertificatePin(value: string) {
  const hash = decodeMultihash(base64url.decode(value))
  return hash.code === sha256.code && hash.size === 32 && hash.bytes.length === 34 &&
    base64url.encode(hash.bytes) === value
}

function validDnsName(value: string) {
  const name = value.replace(/\.$/, '')
  return name.length <= 253 && name.split('.').every(label => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(label))
}

export function operationEndpoint(bytes: Uint8Array) {
  const { userServer } = p2p.Operation.decode(bytes)
  if (!userServer?.webPeerId) throw Error('No Web user server is advertised.')
  const peer = peerIdFromString(userServer.webPeerId)
  if (peer.type === 'url' || (userServer.peerId && peer.equals(peerIdFromString(userServer.peerId)))) {
    throw Error('Expected an independent Web user server peer.')
  }
  const addresses = webTransportAddresses(peer, userServer.webPeerAddrs ?? [])
  if (!addresses.length) throw Error('The Web user server has no browser WebTransport address.')
  return { peer, addresses }
}

export function webTransportAddresses(peer: ReturnType<typeof peerIdFromString>, values: (string | Multiaddr)[]) {
  const addresses: Multiaddr[] = []
  for (const value of values) {
    try {
      const addr = multiaddr(value)
      const parts = addr.getComponents()
      if (!/^(ip4|ip6|dns|dns4|dns6),udp,quic-v1,webtransport,certhash,certhash(,p2p)?$/.test(parts.map(p => p.name).join(','))) continue
      const [host, udp, , , current, next, suffix] = parts
      const port = Number(udp.value)
      if (!Number.isInteger(port) || port < 1 || port > 65535) continue
      if (host.name.startsWith('dns') && !validDnsName(host.value!)) continue
      // Both pins for certificate rotation must be distinct SHA-256 multihashes.
      if (current.value === next.value || !validCertificatePin(current.value!) || !validCertificatePin(next.value!)) continue
      if (suffix && !peer.equals(peerIdFromString(suffix.value!))) continue
      addresses.push(suffix ? addr : addr.encapsulate('/p2p/' + peer.toString()))
    } catch { /* Ignore unsupported advertisements, never weaken the transport. */ }
  }
  return addresses
}

export function frameRequest(method: string, bytes: Uint8Array): Uint8Array {
  const name = new TextEncoder().encode(method)
  if (!/^[a-z][a-z_]*$/.test(method) || name.length > 64 || bytes.length > maxUserMessage) throw RangeError('Invalid user request size.')
  const frame = new Uint8Array(8 + name.length + bytes.length)
  const lengths = new DataView(frame.buffer)
  lengths.setUint32(0, name.length)
  frame.set(name, 4)
  lengths.setUint32(4 + name.length, bytes.length)
  frame.set(bytes, 8 + name.length)
  return frame
}

export async function readReply(stream: AsyncIterable<{byteLength:number; subarray():Uint8Array}>): Promise<Uint8Array> {
  const header = new Uint8Array(4)
  let at = 0
  let body: Uint8Array | undefined
  for await (const chunk of stream) {
    if (body && chunk.byteLength > body.length - (at - 4) || chunk.byteLength > maxUserMessage + 4) throw Error('Oversized user reply.')
    const bytes = chunk.subarray()
    let pos = 0
    if (!body) {
      pos = Math.min(4 - at, bytes.length)
      header.set(bytes.subarray(0, pos), at)
      at += pos
      if (at < 4) continue
      const length = new DataView(header.buffer).getUint32(0)
      if (length > maxUserMessage) throw Error('Oversized user reply.')
      body = new Uint8Array(length)
    }
    if (bytes.length - pos > body.length - (at - 4)) throw Error('Unexpected bytes after user reply.')
    body.set(bytes.subarray(pos), at - 4)
    at += bytes.length - pos
  }
  if (!body || at !== body.length + 4) throw Error('Incomplete user reply.')
  return body
}

export interface UserChannel {
  request(method: string, bytes: Uint8Array, signal?: AbortSignal, beforeSend?: () => void): Promise<Uint8Array>
}
