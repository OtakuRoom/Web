# Native scene publication fixture (isolated tests)

This runner uses the same two ephemeral Kubo peers as `tests/network`. It publishes a signed Source, two signed Album metadata fields, and a native `scene_meta_list`. The core fixture carries two native image actions and an unregistered control. A multi-scene fixture can instead provide the original native scene metadata, text, video and separate attachments, including negative permission controls. Both scenes contain only test-owned resources. No real authority keys are copied, emitted, or uploaded.

Use a directory you control that was produced by an authorized native test serializer. This repository supplies the independent publication/verification runner; the App- and Server-specific fixture generators are not distributed here. The full reader E2E will require a real authenticated test account and the existing coin-authorized service contract; the former anonymous test route is retired. Required files are `sharing_box.hive`, `data_box.hive`, `thumbnail`, `crop_thumbnail`, and `web-scene-test-packets.json` (one base64 packet). For the multi-scene fixture, supply the directory containing `fixture-publication.json`, original `meta/*.pb` and `scenes/*` pairs, the original declared attachment directories, and the ordinary thumbnail (custom crop optional). The runner recomputes each attachment CID in the isolated project Kubo before publishing and refuses any mismatch. Keep the test authority key separately in the server test harness; do not put it in the Web repository. Use the project's compatible Kubo binary and a locally installed Chromium. The browser test starts its own dynamic local Vite origin and blocks external HTTP requests:

```sh
export OTAKU_IPFS_TEST_BINARY=/path/to/test/ipfs
export OTAKU_NATIVE_FIXTURE_DIR=/path/to/self-created/native/fixture
export CHROME_PATH=/path/to/local/chromium
corepack pnpm exec playwright test --config tests/native/playwright.config.ts
```

For preparing an independent publication for future authenticated reader E2E:

```sh
node tests/native/run-publication-fixture.mjs
```

The runner emits a JSON object with the temporary source/album/scene identities, loopback peer addresses and operation IPNS. It stays alive until SIGINT or SIGTERM and then stops its own nodes and removes their repositories. Keep those addresses for the authenticated E2E setup. The current browser build deliberately cannot invoke the retired anonymous access route. Do not use a public or production source or server. The network-only test verifies signed discovery, the public thumbnail, exact opaque packet provenance and absence of access in the public metadata reader; it does not attempt decryption or fetch a protected body before authorization.
