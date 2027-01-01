// In-memory substitute for transport and native payloads. No peer, gateway or account leaves the page.
import { CID } from 'multiformats/cid'
import { sha256 } from 'multiformats/hashes/sha2'
import { album, p2p } from '../../../src/content/schema/publication.static.js'
import { album as access } from '../../../src/content/schema/scene-access.static.js'
import { p2p as policy, user } from '../../../src/content/schema/user.static.js'
import type { Issue } from '../app-catalog'
import { illustration } from './poster'

const text = new TextEncoder()
const bytes = (image: string) => Uint8Array.from(atob(image), c => c.charCodeAt(0))
const cid = async (body: Uint8Array) => CID.createV1(0x55, await sha256.digest(body)).toString()
const formats = [[288, 360], [448, 252], [264, 396], [320, 320], [384, 288]]
const titles = ['清晨的第一封信', '退潮的时间', '等待风来', '经过那座桥', '邮戳里的地图', '晚霞抵达之前']
type Art = { seed: number; width: number; height: number }
type Read = { signal?: AbortSignal; maxBytes: number }

// A Hive Uint8List keyed "thumbnail", including the frame length and little-endian checksum.
function box(image: Uint8Array) {
  const data = new Uint8Array(24 + image.length)
  const view = new DataView(data.buffer)
  view.setUint32(0, data.length, true)
  data.set([1, 9, ...text.encode('thumbnail'), 5], 4)
  view.setUint32(16, image.length, true)
  data.set(image, 20)
  let crc = -1
  for (const byte of data.subarray(0, -4)) {
    crc ^= byte
    for (let i = 0; i < 8; ++i) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0)
  }
  view.setUint32(data.length - 4, ~crc, true)
  return data
}

export function localClient(issues: Issue[]) {
  const names = issues.map(item => item.manifest.sourceAddress)
  const operation = policy.Operation.encode({
    source: { official: names.slice(0, 1), great: names.slice(1, 4).concat(names.slice(6)) },
    ...(sessionStorage.getItem('test-chat') ? {
      aiServer: { agent: { baseUrl: 'https://chat.invalid/agent/' }, perChatCoinCost: 1.25 },
    } : {}),
    userServer: { inviterCoin: 2, inviteeCoin: 1, inviterFeedbackDuration: 7 },
  }).finish()
  const files = new Map<string, () => Uint8Array | Promise<Uint8Array>>()
  const published = new Map<string, string>()
  const packets = new Map<string, Set<string>>()
  const thumbnails = new Map<string, Uint8Array>()

  async function directory(item: album.IAlbumMeta, owner: string, seed: number) {
    const scenes = await Promise.all(Array.from({ length: item.sceneNum! }, async (_, i) => {
      const identity = item.identity + '-' + (i + 1)
      const ipfsHash = await cid(text.encode(identity))
      const [width, height] = formats[i % formats.length]
      const art: Art = { seed: seed + i, width, height }
      const prefix = '/ipfs/' + ipfsHash
      const selectedKind = identity === 'edition-0-1' ? Number(sessionStorage.getItem('ordinary-entry-test-kind')) : 0
      const kind = [1, 2, 3].includes(selectedKind) ? selectedKind : 0
      files.set(prefix + '/sharing_box.hive', () => box(bytes(illustration(art))))
      files.set(prefix + '/data_box.hive', () => {
        if (kind === 1 || kind === 2) {
          sessionStorage.setItem('ordinary-entry-test-special-body', 'read')
          throw Error('Synthetic special body must wait for explicit consent')
        }
        if (sessionStorage.getItem('ordinary-entry-test-body-error')) throw new DOMException('Synthetic content outage', 'NetworkError')
        return text.encode(JSON.stringify(kind === 3
          ? { layout: 'text', actions: [{ id: '0', mime: 'text/plain', bytes: btoa('A small original text for the reader.') }] }
          : { layout: 'stack', actions: [{ id: '0', bytes: illustration({ seed: art.seed, width: width * 3, height: height * 3 }) }] }))
      })
      // One immutable scene may be published by more than one source.
      const publishers = packets.get(identity) ?? new Set<string>()
      publishers.add(owner)
      packets.set(identity, publishers)
      // The decoder reads the encryption packet from its separate, private projection.
      const packet = access.SceneMeta.encode({ encryptionDataBytes: text.encode(identity) }).finish()
      return {
        identity, ipfsHash, type: kind, version: 1, actionNum: 1, thumbnailSize: { width, height },
        bookmark: titles[i] ?? ('第 ' + (i + 1) + ' 话'), $unknowns: sessionStorage.getItem('missing-packet') === identity ? [] : [packet],
      }
    }))
    return album.SceneMetaList.encode({ scenes }).finish()
  }

  async function publish(index: number) {
    const { name, description, publisherName, manifest, meta, stats } = issues[index]
    const metaBytes = bytes(meta)
    const albums = album.AlbumMetaList.decode(metaBytes).albums
    files.set(manifest.metaIpfsHash, () => metaBytes)
    files.set(manifest.extendIpfsHash, () => bytes(stats))
    for (const [i, item] of albums.entries()) {
      const key = '/ipfs/' + item.ipfsHash
      const seed = index * 29 + i
      const [width, height] = formats[seed % formats.length]
      files.set(key + '/crop_thumbnail', () => bytes(illustration({ seed, width, height })))
      files.set(key + '/scene_meta_list', () => directory(item, names[index], seed))
    }
    const record = p2p.Source.encode({
      name, description, publisherName, manifests: [manifest], publishedTimestamp: albums[0].publishedTimestamp,
      iconBytes: bytes(illustration({ seed: index, width: 256, height: 256 }, true)),
      tagIds: [...new Set(albums.flatMap(a => a.systemTagIds ?? []))],
      tags: {
        '/Z/daily': { l10nName: { 0: 'Daily life', 1: '日常', 2: '日常', 3: '日常' } },
        '/Z/journey': { l10nName: { 0: 'Travel', 1: '旅行', 2: '旅行', 3: '旅' } },
      },
      filters: [{ identity: 'journey', name: '旅行手记', code: '#journey' },
        { identity: 'long', name: '长篇精选', code: '@scene(48-0),@star(4)' }],
      giftAdvertisement: index === 0 ? { enabled: true, advertisements: [{ url: 'https://studio.example.org', weight: 1 }] } : undefined,
    }).finish()
    const path = '/ipfs/' + await cid(record)
    files.set(path, () => record)
    published.set(names[index], path)
    return path
  }

  return class LocalNetwork {
    private notify?: (data: Uint8Array | undefined) => void
    observeOperation(listener: (data: Uint8Array | undefined) => void) { this.notify = listener }
    async readOperation() {
      if (sessionStorage.getItem('policy-unavailable')) {
        this.notify!(undefined)
        throw Error('No verified synthetic catalog')
      }
      this.notify!(operation)
      return operation
    }
    async resolveName(name: string) {
      if (!names.includes(name)) throw Error('Unknown synthetic source')
      return published.get(name) ?? publish(names.indexOf(name))
    }
    async readFile(path: string, { maxBytes, signal }: Read) {
      signal?.throwIfAborted()
      const content = await files.get(path)?.()
      if (!content || content.length > maxBytes) throw RangeError(path)
      return content
    }
    async readFileRange(path: string, { offset, length, signal }: { offset: number; length: number; signal?: AbortSignal }) {
      signal?.throwIfAborted()
      const data = thumbnails.get(path) ?? await this.readFile(path, { maxBytes: 2 * 1024 ** 2, signal })
      if (offset >= data.length) thumbnails.delete(path)
      else thumbnails.set(path, data)
      return data.subarray(offset, offset + length)
    }
    async listDirectory() { return [{ name: 'sharing_box.hive' }, { name: 'data_box.hive' }] }
    clearMediaCache() { thumbnails.clear() }
    async stop() { this.clearMediaCache() }

    async peerIdentity() { return 'catalog-local-peer' }
    async openUserChannel() {
      return { request: async (method: string, wire: Uint8Array, signal?: AbortSignal, beforeSend?: () => void) => {
        signal?.throwIfAborted()
        beforeSend?.()
        const request = user.UserServerRequest.decode(wire)
        const response = (body: user.UserServerResponse.$Properties) => user.UserServerResponse.encode(body).finish()
        const purchases = Number(localStorage.getItem('test-purchases'))
        const wallet = { coinInfo: { coin: 128 - purchases },
          rewardInfo: { invitationCode: 'io2r' + 'q'.repeat(26), invitedCount: 3, hasBoundInvitationCode: false } }
        if (method === 'connect') return response({ connectResponse: { clientId: 'catalog' } })
        if (method === 'sign_in') return response({ signInResponse: {
          userId: 'test-user', signInId: request.signInRequest?.signInId || 'x'.repeat(32), ...wallet,
        } })
        if (method === 'ai_chat_ticket' && request.aiChatCostRequest && request.clientId === 'catalog') {
          return response({ connectResponse: { clientId: 't'.repeat(43) } })
        }
        if (method === 'user_detail') {
          if (sessionStorage.getItem('ordinary-entry-test-wallet-error')) throw Error('Synthetic wallet unavailable')
          if (sessionStorage.getItem('ordinary-entry-test-wallet-hold')) {
            sessionStorage.removeItem('ordinary-entry-test-wallet-hold')
            await new Promise<void>(release => Reflect.set(window, 'releaseOrdinaryEntryWallet', release))
          }
          return response({ userDetailResponse: wallet })
        }
        if (method === 'ping' && !request.pingRequest?.needUserInfo) return response({ pingResponse: {} })
        if (method === 'sign_out') return response({ signOutResponse: {} })
        if (method === 'disconnect') return response({ disconnectResponse: {} })
        const buy = request.buySceneRequest
        if (method === 'buy_scene' && buy?.sourceAddress && buy.sceneAccess === user.SceneAccess.Enum.BROWSE &&
            packets.get(new TextDecoder().decode(buy.sceneEncryptionData!))?.has(buy.sourceAddress)) {
          if (sessionStorage.getItem('ordinary-entry-test-deny')) {
            sessionStorage.setItem('ordinary-entry-test-denied-attempts', String(Number(sessionStorage.getItem('ordinary-entry-test-denied-attempts')) + 1))
            return response({ errorCode: { code: 10004 } })
          }
          localStorage.setItem('test-purchases', String(purchases + 1))
          if (sessionStorage.getItem('ordinary-entry-test-lost-receipt')) throw Error('Synthetic receipt lost after debit')
          return response({ buyResourceResponse: { costCoin: 1, costVoucher: 0, coinInfo: { coin: 127 - purchases },
            encryptionKey: '0123456789abcdef' } })
        }
        throw Error('Unexpected test account method: ' + method)
      } }
    }
  }
}
