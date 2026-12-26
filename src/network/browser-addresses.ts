import { peerIdFromString } from '@libp2p/peer-id'
import { isPrivate } from '@libp2p/utils'
import { multiaddr, type Multiaddr } from '@multiformats/multiaddr'
import { base64url } from 'multiformats/bases/base64'
import { decode as decodeMultihash } from 'multiformats/hashes/digest'
import { sha256 } from 'multiformats/hashes/sha2'

function validCertificatePin(value: string) {
  const hash = decodeMultihash(base64url.decode(value))
  return hash.code === sha256.code && hash.size === 32 && hash.bytes.length === 34 &&
    base64url.encode(hash.bytes) === value
}

function validDnsName(value: string) {
  const name = value.replace(/\.$/, '')
  return name.length <= 253 && name.split('.').every(label => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(label))
}

function validTlsName(value: string) {
  return validDnsName(value) && /\.[a-z][a-z0-9-]*\.?$/i.test(value) && !/\.localhost\.?$/i.test(value)
}

function browserTransport(addr: Multiaddr, requirePinPair: boolean) {
  const parts = addr.getComponents()
  const stack = parts.map(p => p.name).join(',')
  const [host, socket, , name, current, next] = parts
  const port = Number(socket?.value)
  if (!Number.isInteger(port) || port < 1 || port > 65535) return

  if (/^(ip4|ip6|dns|dns4|dns6),tcp,(wss|tls,(sni,)?ws)(,p2p)?$/.test(stack)) {
    if (host.name.startsWith('dns') && !validTlsName(host.value!)) return
    // With explicit SNI the browser uses that name as its actual URL host.
    if (name?.name === 'sni' ? !validTlsName(name.value!) : !host.name.startsWith('dns')) return
    return 'wss'
  }

  if (!/^(ip4|ip6|dns|dns4|dns6),udp,quic-v1,webtransport(,certhash){1,2}(,p2p)?$/.test(stack)) return
  if (host.name.startsWith('dns') && !validDnsName(host.value!)) return
  // Public providers can use a single WT certificate. Pin and account routes
  // must carry two distinct SHA-256 hashes for certificate rotation.
  if (requirePinPair && (next?.name !== 'certhash' || current.value === next.value ||
      !validCertificatePin(current.value!) || !validCertificatePin(next.value!))) return
  return 'wt'
}

export function denyPublicDial(addr: Multiaddr) {
  return isPrivate(addr) || !browserTransport(addr, false)
}

export function browserAddresses(peer: ReturnType<typeof peerIdFromString>, values: (string | Multiaddr)[], requirePinPair = true) {
  const wss = new Map<string, Multiaddr>()
  const wt = new Map<string, Multiaddr>()
  for (const value of values) {
    try {
      const addr = multiaddr(value)
      const transport = browserTransport(addr, requirePinPair)
      if (!transport) continue
      const suffix = addr.getComponents().at(-1)!
      const hasPeer = suffix.name === 'p2p'
      if (hasPeer && !peer.equals(peerIdFromString(suffix.value!))) continue
      const group = transport === 'wss' ? wss : wt
      const route = hasPeer ? addr : addr.encapsulate('/p2p/' + peer.toString())
      group.set(route.toString(), route)
    } catch { /* Ignore unsupported advertisements, never weaken the transport. */ }
  }
  // libp2p tries addresses serially for up to six seconds each. Reserve time
  // for WT on mixed records, even if several WSS announcements have gone stale.
  const sockets = [...wss.values()]
  return wt.size ? [...sockets.slice(0, 2), ...wt.values()] : sockets
}
