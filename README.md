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
are never retried as a new wallet. The account transport uses the existing UserServer protocol over authenticated
WebTransport, and only the fixed official signed Operation for a normal build.
A configured preview source is required. If the server does not advertise
WebTransport, sign-in never proceeds and no account is created. Opening a scene
by a user click requests normal coin access; direct links or refresh require an
explicit reading action. Unknown purchases are not retried automatically. The
current native decoder is enabled only in an explicitly isolated, self-owned
fixture build, pending authorized release of the full reader; no anonymous
access route remains.

网页版目前处于开发测试阶段，尚未正式商用上线。首次成功连接并登录后，
系统默认自动创建真实临时账户；也可以使用有效的 App 私密登录 ID 恢复原账户
及钱包，请妥善保管该 ID。金币余额和场景、附件消费沿用现有服务端规则，以
服务端认证回执为准；网页版不提供分享赚金币，也不引入新的定价、充值或兑换券机制。
服务不可用或消费结果不确定时，不会擅自创建另一账户或自动重试未知结果的购买。
直接打开阅读链接或刷新页面需要明确的阅读操作。默认构建不包含完整原生媒体解码器；
该能力目前仅在获授权、自有素材的隔离测试构建中启用，不存在匿名免费阅读入口。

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

The protocol snapshots are maintained from the [canonical upstream source](src/content/schema/README.md) by authorized maintainers. Native media compatibility is available only through [explicit isolated test configuration](native-scene-codec/README.md).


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
P2P peers, including WebTransport endpoints announced by the fixed signed
Operation; the protocol still verifies the remote peer and certificate hash.
This broad TLS connection policy is not an exfiltration sandbox. No loopback
hostname or development server is whitelisted in the production policy.
Blob URLs hold validated images or media; Vue/renderer use inline *styles*,
not inline scripts. Native media requiring LibAV WebAssembly must add only
`'wasm-unsafe-eval'` to `script-src` when that separately authorized native
build is actually served; never add JavaScript `'unsafe-eval'`.

The local Vite preview can exercise this same HTTP header by setting
`OTAKU_TEST_CSP=true`. For an explicitly isolated native codec fixture also
set `VITE_NATIVE_CODEC_TEST=true` on the preview command; this selects the
WASM-only allowance. No production server configuration is changed by either
setting. Before release, verify the final deployment headers against its real
WebTransport login, legal native-media fixtures and supported browsers.

部署正式版本时须使用 HTTPS，并配置上述内容安全策略；本地测试参数不会修改
生产服务。完整原生媒体测试仅限合法、自有的授权素材及隔离服务，不能据此声称
线上已开放完整阅读能力。
