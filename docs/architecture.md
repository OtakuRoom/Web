# Maintainer guide

OtakuRoom Web is a Vue 3 and TypeScript reader. A deployment supplies a static
site and a public `/config.json`. The browser talks to authenticated peers.
There is no content proxy, local repository, upload or editing endpoint.

## Follow a request

| User action | Start here | What must hold |
| --- | --- | --- |
| Load the site | [Shell](../src/app/Shell.vue), [config](../src/catalog/config.ts) | A missing or invalid config blocks initialization. A fixed source list can only narrow access. |
| Open a link | [routes](../src/app/routes.ts), [links](../src/app/links.ts) | Treat the address as a hint. Resolve the exact permitted source and edition. A scene query selects a card. A scene path opens a reader. |
| Explore or subscribe | [directory](../src/workshop/directory.ts), [subscriptions](../src/catalog/subscriptions.ts) | Lists contain sources. Fetch previews for the selected source. Check the latest policy again while committing a subscription. |
| Search or browse | [gallery](../src/workshop/gallery.ts), [query](../src/workshop/query.ts) | Results contain albums. Apply source and tag identity before ordering. Preserve what the reader is interacting with while other sources arrive. |
| Edit category filters | [category filters](../src/workshop/categoryFilters.ts), [presets](../src/workshop/presets.ts) | Intersect the selected category, saved filter and current criteria. Reject ambiguous offers and missing dependencies. Recheck the current publisher and stored subscriptions before copying. |
| Share or follow from a card | [AlbumActions](../src/workshop/AlbumActions.vue), [edition](../src/records/edition.ts), [storage](../src/records/storage.ts) | Use the displayed signed row. Revalidate an edition change only after confirmation and recheck conflicts under the watchlist lock. |
| Open an album | [albumDetails](../src/workshop/albumDetails.ts), [SceneGrid](../src/workshop/SceneGrid.vue), [SceneBookmarks](../src/workshop/SceneBookmarks.vue) | A repeated title cannot identify an edition. Locate scenes by their published identity. Only a fresh explicit ordinary scene selection can authorize an unlock; opening, restoring or traversing an address cannot. |
| Read a scene | [session](../src/reader/session.ts), [access](../src/reader/access.ts), [ledger](../src/account/ledger.ts) | Establish account, policy and reader ownership before sending. A [one-use memory-only selection](../src/reader/browseIntent.ts) is bound to the successful navigation and verified edition. Keep scene and attachment consent separate. |
| Resume or return | [navigation](../src/app/navigation.ts), [records](../src/records/storage.ts), [position](../src/reader/position.ts) | Restore the same card and keyboard focus once the directory settles, or as soon as a card originally selected during loading reappears. An explicit gesture cancels restoration. Only a displayed frame advances reading progress. |
| Review past scenes | [Scene History](../src/records/sceneHistory.ts), [reader](../src/reader/ReaderPage.vue) | Only an opaque selection key goes into browser history. Recheck access for each visit and preserve normal reading progress. An expired selection returns to the list. |
| Review a purchase | [WalletRow](../src/account/WalletRow.vue), [ledger](../src/account/ledger.ts) | Read markers under the current account lock. Never send a payment, query the server or infer a balance from a marker. |
| Chat with Blake | [chat entry](../src/chat/entry.ts), [transport](../src/chat/transport.ts), [account session](../src/account/session.ts) | Start with a zero coin cap. Only a fresh confirmation after a payment refusal permits that draft's displayed cap. The lock covers admission. Stream after releasing it and keep only completed pairs in the current account's tab. |
| Manage an account or open Gift | [account session](../src/account/session.ts), [GiftPanel](../src/account/GiftPanel.vue) | Revalidate the current identity. Show only permitted text inventory. Never send a reward request from the gift screen. |

The routes in [routes.ts](../src/app/routes.ts) serve direct loads and browser
history. App share links open the matching source, album or scene route.
`/favorites` opens Watchlist. Labels in [locales](../src/locales/index.ts)
and feature-local tables follow simplified Chinese, traditional Chinese,
English and Japanese in that order. Keep reading and payment notices in all
four languages.

## Moving between Workshop and Settings

[TabVisits](../src/app/tabs.ts) records up to 48 visits for the two
destinations. A visit retains its own logical parent and browse hints.
[Navigation](../src/app/navigation.ts) projects only the active branch
onto browser history after Vue Router has committed a guarded Tab
destination. It rewinds only to a proved, contiguous in-document history
entry, then writes the destination's ancestor records without mounting
their views. The browser and in-page Back follow the same known parent;
a discarded Forward entry cannot reactivate a parked branch. At a root,
normal browser departure is not intercepted. Reloaded or unknown entries
are validated as new routes, not assumed to own an unseen parent chain.
A pending projection must match the actual traversal, destination and
scope: unexpected traversals do not rewrite an unverified entry. An
account or fixed-source invalidation retires old parked visits and hints.
A same-document Back closes independent sheets or reader fullscreen first.
The source preview belongs to its route. Back to its verified active-Tab
parent closes or changes the preview without another Back, even when it
was selected in a split view and later became a sheet. Closing a preview
without its own entry still replaces that route. An edition confirmation is
cancelled before a verified adjacent gallery traversal continues. An
account page can return along an already proved physical account-to-reader
path in the current source context, which rechecks access without reviving
old views or grants. An expired scene review instead returns to its
explicit, same-scope adjacent History entry, or replaces the invalid route
with the safe list; the opaque key never grants access to a normal reading
session.

Only validated browse hints and scroll or focus locations can be restored.
After a cold Back, the saved card of the same-scope album may use its
verified former-reader location for focus only, never for navigation.
There is one mounted view. Browser tabs share a random reset marker in
local storage. A page returning from another site can reject filters from
before an account change even if it missed the notification. The marker
contains no identity, queries or paths. If it cannot be saved, new filters
stay in the current document. An expired scene review still has to pass
its original review check. New windows and shared links use the public URL.
No saved location can approve a purchase, reveal a sign-in ID or resume
automatic playback. An explicit selection of a saved scene may unlock that
exact immutable album/source/scene only after the current signed directory
admits it. The selection is never serialized in browser history or storage;
an interrupted, rejected or changed selection requires new user action.

## Trust and lifetime

1. [connection.ts](../src/app/connection.ts) owns one network client per page.
   The [network client](../src/network/client.ts) verifies the signed Operation.
   A newer head suspends the old policy while its body is checked. A rejected
   or unavailable policy hides restricted records and prevents new access.
   An older completion cannot overwrite a newer policy. Without a trusted
   country provider, the client uses the App's `Unknown` rule.
2. [PublicationReader](../src/catalog/publications.ts) issues public objects
   from verified source manifests and content-addressed data. Private scene
   packets have a separate projection. Copied metadata and saved URLs do not
   confer reading authority. Preserve the [schema generation contract](../src/content/schema/README.md).
3. [User service](../src/network/user-account.ts) and Pin connections use
   distinct signed Web endpoints. Network reads may retry a transient error
   once. An account write or purchase must never go through that retry path.
4. The browser keeps the installation and account record in IndexedDB. Other
   tabs receive invalidation notices without identifiers, balances or secrets.
   Web Locks serialize account work. An expired wait cannot start an operation
   later. Local wallet and public invitation checks have a separate three-second
   read deadline after acquisition. Start a public invitation copy under the
   lock, wait for the system prompt outside it, then verify the owner again.
   Private sign-in ID copying stays serialized. An admitted purchase retains
   its lock until settlement.
5. Before dispatch, the ledger records the user, publisher, scene identity,
   scene CID and charge kind. A proven unsent request can be retried with a
   fresh action. A missing receipt remains unresolved. A confirmed but unseen
   grant can be retried in the original tab while still authorized. Only
   [visible content](../src/reader/visibility.ts) can clear the unseen marker.
   A poster, offscreen text or wallet refresh is insufficient. The v1 hold
   spans editions. Reuse of a key additionally requires the same signer,
   album identity, CID, signed version, scene version, type and packet.
   A retry of a failed local acknowledgement uses the exact original grants.
   It cannot request another purchase or acknowledge a replacement grant.
6. Visits, watchlist entries, user-added subscriptions and saved filter
   copies belong to the current confirmed account or a separate settled
   anonymous scope within this browser origin. An unresolved identity has no
   active personal records. Retire the outgoing scope before displaying the
   next one; returning to a prior scope restores its saved records. Old
   unowned records are not loaded, migrated, claimed or deleted. Existing
   reading positions remain account-scoped. Device display preferences, public
   catalog definitions and public preset definitions remain shared. This is
   client-side record separation, not cross-device synchronization or a new
   access-control boundary. Revalidate saved paths against the active catalog
   before display, removal or restoration. A gallery action also
   checks the original signed source path and album identity, signer, CID and
   version inside the write lock. Search filters cannot revoke a verified row.
   The server protocol has no purchase lookup, advance quote or idempotency
   key. Browser storage cannot reconcile a transaction on another device.
7. A filtered scene review keeps its own bounded set of 24 viewports.
   Do not overwrite or evict normal page, zoom or paused playback positions.
   Replacing the selection, changing accounts or losing catalog access drops
   the review. A shared URL carries only the canonical scene location.
8. A [saved viewport](../src/records/viewport.ts) is an optional field on a
   reading position. A [reader session](../src/reader/session.ts) must obtain
   its grants independently. After decoding, match the account, source, album
   link and edition, signed path, scene CID, kind and version. Select only a
   valid action from the decoded scene. A visit token lets later samples
   update that row under the history lock without reordering the list or
   reviving cleared visits. Undo creates a fresh token. The [v1 record](../src/records/readingPositions.ts)
   keeps one scene per album on disk. Returning to a previous scene in the
   same tab can reuse one of up to 24 in-memory positions while the latest
   visit still belongs to this reader and publication. Removing the record,
   undoing removal or starting a visit in another tab breaks this link.
   Sound preferences belong only to the same visit in the same document.
   Before closing the reader, sample the visible frame while the visit is
   still valid. A single tab-local exit point can bridge a delayed history
   write. Ignore it unless the saved visit token still matches.

## Bounded work

- Directory readers publish verified partial results, retry missing manifests
  and cancel obsolete requests. A previously displayed result must not survive
  a revoked source or account change. A direct link skips optional statistics.
  When the directory is visible, it can request the album rating separately.
  The [catalog](../src/app/runtime.ts) remembers at most 64 verified page
  locations by catalog generation, source and album CID. Resolve the name
  again on every open. Skip earlier pages only for the same signed path and
  a verified prefix. Recheck the matching page. A timeout while checking a
  known publisher or page must not select another edition with that CID.
- A category keeps its search and selection in the current history entry
  and per-tab memory. Shared links omit both. A fixed deployment scopes
  the personal saved filter library by both the current personal scope and
  the sorted source list. Published preset definitions stay public. Compare and
  replace the current scope's library and enabled order together under a Web Lock. Keep the draft on
  a conflict or storage error. Validate exclusions as strictly as requirements.
- Above 512 albums the search yields between batches and cancels superseded
  work. Publish results and their criteria together. Withdraw invalid rows
  immediately. Keep only the top 12 matches for each ranked preview.
- The [bookmark list](../src/workshop/SceneBookmarks.vue) shows at most
  48 published marks and one last-read shortcut at a time. Selecting one
  resolves a scene identity, reveals the right list page and focuses the
  card. This action has no reader session and cannot submit a purchase.
- [Viewport sampling](../src/reader/viewport.ts) waits for scrolling to
  settle. Video time updates are sampled at most once every two seconds.
  Pause, completed seeks and speed changes also request a checkpoint.
  Recheck ownership and visibility before saving any sample.
- The watchlist indexes canonical album links and source-scoped identities
  once per saved list. A gallery can offer a newer edition from a complete,
  currently permitted signed directory it already loaded. Resolve identities
  across the directory before filtering. A different signer, duplicate identity or conflicting
  version blocks replacement. A confirmed change rereads the complete signed
  catalog. The storage lock then checks the latest saved list. Source and
  scene bookmarks remain independent of album editions.
- [Public snapshots](../src/catalog/snapshots.ts) keep one directory for
  offline Back and up to 96 previews of each kind (sources and album or
  scene covers). A new signed path or a definitive refusal retires earlier
  views of that publisher, even while an album is open. A timeout preserves
  verified pages at the same path but cannot authorize a watchlist change.
  These snapshots never grant access to a scene.
- [Artwork](../src/ui/Artwork.vue) limits transfer and decode concurrency,
  retires distant images and releases object URLs. The [public preview cache](../src/catalog/artwork.ts)
  accounts for both the Blob and retained bytes under a shared 8 MiB limit.
  Source records retain only an icon availability flag. Read an evicted icon
  from its original signed path after checking current permissions.
- The [video bridge](../src/media/video-bridge.ts) gives the page's media
  element an opaque same-origin handle. Its [worker](../public/media-worker.js)
  binds reads to the requesting tab. The reader checks permission before
  accessing ranges. The [block cache](../src/network/media-blockstore.ts)
  retains at most 48 MiB and 512 blocks. The worker retains no account keys.
  Reconnect and seek must reuse the live authorization or stop.
- The [native decoder](../src/media/native-scene.ts) checks container support
  before requesting an attachment. A browser may still reject the encrypted
  stream's codec after authorization. Never label the video ready from a
  poster or the resolution of `play()`.

### Attachment size checks before purchase

The scene supplies file names and byte counts. The reader can rule out a
header-only file without fetching private bytes. It requests no attachment
grant when every file is ineligible. A readable sibling still uses the
normal group confirmation and only eligible files are read.

The Web client uses the following minimum sizes in bytes for standalone
files. They define the supported purchase profile. A smaller, unusually
compact encoding can be excluded even if an external player can open it.

| File | Bytes | Space reserved in a compact one-frame example |
| --- | ---: | --- |
| JPEG | 96 | SOI, quantization table, a single-component DCT frame, scan and EOI (2 + 69 + 13 + 10 + 2) |
| PNG | 67 | Signature, IHDR, one IDAT with a tiny compressed scanline, IEND (8 + 25 + 22 + 12) |
| GIF, WebP | 28 | GIF screen, image descriptor, data and trailer, or RIFF plus a single VP8L stream |
| WebM, MKV | 128 | EBML header, segment header, info, tracks and a cluster with a sample (20 + 5 + 21 + 32 + 50) |
| MP4, M4V, MOV | 640 | File type, movie metadata including a video track and sample tables, media data (20 + 576 + 44) |

The 96-byte JPEG example uses a single 8×8 gray block and SOF9 with
default arithmetic coding conditions. A browser that cannot decode this
encoding can still reject it after authorization.

The video examples use a silent 16×16 VP9 frame. Container layouts and
codec headers vary. Size alone cannot establish integrity, decodability
or successful display. Keep the risk notice and verify the actual frame.

## Verification

Use [the pinned toolchain](../README.md#development) and the same command
order as [Web validation](../.github/workflows/app-ci.yml). Run the ordinary
build and its browser tests before the production codec build replaces
`dist`. Keep fixtures and issuer state on loopback.

| Check | Coverage |
| --- | --- |
| `corepack pnpm test` and `corepack pnpm test:proto-sync` | State transitions, catalog policy, schema compatibility, network limits, release metadata |
| `corepack pnpm build` and `corepack pnpm test:browser` | Public preview build, responsive UI, themes and startup failures |
| `corepack pnpm exec playwright test -c tests/media/playwright.config.ts` | Actual Vue entry point, synthetic accounts, signed catalogs, billing, navigation and media. Requires FFmpeg and a browser with WebGL for the layered renderer. |
| `corepack pnpm exec playwright test -c tests/network/playwright.config.ts` | Local Kubo peers, native browser transport, range and tab isolation |
| [Native publication tests](../tests/native/README.md) | Signed source discovery, opaque packet provenance, inventory and partial manifests |
| `corepack pnpm build:native-production` and `corepack pnpm test:native-production` | [Production codec](../native-scene-codec/README.md), isolated issuer, actual service worker, and missing reader assets |
| `node --test scripts/prepare-pages.test.mjs` | Deployment manifest validation and artifact integrity |

For cross-engine checks, install the matching Playwright browsers and pass
`--browser=firefox` or `--browser=webkit` to the media command. Run Firefox
with a WebGL-capable display for the pixel test. Where native WebGL, a codec
or a system share sheet is unavailable, record the limitation separately.
An isolated test run cannot establish real service availability, billing,
geographic enforcement, advertising rewards or physical device behavior.
