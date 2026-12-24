# LibAV WebCodecs

The native reader uses the unchanged WebAssembly-only variant
`@libav.js/variant-webcodecs@6.11.9`, npm integrity
`sha512-hOYIgtpuCTAJgjoJBxAVw6fC/hA98M9Jv0raUPY5xEjfauX8fyulLyJ23XG0VpHnO9FVtsm8UhbRBvzqhEUB8g==`.
The JavaScript and WASM library remain separately loaded and replaceable.
LibAV and the included FFmpeg are licensed under the LGPL as documented in
the generated library headers; the Web application's MIT license does not
replace these licenses. The headers include the full LGPL 2.1 text and
copyright notices, including Opus, Emscripten and musl.

Upstream release: [v6.11.9.0.2](https://github.com/Yahweasel/libav.js/releases/tag/v6.11.9.0.2),
[source revision](https://github.com/Yahweasel/libav.js/tree/2baa971a01bdea4545c1c7e4d42855a33d5b8cc2).
The original official ZIP has SHA-256
`62fdbaad35e49be43f3cd864120b9f540ddc8c4599abef2f26e6c4b0a5d37d3f`.
The distributed runtime files have these reviewed checksums:

| File | SHA-256 |
| --- | --- |
| libav-6.11.9.0.2-webcodecs.mjs | d468aed5b8efe25cb41a94348a35762e139e67544a3e1378bf55db7600640fb2 |
| libav-6.11.9.0.2-webcodecs.wasm.mjs | 04f12ed51216fc6b0398b2dfca9eb2bbe1dc6c773ff94a56519d2560d55d8c7e |
| libav-6.11.9.0.2-webcodecs.wasm.wasm | 185bea2f65010d4b1d5cbf4fb0499126b5d886e7d9bce5287fc0e6b9ed99e7b1 |

## Corresponding sources

The production build requires the following complete build-source archives and
publishes them next to the runtime library under `libav/sources/`. Open the
same URL directory as this notice and download the named files. The
`SHA256SUMS` manifest verifies the distributed archive bytes.

| Source archive | SHA-256 |
| --- | --- |
| libav.js-source-only.tar.xz | 0bcfae2c8d5a4543bbbf91d95d0ff491463ece3cfa3751330d609a73dc63e876 |
| ffmpeg-9.0.2.tar.xz | 8c3850283eb25fa026482078a04051e0be17347b09ef81a0849bec15a96e002e |
| opus-1.6.1.tar.gz | 6ffcb593207be92584df15b32466ed64bbec99109f007c82205f0194572411a1 |
| emfiberthreads-1.3.tar.gz | 0fe933d7742de3b3213608e0fb087a1ae0d060604d5835f7c9cdfcee0fc8cbcb |

The first three original source archives came from the checksum-verified official
release. The original `libav.js.tar.xz` checksum is
`20b99a825c62f72bcf4a5acaa3855d43c25e712810dcf70459bede8fa48d5305`.
The source-only archive retains the source files, documentation, licenses,
Makefile, patch files and configuration at that revision, but omits the five
binary test media in `tests/files/` that are not compilation inputs. The
included `prepare-libav-sources.py` describes this exact transformation and
verifies the original source archive checksums. These five binary audio/video
test fixtures are not distributed. The FFmpeg archive retains its original
Expat (MIT)-licensed PNM test reference image and text reference files.

Even the nonthreaded WebCodecs target links emfiberthreads through `EMFTFLAGS`.
Its upstream [v1.3 source](https://github.com/Yahweasel/emfiberthreads/tree/0f026c5600b472448fadb3c646d3c8f1c2048a18)
is included with its 0BSD license. Opus retains its own license and patent
notice. FFmpeg and LibAV retain their respective LGPL notices.

## Rebuild and replace the library

The upstream [build instructions](https://github.com/Yahweasel/libav.js/blob/2baa971a01bdea4545c1c7e4d42855a33d5b8cc2/README.md)
and Makefile, including source dependencies and WebCodecs variant configuration,
are in the source-only archive. Upstream's build workflow selects Emscripten
6.0.5 and Node.js 24; use those versions plus make, the tools documented by
upstream, and its locked JavaScript build dependencies.

Extract the source-only archive into a new directory. Put the other three
archives into that directory's `build/` subdirectory under the original names
(shown in the table). Install the locked build dependencies with `npm ci`, and
run `make build-webcodecs` with the matching Emscripten toolchain. The rebuilt
runtime library is in `dist/`. This project has verified the distributed
source archives, build recipe and actual upstream runtime checksums, but has
not independently rebuilt the complete WASM library with Emscripten.

The MIT Web application does not bundle these library files into its
JavaScript. To use a modified interface-compatible library, replace the three
files under the deployed `_native-production/<asset-hash>/libav/` directory
with your rebuilt files using their existing names. For local replacement
testing, disable browser caching. For a deployment, publish a new versioned
directory for the modified files and build the application with its matching
asset path; never overwrite a previously published immutable version. Keep
corresponding sources and notices with any redistributed modified library.
The Web code imposes no runtime checksum or relinking restriction; checksums
above identify the reviewed upstream artifacts used for the standard build.

An isolated test build is not a distribution artifact. A production deployment
must serve the sources and this notice alongside the runtime files, preserve
the original library notices and the ability to use a compatible replacement,
and retain the Web application's open source.
