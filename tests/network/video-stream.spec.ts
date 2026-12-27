import { test, expect } from '@playwright/test'
import { execFile } from 'node:child_process'
import { mkdir, stat } from 'node:fs/promises'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { createServer, type ViteDevServer } from 'vite'
import { createFixtureNetwork } from './fixture'

test('native video seeks through isolated Bitswap and replays from memory only in its owning tab', async ({page, context}) => {
  test.setTimeout(150_000)
  const network = await createFixtureNetwork()
  let server: ViteDevServer | undefined
  try {
    // Silent, seekable VP9 in an ordinary MP4. No faststart: moov is at the end.
    const directory = join(network.root, 'attachment')
    await mkdir(directory)
    const path = join(directory, 'clip.mp4')
    await promisify(execFile)('ffmpeg', [
      '-nostdin','-loglevel','error','-f','lavfi','-i','testsrc2=s=640x360:r=12','-t','88',
      '-vf','noise=alls=12:allf=t','-an','-c:v','libvpx-vp9','-row-mt','1','-deadline','realtime',
      '-cpu-used','8','-threads','2','-g','24','-b:v','4M',path,
    ])
    const {size} = await stat(path)
    expect(size).toBeGreaterThan(32 * 1024 ** 2)
    const cid = await network.addDirectory(directory)
    server = await createServer({
      cacheDir: join(network.root, 'vite-cache'),
      optimizeDeps: { entries: ['tests/network/browser.html'] },
      server: { host: '127.0.0.1', port: 0, hmr: false },
    })
    await server.listen()
    const base = server.resolvedUrls!.local[0]!
    const unexpected: string[] = []
    await context.route('**/*', route => {
      if (route.request().url().startsWith(base)) return route.continue()
      unexpected.push(route.request().url())
      return route.abort('blockedbyclient')
    })
    await page.goto(base + 'tests/network/browser.html')
    await page.exposeFunction('transfers', async () => {
      const response = await fetch(network.providerApiUrl+'/api/v0/stats/bitswap', {method:'POST',signal:AbortSignal.timeout(5000)})
      if (!response.ok) throw Error('Isolated provider did not report Bitswap counters.')
      const {DataSent, BlocksSent} = await response.json()
      return {bytes:DataSent, blocks:BlocksSent}
    })
    // Even a second controlled window with the exact URL has no grant.
    await page.exposeFunction('elsewhere', async (url:string) => {
      const tab = await context.newPage()
      try {
        await tab.goto(base + 'tests/network/browser.html')
        return await tab.evaluate(async url => {
          const module = '/src/media/video-bridge.ts'
          const {prepareVideo} = await import(module)
          await prepareVideo(new AbortController().signal)
          const player = document.createElement('video')
          player.muted = true
          player.src = url
          return player.play().then(() => true, () => false)
        },url)
      } finally { await tab.close() }
    })
    await page.exposeFunction('setOffline', (offline:boolean) => context.setOffline(offline))
    const result = await page.evaluate(async ({bootstrap,cid,size}) => {
      const bridge = '/src/media/video-bridge.ts', ranges = '/src/media/video-range.ts'
      const {prepareVideo, openVideo}: typeof import('../../src/media/video-bridge') = await import(bridge)
      const {videoFile}: typeof import('../../src/media/video-range') = await import(ranges)
      const {NetworkClient,transfers,elsewhere,setOffline} = window as unknown as {
        NetworkClient: typeof import('../../src/network/client').NetworkClient
        transfers(): Promise<{bytes:number,blocks:number}>
        elsewhere(url:string): Promise<boolean>
        setOffline(offline:boolean): Promise<void>
      }
      const client = new NetworkClient({isolated:true, bootstrapAddresses:[bootstrap]})
      const lifetime = new AbortController()
      const player = document.createElement('video')
      player.controls = player.playsInline = player.muted = true
      player.preload = 'metadata'
      document.body.append(player)
      try {
        await prepareVideo(lifetime.signal, 'video/mp4')
        let largest = 0
        const errors: string[] = []
        const open = () => {
          const source = videoFile({
            statFile: client.statFile.bind(client),
            readFileRange: (file,options) => {
              largest = Math.max(largest,options.length)
              return client.readFileRange(file,options)
            },
          }, () => lifetime.signal.throwIfAborted(), '/ipfs/'+cid+'/clip.mp4', size, 'video/mp4')
          return openVideo(source,lifetime.signal,error => errors.push(String(error)))
        }
        const playFrame = async () => {
          const presented = new Promise<number>(resolve => player.requestVideoFrameCallback((_,info) => resolve(info.mediaTime)))
          await player.play()
          const time = await presented
          player.pause()
          return time
        }
        const url = player.src = open()
        const first = await playFrame()
        const start = await transfers()
        player.currentTime = 72
        const last = await playFrame()
        const seek = await transfers()
        const crossTab = await elsewhere(url)
        // A fresh URL cannot reuse the old element's decoded frames or HTTP cache.
        await setOffline(true)
        if (navigator.onLine) throw Error('The browser did not go offline.')
        const before = await transfers()
        player.src = open()
        const replay = await playFrame()
        const after = await transfers()
        await setOffline(false)
        if (!navigator.onLine) throw Error('Revocation must be tested while online.')
        lifetime.abort()
        player.src = url
        const revoked = await player.play().then(() => true, () => false)
        client.clearMediaCache()
        const cleared = await client.statFile(cid+'/clip.mp4',{offline:true}).then(() => false, error => error.name === 'BlockNotFoundWhileOfflineError')
        return {first,last,replay,start,seek,before,after,largest,errors,crossTab,revoked,cleared}
      } finally {
        lifetime.abort()
        await client.stop()
      }
    },{bootstrap:network.bootstrapAddress,cid,size})
    console.log('Isolated video', JSON.stringify({size, ...result}))
    expect(result.errors).toEqual([])
    expect(result.first).toBeLessThan(1)
    expect(result.start.bytes).toBeGreaterThan(0)
    expect(result.start.bytes).toBeLessThan(size/2)
    expect(result.last).toBeCloseTo(72,0)
    expect(result.seek.blocks).toBeGreaterThan(result.start.blocks)
    expect(result.seek.bytes).toBeLessThan(size/2)
    expect(result.largest).toBeGreaterThan(0)
    expect(result.largest).toBeLessThanOrEqual(256*1024)
    expect(result.replay).toBeLessThan(1)
    expect(result.after).toEqual(result.before)
    expect(result.crossTab).toBe(false)
    expect(result.revoked).toBe(false)
    expect(result.cleared).toBe(true)
    expect(unexpected).toEqual([])
  } finally {
    await server?.close()
    await network.close()
  }
})
