# OtakuRoom Web | 御宅室 Web

An open-source, read-only web client for OtakuRoom. Browse published albums, search
and filter content, read scenes, play videos, and view attachments in the browser.
Access to content remains subject to its publisher's authorization.

御宅室的开源只读网页版，支持浏览相册、搜索筛选、阅读场景、播放视频和查看附件。
内容访问仍须遵守发布者的授权。
See [App and Web differences / 手机 App 与网页版的功能差异](docs/app-parity.md).

The Web source code is licensed under the MIT License. You are welcome to use,
adapt, and contribute. Third-party components retain their original licenses,
and the MIT license does not change the terms for other OtakuRoom products,
services, or user content.

网页版源码采用 MIT 许可证，欢迎使用、修改和贡献。第三方组件保留原许可证；
本许可不改变御宅室其他产品、服务或用户内容的原有条款。

## Reading on the web / 网页阅读

The Web client is in development and testing. Open Workshop to browse online publications. Settings contains language,
appearance and account controls. The browser has no local library, uploads or
editing tools. See the [maintainer guide](docs/architecture.md) for the module
layout, trust boundaries and isolated test paths.

**Workshop** and **Settings** each remember their last page while you
stay in this tab. From the reader, use **More → Settings**. Select
**Workshop** to return to the scene. Both the in-page and browser Back
buttons follow the active section's own navigation history. At its start
page, browser Back may leave the app rather than return to another section.
Selecting the current section again opens its start page. Signing out or
switching accounts clears the parked pages and their filters. Visit history,
watchlists, user-added subscriptions and saved filters belong to the current
confirmed account within this browser profile. A confirmed anonymous session
uses its own records. While identity is unresolved, personal records are not
shown. Switching back restores that account's records. Old unowned records
are not automatically loaded, migrated, claimed or deleted. Language, theme
and other device preferences stay shared; public catalog and published
preset definitions remain public. Records do not automatically sync across
devices, and reading permissions and purchase behavior are unchanged.

The standard build previews configured public catalogs. The production reader
includes the native decoder and uses the fixed signed Operation. It requires
a viewer account. A successful first sign-in can create a real temporary
account. An App sign-in ID restores the existing account and wallet. Keep it
private. An interrupted first sign-in requires the same authenticated peer and
a matching saved creation record. The client will never silently replace an
uncertain wallet.

The account service uses only the signed `user_server.web_peer_id` and
`user_server.web_peer_addrs`. It prefers WSS and can try WebTransport before
sending the request. Without a valid Web endpoint it cannot sign in or create
an account. The client offers no top-ups, vouchers or rewards for sharing.

An explicit selection of a verified ordinary image or text scene (such as
opening its card or deliberately moving to the next scene) can request access
and incur a charge without a separate scene confirmation. Opening a scene
address or share link directly, refreshing, going Back or Forward, or
restoring a tab's page does not start a new purchase. When manual scene
confirmation is shown, **Read using coins** requests access. Video and
attachment scenes retain scene confirmation; separately charged files or
playback require separate confirmation. The service determines each charge
and returns the cost in its receipt. There is no advance price quote. A slideshow starts
with unlocked content only. To allow further scene purchases, explicitly opt
in for that run and review the maximum number of scenes shown. This consent
does not cover attachments. See the reading recovery section below
before leaving a tab with an unresolved purchase.

网页版处于开发测试阶段。从“创意工坊”浏览在线来源和相册，在“设置”中选择语言、外观或进入账号。
网页版不提供本地仓库、上传或编辑。默认构建只预览已配置的公开目录。
正式阅读构建包含原生解码器，使用固定的签名 Operation 和正常的账号授权。

“创意工坊”和“设置”各自保留当前标签页中的浏览位置。阅读时从“更多”进入“设置”，
再点“创意工坊”可回到原场景。页面内返回与浏览器后退均沿当前栏目的路径逐级返回，
在该栏首页使用浏览器后退可能离开应用，而不会返回另一栏的旧页面。
再次点选已选中的栏目可回到该栏首页。换号或退出登录会清除暂存的页面和筛选。
历史、关注、自加订阅和自己保存的筛选按本浏览器中当前已确认账号分别保留；明确未登录时使用独立匿名记录。
身份尚未确认时不显示个人记录，切回原账号会恢复其已有记录。无归属的旧记录不自动加载、迁移、认领或删除。
语言、主题等设备偏好仍共用，公开目录和发布的预设定义仍是公用内容。记录不自动跨设备同步，原阅读权限和费用规则不变。

首次成功登录可能创建真实临时账号。也可用 App 的私密登录 ID 恢复原账号和钱包，
请妥善保管。首次登录中断时，网页会核对创建记录和已认证的节点身份，不会擅自新建钱包。
账号服务只使用签名 Operation 指定的独立 Web 节点。连接首选 WSS，发送请求前可尝试
WebTransport。缺少有效端点时无法登录或创建账号。网页不提供充值、兑换券或分享奖励。

主动选择已验证的普通图片或文字场景（例如点击场景卡片或明确切换到下一场景）可直接请求授权，
可能产生费用，无需另行确认场景。直接打开场景地址或分享链接、刷新、前进后退或恢复栏目页面
不会发起新的购买。出现手动确认时，选择“使用金币阅读”请求场景授权。
视频或附件场景仍须确认场景授权；单独计费的文件或播放需要另行确认。
服务端不提供购买前报价，实际费用以认证回执为准。
幻灯播放默认只展示已解锁内容。允许本次自动消费前，请查看最多购买的场景数。
这项同意不包含附件。消费结果未明时，请保留原标签页，参阅下文的恢复阅读说明。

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

With the default [public/config.json](public/config.json), **Subscribed**
shows sources included by the signed catalog and those saved in the current
personal scope in this browser.
**Explore** lists sources from the signed recommendations. Select one to
see its publisher, preview up to eight albums and subscribe. The Web client
does not connect to the native World Store. **Global Search** returns albums.
Use the source filter to narrow results. You can search and open a permitted
recommendation without subscribing.

In **Categories**, use **Edit Filter** to create a filter or select one from
a subscribed source. **Done** saves the order and copies selected publisher
filters into your library. Creating, editing and deleting your own filters
takes effect immediately, even if you cancel the ordering step. Categories
remember separate selections in this tab. A search within a category narrows
the selected filter. **All** clears that selection without clearing your
search. If a source or tag is unavailable, choose another filter or **All**.

The saved filter library belongs to the current personal scope and is shared
across tabs using that scope. A dedicated deployment uses a separate library
for each configured set of sources. Changing their order preserves that library.

Choose **Add source** to paste an IPNS name or a source, album or scene link
that includes a source address. **Manage subscriptions** lets you reorder and
remove saved sources. The order is shared across tabs using the same personal
scope on this site. Reordering
does not restart an active reader. When a link omits its source, lookup tries
the signed official and featured lists, then custom sources in canonical order.
If a previously located publisher times out, retry the link. A timeout alone
cannot redirect a known album to a different publisher.

For a permitted source outside your catalog, verify the address before choosing
**Add source and open**. The browser checks the signed policy again, saves the
source and continues to the original destination. It never contacts that source
before you agree.

If one manifest times out, you can browse the other verified albums. Retry
checks the signed source again and requests only missing manifests when the
publication is unchanged. A direct album link stops at the first verified match.
The scene list opens without waiting for ratings. If ratings arrive later,
the search box and scene cards stay in place.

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
`/config.json`，刷新网页即可生效。默认配置 `{}` 下，“订阅”列出签名目录内置的来源和
当前个人身份保存的订阅。“探索”只列来源，点选后可看发布者、预览至多八本相册并订阅。
网页未接入原生 World Store。“全局搜索”只列相册，可按来源筛选。搜索和打开链接不会自动订阅。

在“添加来源”中粘贴 IPNS 地址或含来源地址的分享链接。在“管理订阅”中调整顺序或取消订阅。
同站点使用同一身份的标签页会同步订阅，调整顺序不影响正在进行的阅读。
未指定来源的链接先按签名名单查找官方源和精选源，再按规范地址顺序查找自定义源。
收到允许访问但尚未添加的来源链接时，核对地址后选择“添加来源并打开”。
网页会再次核对签名策略，保存后回到原链接。确认前不会读取该来源。

专属模式使用上面的 `sources` 数组，关闭探索和源管理，
将示例地址替换为自己发布的源。单源直接显示相册，多源按配置顺序展示；
外源直链、旧订阅、历史记录和关注列表不能扩大目录。非官方源仍需符合当前签名策略的
添加与浏览权限，场景和附件分别通过原账户服务授权。该文件公开可读，
请勿存放任何凭据。请使用原始构建产物，在自己的域名上配置下文的正式版 CSP，
解码器需要 `script-src 'self' 'wasm-unsafe-eval'`。官网 Pages 流程生成的
`_headers` 仅允许官网域名，直接套用会阻止脚本加载。
让服务器先单独返回 JSON，避免被单页应用的 HTML 回退覆盖。
文件缺失、格式无效或空列表时页面暂停启动，修好后可直接重试。

### Account, reading recovery and gifts / 账户、恢复阅读与礼物

Open `/account` to check the balance and most recent charge. Select the
balance for **Coin Rules**. The wallet distinguishes an unknown purchase
outcome from a confirmed purchase whose display is still unconfirmed.
The counts cover this browser, account and permitted sources. An account
page opened from a specific source only counts that source. A balance
refresh cannot confirm a particular charge or recover a lost key.

`/account/security` shows the private recovery ID only on request. Use it for switching and
signing out. If switching fails, enter the new ID again or choose to resume the
previously saved wallet. Refreshing the page follows the saved login. Use
`/account/invitations` to check an uncertain binding without submitting a code
again. A balance refresh never authorizes another submission. Gifts have their
own page at `/gifts`.

Paste a code or an official invitation link into the invitation field.
The browser extracts the code locally. Review the current terms and confirm
before submitting. **Copy invite link** includes only your public invitation
code. Keep the private sign-in ID out of this field.

On a small screen these pages are also reachable from the reader’s **More**
menu. Back returns to the same tab’s reader, paused, when the account, source
and scene still match. It can reuse an existing grant but cannot buy one.

Use **More** on a gallery card to generate a share link or change your
watchlist without entering the album. On a desktop, point to the card
or Tab from the link to **More**. Sharing includes the album and its
source, without private search, account or invitation data. Use **View**
to change **Grid Size** and cover blur. Blurring covers leaves scene
thumbnails and reader pages unchanged.

Your **Watchlist** stays in the current personal scope in this browser.
Adding an item keeps
all earlier entries. A failed save leaves the last saved value in place. You can
remove a broken link in **Watchlist** and undo the removal. Choose **Check for
updates** to check saved albums by source. You can stop the check or retry
incomplete sources. Confirming **Update watchlist** rechecks the signed source,
publishing key, album identity and exact edition before replacing a single link.
The catalog must be complete and unambiguous. Source and scene bookmarks
have their own entries. Confirming one update keeps other verified offers available.

An **Update available** label in a gallery opens the new edition’s details.
Viewing the details leaves the saved link intact. No charge, reading grant
or saved position moves to another edition.

In a multi-scene album, **Bookmark** lists publisher labels and your last
read scene when available. Pick a label to focus its card, even in a long
album with repeated titles. If a filter hides that scene, the list tells you
that jumping will clear the filter. Open the card separately to read it.

After a scene first becomes visible, this browser remembers the location for
up to 24 albums per account, keyed by source and album. An incoming App share
can select a different card explicitly. Neither selection starts a purchase.
On touch screens and with a mouse, a second tap on an album cannot immediately
activate a paid scene that just appeared under it.

Use the page control to jump within a multi-page image scene. For a
scrolling scene the control shows a percentage of the available scroll
distance. On a narrow screen, open the counter, choose a position and
select **Jump**. Canceling a drag leaves your reading position unchanged.

The reading position binds to the signed edition and includes the current
page, layout, zoom and relative position when available. A video can resume
paused at the last recorded time and speed. Reopening a page still requires
access to the same account, publication and scene version. A restored
location is not consent to a new purchase.
Only the latest scene in each album survives a reload. This tab can also
remember earlier scenes until the album’s reading record changes elsewhere.
The saved position contains no media, authorization keys or volume settings.

**History** separates albums and scenes. Until source permissions are
verified, saved titles and links stay hidden. Each confirmed account or
anonymous scope keeps up to 100 links, favoring the latest visit to each album. Confirm removal of one album
or clear history for the site's permitted sources, including entries hidden
by the search filter. This only affects the current personal history and, if
present, corresponding reading positions for the current account. Other
scopes' records and positions, out-of-scope records and the watchlist are kept.

Open a scene from **Scene History** to step through the filtered visits, even
across albums. Next goes to an older visit. Previous goes to a newer one.
Each scene still needs its own access check. This leaves your **Continue
reading** position and visit order unchanged. Back returns to the list.
Choose **View album** to browse that album in its own order. A shared link
or a new tab opens the individual scene without your other visits.

On long pages, Page Up and Page Down scroll inside the reader. Explicit layout choices
carry to compatible scenes in the same album for this tab and account.

A purchase receipt and a visible page are separate events. On a read
failure, choose **Reload content** in the original tab. The key is held in
memory for this account, source, signed album edition and scene version.
If the reader cannot save the display confirmation, keep the tab open and
choose **Retry saving**. This only retries the browser's local record.
Repairing one page keeps the others, the selected page and zoom. A failed
slide stays paused after a successful retry. Touching or scrolling the
reading surface stops the slideshow and cancels permission for further
automatic purchases. The slideshow also stops if its page is no longer
visible or the window is resized while waiting to open the next paid scene.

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

For a video scene, the browser checks the playback channel before requesting
scene access. It then checks the file path and container before asking for
separate playback authorization. MP4, M4V, MOV, WebM and MKV depend on the
browser, operating system and codecs. The reader excludes files below
the [standalone media size thresholds](docs/architecture.md#attachment-size-checks-before-purchase)
and containers known to be unsupported. If no file is eligible, it stops
before asking for the additional attachment purchase. In a mixed directory,
one confirmation covers the group. Review which files cannot open here
and which checks are incomplete. Checking again is free. If the results
change, review them before confirming again. A codec failure detected
only **after** authorization may still incur a charge. The player requests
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

Swipe horizontally near the center of a video to preview a seek. Release to
jump. With the reader or a seek button focused, use comma and period to go
back or forward five seconds. Hold Ctrl for thirty seconds. Native player
controls retain their own shortcuts.

A stalled seek shows its target time. Reloading after a timeout resumes at
that position, paused, using the same in-memory authorization. Repeated
requests for an unavailable range share a bounded retry budget.

The publication reader also keeps up to **8 MiB and 96 public covers and
thumbnails** in memory. This budget includes public image bytes retained for
offline decoding. Cards release their image URLs when far off screen.
Returning from an album while offline can show the last verified list in
the same tab. The list is checked again on reconnect. Switching accounts or
losing the source policy drops this snapshot. It cannot unlock a scene.
The isolated tests use synthetic publications and media in Chromium,
Firefox and WebKitGTK. Availability of system codecs and WebGL varies.
Check physical devices, mobile Safari, native share sheets and OS fullscreen
on the platforms you support.

The gift panel can display text-only inventory from an eligible official Source
selected by the current signed Operation. It reads signed Source metadata and
shows only the publisher and destination domain. It does not open the
destination, request advertisement media, send advertising or reward callbacks,
or grant coins. If there is no eligible inventory, the labeled sample remains;
an unavailable inventory is reported separately. Invitation redemption remains
separate. The isolated acceptance fixture uses synthetic signed inventory, not
live advertisements.

在 `/account` 可查看余额和最近一笔消费。“账号与安全”页 `/account/security` 可按需显示
恢复登录 ID、换号或退出。邀请码与礼物各有独立页面。小屏阅读可从“更多”进入账户和礼物。
同一标签页返回时，若账户、来源与场景仍匹配，可凭已有授权恢复原位置，视频保持暂停。

点钱包余额可查看“金币规则”。钱包分开显示消费结果待确认、已授权但尚未确认展示的数量。
仅统计当前浏览器和账号可访问的来源。从指定来源打开账号页时只统计该来源。
在邀请页粘贴邀请码或官方邀请链接后，网页在本地提取邀请码。核对当前规则，确认后才会提交。
“复制邀请链接”仅附带公开的邀请码。请勿在邀请页粘贴私密登录 ID。

换号失败可重新输入登录 ID 或明确返回原账户。刷新仍按已保存的账户登录。
邀请码绑定结果不明时，可在邀请页核对。刷新余额不会再次提交邀请码。
部分目录超时仍可浏览已验证的相册。重试时重新核实来源，签名路径未变就只补缺页。

相册卡片的“更多”可生成分享链接或更改关注，无需先打开相册。桌面上可悬停或从相册链接
按 Tab 到达。分享链接只带相册和来源信息。可在设置中打开“封面毛玻璃”，场景缩略图和正文保持清晰。

关注列表按当前个人身份保存在本浏览器，新增关注不会挤掉早期条目。保存失败会保留原记录。
失效链接可在关注列表移除或撤销移除。“检查新版”按源核对相册，可随时停止或只重试未完成项。
选择“更新关注”时会再次核对完整来源目录、发布者签名、相册身份和指定版本，仅替换已确认的条目。
来源和场景书签各自保存。更新后，阅读授权和进度留在原版本。

在多场景相册中，“书签”按原顺序列出发布者标注的场景，并在有记录时显示最近阅读的场景。
选择书签只定位到对应卡片。若目标被筛选条件隐藏，列表会提前提示定位时将清除筛选。

看到正文后，本浏览器会按账户和来源保留最近 24 本相册的阅读位置。
分享链接指定的场景优先，定位卡片不会自动购买。快速连点相册时，会拦截原位置刚出现的付费场景。
多页图片可直接按页码跳转。瀑布阅读按可滚动的距离显示百分比。小屏上点开进度读数，
选择位置后点“跳转”。取消拖动会保留原位置。

阅读位置会关联已核验签名的版本，并在可用时保存页码、阅读布局、缩放和页内位置。视频可按上次记录的时间和倍速暂停。
再次打开时，需要同一账户取得对应发布路径和场景版本的授权。恢复阅读位置不代表同意新的购买。
刷新后每本相册仅保留最近一个场景的位置。当前标签页还可恢复之前的场景，其他标签页更新这本相册的阅读记录后会失效。
阅读位置中不保存媒体、密钥或音量。

“历史记录”分开显示相册和场景。
未能核对来源权限时会隐藏相应标题和链接。每个已确认账号或独立匿名身份最多保存 100 条访问记录，优先保留各相册最近一次访问。
可移除单本相册，或在确认后清除本站允许访问的来源下的历史，包括筛选外的记录。
此操作仅清除当前个人历史及当前账号在相应范围内的阅读进度（如有）。其他身份的记录和进度、范围外的记录及关注列表会保留。
长文使用 Page Up 和 Page Down 在正文内滚动。当前标签页内，同一账户打开同一相册
的后续兼容场景时会沿用手动选择的阅读布局。

收到购买回执和看到正文是两件事。加载失败时，请在原标签页点“重新加载内容”。
单页可单独重试，保留其他页面、页码和缩放。点按或滚动阅读区会停止幻灯片，并取消本轮后续
自动购买。正文不可见、加载失败，或在等待下一付费场景时改变窗口大小，也会停止幻灯片。
恢复后由读者决定是否继续播放。

授权只适用于原账号、来源、经验证的相册版本和场景版本。如果已读确认保存失败，
保留当前标签页并选择“重试保存”。此操作仅重试本地保存，不发起购买。

在首次显示正文前，同一浏览器配置下的同一站点会保留防重购标记。刷新、关闭标签页或
切换账户都会丢失内存中的阅读密钥。现有服务端没有购买查单或幂等重试接口，核对余额
无法恢复授权或确认单笔消费。网页不会重发结果未知的购买。清除站点数据、更换浏览器配置、
设备或站点后，原有本地标记无法提供保护。正文显示后再次访问仍按正常服务端规则处理。

**播放与缓存**　请从独立 HTTPS 站点根目录以 JavaScript 提供 `/media-worker.js`，
CSP 允许同源 Worker 和媒体。站点根已有其他 Worker 时不会替换它。播放器仅通过
`/_media/` 临时地址向发起播放的标签页按需取数，无公共网关，不持久化视频和密钥。
视频场景授权前先检查播放通道。取得场景后检查文件路径和容器，再由用户另行确认视频附件授权。
MP4、M4V、MOV、WebM 和 MKV 能否播放取决于浏览器、系统和编码组合。
所有文件均过小或已知不受支持时，不会请求购买附件。混合目录按整组计费，确认前请查看哪些文件
无法打开、哪些尚未确认。重新检查不扣费。检查结果变化后需再次确认。
部分编码问题只能在授权后发现，此时仍可能产生费用。
播放器按需请求首尾、跳转所需范围，
单次最多读取 256 KiB，起播无需完整下载。完整观看可能传输整个文件。
普通附件目录仍有 32 MiB 总量限制，所有目录最多包含 128 个文件。

在视频中部左右滑动可预览跳转位置，松手后才跳转。阅读器或快进快退按钮获得焦点时，
按英文逗号或句号可后退或前进 5 秒，按住 Ctrl 同时操作可跳转 30 秒。原生播放控件保留自身快捷键。

图片和视频共用标签页内存中的 UnixFS 块缓存，最多 **48 MiB、512 块**，优先淘汰最久未用的块。
解码画面和浏览器播放缓冲另占内存。换号、目录失效或离开站点时清空缓存。
缓存不能代替授权。断网时仅可继续使用已缓存内容，缺少的数据需要联网后读取。
视频跳转卡住时显示目标时间。超时后可在原授权下从该位置重新加载，保留倍速并暂停。
播放器会限制同一段视频的自动重试次数。

标签页内存中最多保留 **8 MiB、96 张**公开封面和缩略图，已计入离线解码所需的公开图片字节。远离屏幕的卡片释放图片链接。
断网时从相册返回，可查看本标签页上次已验证的列表，联网后重新核验。换号或来源策略失效时
清除该列表。离线列表不能用于解锁场景。
隔离测试使用 Chromium、Firefox 和 WebKitGTK 及合成目录与媒体。系统解码器和 WebGL 支持有差异。
手机 Safari、系统分享面板和操作系统级全屏仍需在目标设备上单独验收。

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
最新地址、历史记录和关注列表均须通过当前来源规则。账户连接或重新认证所读取的签名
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

Start with the [maintainer guide](docs/architecture.md) for the data flow,
the isolated browser suites and what each build can verify.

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
background peer for block discovery. Once the browser verifies the Operation
record, it requests the body through Bitswap without waiting for Pin. Peers
that connect later can still supply blocks within the original 30-second
read deadline. Public bootstrap peers, IPNS verification and CID checks
remain in place. Isolated fixtures skip both project lookups.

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
control to the previous verified production deployment. If a reader asset is
unavailable, the reader stops. An account operation or debit with an unknown
outcome stays on hold for explicit recovery.
