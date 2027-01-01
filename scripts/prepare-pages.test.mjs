import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, mkdir, writeFile, readFile, symlink, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { preparePages, verifyPages } from './prepare-pages.mjs'

const commit='a'.repeat(40), version='b'.repeat(64)
async function fixture(t) {
  const tmp=await mkdtemp(join(tmpdir(),'otaku-pages-test-'))
  t.after(()=>rm(tmp,{recursive:true,force:true}))
  const dist=join(tmp,'dist'), manifest=join(tmp,'manifest.json')
  for (const folder of ['assets','licenses','_native-production/'+version+'/libav/sources']) await mkdir(join(dist,folder),{recursive:true})
  for (const path of ['index.html','media-worker.js','assets/index-12345678.js','licenses/reader-notices.txt',
    '_native-production/'+version+'/codec.js','_native-production/'+version+'/libav/sources/SHA256SUMS']) {
    await writeFile(join(dist,path),path)
  }
  await writeFile(join(dist,'config.json'),'{}')
  return {dist,manifest}
}
test('prepares tested assets and canonical-only policy, preserving SPA and source delivery',async t=>{
  const {dist,manifest}=await fixture(t)
  await preparePages(dist,manifest,commit)
  const headers=await readFile(join(dist,'_headers'),'utf8')
  assert.match(headers,/^\/\*\n  Content-Security-Policy: default-src 'none'/)
  assert.match(headers,/https:\/\/web\.otakuroom\.net\/\*\n  ! Content-Security-Policy/)
  assert.match(headers,/^\/config\.json\n  ! Cache-Control\n  Cache-Control: no-store$/m)
  assert.match(headers,/\/assets\/index-12345678\.js\n  ! Cache-Control/)
  assert.match(headers,/\/libav\/sources\/SHA256SUMS\n  ! Cache-Control/)
  assert.doesNotMatch(headers,/\/licenses\/reader-notices.txt/)
  assert.equal(await readFile(join(dist,'index.html'),'utf8'),'index.html')
  await assert.rejects(readFile(join(dist,'404.html')), /ENOENT/)
  for (const folder of ['assets','licenses','_native-production']) assert.match(await readFile(join(dist,folder,'404.html'),'utf8'),/Asset not found/)
  await verifyPages(dist,manifest,commit)
  await assert.rejects(verifyPages(dist,manifest,'c'.repeat(40)),/manifest mismatch/)
  await writeFile(join(dist,'assets/index-12345678.js'),'different')
  await assert.rejects(verifyPages(dist,manifest,commit),/manifest mismatch/)
})
test('only caches the hashed chat entries and shared chunk under ordinary asset names',async t=>{
  const {dist,manifest}=await fixture(t)
  for (const name of ['ChatDialog.vue_vue_type_style_index_0_scoped_863acd10_lang-AQlkRGs0.js',
    'other.module-12345678.js','ChatDialog-shared-1234567.js']) {
    const path=join(dist,'assets',name)
    await writeFile(path,'unexpected')
    await assert.rejects(preparePages(dist,manifest,commit),/Unexpected production asset/)
    await rm(path)
  }
  const chunks=['ChatDialog-12345678.js','ChatDialog-abcdefgh.js','ChatDialog-shared-AQlkRGs0.js']
  for (const name of chunks) await writeFile(join(dist,'assets',name),name)
  await preparePages(dist,manifest,commit)
  const headers=await readFile(join(dist,'_headers'),'utf8')
  for (const name of chunks) {
    assert.ok(headers.includes(`/assets/${name}\n  ! Cache-Control\n  Cache-Control: public, max-age=31536000, immutable\n`))
  }
})
test('requires site configuration and verifies its exact contents before publication',async t=>{
  const {dist,manifest}=await fixture(t)
  const config=join(dist,'config.json')
  await rm(config)
  await assert.rejects(preparePages(dist,manifest,commit),/Required production asset missing: config\.json/)
  await writeFile(config,'{}')
  await preparePages(dist,manifest,commit)
  await writeFile(config,'{}\n')
  await assert.rejects(verifyPages(dist,manifest,commit),/manifest mismatch/)
})
test('requires the same media worker used during browser testing',async t=>{
  const {dist,manifest}=await fixture(t)
  const worker=join(dist,'media-worker.js')
  await rm(worker)
  await assert.rejects(preparePages(dist,manifest,commit),/Required production asset missing: media-worker\.js/)
  await writeFile(worker,'original')
  await preparePages(dist,manifest,commit)
  await writeFile(worker,'different')
  await assert.rejects(verifyPages(dist,manifest,commit),/manifest mismatch/)
})
test('includes the configuration rule in the Pages limit',async t=>{
  const {dist,manifest}=await fixture(t)
  for (let i=0;i<95;i++) await writeFile(join(dist,'assets',`module${i}-12345678.js`),'')
  await assert.rejects(preparePages(dist,manifest,commit),/rule limit exceeded/)
  await rm(join(dist,'assets/module94-12345678.js'))
  await preparePages(dist,manifest,commit)
})
test('rejects hidden files, unexpected executable routes and symlink escapes',async t=>{
  const {dist,manifest}=await fixture(t)
  for (const name of ['.env','_worker.js','not-a-build.json']) {
    await writeFile(join(dist,name),'unexpected')
    await assert.rejects(preparePages(dist,manifest,commit),/Unsupported deployment path|Unexpected production asset/)
    await rm(join(dist,name))
  }
  await symlink('/etc/hosts',join(dist,'assets/escape-12345678.js'))
  await assert.rejects(preparePages(dist,manifest,commit),/Non-regular deployment file/)
})

test('inspects only the existing project and exact canonical production commit', async()=>{
  const { spawnSync }=await import('node:child_process')
  const mock=`
    const issue=process.env.ISSUE
    globalThis.setTimeout=(fn)=>{queueMicrotask(fn)}
    globalThis.fetch=async (url,options)=>{
      if (url !== 'https://api.cloudflare.com/client/v4/accounts/'+'d'.repeat(32)+'/pages/projects/otakuroom-web' ||
          options.headers.Authorization !== 'Bearer synthetic-test-only' || options.redirect!=='error') throw Error('unexpected test request')
      return {ok:true,json:async()=>({success:true,result:{
        name:issue==='name'?'wrong':'otakuroom-web',subdomain:'otakuroom-web.pages.dev',
        production_branch:issue==='branch'?'wrong':'production',
        source:issue==='git'?{type:'github'}:null,domains:issue==='domain'?[]:['web.otakuroom.net'],
        canonical_deployment:{environment:issue==='preview'?'preview':'production',id:'test-only',
          deployment_trigger:{metadata:{commit_hash:issue==='old'?'c'.repeat(40):'a'.repeat(40)}},
          latest_stage:{name:'deploy',status:issue==='failed'?'failure':'success'}}
      }})}
    }
  `
  const script=fileURLToPath(new URL('./pages-deploy/project.mjs',import.meta.url))
  function run(phase,issue='') {
    return spawnSync(process.execPath,['--import','data:text/javascript,'+encodeURIComponent(mock),script,phase],{
      encoding:'utf8',env:{PATH:process.env.PATH,CLOUDFLARE_ACCOUNT_ID:'d'.repeat(32),
        CLOUDFLARE_API_TOKEN:'synthetic-test-only',CLOUDFLARE_PAGES_PRODUCTION_BRANCH:'production',
        GITHUB_SHA:commit,ISSUE:issue}
    })
  }
  assert.equal(run('before').status,0)
  for(const issue of ['name','branch','git','domain']) assert.notEqual(run('before',issue).status,0)
  assert.match(run('after').stdout,/Canonical production deployment verified/)
  for(const issue of ['preview','old','failed']) {
    const r=run('after',issue)
    assert.notEqual(r.status,0)
    assert.match(r.stderr,/not been verified/)
  }
})
