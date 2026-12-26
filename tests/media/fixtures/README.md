# Synthetic media fixtures

The three 16×16 PNGs are solid RGB pixels in red, green and blue, generated
from scratch without external imagery. The MP4 fixture is a 32×32, 2 fps,
two-second lossless VP9 synthetic sequence: one second red followed by one
second blue, without audio.

Reproduce MP4:

```sh
ffmpeg -f lavfi -i 'color=c=red:s=32x32:r=2:d=1' \
  -f lavfi -i 'color=c=blue:s=32x32:r=2:d=1' \
  -filter_complex '[0:v][1:v]concat=n=2:v=1:a=0' \
  -c:v libvpx-vp9 -lossless 1 -pix_fmt yuv420p -an colors-vp9.mp4
```

The two test-only definitions (operation and common enums) are copied verbatim from OtakuRoomProto
`92d3a2848a041397825d944aa572e8ac80f8f77f`. It generates a temporary
synthetic policy only, not any production setting. The current native publication runner is described in `../../native/README.md`.

`generate-thumbnails.py` creates the three synthetic JPEGs (source avatar,
portrait cover, and square cropped cover). They are test artwork, not
representative of any actual public artist or official album.

`generate-sharing-box.dart` writes a genuine Hive CE sharing box using the
native client's pinned Hive CE commit `5404701576ae04530beaae9fc0e02ada02a200b3`.
Pass an isolated empty directory and the two JPEG paths to the script using a
Dart package configuration that resolves that exact package. It writes only
self-created non-media sentinel values, the public image bytes, and an updated
thumbnail to test the actual on-disk latest-frame semantics. The reader never
requests another value's bytes. The copied `public-thumbnail.hive` fixture is
only used for tests; no production sharing box or content key was used.
