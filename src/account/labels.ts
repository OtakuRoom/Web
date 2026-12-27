import { languageTag, locale, t, useLabels } from '../locales'
import type { InvitationRules } from './invitation'

export const labels = useLabels({
  other: ['其它', '其他', 'Other', 'その他'],
  identity: ['身份信息', '身分資訊', 'Identity', '本人確認情報'],
  userId: ['我的用户 ID', '我的使用者 ID', 'My User ID', '自分のユーザー ID'],
  copyUser: ['复制用户 ID', '複製使用者 ID', 'Copy user ID', 'ユーザー ID をコピー'],
  copied: ['已复制到粘贴板', '已複製到剪貼簿', 'Copied to clipboard', 'クリップボードにコピーしました'],
  copyFailed: ['无法复制，请选中文字后手动复制。', '無法複製，請選取文字後手動複製。', 'Select the text to copy it manually.', 'テキストを選択し、手動でコピーしてください。'],
  connecting: ['正在登录…', '正在登入…', 'Signing in…', 'ログイン中…'],
  signedOut: ['尚未登录', '尚未登入', 'Not signed in', '未ログイン'],
  failedLogin: ['登录失败，请重新输入登录令牌。', '登入失敗，請重新輸入登入權杖。', 'Sign-in failed. Enter your token again.', 'ログインに失敗しました。トークンを再入力してください。'],
  unavailable: ['暂时无法连接账号服务。请检查网络和浏览器存储权限。', '暫時無法連線至帳號服務。請檢查網路和瀏覽器儲存權限。', 'Can’t access your account. Check your connection and browser storage permissions.', 'アカウントに接続できません。通信環境とブラウザの保存権限を確認してください。'],
  uncertain: ['账号创建结果待确认。请使用原设备和浏览器重试。', '帳號建立結果待確認。請使用原裝置和瀏覽器重試。', 'Account creation is unconfirmed. Retry on the original device and browser.', 'アカウント作成の結果を確認できません。元の端末とブラウザで再試行してください。'],
  serviceError: ['服务器错误', '伺服器錯誤', 'Server error', 'サーバーエラー'],
  refreshBalance: ['刷新余额', '重新整理餘額', 'Refresh balance', '残高を更新'],
  balanceMissing: ['余额暂不可查', '暫時無法查詢餘額', 'Balance unavailable', '残高を確認できません'],
  balanceFailed: ['余额刷新失败，请重试。', '餘額重新整理失敗，請重試。', 'Couldn’t refresh the balance. Please try again.', '残高の更新に失敗しました。再試行してください。'],
  lastCost: ['最近一笔已确认消费', '最近一筆已確認消費', 'Last confirmed charge', '直近の確定済みの支払い'],
  coinRules: ['金币规则', '金幣規則', 'Coin Rules', 'コインルール'],
  coinUse: ['场景和附件可能分别扣币。当前无法预先查询价格，实际消费以服务器回执为准。', '場景和附件可能分別扣幣。目前無法預先查詢價格，實際消費以伺服器回執為準。', 'A scene and its attachments may cost coins separately. Prices aren’t available in advance. The server receipt shows the actual charge.', 'シーンと添付ファイルには別々にコインがかかる場合があります。料金の事前確認はできません。実際の消費額はサーバーの応答で確定します。'],
  coinDelivery: ['授权后，浏览器仍可能无法解码。若原标签页显示“重新加载内容”，可在那里重试，无需再次购买。', '授權後，瀏覽器仍可能無法解碼。若原分頁顯示「重新載入內容」，可在該處重試，無須再次購買。', 'Your browser may not support the format even after authorization. If the original tab offers “Reload content”, use it to retry without another purchase.', '許可を得てもブラウザが形式に対応していない場合があります。元のタブに「内容を再読込」と表示されたときは、再購入せずに再試行できます。'],
  unresolved: ['本浏览器有 {n} 笔消费结果待确认。刷新余额无法核实单笔消费，也不会自动重试扣款。', '此瀏覽器有 {n} 筆消費結果待確認。重新整理餘額無法核實單筆消費，也不會自動重試扣款。', 'Unconfirmed purchases in this browser ({n}). Refreshing the balance can’t verify individual charges or repeat a purchase.', 'このブラウザで結果を確認できていない購入が {n} 件あります。残高を更新しても個別の決済は確認できず、自動で再購入されることもありません。'],
  awaitingDisplay: [
    '有 {n} 项授权尚未确认展示。只有原标签页仍开着、未刷新、未切换账号且授权仍有效时，才可能在原页继续阅读。新标签页无法恢复密钥。刷新余额无法核实单笔消费，也不会自动重购。',
    '有 {n} 項授權尚未確認顯示。只有原分頁仍開啟、未重新整理、未切換帳號且授權仍有效時，才可能在原分頁繼續閱讀。新分頁無法復原金鑰。重新整理餘額無法核實單筆消費，也不會自動重新購買。',
    'Authorized items with display unconfirmed ({n}). Reading may still work in the original tab if it stayed open without a refresh or account switch and access is still valid. Access can’t be restored in a new tab because it lacks the key. Refreshing the balance can’t verify individual charges or repeat a purchase.',
    '許可取得後に表示を確認できていない項目が {n} 件あります。元のタブを閉じたり更新したりせず、アカウントを切り替えていなければ、許可が有効な間はそこで読める場合があります。新しいタブでは鍵を復元できません。残高を更新しても個別の決済は確認できず、自動で再購入されることもありません。',
  ],
  reviewing: ['正在核对本浏览器的消费状态…', '正在核對此瀏覽器的消費狀態…', 'Checking purchase status in this browser…', 'このブラウザの購入状況を確認中…'],
  reviewFailed: ['暂时无法读取本浏览器的消费状态。', '暫時無法讀取此瀏覽器的消費狀態。', 'Can’t read the purchase status in this browser right now.', 'このブラウザの購入状況を現在読み取れません。'],
  lowBalance: ['金币不足。', '金幣不足。', 'Not enough coins.', 'コインが足りません。'],
  token: ['我的登录令牌', '我的登入權杖', 'My sign-in token', '自分のログイントークン'],
  show: ['查看登录令牌', '查看登入權杖', 'Show sign-in token', 'ログイントークンを表示'],
  hide: ['隐藏登录令牌', '隱藏登入權杖', 'Hide sign-in token', 'ログイントークンを隠す'],
  copyToken: ['复制登录令牌', '複製登入權杖', 'Copy sign-in token', 'ログイントークンをコピー'],
  tokenFailed: ['暂时无法查看登录令牌。', '暫時無法查看登入權杖。', 'Can’t show your sign-in token right now.', '現在ログイントークンを表示できません。'],
  keepSafe: ['切换用户或退出前，请妥善保存登录令牌。再次登录时需要用到它，请勿分享。', '切換使用者或登出前，請妥善保管登入權杖。再次登入時需要使用，請勿分享。', 'Save your sign-in token privately before you switch users or sign out. You’ll need it to sign in again.', 'ユーザーの切り替えやログアウトの前に、ログイントークンを安全な場所に保存してください。再ログインに必要です。他人と共有しないでください。'],
  useToken: ['使用令牌登录已有账号', '使用權杖登入已有帳號', 'Sign in with token', 'トークンで既存アカウントにログイン'],
  enterToken: ['请输入登录令牌', '請輸入登入權杖', 'Enter sign-in token', 'ログイントークンを入力してください'],
  tokenFormat: ['请输入 32 位英文字母或数字，不能包含空格。', '請輸入 32 個英文字母或數字，不能包含空格。', 'Enter exactly 32 letters (A–Z, a–z) or digits (0–9) without spaces.', '半角英数字を 32 文字入力してください。空白は使えません。'],
  signIn: ['登录账号', '登入帳號', 'Sign In', 'ログイン'],
  resumeSaved: ['返回原账号', '返回原帳號', 'Return to previous account', '前のアカウントに戻る'],
  previous: ['刷新页面也会尝试登录此浏览器中保存的原账号。', '重新整理頁面也會嘗試登入此瀏覽器儲存的原帳號。', 'Reloading also tries to sign in to the previous account saved in this browser.', '再読み込みすると、このブラウザに保存された前のアカウントでログインを試みます。'],
  signOut: ['退出登录', '登出', 'Sign out', 'ログアウト'],
  forget: ['退出后将从此浏览器删除登录令牌。你保存好了吗？', '登出後會從此瀏覽器刪除登入權杖。你已儲存了嗎？', 'Signing out removes the sign-in token from this browser. Have you saved it?', 'ログアウトするとこのブラウザからログイントークンが削除されます。保存しましたか？'],
  confirmSignOut: ['确认退出', '確認登出', 'Sign out now', 'ログアウトする'],

  basics: ['基础信息', '基本資訊', 'Basic Information', '基本情報'],
  reward: ['奖励', '獎勵', 'Reward', '報酬'],
  rules: ['邀请码规则', '邀請碼規則', 'Invitation Code Rules', '招待コードルール'],
  exchange: ['兑换邀请码奖励', '兌換邀請碼獎勵', 'Exchange Invitation Code Rewards', '招待コード報酬を交換'],
  selfCode: ['我的邀请码', '我的邀請碼', 'My invitation code', '自分の招待コード'],
  copyCode: ['复制邀请码', '複製邀請碼', 'Copy invitation code', '招待コードをコピー'],
  inviteLink: ['邀请链接', '邀請連結', 'Invite Link', '招待リンク'],
  copyLink: ['复制邀请链接', '複製邀請連結', 'Copy invite link', '招待リンクをコピー'],
  invalidLink: ['邀请链接无效，请粘贴完整的官网邀请链接。', '邀請連結無效，請貼上完整的官網邀請連結。', 'Paste a complete invitation link from the official website.', '公式サイトの招待リンクを省略せずに貼り付けてください。'],
  invitedCount: ['已邀请人数', '已邀請人數', 'People invited', '招待人数'],
  once: ['每个账号只能兑换一次，确认后无法更改。', '每個帳號只能兌換一次，確認後無法變更。', 'You can redeem a code only once per account. You can’t change it later.', '交換できるのは1アカウントにつき1回だけです。後から変更できません。'],
  enterCode: ['输入他人的邀请码', '輸入他人的邀請碼', 'Enter another person’s invitation code', '他の人の招待コードを入力'],
  codeFormat: ['可粘贴官网邀请链接，或输入 30 位邀请码（io2r 开头，后接 26 位小写英文字母或数字）。', '可貼上官網邀請連結，或輸入 30 位邀請碼（io2r 開頭，後接 26 個小寫英文字母或數字）。', 'Paste an official invite link or enter a 30-character code starting with io2r followed by 26 lowercase letters or digits.', '公式サイトの招待リンクを貼り付けるか、io2r で始まる全 30 文字のコード（続く 26 文字は半角英小文字または数字）を入力してください。'],
  privateToken: ['输入的内容可能是登录令牌，已清除。请勿分享令牌。', '輸入的內容可能是登入權杖，已清除。請勿分享權杖。', 'This looks like a sign-in token. It was cleared to protect your account.', 'ログイントークンの可能性があるため消去しました。トークンを共有しないでください。'],
  termsChanged: ['兑换条件已变化，本次请求未发送。请核对后重新确认。', '兌換條件已變更，本次請求未送出。請核對後重新確認。', 'The terms changed before the request was sent. Check the new terms and confirm again.', '交換条件が変更されたため送信しませんでした。内容を確認して、もう一度確定してください。'],
  rulesMissing: ['暂时无法查看奖励详情。', '暫時無法查看獎勵詳情。', 'Reward details are currently unavailable.', '現在、報酬の詳細を確認できません。'],
  codesMissing: ['邀请码暂不可用，请稍后再试。', '邀請碼暫時無法使用，請稍後再試。', 'Invitation codes are unavailable. Please try again later.', '現在、招待コードは利用できません。しばらくしてからもう一度お試しください。'],
  invitee: ['受邀者兑换后可获得 {amount}。', '受邀者兌換後可獲得 {amount}。', 'The invitee gets {amount} when they redeem the code.', '招待された人は交換後に{amount}を受け取れます。'],
  inviter: ['受邀者累计在线超过 {duration}，邀请者才有资格获得 {amount}。', '受邀者累計上線時間超過 {duration}，邀請者才有資格獲得 {amount}。', 'The inviter qualifies for {amount} only after the invitee spends more than {duration} online in total.', '招待した人が{amount}の対象になるのは、招待された人の累計オンライン時間が{duration}を超えた後です。'],
  invalid: ['邀请码无效。', '邀請碼無效。', 'Invalid invitation code.', '無効な招待コードです。'],
  redeemed: ['兑换成功', '兌換成功', 'Redeemed successfully', '交換しました'],
  bound: ['已兑换', '已兌換', 'Exchanged', '交換済み'],
  checking: ['正在核对兑换状态…', '正在確認兌換狀態…', 'Checking redemption status…', '交換状況を確認中…'],
  exchanging: ['正在兑换…', '正在兌換…', 'Redeeming…', '交換中…'],
  exchangeUnknown: ['尚未确认是否兑换成功，系统不会自动重试。', '尚未確認是否兌換成功，系統不會自動重試。', 'We couldn’t confirm the exchange. We won’t retry automatically.', '交換結果を確認できません。自動で再試行することはありません。'],
  check: ['核对兑换状态', '確認兌換狀態', 'Check redemption status', '交換状況を確認'],
  retrySame: ['尚未兑换。如需重试，请提交上次的邀请码。', '尚未兌換。如需重試，請提交上次的邀請碼。', 'No code has been redeemed. To retry, submit the same code.', 'まだ交換されていません。再試行するには同じコードを送信してください。'],

  giftRules: ['礼物规则', '禮物規則', 'Gift Rules', 'ギフトルール'],
  viewAd: ['查看广告', '查看廣告', 'View ad', '広告を見る'],
  giftInfo: ['网页版仅显示广告的发布者和目标网站，不会跳转或发放奖励。', '網頁版僅顯示廣告的發布者和目標網站，不會跳轉或發放獎勵。', 'The web version shows the publisher and destination only. It won’t open the site or issue rewards.', 'ウェブ版では投稿者とリンク先のみを表示します。サイトへの移動や報酬の付与はありません。'],
  sample: ['示例广告', '範例廣告', 'Sample ad', 'サンプル広告'],
  sampleText: ['发现下一本好书', '發現下一本好書', 'Find your next read', '次に読みたい一冊を見つけよう'],
  sampleOnly: ['网页版暂未开放礼物兑换。此示例不会发放奖励。', '網頁版尚未開放禮物兌換。此範例不會發放獎勵。', 'Gift redemption is not available on the web yet. This sample gives no rewards.', 'ウェブ版ではまだギフトを交換できません。このサンプルでは報酬は付与されません。'],
  ad: ['广告', '廣告', 'Advertisement', '広告'],
  publisher: ['发布者', '發布者', 'Publisher', '投稿者'],
  target: ['目标网站', '目標網站', 'Destination', 'リンク先'],
  displayOnly: ['网页版暂未开放奖励领取。此广告仅供展示。', '網頁版尚未開放獎勵領取。此廣告僅供展示。', 'Rewards are not available on the web. This ad is for display only.', 'ウェブ版では報酬を受け取れません。この広告は表示のみです。'],
  loadingAds: ['正在加载广告。网页版暂未开放奖励领取。', '正在載入廣告。網頁版尚未開放獎勵領取。', 'Loading ad inventory. Rewards are not available on the web.', '広告を読み込んでいます。ウェブ版では報酬を受け取れません。'],
  noAds: ['暂无符合条件的广告。', '目前沒有符合條件的廣告。', 'No eligible ads are available.', '表示できる広告はありません。'],
  failedAds: ['暂时无法加载广告。', '暫時無法載入廣告。', 'Ad inventory is temporarily unavailable.', '現在、広告を読み込めません。'],
})

export function coins(value: number) {
  if (locale.value === 'en') return value + (value === 1 ? ' coin' : ' coins')
  return value + (locale.value === 'ja' ? '' : ' ') + t.value.coins
}

export function rewardText({ inviteeCoin, inviterCoin, feedbackDuration }: InvitationRules) {
  const unit = feedbackDuration && feedbackDuration % 3600 === 0 ? 'hour'
    : feedbackDuration && feedbackDuration % 60 === 0 ? 'minute' : 'second'
  const time = feedbackDuration / ({ hour: 3600, minute: 60, second: 1 })[unit]
  const duration = new Intl.NumberFormat(languageTag.value, { style: 'unit', unit, unitDisplay: 'long' }).format(time)
  return {
    invitee: labels.value.invitee.replace('{amount}', coins(inviteeCoin)),
    inviter: labels.value.inviter.replace('{duration}', duration).replace('{amount}', coins(inviterCoin)),
  }
}
