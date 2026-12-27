import { peerIdFromString } from '@libp2p/peer-id'
import { isPrivate } from '@libp2p/utils'
import { multiaddr, type Multiaddr } from '@multiformats/multiaddr'
import { base64url } from 'multiformats/bases/base64'
import { decode } from 'multiformats/hashes/digest'
import { sha256 } from 'multiformats/hashes/sha2'

type Peer = ReturnType<typeof peerIdFromString>

function dnsHost(host: string) {
  const name = host.toLowerCase().replace(/\.$/, '')
  const labels = name.split('.')
  // A numeric DNS label can become a loopback IP when parsed as a browser URL.
  return name.length <= 253 && labels.length > 1 && !name.endsWith('.localhost') &&
    /^[a-z]/.test(labels.at(-1)!) && !/^0x[0-9a-f]+$/.test(labels.at(-1)!) &&
    labels.every(label => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label))
}

function certificate(hash: string) {
  const digest = decode(base64url.decode(hash))
  return digest.code === sha256.code && digest.size === 32 && digest.bytes.length === 34 &&
    base64url.encode(digest.bytes) === hash
}

// Validate every component, including the destination a browser actually uses
// for TLS with SNI. Never follow a relay or append an unverified peer suffix.
function route(address: Multiaddr, rotationRequired: boolean) {
  const parts = address.getComponents()
  const last = parts.at(-1)
  const peer = last?.name === 'p2p' ? last.value : undefined
  const [host, socket, ...protocols] = peer ? parts.slice(0, -1) : parts
  if (!host?.value || !socket?.value || !/^\d+$/.test(socket.value)) return
  const port = Number(socket.value)
  if (port < 1 || port > 65535) return
  const dns = ['dns', 'dns4', 'dns6'].includes(host.name)
  if (dns ? !dnsHost(host.value) : host.name !== 'ip4' && host.name !== 'ip6') return

  const stack = protocols.map(component => component.name).join('/')
  if (socket.name === 'tcp') {
    if (stack === 'tls/sni/ws') {
      if (!dnsHost(protocols[1].value ?? '')) return
    } else if (!dns || (stack !== 'tls/ws' && stack !== 'wss')) return
    return {type: 'wss', peer}
  }

  if (socket.name !== 'udp' || !/^quic-v1\/webtransport(\/certhash){1,2}$/.test(stack)) return
  const pins = protocols.slice(2).map(part => part.value!)
  if (rotationRequired && (pins.length !== 2 || pins[0] === pins[1])) return
  if (!pins.every(certificate)) return
  return {type: 'wt', peer}
}

export function denyPublicDial(address: Multiaddr) {
  try {
    return isPrivate(address) || !route(address, false)
  } catch {
    // Malformed peer advertisements may fail at any component decoder.
    return true
  }
}

export function denyIsolatedDial(address: Multiaddr) {
  try {
    const host = address.getComponents()[0]
    return host?.name !== 'ip4' || host.value !== '127.0.0.1' || route(address, false)?.type !== 'wt'
  } catch {
    // Local fixtures still require a real certificate-bound WebTransport address.
    return true
  }
}

export function browserAddresses(peer: Peer, values: (string | Multiaddr)[], requirePinPair = true) {
  const sockets = new Map<string, Multiaddr>()
  const datagrams = new Map<string, Multiaddr>()
  for (const item of values) {
    try {
      const address = multiaddr(item)
      const parsed = route(address, requirePinPair)
      if (!parsed || (parsed.peer && !peer.equals(peerIdFromString(parsed.peer)))) continue
      const bound = parsed.peer ? address : address.encapsulate('/p2p/' + peer)
      const group = parsed.type === 'wss' ? sockets : datagrams
      group.set(bound.toString(), bound)
    } catch {
      // A bad multiaddr, certificate or peer ID disqualifies just this candidate.
    }
  }
  // Serial WSS attempts must leave room for the certificate rotation pair.
  const preferred = [...sockets.values()]
  if (datagrams.size === 0) return preferred
  return preferred.slice(0, 2).concat([...datagrams.values()])
}
