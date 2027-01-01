// Explicit, offline maintenance: export only the separately approved public fields.
import {execFileSync} from 'node:child_process'
import {readFileSync, writeFileSync} from 'node:fs'
import {Root, parse} from 'protobufjs'
import {buildStaticDescriptors} from '../src/content/schema/generate.mjs'

const dir = process.argv[2]
if (!dir) throw new Error('Usage: node scripts/project-user-protocol.mjs <canonical local proto checkout> [--check]')
const revision = readFileSync(new URL('../src/content/schema/source-revision.txt',import.meta.url),'utf8').trim()
if (!/^[a-f0-9]{40}$/.test(revision)) throw new Error('Invalid source revision')
const root = new Root()
for (const path of ['user/common.proto','user/user_server.proto','common/enums.proto','p2p/operation.proto']) {
  parse(execFileSync('git',['-C',dir,'show',revision+':'+path],{encoding:'utf8'}),root)
}
const fields = {
  'user.UserServerRequest':'clientTimestamp deviceId clientId connectRequest disconnectRequest signInRequest signOutRequest pingRequest userDetailRequest exchangeRewardRequest buySceneRequest buyAttachmentRequest aiChatCostRequest',
  'user.UserServerResponse':'serverTimestamp errorCode connectResponse disconnectResponse signInResponse signOutResponse pingResponse userDetailResponse exchangeRewardResponse buyResourceResponse',
  'user.ServerErrorCode':'code',
  'user.ConnectRequest':'clientVersion deviceName packageType', 'user.ConnectResponse':'clientId',
  'user.DisconnectRequest':'', 'user.DisconnectResponse':'',
  'user.SignInRequest':'signInId', 'user.SignInResponse':'userId signInId coinInfo rewardInfo',
  'user.SignOutRequest':'', 'user.SignOutResponse':'',
  'user.PingRequest':'needUserInfo', 'user.PingResponse':'coinInfo',
  'user.UserDetailRequest':'', 'user.UserDetailResponse':'coinInfo rewardInfo',
  'user.CoinInfo':'coin',
  'user.RewardInfo':'invitationCode invitedCount hasBoundInvitationCode',
  'user.RewardEntity':'coin voucher',
  'user.ExchangeRewardRequest':'invitationCode',
  'user.ExchangeRewardResponse':'coinInfo rewardInfo rewardEntities',
  'user.AiChatCostRequest':'',
  'user.BuySceneRequest':'sourceAddress sceneAccess sceneEncryptionData',
  'user.BuyAttachmentRequest':'sourceAddress useVoucher attachmentEncryptionData',
  'user.BuyResourceResponse':'coinInfo costCoin costVoucher encryptionKey errorNotEnoughCoin errorNotEnoughVoucher errorDailyLimitReached',
  'p2p.Operation':'userServer source aiServer',
  'p2p.AiServerConfig':'agent perChatCoinCost',
  'p2p.AiAgentConfig':'baseUrl',
  'p2p.UserServerConfig':'peerId webPeerId webPeerAddrs inviterCoin inviteeCoin inviterFeedbackDuration',
  'p2p.SourceConfig':'official great blockedAdd blockedViewAndAdd regionAccessPolicies',
  'p2p.RegionSourceAccessPolicy':'countryCode allowedAdd allowedViewAndAdd blockedAdd blockedViewAndAdd',
}
const out = new Root()
for (const [name,include] of Object.entries(fields)) {
  const original = root.lookupType(name)
  const d = original.toJSON()
  const allowed = include.split(' ').filter(Boolean)
  const selected = Object.fromEntries(allowed.map(f=>{
    if(!Object.hasOwn(d.fields,f)) throw new Error(name+'.'+f+' no longer exists')
    const {id,type,rule}=d.fields[f]
    return [f,{type,id,...(rule==='repeated'?{rule}:{})}]
  }))
  const oneofs = Object.fromEntries(Object.entries(d.oneofs??{}).map(([key,value])=>[key,{oneof:value.oneof.filter(f=>allowed.includes(f))}]).filter(([,v])=>v.oneof.length))
  out.define(name.split('.')[0]).addJSON({[original.name]:{fields:selected,...(Object.keys(oneofs).length?{oneofs}:{})}})
}
for(const [name,keys] of [['common.PackageType',['NONE']],['user.SceneAccess',['NONE','BROWSE']]]) {
  const en=root.lookupEnum(name+'.Enum')
  const values=Object.fromEntries(keys.map(k=>{if(!Object.hasOwn(en.values,k)) throw new Error('Missing '+k);return [k,en.values[k]]}))
  out.define(name).addJSON({Enum:{values}})
}
const data=JSON.stringify(out.resolveAll().toJSON())+'\n'
const path='src/content/schema/user-protocol.json'
for(const [output,bytes] of Object.entries({[path]:data,...buildStaticDescriptors({[path]:data})})) {
  const file=new URL('../'+output,import.meta.url)
  if(process.argv.includes('--check')) {
    if(readFileSync(file,'utf8')!==bytes) throw new Error('Stale user protocol projection: '+output)
  } else writeFileSync(file,bytes)
}
