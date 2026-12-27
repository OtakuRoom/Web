# Isolated signed publications

The browser tests start disposable Kubo peers and bind the site to loopback.
They verify source identity, public thumbnails and the provenance of an opaque
scene packet. The public reader must reject requests for that packet. The
gift case uses signed synthetic inventory and never opens an ad destination.

Use Node and pnpm from the project root, Chromium from Playwright, Kubo
v0.38.2 and the Dart SDK from [the codec build](../../native-scene-codec/README.md).
After installing the codec dependencies, create the two-action Hive fixture
with the checked-in test image. Choose a new directory for each run.

```sh
export OTAKU_IPFS_TEST_BINARY=/path/to/test/ipfs
export OTAKU_NATIVE_FIXTURE_DIR="$PWD/test-results/publication-$(date +%s)"
(cd native-scene-codec && dart run test/publication_fixture.dart "$OTAKU_NATIVE_FIXTURE_DIR")
corepack pnpm exec playwright test --config tests/native/playwright.config.ts
```

Set `CHROME_PATH` only to select a different local Chromium executable.
The fixture contains no real account or authorization keys. Its packet is
inert. To exercise the compiled reader with a local test issuer, run the
[production artifact test](../../native-scene-codec/README.md).

An independent, self-authored test serializer can also supply
`sharing_box.hive`, `data_box.hive`, `thumbnail`, optional `crop_thumbnail` and
`web-scene-test-packets.json` with one base64 packet. Multi-scene tests accept
`fixture-publication.json`, the original `meta/*.pb` and `scenes/*` pairs,
the declared attachment directories and an ordinary thumbnail. The runner
recomputes attachment CIDs and rejects mismatches. Keep authority keys out of
the Web repository and use only isolated test peers.

For preparing an independent publication for future authenticated reader E2E:

```sh
node tests/native/run-publication-fixture.mjs
```

The runner emits a JSON object with the temporary source/album/scene identities, loopback peer addresses and operation IPNS. It stays alive until SIGINT or SIGTERM and then stops its own nodes and removes their repositories. Keep those addresses for the authenticated E2E setup. The current browser build deliberately cannot invoke the retired anonymous access route. Do not use a public or production source or server. The network-only test verifies signed discovery, the public thumbnail, exact opaque packet provenance and absence of access in the public metadata reader; it does not attempt decryption or fetch a protected body before authorization.
