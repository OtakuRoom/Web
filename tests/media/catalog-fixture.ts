import type { Page } from '@playwright/test'
import { generateKeyPairFromSeed } from '@libp2p/crypto/keys'
import { base36 } from 'multiformats/bases/base36'
import { CID } from 'multiformats/cid'
import type { PublicationSource, PublicAlbum } from '../../src/catalog/publications'
import { fixtureCid, fixtureModule, sourceName } from './reader-actions'

export const sourcePath = '/source/view/' + sourceName

export async function serveCatalog(page: Page, body: string, language = 'en') {
  await page.route('**/*', route => {
    const request = route.request()
    const url = new URL(request.url())
    if (url.protocol === 'blob:' && url.origin === new URL(page.url()).origin) return route.continue()
    if (url.hostname !== '127.0.0.1' || request.method() !== 'GET') return route.abort()
    if (url.pathname === '/src/app/runtime.ts') return route.fulfill({ contentType: 'text/javascript', body })
    return route.fallback()
  })
  await page.addInitScript(value => localStorage.setItem('otakuroom-language', value), language)
}

type Entry = Pick<PublicAlbum, 'name'> & Partial<Omit<PublicAlbum, 'sourceName' | 'ipfsHash'>>
interface Directory extends Pick<PublicationSource, 'name'>, Partial<Pick<PublicationSource, 'publisherName' | 'tagIds' | 'tags' | 'filters'>> {
  albums: (string | Entry)[]
}

// Intercept only the runtime boundary. A returned edition must belong to the requested
// source and CID so a wrong route cannot accidentally pass by opening the first album.
export async function catalogModule(directories: Directory[], read = 'return view') {
  const rows = await Promise.all(directories.map(async ({ name, albums, publisherName = 'Test publisher', tagIds = [], tags = {}, filters = [] }, i) => {
    const address = i === 0 ? sourceName :
      (await generateKeyPairFromSeed('Ed25519', new Uint8Array(32).fill(i + 10))).publicKey.toCID().toString(base36)
    const source: PublicationSource = {
      sourceName: address, signedPath: '/ipfs/' + fixtureCid(address), name, publisherName,
      description: '', tagIds, tags, filters, manifests: [{ metaIpfsHash: fixtureCid(address + '/manifest') }],
    }
    const entries = albums.map((item, n): PublicAlbum => {
      const value = typeof item === 'string' ? { name: item } : item
      const identity = value.identity ?? 'album-' + n
      return {
        identity, ipfsHash: fixtureCid(address + '/' + identity), version: 1, sceneNum: 2,
        thumbnailPath: '', systemTagIds: [], customTagKeys: [], ...value, sourceName: address, signer: value.signer ?? CID.parse(address, base36).toString(),
      }
    })
    return { source, albums: entries }
  }))
  const count = Math.max(2, ...rows.flatMap(view => view.albums.map(item => item.sceneNum)))
  const extra = Array.from({ length: count - 2 }, (_, i) => ({
    identity: 'extra-' + i, bookmark: 'Frame ' + (i + 3), ipfsHash: fixtureCid('extra-scene-' + i),
  }))
  const body = fixtureModule
    .replace('previewSourceNames=()=>[name],loadSourceNames=async()=>[name]', 'previewSourceNames=()=>addresses,loadSourceNames=async()=>addresses')
    .replace('loadSourceSummary=async()=>source', 'loadSourceSummary=async address=>directory(address).source')
    .replace('loadSource=async()=>({source,albums:[album]})', 'loadSource=readDirectory')
    .replace('loadAlbum=async()=>({source,album,scenes})', 'loadAlbum=readEdition')
  return body + `
    import {retryRead} from '/src/network/read-retry.ts'
    const rows=${JSON.stringify(rows)}
    const addresses=rows.map(row=>row.source.sourceName)
    const extras=${JSON.stringify(extra)}
    function directory(address) {
      const row=rows.find(row=>row.source.sourceName===address)
      if (!row) throw Error('Unknown test source')
      return row
    }
    async function readDirectory(address, signal, previous, progress) {
      const view=directory(address)
      const label=view.source.name
      ${read}
    }
    async function readEdition(cid, hint) {
      const {source,albums}=directory(hint)
      const found=albums.find(item=>item.ipfsHash===cid)
      if (!found) throw Error('Unknown test edition')
      const all=[...scenes,...extras.map(extra=>({...scenes[0],...extra}))]
      return {source,album:found,scenes:all.slice(0,found.sceneNum)}
    }
  `
}
