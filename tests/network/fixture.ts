import { mkdtemp, mkdir, writeFile, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { execFile, spawn, type ChildProcess } from 'node:child_process'
import { promisify } from 'node:util'

const exec = promisify(execFile)
const binary = process.env.OTAKU_IPFS_TEST_BINARY ?? 'ipfs'

async function stopNode(child: ChildProcess) {
  if (child.exitCode == null && child.signalCode == null) {
    await new Promise<void>(resolve => {
      child.once('exit', () => resolve())
      child.kill('SIGTERM')
    })
  }
}

const ipfs = async (repo: string, ...args: string[]) =>
  (await exec(binary, args, { env: { ...process.env, IPFS_PATH: repo }, timeout: 30_000 })).stdout.trim()

async function node(root: string, name: string) {
  const repo = join(root, name)
  await mkdir(repo)
  await ipfs(repo, 'init', '--profile=test', '--empty-repo')
  const configPath = join(repo, 'config')
  const config = JSON.parse(await readFile(configPath, 'utf8'))
  config.Bootstrap = []
  config.Addresses.Swarm = ['/ip4/127.0.0.1/udp/0/quic-v1/webtransport', '/ip4/127.0.0.1/tcp/0']
  config.Addresses.API = '/ip4/127.0.0.1/tcp/0'
  config.Addresses.Gateway = ''
  config.Routing = { Type: 'dhtserver', DelegatedRouters: [], LoopbackAddressesOnLanDHT: true }
  config.Discovery = { MDNS: { Enabled: false } }
  config.Ipns = { ...config.Ipns, DelegatedPublishers: [], UsePubsub: false }
  config.Swarm = { ...config.Swarm, RelayClient: { Enabled: false }, RelayService: { Enabled: false } }
  await writeFile(configPath, JSON.stringify(config))
  const child = spawn(binary, ['daemon'], {
    env: { ...process.env, IPFS_PATH: repo },
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  let log = ''
  child.stdout.on('data', chunk => { log += String(chunk) })
  child.stderr.on('data', chunk => { log += String(chunk) })
  try {
    const deadline = Date.now() + 30_000
    while (!log.includes('Daemon is ready')) {
      if (child.exitCode != null || Date.now() > deadline) throw new Error(log || 'Kubo daemon failed to start')
      await new Promise(resolve => setTimeout(resolve, 50))
    }
    const identity = JSON.parse(await ipfs(repo, 'id'))
    const address: string | undefined = identity.Addresses.find((s: string) =>
      s.startsWith('/ip4/127.0.0.1/') && s.includes('/webtransport/certhash/'))
    if (!address) throw new Error('Kubo did not advertise loopback WebTransport address: ' + log)
    const tcp: string | undefined = identity.Addresses.find((s: string) => s.startsWith('/ip4/127.0.0.1/tcp/'))
    if (!tcp) throw new Error('Kubo did not advertise loopback TCP address')
    const api = (await readFile(join(repo, 'api'), 'utf8')).trim()
    const apiPort = /^\/ip4\/127\.0\.0\.1\/tcp\/(\d+)$/.exec(api)?.[1]
    if (!apiPort) throw new Error('Kubo API is not bound to isolated loopback')
    return { repo, child, address, tcp, apiUrl: 'http://127.0.0.1:' + apiPort }
  } catch (error) {
    await stopNode(child)
    throw error
  }
}

/** A private, ephemeral network. It never uses the host's default IPFS repo. */
export async function createFixtureNetwork() {
  const root = await mkdtemp(join(tmpdir(), 'otaku-web-p2p-'))
  const children: ChildProcess[] = []
  async function close() {
    await Promise.all(children.map(stopNode))
    await rm(root, { recursive: true, force: true })
  }
  try {
    const bootstrap = await node(root, 'bootstrap')
    children.push(bootstrap.child)
    const provider = await node(root, 'provider')
    children.push(provider.child)
    await ipfs(provider.repo, 'swarm', 'connect', bootstrap.address)
    const sourceName = (await ipfs(provider.repo, 'key', 'list', '-l', '--ipns-base=base36'))
      .split('\n').find(line => line.trim().endsWith(' self'))?.trim().split(/\s+/)[0]
    if (!sourceName) throw new Error('Cannot read isolated provider IPNS identity')
    const addPath = async (path: string) => {
      const cid = await ipfs(provider.repo, 'add', '-Qr', '--cid-version=1', path)
      await ipfs(provider.repo, 'routing', 'provide', '-r', cid)
      return cid
    }
    const publishName = (cid: string, alias = 'self') =>
      ipfs(provider.repo, 'name', 'publish', '-Q', '--ttl=0s', '--key=' + alias, '/ipfs/' + cid)
    return {
      root,
      sourceName,
      bootstrapAddress: bootstrap.address,
      bootstrapTcpAddress: bootstrap.tcp,
      providerApiUrl: provider.apiUrl,
      addPath,
      addFile: addPath,
      addDirectory: addPath,
      importKey: (alias: string, keyFile: string) => ipfs(provider.repo, 'key', 'import', alias, keyFile),
      generateKey: (alias: string) => ipfs(provider.repo, 'key', 'gen', '--type=ed25519', alias),
      publishName,
      publishSource: async (filePath: string) => publishName(await addPath(filePath)),
      close,
    }
  } catch (error) {
    await close()
    throw error
  }
}
