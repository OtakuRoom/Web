# Native scene reader

This standalone Dart module uses the native client's Hive CE fork at
`5404701576ae04530beaae9fc0e02ada02a200b3`, encrypt 5.0.1, and Dart SDK 3.13.7.
The 29-line `lib/native_crypto_snapshot.dart` is copied byte-for-byte from
OtakuRoom commit `95f4192910c2f59294042d8dfb9af6ff2cca8dae`,
`lib/common/utils/encrypt_utils.dart` (SHA-256
`3544836042d31c197a2994491ddb67b62f3353fe6b134769d44edd6f0ec0de02`).
The reviewed 29-line snapshot is made available under MIT with the Web
project; this does not open the private App repository. Do not evolve the
snapshot separately from its native source. The legacy
format is a compatibility requirement, not an authorization mechanism.

Production reading uses the same reviewed codec and independently verifies
server authorization before reading protected data. The production build
requires the corresponding source package and rejects isolated test or
preview parameters; the ordinary metadata build compiles neither reader.
See [LIBAV-NOTICE.md](LIBAV-NOTICE.md) for distribution and replacement details.

The isolated fixtures exercise the application's native scene layout and
serialization: image action sequences, plain/Markdown/HTML text, original
image/particle layer configuration in the shared Pixi renderer, and selected
face-difference frames from the native VP9 CENC image stream. The browser
loads the pinned LibAV demuxer only for these authorized video-image streams,
decodes the selected frames with WebCodecs, and composites the original
native rectangle before presentation. This is not the normal video attachment
path: videos and attachment directories require their own separate permission
packet before the protected directory is resolved or any file read. Unregistered
packets, unsupported formats and unavailable renderers fail without substituting
a background image or other unrelated media.

The tested material is self-created and has no audio track. Isolated
compatibility checks do not themselves authorize real content or establish
that a production service has been deployed.

For an explicit self-authored codec fixture, set `VITE_NATIVE_CODEC_TEST=true`,
`VITE_PREVIEW_ISOLATED=true`, `VITE_PREVIEW_SOURCES` to the fixture IPNS name,
`VITE_PREVIEW_PEERS` to the isolated loopback WebTransport peer(s), and
`VITE_TEST_OPERATION` to the self-owned fixture Operation IPNS name. The reader
requires a real authenticated test account and valid scene/attachment purchase
receipts. Run `corepack pnpm build:native-test`. Never distribute this output.

To prepare a production artifact, run `corepack pnpm build:native-production`.
The builder retrieves and verifies the fixed source-only GitHub Release assets
listed in the notice. To build from an already verified local source cache, set
`OTAKU_LIBAV_SOURCE_DIR` to the directory containing the four source archives.
These source downloads happen during the build, not in the viewer. The wrapper enables
the production mode itself, includes the source archives and notices, and
rejects test/preview overrides. The output uses `_native-production/<asset-hash>/`,
where the SHA-256 identity covers every prepared file and its relative path,
including the Dart codec, LibAV files, sources and notices. Vite embeds that
path in the associated application JavaScript at build time. It is separate
from the isolated `_native-test` directory. Use `OTAKU_NATIVE_DART` if the pinned
Dart SDK is not on PATH. For an existing package cache, set
`OTAKU_NATIVE_OFFLINE=true` to resolve the locked Dart dependencies offline.

Deploy the whole versioned directory and the Vite content-hashed assets before
replacing `index.html`. Serve versioned assets with
`Cache-Control: public, max-age=31536000, immutable`; serve HTML and any mutable
entry manifests with `Cache-Control: no-cache`. Keep the previous version's
directory and chunks available for already-open tabs and rollback. Never
overwrite an immutable URL. An unavailable old version requires reopening the
page manually, not replaying purchases or automatically refreshing an uncertain
account operation.

The Dart SDK 3.13.7 license is copied to `DART-SDK-LICENSE.txt`, with the
Dart lockfile dependency notices in `THIRD_PARTY_NOTICES.txt`.

The public renderer does not package the three original App built-in textures.
The Web client refuses scenes referring to unavailable built-in art without
fetching or substituting it.

Run `dart run test/native_canvas_scene_test.dart` in this directory for the
small standalone native layer-to-texture mapping regression.
