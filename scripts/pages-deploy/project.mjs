const account = process.env.CLOUDFLARE_ACCOUNT_ID
const token = process.env.CLOUDFLARE_API_TOKEN
const branch = process.env.CLOUDFLARE_PAGES_PRODUCTION_BRANCH
const commit = process.env.GITHUB_SHA
const phase = process.argv[2]
if (!/^[a-f0-9]{32}$/.test(account ?? '') || !token || !/^[A-Za-z0-9._/-]+$/.test(branch ?? '') ||
    !/^[a-f0-9]{40}$/.test(commit ?? '') || !['before','after'].includes(phase)) {
  throw Error('Invalid Pages deployment configuration.')
}
const name = 'otakuroom-web'
const url = 'https://api.cloudflare.com/client/v4/accounts/' + account + '/pages/projects/' + name
const project = async () => {
  const response = await fetch(url, { headers: { Authorization:'Bearer '+token }, redirect:'error', signal:AbortSignal.timeout(15_000) })
  if (!response.ok) throw Error('Pages project inspection failed: HTTP '+response.status)
  const body = await response.json()
  const value = body.result
  if (!body.success || value?.name!==name || value?.subdomain!==name+'.pages.dev' ||
      value?.production_branch!==branch || value?.source != null ||
      !value?.domains?.includes('web.otakuroom.net')) {
    throw Error('Existing Direct Upload project, domain or production branch does not match.')
  }
  return value
}
if (phase==='before') {
  await project()
  console.log('Existing production Pages project and domain verified.')
} else {
  for (let i=0;i<12;i++) {
    const deployment=(await project()).canonical_deployment
    if (deployment?.environment==='production' && deployment?.deployment_trigger?.metadata?.commit_hash===commit &&
        deployment?.latest_stage?.name==='deploy' && deployment?.latest_stage?.status==='success') {
      console.log('Canonical production deployment verified: '+commit+' ('+deployment.id+')')
      process.exit(0)
    }
    await new Promise(resolve=>setTimeout(resolve,5000))
  }
  throw Error('Canonical deployment has not been verified. Inspect Pages before any retry.')
}
