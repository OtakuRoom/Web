# LibAV WebCodecs — private native test only

The explicit native test build uses the unchanged WebAssembly-only variant of
`@libav.js/variant-webcodecs@6.11.9`, npm integrity
`sha512-hOYIgtpuCTAJgjoJBxAVw6fC/hA98M9Jv0raUPY5xEjfauX8fyulLyJ23XG0VpHnO9FVtsm8UhbRBvzqhEUB8g==`.
The package names LGPL-2.1 and contains the upstream copyright and license
notices in its generated WebAssembly glue. Preserve those headers.

The release is `v6.11.9.0.2` of [libav.js](https://github.com/Yahweasel/libav.js/releases/tag/v6.11.9.0.2),
source revision [2baa971a01bdea4545c1c7e4d42855a33d5b8cc2](https://github.com/Yahweasel/libav.js/tree/2baa971a01bdea4545c1c7e4d42855a33d5b8cc2).
Its official ZIP was independently downloaded and SHA-256 verified as
`62fdbaad35e49be43f3cd864120b9f540ddc8c4599abef2f26e6c4b0a5d37d3f`;
the three files used by the test are byte-for-byte equal to those in the
release.

| File | SHA-256 |
| --- | --- |
| libav-6.11.9.0.2-webcodecs.mjs | d468aed5b8efe25cb41a94348a35762e139e67544a3e1378bf55db7600640fb2 |
| libav-6.11.9.0.2-webcodecs.wasm.mjs | 04f12ed51216fc6b0398b2dfca9eb2bbe1dc6c773ff94a56519d2560d55d8c7e |
| libav-6.11.9.0.2-webcodecs.wasm.wasm | 185bea2f65010d4b1d5cbf4fb0499126b5d886e7d9bce5287fc0e6b9ed99e7b1 |

The upstream variant's exact `deps.mk` and `libs.txt` identify FFmpeg and
Opus as linked libraries. The corresponding archives below were extracted
from the official release's `sources/` directory and checksum-verified.
The archives are kept in the local private test environment, **not** copied
into this repository or the default/public Web build.

| Source archive | SHA-256 |
| --- | --- |
| libav.js.tar.xz | 20b99a825c62f72bcf4a5acaa3855d43c25e712810dcf70459bede8fa48d5305 |
| ffmpeg-9.0.2.tar.xz | 8c3850283eb25fa026482078a04051e0be17347b09ef81a0849bec15a96e002e |
| opus-1.6.1.tar.gz | 6ffcb593207be92584df15b32466ed64bbec99109f007c82205f0194572411a1 |

See [the exact upstream licensing and source distribution instructions](https://github.com/Yahweasel/libav.js/blob/2baa971a01bdea4545c1c7e4d42855a33d5b8cc2/README.md).
The three runtime files are loaded independently, are not folded into the
application bundle, and can be replaced by rebuilding the corresponding
library. The generated glue also contains the Emscripten and musl notices.
No public distribution is authorized by this private test. Before any
external distribution, arrange actual provision of the corresponding
complete sources and build/replacement materials, preserve the upstream
license notices and verify the LGPL distribution obligations; a link alone
does not establish compliance.
