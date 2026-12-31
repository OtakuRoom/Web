import { base36 } from 'multiformats/bases/base36'
import { CID } from 'multiformats/cid'

const source = 'k51qzi5uqu5diwt9jtoj58nc0scd99g9jo8qruewwx8xyiybpqmdgv4horfgm6'
export const fixtureSigner = CID.parse(source, base36).toString()

// Replace only publication/network access in this browser test. The real Vue
// routing, scene reader, AccountSession, Web Locks and IndexedDB are unchanged.
// The counters are real encoded UserServer methods on an injected fake local channel, not actual server purchases.
export const fixtureModule=`
import {readingEdition} from '/src/catalog/identity.ts'
import {accountSession,installAccountAdapter} from '/src/account/browser.ts'
import {configurePersonalAccount} from '/src/account/browser.ts'
import {UserAccountClient} from '/src/network/user-account.ts'
import {user} from '/src/content/schema/user.static.js'
const name='${source}'
const source={sourceName:name,signedPath:'/ipfs/fixture',name:'Test source',publisherName:'Test',description:'',manifests:[],tagIds:[],tags:{},filters:[]}
const album={identity:'fixture',ipfsHash:'fixture',sourceName:name,name:'Test album',signer:'${fixtureSigner}',version:1,sceneNum:2,thumbnailPath:'',systemTagIds:[],customTagKeys:[]}
const scenes=[{identity:'one',bookmark:'Scene one',ipfsHash:'scene-one',version:1,kind:0,actionNum:1},{identity:'two',bookmark:'Scene two',ipfsHash:'scene-two',version:1,kind:0,actionNum:1}]
const image=async()=>await (await fetch('/tests/media/fixtures/red.png')).blob()
let started
export function initializeConfiguredAccount(){return started??=(async()=>{
  configurePersonalAccount(true)
  const req=user.UserServerRequest,res=user.UserServerResponse
  const response=body=>res.encode(body).finish()
  const count=name=>localStorage.setItem(name,String(Number(localStorage.getItem(name)??0)+1))
  installAccountAdapter(new UserAccountClient({peerIdentity:async()=> 'fixture-authenticated-peer',openUserChannel:async()=>({request:async(method,wire)=>{
    const request=req.decode(wire)
    if(method==='connect') return response({connectResponse:{clientId:'fixture-client'}})
    if(method==='sign_in') {count(request.signInRequest.signInId?'test-existing-sign-ins':'test-creations');const id=request.signInRequest.signInId||'x'.repeat(32); return response({signInResponse:{userId:id==='x'.repeat(32)?'test-user':'test-second-user',signInId:id,coinInfo:{coin:9}}})}
    if(method==='sign_out') {count('test-logouts');return response({signOutResponse:{}})}
    if(method==='disconnect') return response({disconnectResponse:{}})
    if(method==='ping') {
      if(request.pingRequest.needUserInfo) throw Error('Unexpected reward-bearing ping');
      if(localStorage.getItem('test-expired')==='yes') {localStorage.removeItem('test-expired');return response({errorCode:{code:13000}})}
      return response({pingResponse:{}})
    }
    if(method==='user_detail') return response({userDetailResponse:{coinInfo:{coin:7}}})
    if(method==='buy_scene'||method==='buy_attachment') {
      if(localStorage.getItem('test-denied')==='yes') {localStorage.removeItem('test-denied');return response({errorCode:{code:10004}})}
      const n=Number(localStorage.getItem('test-purchases')??0);localStorage.setItem('test-purchases',String(n+1));
      const body=request.buySceneRequest??request.buyAttachmentRequest
      if(body.sourceAddress!==name || method==='buy_scene' && body.sceneAccess!==user.SceneAccess.Enum.BROWSE) throw Error('wrong source or mode')
      if(new TextDecoder().decode(body.sceneEncryptionData??body.attachmentEncryptionData)==='two')throw Error('fake response lost');
      return response({buyResourceResponse:{encryptionKey:'0123456789abcdef',coinInfo:{coin:8},costCoin:1,costVoucher:0}})
    }
    throw Error('unexpected fixture method')
  }})}))
  await accountSession.start()
})()}
export const pendingPolicy={__v_isRef:true,value:false}
export const currentPolicy={__v_isRef:true,value:undefined}
export const previewSourceNames=()=>[name],loadSourceNames=async()=>[name],sourceCatalogRevision={value:0,__v_isRef:true},isProductionReading=()=>false,isPublicMetadataOnly=()=>false,canReadScenes=()=>true
export const loadSourceSummary=async()=>source,loadSource=async()=>({source,albums:[album]}),loadAlbum=async()=>({source,album,scenes})
export const loadSourceIcon=image,loadAlbumCover=image,loadSceneThumbnail=image
export async function loadSceneContent(scene,signal,intent,beforeSend){await accountSession.authorizer(beforeSend,intent)({kind:'scene',sourceAddress:name,packet:btoa(scene.identity),sceneIdentity:scene.identity,sceneIpfsHash:scene.ipfsHash,edition:readingEdition(album,scene)},signal);return {layout:'stack',actions:[{id:'one',media:await image()}]}}
`
