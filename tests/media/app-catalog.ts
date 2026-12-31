import type { Page } from '@playwright/test'
import { generateKeyPairFromSeed, publicKeyToProtobuf } from '@libp2p/crypto/keys'
import { base36 } from 'multiformats/bases/base36'
import { CID } from 'multiformats/cid'
import { sha256 } from 'multiformats/hashes/sha2'
import { album } from '../../src/content/schema/publication.static.js'
import { fixtureAccountKey } from './personal-fixture'

const collections = [
  ['晴岛画报', '南风出版部', '沿着海岸慢慢走。收录短篇漫画、旅行速写与四季的海岛风景。\n横跨两年的环岛采风计划，每月中旬整理新作。', [
    '潮汐邮局', '穿过风之谷地的列车', '把星星寄往海的另一边', '岛屿间的蓝鲸', '橘子灯塔', '风眠山手记',
    '我们相约在八月的最后一场花火之前', '河岸旅店', '猫与飞行日记', '蓝晒植物图谱', '八号站台', '山那边的夏天',
    '北岸有风', '砂糖海', '四月的信使', '风铃电车', '半岛观察笔记 · 候鸟归来', '山色入梦',
    '第七片云', '潮落时分', '夏のはじまり', '无人岛来信', '花开在远方', '山顶的晚餐',
  ]],
  ['猫耳巷', '陶茶', '巷子尽头有一家只在雨天营业的点心铺。短篇、四格与分镜草稿，按连载顺序整理。', [
    '午睡的猫店长', '和风小食堂', '屋檐上的秘密基地', '漫长的暑假', '夜间营业中', '雨声面包房',
    '今天也是好天气', '青梅时节', '冬日便当', '快递请放在窗台', '行李箱出走记', '末班巴士迟到了',
    '明天再见', '雨と猫の午後', '红豆汤计画', '听见树叶的声音', '巷尾的理发店', '夏日汽水',
  ]],
  ['极光观测站', '夜航工作室', '从山顶到小镇，记录夜空、列车和灯火。包括已完成的插画、概念设计与创作笔记。', [
    '逆光列车', '远行者的星图', '冬夜极光', '观星特别行动', '群星落入山谷', '银河局末班车',
    '不眠港', '另一个月亮', '夜间飞行', '蓝调时刻', '追光的人', '漫步云端',
    '夜的另一面', '白昼尽头', '落日观测报告', '风雪山庄', '山间一盏灯', '星屑ノート',
    '长夜将明', '夏季大三角', '冬至以北',
  ]],
  ['風待ち文庫', 'あさひ', '風が吹いたら、絵を描きに出かけよう。小さな町の風景と季節のスケッチ。', ['風の手紙', '夏の停留所', '星降る夜', '雨あがり', '旅の途中']],
  ['山间小筑', '青杉', '散步、露营和写生。这里收藏着沿途遇见的小屋。', ['森林住客', '夏至小屋', '山林日和', '晴天散步']],
  ['独立短篇漫画与插画联合创作社', '纸风车编辑委员会', '每季度一个主题，邀请不同城市的创作者用画笔接力。\n本期主题「远方」，特别收录初版草图与未发表的结尾。', ['平行街道', '远方', '日落之城', '漫游无名小镇']],
  ['鲸落海岸', '海盐', '海岛巡游笔记，追随鲸群迁徙的路线。', ['直到看见鲸鱼', '海上花园', '信号灯']],
  ['日光植物園', '小滿', '以水彩記錄城市邊緣常見的花草，以及藏在葉片底下的小小世界。', ['路邊野花', '春日種子', '二十四節氣']],
  ['云上交通社', '青空電鉄', '一路向北，慢车穿过田野和山脉。旅途中的铁道风景与小站故事。', ['下一站是海', '平交道', '列车旅行手册']],
] as const

const utf8 = new TextEncoder()
const cid = async (bytes: Uint8Array) => CID.createV1(0x55, await sha256.digest(bytes)).toString()
const encoded = (bytes: Uint8Array) => Buffer.from(bytes).toString('base64')
const categories = [0, 2, 3, 0, 5, 6, 4, 1]
const published = Date.UTC(2026, 6, 8) / 1000

// Seeded publishers are test identities, so a link survives across workers and browser reloads.
async function issue([name, publisherName, description, titles]: typeof collections[number], source: number) {
  const key = await generateKeyPairFromSeed('Ed25519', new Uint8Array(32).fill(source + 1))
  const sourceName = key.publicKey.toCID().toString(base36)
  const publicKey = publicKeyToProtobuf(key.publicKey)
  const albums = await Promise.all(titles.map(async (name, index) => {
    const id = source * 100 + index
    const identity = 'edition-' + id
    const version = 1 + (index % 4)
    const ipfsHash = await cid(utf8.encode(identity + '/' + version))
    const sceneNum = 24 + (id * 17 + 12) % 67
    const publishedTimestamp = published - (source + index * 3) * 86400
    return {
      identity, version, ipfsHash, name, sceneNum, publicKey,
      signature: await key.sign(utf8.encode(identity)),
      ipfsHashSignature: await key.sign(utf8.encode(ipfsHash + '@' + version)),
      size: sceneNum * (1_680_000 + (id % 7) * 360_000), baseRating: 4,
      publishedTimestamp, firstPublishedTimestamp: publishedTimestamp - 86400 * (version - 1),
      systemTagIds: [categories[index % categories.length], 201],
      customTagKeys: [index % 2 ? '/Z/daily' : '/Z/journey'],
    }
  }))
  const meta = album.AlbumMetaList.encode({ albums }).finish()
  const stats = album.AlbumExtendList.encode({ albums: albums.map(({ identity, sceneNum }, i) => {
    const rating = 3.4 + ((i * 7 + source + 5) % 16) / 10
    const ratingNum = 70 + (i * 170 + source * 40) % 640
    return { identity, rating, ratingNum, totalRating: Math.round(rating * ratingNum),
      weight: sceneNum * (i === 0 ? 500 : 40 + (i * 53) % 113) }
  }) }).finish()
  const manifest = {
    sourceAddress: sourceName, metaIpfsHash: await cid(meta), extendIpfsHash: await cid(stats),
    albumNum: albums.length, sceneNum: albums.reduce((n, a) => n + a.sceneNum, 0),
    size: albums.reduce((n, a) => n + a.size, 0),
  }
  return { name, description, publisherName, manifest, meta: encoded(meta), stats: encoded(stats) }
}

export type Issue = Awaited<ReturnType<typeof issue>>
type Options = { locale?: 'cn' | 'tw' | 'ja' | 'en'; fixed?: 'single' | 'multiple' }
let editions: Promise<Issue[]> | undefined

/** Install before navigating. The real router, catalog, publication reader and account remain in use. */
export async function prepareCatalog(page: Page, { locale = 'cn', fixed }: Options = {}) {
  const issues = await (editions ??= Promise.all(collections.map(issue)))
  const names = issues.map(i => i.manifest.sourceAddress)
  const titles = issues.map(i => i.name)
  const sources = fixed === 'single' ? [names[0]] : fixed ? [names[2], names[0], names[1]] : undefined
  const [first] = album.AlbumMetaList.decode(Buffer.from(issues[0].meta, 'base64')).albums
  const sourceName = names[0]
  const root = first.ipfsHash!
  const sceneId = first.identity + '-1'
  const outside: string[] = []
  await page.route('**/*', async route => {
    const url = new URL(route.request().url())
    // WebKit routes in-document Blob reads through this hook as well.
    if (url.protocol === 'blob:' && url.origin === new URL(page.url()).origin) return route.continue()
    if (!['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname)) {
      outside.push(url.origin)
      return route.abort()
    }
    if (url.pathname === '/config.json') return route.fulfill({ json: sources ? { sources } : {} })
    const script = (body: string) => route.fulfill({ contentType: 'text/javascript', body })
    if (url.pathname === '/src/network/client.ts') return script(`
      import { localClient } from '/tests/media/app-art/network.ts'
      export const NetworkClient = localClient(${JSON.stringify(issues)})
    `)
    if (url.pathname === '/src/app/connection.ts') {
      // Select the real policy/reading code only in this intercepted development module.
      const response = await route.fetch({ maxRedirects: 0 })
      return script(await response.text() + '\nObject.assign(build, {production:true, account:true, read:true})')
    }
    if (url.pathname === '/_native-test/codec.js') return script(`
      window.decodeNativeTestScene = (_, data) => new TextDecoder().decode(data)
      window.resolveNativeTestAttachment = () => { throw Error('No synthetic attachments') }
    `)
    return route.continue()
  })
  await page.addInitScript(({ locale, subscriptions, key }) => {
    if (localStorage.getItem('catalog-seeded')) return
    localStorage.setItem('otakuroom-language', locale)
    localStorage.setItem(key, JSON.stringify(subscriptions))
    localStorage.setItem('catalog-seeded', '1')
  }, { locale, subscriptions: names.slice(1, 6), key: fixtureAccountKey('otakuroom-custom-sources-v1') })
  return {
    home: '/', source: '/source/view/' + sourceName, album: '/album/view/' + root + '?source=' + sourceName,
    scene: '/album/view/' + root + '/scene/' + sceneId + '?source=' + sourceName,
    sourceName, sourceTitle: titles[0], albumTitle: first.name!, sceneTitle: '清晨的第一封信',
    cid: root, sceneId, names, titles, outside,
  }
}
