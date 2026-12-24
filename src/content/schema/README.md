# Publication protocol snapshot

The six production publication definitions and two test-only definitions
are copied byte-for-byte from the canonical OtakuRoomProto repository at the
revision in [source-revision.txt](source-revision.txt). Their specific contents
are released with this Web project under MIT. The private upstream repository
as a whole is not part of this license grant. Web is not a second protocol
source of truth.

The two test snapshots, `common/enums.proto` and `p2p/operation.proto`, are
stored in `tests/media/fixtures/` as `operation-enums.proto` and
`operation.proto`; they are used for synthetic fixture metadata, not for the
production browser projection. `sources.sha256` covers all eight exact
canonical paths. The browser uses static JavaScript codecs generated from the projected JSON
by the pinned development CLI. It does not use reflection or runtime JavaScript
compilation; the native reader preserves separate authorization checks.

## Maintainer-only synchronization

Use a local checkout of the authorized canonical Proto source. First verify the
checkout and its revision through your normal local workflow. Review whether
each proposed update is appropriate for public distribution; the current
eight-file scope is not an approval to publish all future private changes.

```sh
node scripts/sync-proto.mjs /path/to/local/proto <verified-40-character-commit>
node scripts/project-user-protocol.mjs /path/to/local/proto
corepack pnpm test:proto-sync
corepack pnpm build
```

The script only reads the eight fixed files and writes their Web copies,
checksums, supplied revision, two generated JSON descriptors and their static
JavaScript/type declarations. It does not
contact Git, the network, or credentials, and does not commit or push. It reads
and validates all inputs before modifying any target. Repeating the same input
does not change the output. Review the local diff and tests before publication.
The revision argument is a maintainer assertion; the script does not infer or
verify it using Git.

The UserServer projection is maintained by the separate, explicit
[approved-field script](user-protocol.md); it reads only the pinned local Git
objects. The build regenerates the expected static outputs in a temporary
directory and checks byte equality. Do not edit the generated files manually.
