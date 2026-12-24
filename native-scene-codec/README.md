# Native scene reader (explicit isolated tests only)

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

The separate build command requires an explicit private isolated fixture
source, loopback transport and authorization service. It asks the trusted
test UserServer for consent before reading a self-authored scene. Only
the server can authorize the access packet. The normal/public build does
not compile or publish this bridge or enable it for public metadata.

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

The tested material is self-created and has no audio track. These are
isolated compatibility checks, not authorization for real published or
previously purchased content, a promise of all native formats, or a public
release. See [THIRD_PARTY_NOTICES.txt](THIRD_PARTY_NOTICES.txt) for the Dart
lockfile dependencies and [LIBAV-NOTICE.md](LIBAV-NOTICE.md) for the pinned
LibAV build and corresponding source obligations.

For an explicit self-authored codec fixture, set `VITE_NATIVE_CODEC_TEST=true`, `VITE_PREVIEW_ISOLATED=true`,
`VITE_PREVIEW_SOURCES` to the fixture IPNS name, `VITE_PREVIEW_PEERS` to the
isolated loopback WebTransport peer(s), and `VITE_TEST_OPERATION` to the self-owned
fixture Operation IPNS name. The reader requires a real authenticated test account
and normal scene/attachment purchase receipts; no anonymous route grants access. Then use `corepack pnpm build:native-test` from the Web
root, with `OTAKU_NATIVE_DART` pointing to the pinned Dart executable if it is
not the default. Never configure it with protected or production resources.
The explicit build output includes LibAV runtime files; do not distribute
that output without meeting their separate license obligations.

The public renderer does not package the three original App built-in textures.
The Web client refuses scenes referring to unavailable built-in art without
fetching or substituting it.

Run `dart run test/native_canvas_scene_test.dart` in this directory for the
small standalone native layer-to-texture mapping regression.
