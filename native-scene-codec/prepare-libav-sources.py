#!/usr/bin/env python3
"""Prepare corresponding build sources from verified upstream archives."""
import argparse
import hashlib
import pathlib
import shutil
import tarfile

SOURCE_DIGESTS = {
    "libav.js.tar.xz": "20b99a825c62f72bcf4a5acaa3855d43c25e712810dcf70459bede8fa48d5305",
    "ffmpeg-9.0.2.tar.xz": "8c3850283eb25fa026482078a04051e0be17347b09ef81a0849bec15a96e002e",
    "opus-1.6.1.tar.gz": "6ffcb593207be92584df15b32466ed64bbec99109f007c82205f0194572411a1",
    "emfiberthreads-1.3.tar.gz": "0fe933d7742de3b3213608e0fb087a1ae0d060604d5835f7c9cdfcee0fc8cbcb",
}

# Upstream test media are not inputs to building the WebCodecs variant.
# Do not copy them into the corresponding source distribution.
EXCLUDED_TEST_MEDIA = {
    "tests/files/bbb_bitrate.webm",
    "tests/files/bbb_chapters.mp4",
    "tests/files/bbb_input.mp4",
    "tests/files/bbb_input.webm",
    "tests/files/sandwich-av-mp4a.40.5.mov",
}


def digest(path):
    sha = hashlib.sha256()
    with path.open("rb") as file:
        for chunk in iter(lambda: file.read(1024 * 1024), b""):
            sha.update(chunk)
    return sha.hexdigest()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("upstream", type=pathlib.Path)
    parser.add_argument("output", type=pathlib.Path)
    args = parser.parse_args()
    for name, expected in SOURCE_DIGESTS.items():
        if digest(args.upstream / name) != expected:
            raise SystemExit(f"Upstream source archive hash mismatch: {name}")
    args.output.mkdir(parents=True, exist_ok=False)
    sanitized = args.output / "libav.js-source-only.tar.xz"
    omitted = set()
    with tarfile.open(args.upstream / "libav.js.tar.xz") as reader, tarfile.open(
        sanitized, "w:xz", format=tarfile.PAX_FORMAT
    ) as writer:
        for member in reader:
            if member.name in EXCLUDED_TEST_MEDIA:
                omitted.add(member.name)
                continue
            writer.addfile(member, reader.extractfile(member) if member.isfile() else None)
    if omitted != EXCLUDED_TEST_MEDIA:
        raise SystemExit("Upstream source archive test inventory changed.")
    for name in SOURCE_DIGESTS.keys() - {"libav.js.tar.xz"}:
        shutil.copyfile(args.upstream / name, args.output / name)
    for path in sorted(args.output.iterdir()):
        print(f"{digest(path)}  {path.name}")


if __name__ == "__main__":
    main()
