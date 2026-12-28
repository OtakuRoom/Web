import protobuf from 'protobufjs/minimal.js'
import { album } from '../../src/content/schema/publication.static.js'
import { user } from '../../src/content/schema/user.static.js'
import type { localClient } from './app-art/network'

declare function readTestRange(offset: number, length: number): Promise<string>
interface Clip { path: string; cid: string; size: number; source: string; attachmentScene?: string }
type Catalog = ReturnType<typeof localClient>

// Extend the signed catalog fixture at its transport boundary. The reader still
// resolves the attachment tree, requests both grants and opens the worker stream.
export function withVideo(CatalogClient: Catalog, clip: Clip) {
  return class extends CatalogClient {
    override async readFile(...args: Parameters<InstanceType<Catalog>['readFile']>) {
      const bytes = await super.readFile(...args)
      if (!args[0].endsWith('/scene_meta_list')) return bytes
      // Preserve the private authorization packets that the public projection omits.
      const reader = protobuf.Reader.create(bytes)
      reader.discardUnknown = false
      const list = album.SceneMetaList.decode(reader)
      if (clip.attachmentScene) {
        const scene = list.scenes.find(item => item.identity === clip.attachmentScene)
        if (scene) scene.type = album.SceneType.Enum.ATTACHMENT
      } else list.scenes[0].type = album.SceneType.Enum.VIDEO
      return album.SceneMetaList.encode(list).finish()
    }

    async statFile(path: string) {
      if (path !== clip.path || !localStorage.getItem('buy_attachment')) throw Error('Unexpected video access')
      return { cid: clip.cid, size: BigInt(clip.size) }
    }

    override async readFileRange(...args: Parameters<InstanceType<Catalog>['readFileRange']>) {
      const [cid, { offset, length, signal }] = args
      if (cid !== clip.cid) return super.readFileRange(...args)
      signal?.throwIfAborted()
      const encoded = await readTestRange(offset, length)
      signal?.throwIfAborted()
      return Uint8Array.from(atob(encoded), c => c.charCodeAt(0))
    }

    override async openUserChannel() {
      const channel = await super.openUserChannel()
      return { request: async (...args: Parameters<typeof channel.request>) => {
        const [method, wire, signal, beforeSend] = args
        if (method === 'buy_scene' || method === 'buy_attachment') {
          localStorage.setItem(method, String(Number(localStorage.getItem(method)) + 1))
        }
        if (method !== 'buy_attachment') return channel.request(...args)
        signal?.throwIfAborted()
        beforeSend?.()
        const buy = user.UserServerRequest.decode(wire).buyAttachmentRequest
        if (buy?.sourceAddress !== clip.source || new TextDecoder().decode(buy.attachmentEncryptionData!) !== 'clip') {
          throw Error('Unexpected attachment purchase')
        }
        const count = Number(localStorage.getItem('test-purchases')) + 1
        localStorage.setItem('test-purchases', String(count))
        return user.UserServerResponse.encode({ buyResourceResponse: {
          costCoin: 1, costVoucher: 0, coinInfo: { coin: 128 - count }, encryptionKey: '0123456789abcdef',
        } }).finish()
      } }
    }
  }
}
