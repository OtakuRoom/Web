import { NetworkClient } from '../../src/network/client'

self.onmessage = async ({ data }: MessageEvent<{ bootstrapAddress: string; cid: string }>) => {
  const client = new NetworkClient({ isolated: true, bootstrapAddresses: [data.bootstrapAddress] })
  let result: { text: string } | { error: string }
  try {
    const bytes = await client.readFile('/ipfs/' + data.cid + '/sample.txt', { maxBytes: 1024 })
    result = { text: new TextDecoder().decode(bytes) }
  } catch (error) {
    result = { error: String(error) }
  } finally {
    await client.stop()
  }
  self.postMessage(result)
}
