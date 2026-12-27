# OtakuRoom Web | 御宅室 Web

An open-source, read-only web client for OtakuRoom. Browse published albums, search
and filter content, read scenes, play videos, and view attachments in the browser.
Access to content remains subject to its publisher's authorization.

御宅室的开源只读网页版，支持浏览相册、搜索筛选、阅读场景、播放视频和查看附件。
内容访问仍须遵守发布者的授权。

The Web source code is licensed under the MIT License. You are welcome to use,
adapt, and contribute. Third-party components retain their original licenses,
and the MIT license does not change the terms for other OtakuRoom products,
services, or user content.

网页版源码采用 MIT 许可证，欢迎使用、修改和贡献。第三方组件保留原许可证；
本许可不改变御宅室其他产品、服务或用户内容的原有条款。

The Web client is in development and testing, not a formally launched commercial
service. A viewer account is required for reading scenes. By default, the first
successful server sign-in automatically establishes a real temporary account.
A valid private App sign-in ID can restore the existing account and wallet
instead; keep this ID confidential. The current coin balance and scene or
attachment charges follow the existing server rules and authenticated receipts.
The Web client does not provide coin rewards for sharing or introduce a new
pricing, top-up, or voucher mechanism. An unavailable service
or uncertain account creation never creates a different account. An interrupted
initial sign-in can be recovered only when the current authenticated PeerId
matches the strictly persisted creation marker; older or changed identities
are never retried as a new wallet. Accounts use the dedicated UserServer Web
protocol over authenticated WSS or WebTransport from the fixed official signed
Operation. The browser dials only the independent peer specified by
`user_server.web_peer_id` and `user_server.web_peer_addrs`. Without a valid
Web endpoint, sign-in never proceeds and no account is created. Opening a scene by a
user click requests normal coin access; direct links or refresh require an
explicit reading action. Starting a slideshow displays a notice that entering
subsequent locked scenes may spend coins. Unknown purchases are not retried automatically.

The standard build can display configured public directory previews but does
not include the native codec. A separate production reading build enables the
authorized reader and uses the current signed Operation for its source catalog;
the isolated, self-owned fixture build remains a separate test mode. No
anonymous access route remains.

网页版目前处于开发测试阶段，尚未正式商用上线。首次成功连接并登录后，
系统默认自动创建真实临时账户；也可以使用有效的 App 私密登录 ID 恢复原账户
及钱包，请妥善保管该 ID。金币余额和场景、附件消费沿用现有服务端规则，以
服务端认证回执为准；网页版不提供分享赚金币，也不引入新的定价、充值或兑换券机制。
服务不可用或消费结果不确定时，不会擅自创建另一账户或自动重试未知结果的购买。
网页版只连接签名 Operation 中 `user_server.web_peer_id` 和 `user_server.web_peer_addrs` 指定的独立节点。
新连接优先选择 WSS，连接失败时可在发送请求前尝试 WebTransport。缺少有效 Web 端点时，账户服务暂不可用，不会连接原生应用的账户节点。
直接打开阅读链接或刷新页面需要明确的阅读操作。启动幻灯播放时提示后续未解锁场景可能扣除金币。默认构建仅能展示配置允许的公开目录，
不含原生媒体解码器；正式阅读构建从固定签名 Operation 读取来源并正常授权阅读，
与自有素材的隔离测试构建严格分离，不存在匿名免费阅读入口。

## Self-hosting and fixed sources / 自部署与专属源

Use the [production reader build](native-scene-codec/README.md) for a
self-hosted library. With the pinned dependencies and codec prerequisites
installed, run `corepack pnpm build:native-production` once. Serve the entire
`dist/` directory, including the decoder, notices and corresponding sources,
at the root of your own HTTPS origin. Set the production CSP for **your
hostname**, including `script-src 'self' 'wasm-unsafe-eval'` for the decoder.
Use the original build output. The official Pages job restricts its `_headers`
to `web.otakuroom.net` and verifies the whole artifact. Reusing that file on
another host blocks the app.

Edit `dist/config.json` on the server to change sources without rebuilding.
The browser reads it on startup. Reload an existing tab to pick up a change.
The file is public. Never put login IDs, private keys, certificates, API
credentials or server endpoints in it.

**Default** — [public/config.json](public/config.json) ships with this value.
**Browse** shows official sources and this browser's subscriptions.
**Explore sources** uses the signed Operation's recommended list and verified
IPNS summaries. Expand a source to preview up to two rows of albums, then
choose **Subscribe** to keep it on the home page. This list does not use the
native World Store. Search and direct links can still open other allowed
recommendations without subscribing. Use **Manage sources** for an IPNS name
or a source, album or scene link that includes the source address. Move a
subscription up or down to change its place below the official sources in
**Browse**. This does not change access or restart a reader in another tab.
For links without a source, lookup follows the signed official and featured
lists, then custom sources in canonical address order.

When a link points to a permitted custom source outside your catalog, check
the address and choose **Add and open**. The browser checks the signed policy
again before saving the source and opening the linked page. Until you agree,
the page does not contact that source. Opening a link never buys a scene.
Preferences are shared across tabs on the same site.

If one manifest times out, you can browse the other verified albums. Retry
checks the signed source again and requests only missing manifests when the
publication is unchanged. A direct album link stops at the first verified match.

```json
{}
```

**Fixed** — replace this example-only IPNS name with the key of a source
you publish. It does not have to be on the official list.

```json
{
  "sources": ["k51qzi5uqu5dgnpdtp269886l6cf4j93haatjnu2lktltd0axi5sba9x1ejt8b"]
}
```

- Supply 1–128 IPNS names in display order. Duplicate identities collapse
  to one. A single source opens directly on its albums. Multiple sources
  share a catalog. Exploration, source management and saved custom subscriptions
  are disabled.
- The deployment narrows the allowed set. Signed view restrictions still
  apply. Non-official sources also require add permission. An unavailable
  source cannot expand the list. Publisher signatures, authenticated accounts,
  and separate scene and attachment charges remain in force.
- Serve `GET /config.json` directly with status 200, UTF-8
  `Content-Type: application/json` and `Cache-Control: no-store`, before the SPA
  fallback. A redirect, missing file, HTML fallback, malformed JSON, unknown
  key, invalid source, empty list or file over 64 KiB blocks startup. Correct
  the file and select **Retry**. Serve `index.html` for application routes
  such as `/album/view/<cid>/scene/<id>?source=<ipns-name>`.
- Verify in a new browser profile. Open a configured album and its shared
  scene URL, then check a different source is unavailable. Loading a link
  alone does not authorize a purchase. The offline acceptance test
  `corepack pnpm test:native-production` uses a signed fixture and simulated
  server receipts.

**中文说明**　按[正式阅读构建说明](native-scene-codec/README.md)生成一次
`dist/`，将整个目录部署到独立 HTTPS 站点根目录。直接替换站点
`/config.json`，刷新网页即可生效。默认配置 `{}` 下，首页显示官方源和本机订阅。
“探索源”按签名推荐名单读取已验证的 IPNS 简介，可预览相册并订阅；
这里没有接入客户端的 World Store。搜索和打开链接不会自动订阅。
“管理源”支持粘贴 IPNS 名称，以及含源地址的源、相册或场景链接。
上移或下移订阅可调整它在首页官方源之后的显示顺序，不会打断其他标签页正在播放的视频。
未指定来源的链接先按签名名单查找官方源和精选源，再按规范地址顺序查找自定义源。
收到允许访问但尚未添加的自定义源链接时，确认地址后选择“添加并打开”。
网页会再次核对签名策略，保存该源后继续打开原链接。确认前不会读取该源，
打开链接不会自动购买场景。同站点的标签页会同步更新。
专属模式使用上面的 `sources` 数组，关闭探索和源管理，
将示例地址替换为自己发布的源。单源直接显示相册，多源按配置顺序展示；
外源直链、旧订阅和历史收藏不能扩大目录。非官方源仍需符合当前签名策略的
添加与浏览权限，场景和附件分别通过原账户服务授权。该文件公开可读，
请勿存放任何凭据。请使用原始构建产物，在自己的域名上配置下文的正式版 CSP，
解码器需要 `script-src 'self' 'wasm-unsafe-eval'`。官网 Pages 流程生成的
`_headers` 仅允许官网域名，直接套用会阻止脚本加载。
让服务器先单独返回 JSON，避免被单页应用的 HTML 回退覆盖。
文件缺失、格式无效或空列表时页面暂停启动，修好后可直接重试。

### Account, reading recovery and gifts / 账户、恢复阅读与礼物

Open `/account` to check the balance and most recent charge. `/account/security`
shows the private recovery ID only on request, and handles switching and
signing out. If switching fails, enter the new ID again or choose to resume the
previously saved wallet. Refreshing the page follows the saved login. Use
`/account/invitations` to check an uncertain binding without submitting a code
again. A balance refresh never authorizes another submission. Gifts have their
own page at `/gifts`.
On a small screen these pages are also reachable from the reader’s **More**
menu. Back returns to the same tab’s reader, paused, when the account, source
and scene still match. It can reuse an existing grant but cannot buy one.

Favorites stay in the browser for this site. Adding another favorite never
truncates the list. A failed save leaves the last saved value in place. You can
remove a broken link in **Favorites** and undo the removal. Choose **Check for
updates** to check saved albums by source. You can stop the check or retry
incomplete sources. Confirming **Update favorite** rechecks the signed source,
publishing key, album identity and exact edition before replacing a single link.
The catalog must be complete and unambiguous. Older links without identity data
remain separate.
No charge, reading grant or saved position moves to another edition.

After a scene first becomes visible, this browser remembers the location for
up to 24 albums per account, keyed by source and album. An incoming App share
can select a different card explicitly. Neither selection starts a purchase.
On touch screens and with a mouse, a second tap on an album cannot immediately
activate a paid scene that just appeared under it.

**History** groups earlier visits by album and source. The browser keeps up to
100 links, favoring the latest visit to each album. Confirm removal of one album
or clear the site's history, including entries hidden by the search filter.
This also clears the selected reading positions for the current account.
Other accounts' positions and favorites are kept. On long pages, Page Up and
Page Down scroll inside the reader. Explicit layout choices
carry to compatible scenes in the same album for this tab and account.

A purchase receipt and a visible page are separate events. On a read
failure, choose **Reload content** in the original tab. The key is held in
memory for this account, source and scene version. Repairing one page keeps
the others, the selected page and zoom. A failed slide stays paused after a
successful retry. The slideshow also pauses if its page is no longer visible
or the window is resized while waiting to open the next paid scene.

Before the first visible frame, the browser keeps a non-secret record that
blocks a second purchase in the same browser profile on the same origin.
Refreshing, closing the tab or switching accounts loses the in-memory key.
A balance check cannot recover it or settle a missing receipt. The current
server has no purchase lookup or idempotent retry, so the site never repeats
an uncertain purchase. Clearing site data or using another profile, device
or origin removes this local protection. Once a frame has been shown, future
visits follow the normal server purchase rules.

**Playback and cache.** Host `/media-worker.js` at the site root as JavaScript
over HTTPS. Keep `worker-src 'self'` and `media-src 'self'` in your CSP. The
worker needs to control the page and only handles private `/_media/` video
requests. It checks the requesting tab and uses an opaque, temporary URL.
It stores no media, keys or account data and never uses an HTTP content gateway.
An existing worker from another script at the same scope prevents activation.

For MP4 and WebM video scenes, the browser checks the media bridge before
requesting scene access. Once the scene is unlocked it checks the file path
and container before asking you to pay separately for playback. A container
check cannot guarantee support for the actual codec. The player requests
ranges, including the tail index when needed, in chunks of at most 256 KiB.
Playback can start well before the entire file has arrived. A full viewing
can still transfer the entire file. Ordinary attachment galleries retain
their 32 MiB total limit. All directories are limited to 128 files.

Images and video share a tab-local UnixFS block cache capped at **48 MiB
and 512 blocks**. It evicts least-recently-used blocks first. This budget
excludes decoding surfaces and browser playback buffers. The client clears
the cache on account or catalog invalidation and when leaving the site.
The cache grants no access. Cached frames can remain usable offline, but
missing blocks need a connection. There is no persistent offline library.

A stalled seek shows its target time. Reloading after a timeout resumes at
that position, paused, using the same in-memory authorization. Repeated
requests for an unavailable range share a bounded retry budget.

The publication reader also keeps up to **8 MiB and 96 public covers and
thumbnails** in memory. Cards release their image URLs when far off screen.
Returning from an album while offline can show the last verified list in
the same tab. The list is checked again on reconnect. Switching accounts or
losing the source policy drops this snapshot. It cannot unlock a scene.
Isolated acceptance uses Chromium. WebKitGTK has been tested with synthetic
media. Firefox, mobile Safari, native sharing and OS fullscreen need separate
device checks.

The gift panel can display text-only inventory from an eligible official Source
selected by the current signed Operation. It reads signed Source metadata and
shows only the publisher and destination domain. It does not open the
destination, request advertisement media, send advertising or reward callbacks,
or grant coins. If there is no eligible inventory, the labeled sample remains;
an unavailable inventory is reported separately. Invitation redemption remains
separate. The isolated acceptance fixture uses synthetic signed inventory, not
live advertisements.

在 `/account` 可查看余额和最近一笔消费。登录与安全页 `/account/security` 可按需显示
恢复登录 ID、换号或退出，推荐码和礼物各有独立页面。小屏阅读可从“更多”进入账户和礼物。
同一标签页返回时，若账户、来源与场景仍匹配，可凭已有授权恢复原位置，视频保持暂停。

换号失败可重新输入登录 ID 或明确返回原账户。刷新仍按已保存的账户登录。
邀请码绑定结果不明时，可在邀请页核对。刷新余额不会再次提交邀请码。
部分目录超时仍可浏览已验证的相册。重试时重新核实来源，签名路径未变就只补缺页。

收藏保存在当前浏览器，新增收藏不会挤掉早期条目。保存失败会保留原记录。
失效链接可在收藏列表移除或撤销移除。“检查新版”按源核对相册，可随时停止或只重试未完成项。
选择“更新收藏”时会再次核对完整来源目录、发布者签名、相册身份和指定版本，仅替换已确认的条目。
旧记录缺少身份信息时保持独立，阅读授权和进度不会转移。

看到正文后，本浏览器会按账户和来源保留最近 24 本相册的阅读位置。
分享链接指定的场景优先，定位卡片不会自动购买。快速连点相册时，会拦截原位置刚出现的付费场景。

历史按来源和相册归组，最多保存 100 条链接，优先保留各相册最近一次访问。
可移除单本相册的记录，或在确认后清除本站全部历史，包括筛选外的记录。
这也会清除当前账户在相应范围内的阅读进度。其他账户的进度和收藏会保留。
长文使用 Page Up 和 Page Down 在正文内滚动。当前标签页内，同一账户打开同一相册
的后续兼容场景时会沿用手动选择的阅读布局。

收到购买回执和看到正文是两件事。加载失败时，请在原标签页点“重新加载内容”。
单页可单独重试，保留其他页面、页码和缩放。正文不可见、加载失败，或在等待下一付费场景时
改变窗口大小，幻灯片会暂停。恢复后由读者继续播放。

在首次显示正文前，同一浏览器配置下的同一站点会保留防重购标记。刷新、关闭标签页或
切换账户都会丢失内存中的阅读密钥。现有服务端没有购买查单或幂等重试接口，核对余额
无法恢复授权或确认单笔消费。网页不会重发结果未知的购买。清除站点数据、更换浏览器配置、
设备或站点后，原有本地标记无法提供保护。正文显示后再次访问仍按正常服务端规则处理。

**播放与缓存**　请从独立 HTTPS 站点根目录以 JavaScript 提供 `/media-worker.js`，
CSP 允许同源 Worker 和媒体。站点根已有其他 Worker 时不会替换它。播放器仅通过
`/_media/` 临时地址向发起播放的标签页按需取数，无公共网关，不持久化视频和密钥。
MP4 和 WebM 视频场景读取前先检查播放通道。取得场景后，再检查文件路径和容器类型，
由用户主动购买视频附件。实际编码仍需浏览器支持。播放器按需请求首尾、跳转所需范围，
单次最多读取 256 KiB，起播无需完整下载。完整观看可能传输整个文件。
普通附件目录仍有 32 MiB 总量限制，所有目录最多包含 128 个文件。

图片和视频共用标签页内存中的 UnixFS 块缓存，最多 **48 MiB、512 块**，优先淘汰最久未用的块。
解码画面和浏览器播放缓冲另占内存。换号、目录失效或离开站点时清空缓存。
缓存不能代替授权。断网时仅可继续使用已缓存内容，缺少的数据需要联网后读取。
视频跳转卡住时显示目标时间。超时后可在原授权下从该位置重新加载，保留倍速并暂停。
播放器会限制同一段视频的自动重试次数。

标签页还会在内存中保留最多 **8 MiB、96 张**公开封面和缩略图，远离屏幕的卡片释放图片链接。
断网时从相册返回，可查看本标签页上次已验证的列表，联网后重新核验。换号或来源策略失效时
清除该列表。离线列表不能用于解锁场景。
隔离验收使用 Chromium，另用 WebKitGTK 验证合成视频。Firefox、手机 Safari、
系统分享和操作系统级全屏仍需独立设备验收。

礼物面板可读取当前签名 Operation 允许的官方来源的签名元数据，仅以文字显示合格广告的发布者和目标域名。
不会打开目标网站、请求广告媒体、发送广告或领奖回调，也不会发放金币。无合格库存时保留明确标注的示例；
库存暂不可读时单独提示。推荐码兑换独立处理。隔离验收使用自造签名库存，不代表已验证线上真实广告。

## Source catalog / 来源目录

The production reader resolves the fixed signed Operation without a test
publisher or preview allowlist. Official sources form the default library;
featured sources follow the App's Explore add and view restrictions. Global
view blocks take precedence; an add-only block does not hide an already
available official source. Source, album, scene, and cached history/favorite
links must belong to the current permitted catalog. The client refreshes the
policy when navigating, before authorization, and while the page is visible.
The same verified Operation is also used for account connection and
reauthentication. Observing a newer signed head suspends the previous
catalog's eligibility until the new body is verified; a failed refresh does
not reuse an old policy. The client checks eligibility again after balance
preflight and immediately before sending a purchase. Within one running client,
previously verified newer Operation records cannot be replaced by a lower sequence
or conflicting content at the same sequence. This is an in-memory watermark,
not a claim to know the latest record across the entire network or after restart.

The regional rules use the App's first matching normalized country code.
This Web release has **no approved country lookup**. It therefore uses the
App's explicit `Unknown` behavior: apply an `UNKNOWN` policy if present,
otherwise use the global policy. A trusted country source and the site's
required unknown-country policy must be established before claiming or
relying on geographic enforcement. Client-side source filtering is not
server-side authorization. The normal server's scene and attachment receipts
still independently authorize protected content.

正式阅读目录来自固定签名 Operation 中的官方源和精选源，区分新增与浏览禁用，
最新地址和历史收藏均须通过当前来源规则。账户连接或重新认证所读取的签名
Operation 同步更新目录，发现更高序号后暂停旧目录的授权资格；新内容验证失败
不继续使用旧规则。余额预检之后和购买请求发送前再次检查当前资格。同一运行期间
已验证的较新 Operation 不会被较低序号或
同序号冲突内容覆盖。这不是跨重启持久化或全网最新证明。
本版本未接入获授权的国家识别服务，按 App 的 Unknown 逻辑处理；仅当有
UNKNOWN 地区策略时执行该策略，否则仅执行全局规则。**正式上线若依赖地域限制，
须先确认可信国家来源和 Unknown 策略。** 目录过滤不是服务端授权，场景及附件仍
分别以正常账户、金币及服务端真实回执为准。

This repository does not include any user content or production authorization
keys. The three original App built-in particle textures are not distributed by
the Web client. Scenes requiring those textures fail closed instead of showing
substitute art.

## Development

Node.js 24, with the pinned pnpm version. The shared
`@otakuroom/canvas-renderer` dependency comes from the
[fixed GitHub Release v1.0.2](https://github.com/OtakuRoom/canvas-renderer/releases/download/v1.0.2/otakuroom-canvas-renderer-1.0.2.tgz), not npm's registry.
CI verifies the exact downloaded archive with SHA-256 before performing a
frozen pnpm install. The lockfile records its URL and integrity.

- SHA-256: `b1d706cf7b54e63bb7598fe980de454917837752da9680a16ebf74bd83d995f2` ([release checksum](https://github.com/OtakuRoom/canvas-renderer/releases/download/v1.0.2/otakuroom-canvas-renderer-1.0.2.tgz.sha256))
- pnpm integrity (SHA-512): `sha512-w+2t1ZOCj/LiTyG7mgmvSBj8lPeMaB6Q3sCULbUwK2HIE+UGQ7BG++aEmqxTyF5snQG3Ud+1+fELd18y04wI5g==`

When upgrading the renderer, obtain the new release archive, independently
verify its checksum, update the fixed URL and expected checksums together,
regenerate the lockfile from the published HTTPS asset, and run the full checks.
Normal installs use the committed lockfile; do not substitute a local file
lock or an unpinned branch URL. pnpm 10.31.0 may omit `resolution.tarball`
when rewriting the lockfile: keep the exact Release HTTPS URL there and verify
a fresh frozen install so it cannot silently resolve the package from npm.

Run:

```sh
corepack pnpm install --frozen-lockfile --ignore-scripts
corepack pnpm test:proto-sync
corepack pnpm typecheck
corepack pnpm test
corepack pnpm build
corepack pnpm test:browser
```

See [MIT License](LICENSE) and the third-party notices under
[public/licenses/](public/licenses/).

The protocol snapshots are maintained from the [canonical upstream source](src/content/schema/README.md) by authorized maintainers. Native media compatibility uses the [production and isolated test build instructions](native-scene-codec/README.md).


## Release version / 发布版本

The Web release version follows the App release version in its `pubspec.yaml`,
without the Flutter build suffix. The Web client sends its own `package.json`
version to UserServer, which applies the existing shared minimum version.

Maintainers with an authorized local App checkout synchronize before release:

```sh
node scripts/sync-release-version.mjs /path/to/app/pubspec.yaml
node scripts/sync-release-version.mjs /path/to/app/pubspec.yaml --check
```

Public builds use the checked-in Web manifest and do not need the private App
repository. 网页版与 App 使用相同的发行版本号（不含 Flutter 构建编号），
共用现有最低版本规则；发行前由维护者从已授权的本地 App 文件同步。

## Deployment security (authenticated Web)

Serve over HTTPS and set the following exact response header on HTML, including
SPA fallback responses. This is a deployable baseline, not a claim that any
production service is already configured. Credentials, pending purchase targets
and the authenticated device identity are origin-scoped IndexedDB records;
account-change notifications carry no private data. IndexedDB does **not**
protect against script running in the same origin. Keep script sources limited,
never introduce third-party executable scripts, and retain the reader's strict
HTML sanitization and remote-resource denial.

```http
Content-Security-Policy: default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; media-src 'self' blob:; font-src 'self'; connect-src 'self' https: wss:; worker-src 'self' blob:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'
```

The dynamic TLS `https:`/`wss:` connect destinations are necessary for ordinary
P2P peers. WSS uses browser TLS verification and WebTransport uses certificate
hashes. Both authenticate the libp2p peer with Noise.
This broad TLS connection policy is not an exfiltration sandbox. No loopback
hostname or development server is whitelisted in the production policy.
Blob URLs hold validated images or media; Vue/renderer use inline *styles*,
not inline scripts. Native media requiring LibAV WebAssembly must add only
`'wasm-unsafe-eval'` to `script-src` when that separately authorized native
build is actually served; never add JavaScript `'unsafe-eval'`.

The public browser node uses only secure WebSockets (WSS) and WebTransport.
It looks up the App's official Pin peer by ID at startup and tries up to six
direct addresses, preferring WSS. Pin and account WebTransport addresses
require two distinct SHA-256 certificate hashes. When both transports are
advertised, the browser tries at most two WSS routes to leave time for
WebTransport. After a disconnect the browser checks for fresh addresses,
limiting Pin lookups to one per 30 seconds. Each project anchor can add one
background peer for block discovery. Operation reads wait up to
five seconds for Pin before continuing with normal Bitswap discovery. Public
bootstrap peers, IPNS verification and CID checks remain in place. Isolated
fixtures skip both project lookups.

The local Vite preview can exercise this same HTTP header by setting
`OTAKU_TEST_CSP=true`. For an isolated native test build, set
`VITE_NATIVE_CODEC_TEST=true` on the preview command. For production native
reading, use `corepack pnpm build:native-production` with the verified
corresponding sources (see [native-scene-codec/README.md](native-scene-codec/README.md))
and set `VITE_NATIVE_CODEC_PRODUCTION=true` on the preview command to verify
the matching CSP. On the production server use the same header above with
only `'wasm-unsafe-eval'` added to `script-src 'self'`; do not add JavaScript
`'unsafe-eval'`. Serve the separately packaged library, its notices and
corresponding source archives at their same-origin paths. These build and
preview commands do not change any production service. Verify real deployment
headers, both authenticated transports and authorized reading before launch.

部署正式版本时须使用 HTTPS，并配置上述内容安全策略；本地测试参数不会修改
生产服务。完整原生媒体测试仅限合法、自有的授权素材及隔离服务，不能据此声称
线上已开放完整阅读能力。

### Production Pages deployment

The public canonical origin is `https://web.otakuroom.net`. After the existing
validation workflow passes on this repository's `main`, its production job
publishes the **same tested native-production dist** to the existing Direct
Upload project `otakuroom-web` with a locked Wrangler. It does not publish pull
requests or previews. The preparation step adds the canonical-only CSP, exact
versioned-asset cache rules and static asset 404s; SPA routes retain their index
fallback. The manifest sits outside the uploaded directory.

Before the first production run, configure the protected GitHub
`web-production` environment for `main` only with
`CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN` secrets (the target's
Cloudflare account, Cloudflare Pages Edit, no DNS permission) and
`CLOUDFLARE_PAGES_PRODUCTION_BRANCH` variable matching the existing Pages
project. Keep the existing aliases/preview protections; they are not modified
by this workflow. Do not place credentials in the repository. A failed or
unverified publishing run is not a successful deployment; inspect the exact
Pages deployment before any retry. To revert, temporarily disable this
workflow's publishing job or environment access and use the Pages rollback
control to the previous verified production deployment. A page that was
already open may require reloading if its old versioned asset is no longer
available; an unknown account or debit must never be replayed automatically.
