// Use explicit local, self-created fixture files only. No authority keys are copied or logged.
import { createFixtureNetwork } from '../network/fixture.ts'
import { publishNativeFixture } from './publication-fixture.ts'

const input = process.env.OTAKU_NATIVE_FIXTURE_DIR
if (!input) throw new Error('Set OTAKU_NATIVE_FIXTURE_DIR to a self-created native test fixture.')
const network = await createFixtureNetwork()
let closing = false
async function stop(code = 0) {
  if (closing) return
  closing = true
  await network.close()
  process.exitCode = code
  process.stdin.pause()
}
process.once('SIGINT', () => void stop())
process.once('SIGTERM', () => void stop())
try {
  const publication = await publishNativeFixture(network,input)
  if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(network.providerApiUrl)) {
    throw new Error('The test provider API must be loopback.')
  }
  const identity = await fetch(`${network.providerApiUrl}/api/v0/id`,{method:'POST',signal:AbortSignal.timeout(5000)})
  if (!identity.ok) throw new Error('Could not inspect the test provider identity.')
  const provider = (await identity.json()).Addresses.find(address=>
    /^\/ip4\/127\.0\.0\.1\/tcp\/\d+\/p2p\//.test(address))
  if (!provider) throw new Error('Test provider has no loopback TCP address.')
  console.log(JSON.stringify({...publication,bootstrapAddress:network.bootstrapAddress,
    bootstrapTcpAddress:network.bootstrapTcpAddress,providerTcpAddress:provider,providerApiUrl:network.providerApiUrl}))
  process.stdin.resume()
} catch (error) {
  console.error(error)
  await stop(1)
}
