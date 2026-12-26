import { computed, ref, watch } from 'vue'

const messages = {
  en: {
    attachmentFiles: 'Attachment files',
    readerSignIn: 'Sign in to read this scene.', readWithCoins: 'Read using coins', purchaseUncertain: 'The previous purchase could not be confirmed. It will not be repeated automatically.', notEnoughCoin: 'Not enough coins.',

    zoomIn: 'Zoom in', zoomOut: 'Zoom out', resetZoom: 'Reset zoom', playbackSpeed: 'Playback speed', slideshow: 'Slideshow', slideshowCoinNotice: 'Slideshow may spend coins to unlock subsequent scenes.', seekBack5: 'Back 5 seconds', seekForward5: 'Forward 5 seconds', automaticDirection: 'Automatic', readingDirection: 'Reading direction', leftToRight: 'Read from left to right', rightToLeft: 'Read from right to left', singlePage: 'Single page mode', verticalReading: 'Cascade mode', previousAction: 'Previous action', nextAction: 'Next action', restoreControls: 'Show controls',
    searchAlbums: 'Search albums', searchSources: 'Find a source', allSources: 'All sources', officialSources: 'Official sources', featuredSources: 'Featured sources', continueReading: 'Continue reading', all: 'All', advanced: 'Filters', clearFilters: 'Clear filters', requiredTags: 'Must include', anyTags: 'Any of', excludedTags: 'Exclude', tag: 'Tag', englishTag: 'English', chineseTag: 'Chinese', addTag: 'Add tag', minRating: 'Minimum rating', minScenes: 'Minimum scenes', maxScenes: 'Maximum scenes', invalidSceneRange: 'Minimum scenes cannot exceed maximum scenes.', unlimited: 'No limit', sortBy: 'Sort by', relevance: 'Relevance', published: 'Newest', rating: 'Top rated', popular: 'Popular', presets: 'Filters from this source', noResults: 'No matching results.', partialCatalog: 'Some sources could not be loaded.', randomAlbum: 'Random album', categoryLabels: ['Album','Galgame','Manga','Webtoon','Game','Animation','Movie'], sceneKinds: ['Image','Attachment','Video','Text'], sceneKind: 'Scene type', video: 'Video', attachment: 'Attachment', category: 'Category',
    moreDescription: 'More', lessDescription: 'Less',
    metadataOnly: 'Public directory preview · Full scenes are not available on the web.',
    sourceLibrary: 'Sources', albums: 'Albums', scene: 'Scene', actions: 'Actions', backToSource: 'Back to source', noThumbnail: 'No public preview', openSource: 'Open source', openAlbum: 'Open album', sourceUnavailable: 'Source unavailable', page: 'Page',
    browse: 'Browse', favorites: 'Favorites', history: 'History', language: 'Language',
    readerOptions: 'More reader options', share: 'Share', copyLink: 'Copy link', shareCopied: 'Link copied.', shareCopyUnavailable: 'Select and copy this link.', shareSystem: 'Share with another app', shareHint: 'Only a link is shared. The recipient still needs their own access.',
    linkLabel: 'OtakuRoom share link', open: 'Open link', invalid: 'Enter a valid OtakuRoom source, album or scene link.',
    loading: 'Looking for a peer…', loadingContent: 'Loading content…', refreshBalanceHint: 'Check or refresh your balance in Account, or return to the album.', unavailable: 'This publication could not be loaded.', retry: 'Retry',
    noItems: 'Nothing here yet.', openClient: 'Open in OtakuRoom', download: 'Get the app', back: 'Back to album',
    save: 'Save to favorites', unsave: 'Remove from favorites', clearHistory: 'Clear history', scenes: 'Scenes',
    previewUnavailable: 'A web preview is not available for this scene. Open it in the app for the full experience.',
    readerAssetsUnavailable: 'The reader resources for this page are unavailable. Reopen the page; do not repeat a purchase if coins have already been deducted.',
    next: 'Next scene', previous: 'Previous scene', unknown: 'Unknown page', notFound: 'This page does not exist.',
    noGateway: 'Peer-to-peer · No content gateway', publicOnly: 'Source and account permissions apply.',
    search: 'Filter this list', fullscreen: 'Full screen', exitFullscreen: 'Exit full screen', read: 'Read',
  },
  cn: {
    attachmentFiles: '附件文件',
    readerSignIn: '请登录账户后阅读该场景。', readWithCoins: '使用金币阅读', purchaseUncertain: '无法确认上一笔消费结果，不会自动重复扣币。', notEnoughCoin: '金币不足。',

    zoomIn: '放大', zoomOut: '缩小', resetZoom: '重置缩放', playbackSpeed: '播放速度', slideshow: '幻灯播放', slideshowCoinNotice: '继续播放后续未解锁场景时，可能扣除金币。', seekBack5: '后退5秒', seekForward5: '前进5秒', automaticDirection: '自动', readingDirection: '阅读方向', leftToRight: '从左到右阅读', rightToLeft: '从右到左阅读', singlePage: '单页模式', verticalReading: '瀑布模式', previousAction: '上一动作', nextAction: '下一动作', restoreControls: '显示控制栏',
    searchAlbums: '搜索相册', searchSources: '查找源', allSources: '全部源', officialSources: '官方源', featuredSources: '精选源', continueReading: '继续阅读', all: '全部', advanced: '筛选条件', clearFilters: '清除筛选', requiredTags: '必须包含', anyTags: '包含任一', excludedTags: '排除', tag: '标签', englishTag: '英文', chineseTag: '中文', addTag: '添加标签', minRating: '最低评分', minScenes: '最少场景数', maxScenes: '最多场景数', invalidSceneRange: '最少场景数不能大于最多场景数。', unlimited: '不限', sortBy: '排序方式', relevance: '相关性', published: '最新发布', rating: '评分最高', popular: '热门', presets: '源内预设筛选', noResults: '没有符合条件的结果。', partialCatalog: '部分源暂时无法读取。', randomAlbum: '随机相册', categoryLabels: ['相册','Galgame','漫画','条漫','游戏','动画','电影'], sceneKinds: ['图片','附件','视频','文本'], sceneKind: '场景类型', video: '视频', attachment: '附件', category: '分类',
    moreDescription: '展开简介', lessDescription: '收起简介',
    metadataOnly: '公开目录预览 · 正文未开放',
    sourceLibrary: '源列表', albums: '相册', scene: '场景', actions: '动作', backToSource: '返回源', noThumbnail: '暂无公开缩略图', openSource: '打开源', openAlbum: '打开相册', sourceUnavailable: '源暂不可用', page: '页',
    browse: '浏览', favorites: '收藏', history: '历史', language: '语言',
    readerOptions: '更多阅读选项', share: '分享', copyLink: '复制链接', shareCopied: '已复制链接。', shareCopyUnavailable: '请选择并复制此链接。', shareSystem: '通过其他应用分享', shareHint: '仅分享链接。接收者仍需自己的访问权限。',
    linkLabel: '御宅室分享链接', open: '打开链接', invalid: '请输入有效的御宅室源、相册或场景链接。',
    loading: '正在查找节点…', loadingContent: '正在加载内容…', refreshBalanceHint: '可在账户中查看或刷新余额，也可返回相册。', unavailable: '无法读取该发布内容。', retry: '重试',
    noItems: '这里暂时没有内容。', openClient: '在御宅室客户端中打开', download: '下载客户端', back: '返回相册',
    save: '添加收藏', unsave: '移除收藏', clearHistory: '清除历史', scenes: '场景',
    previewUnavailable: '该场景暂不提供网页预览，请在客户端查看完整内容。',
    readerAssetsUnavailable: '此页面所需的阅读资源暂不可用，请重新打开页面。如已扣币，请勿重复购买。',
    next: '下一场景', previous: '上一场景', unknown: '未知页面', notFound: '该页面不存在。',
    noGateway: '点对点连接 · 不使用内容网关', publicOnly: '遵循源内容及账户的访问权限。',
    search: '筛选列表', fullscreen: '全屏', exitFullscreen: '退出全屏', read: '阅读',
  },
  tw: {
    attachmentFiles: '附件檔案',
    readerSignIn: '請登入帳戶後閱讀該場景。', readWithCoins: '使用金幣閱讀', purchaseUncertain: '無法確認上一筆消費結果，不會自動重複扣幣。', notEnoughCoin: '金幣不足。',

    zoomIn: '放大', zoomOut: '縮小', resetZoom: '重設縮放', playbackSpeed: '播放速度', slideshow: '投影片播放', slideshowCoinNotice: '繼續播放後續未解鎖場景時，可能扣除金幣。', seekBack5: '後退5秒', seekForward5: '前進5秒', automaticDirection: '自動', readingDirection: '閱讀方向', leftToRight: '從左到右閱讀', rightToLeft: '從右到左閱讀', singlePage: '單頁模式', verticalReading: '瀑布模式', previousAction: '上一動作', nextAction: '下一動作', restoreControls: '顯示控制列',
    searchAlbums: '搜尋相簿', searchSources: '查找源', allSources: '全部源', officialSources: '官方來源', featuredSources: '精選來源', continueReading: '繼續閱讀', all: '全部', advanced: '篩選條件', clearFilters: '清除篩選', requiredTags: '必須包含', anyTags: '包含任一', excludedTags: '排除', tag: '標籤', englishTag: '英文', chineseTag: '中文', addTag: '新增標籤', minRating: '最低評分', minScenes: '最少場景數', maxScenes: '最多場景數', invalidSceneRange: '最少場景數不能大於最多場景數。', unlimited: '不限', sortBy: '排序方式', relevance: '相關性', published: '最新發布', rating: '評分最高', popular: '熱門', presets: '源內預設篩選', noResults: '沒有符合條件的結果。', partialCatalog: '部分源暫時無法讀取。', randomAlbum: '隨機相簿', categoryLabels: ['相簿','Galgame','漫畫','條漫','遊戲','動畫','電影'], sceneKinds: ['圖片','附件','影片','文字'], sceneKind: '場景類型', video: '影片', attachment: '附件', category: '分類',
    moreDescription: '展開簡介', lessDescription: '收起簡介',
    metadataOnly: '公開目錄預覽 · 正文未開放',
    sourceLibrary: '源列表', albums: '相簿', scene: '場景', actions: '動作', backToSource: '返回源', noThumbnail: '暫無公開縮圖', openSource: '開啟源', openAlbum: '開啟相簿', sourceUnavailable: '源暫不可用', page: '頁',
    browse: '瀏覽', favorites: '收藏', history: '歷史', language: '語言',
    readerOptions: '更多閱讀選項', share: '分享', copyLink: '複製連結', shareCopied: '已複製連結。', shareCopyUnavailable: '請選取並複製此連結。', shareSystem: '透過其他應用程式分享', shareHint: '僅分享連結，接收者仍需自己的存取權限。',
    linkLabel: '御宅室分享連結', open: '開啟連結', invalid: '請輸入有效的御宅室源、相簿或場景連結。',
    loading: '正在尋找節點…', loadingContent: '正在載入內容…', refreshBalanceHint: '可在帳戶中查看或重新整理餘額，也可返回相簿。', unavailable: '無法讀取該發布內容。', retry: '重試',
    noItems: '這裡暫時沒有內容。', openClient: '在御宅室客戶端中開啟', download: '下載客戶端', back: '返回相簿',
    save: '新增收藏', unsave: '移除收藏', clearHistory: '清除歷史', scenes: '場景',
    previewUnavailable: '該場景暫不提供網頁預覽，請在客戶端查看完整內容。',
    readerAssetsUnavailable: '此頁面所需的閱讀資源暫時無法使用，請重新開啟頁面。如已扣幣，請勿重複購買。',
    next: '下一個場景', previous: '上一個場景', unknown: '未知頁面', notFound: '此頁面不存在。',
    noGateway: '點對點連線 · 不使用內容閘道', publicOnly: '遵循源內容及帳戶的存取權限。',
    search: '篩選列表', fullscreen: '全螢幕', exitFullscreen: '離開全螢幕', read: '閱讀',
  },
  ja: {
    attachmentFiles: '添付ファイル',
    readerSignIn: 'シーンを読むにはログインしてください。', readWithCoins: 'コインで読む', purchaseUncertain: '前回の購入結果を確認できません。自動的に再購入しません。', notEnoughCoin: 'コインが不足しています。',

    zoomIn: '拡大', zoomOut: '縮小', resetZoom: 'ズームをリセット', playbackSpeed: '再生速度', slideshow: 'スライドショー', slideshowCoinNotice: '続けて未解放のシーンを再生すると、コインを消費する場合があります。', seekBack5: '5秒戻る', seekForward5: '5秒進む', automaticDirection: '自動', readingDirection: '読み方向', leftToRight: '左から右へ読む', rightToLeft: '右から左へ読む', singlePage: '単ページモード', verticalReading: '縦スクロールモード', previousAction: '前のアクション', nextAction: '次のアクション', restoreControls: 'コントロールを表示',
    searchAlbums: 'アルバムを検索', searchSources: 'ソースを検索', allSources: 'すべてのソース', officialSources: '公式ソース', featuredSources: '注目のソース', continueReading: '続きを読む', all: 'すべて', advanced: '絞り込み条件', clearFilters: '条件をクリア', requiredTags: '必須タグ', anyTags: 'いずれかのタグ', excludedTags: '除外タグ', tag: 'タグ', englishTag: '英語', chineseTag: '中国語', addTag: 'タグを追加', minRating: '最低評価', minScenes: '最小シーン数', maxScenes: '最大シーン数', invalidSceneRange: '最小シーン数は最大シーン数以下にしてください。', unlimited: '制限なし', sortBy: '並べ替え', relevance: '関連性', published: '新着', rating: '高評価', popular: '人気', presets: 'ソースの絞り込み', noResults: '該当する結果はありません。', partialCatalog: '一部のソースを読み込めませんでした。', randomAlbum: 'ランダムなアルバム', categoryLabels: ['アルバム','Galgame','マンガ','縦読み','ゲーム','アニメ','映画'], sceneKinds: ['画像','添付ファイル','動画','テキスト'], sceneKind: 'シーンタイプ', video: '動画', attachment: '添付', category: 'カテゴリー',
    moreDescription: 'もっと見る', lessDescription: '閉じる',
    metadataOnly: '公開ディレクトリのプレビュー · 本文は未公開',
    sourceLibrary: 'ソース', albums: 'アルバム', scene: 'シーン', actions: 'アクション', backToSource: 'ソースに戻る', noThumbnail: '公開サムネイルなし', openSource: 'ソースを開く', openAlbum: 'アルバムを開く', sourceUnavailable: 'ソースを利用できません', page: 'ページ',
    browse: '閲覧', favorites: 'お気に入り', history: '履歴', language: '言語',
    readerOptions: '閲覧のその他の操作', share: '共有', copyLink: 'リンクをコピー', shareCopied: 'リンクをコピーしました。', shareCopyUnavailable: 'このリンクを選択してコピーしてください。', shareSystem: '他のアプリで共有', shareHint: 'リンクのみを共有します。受信者には自身のアクセス権が必要です。',
    linkLabel: 'OtakuRoom 共有リンク', open: 'リンクを開く', invalid: '有効なソース、アルバム、またはシーンのリンクを入力してください。',
    loading: 'ピアを検索中…', loadingContent: 'コンテンツを読み込み中…', refreshBalanceHint: 'アカウントで残高の確認・更新を行うか、アルバムに戻ってください。', unavailable: '公開情報を読み込めませんでした。', retry: '再試行',
    noItems: 'まだ何もありません。', openClient: 'OtakuRoom アプリで開く', download: 'アプリを入手', back: 'アルバムに戻る',
    save: 'お気に入りに追加', unsave: 'お気に入りから削除', clearHistory: '履歴を消去', scenes: 'シーン',
    previewUnavailable: 'このシーンの Web プレビューは利用できません。完全な内容はアプリでご覧ください。',
    readerAssetsUnavailable: 'このページの閲覧リソースを利用できません。ページを開き直してください。コインを消費済みの場合は、再度購入しないでください。',
    next: '次のシーン', previous: '前のシーン', unknown: '不明なページ', notFound: 'ページが存在しません。',
    noGateway: 'ピアツーピア接続 · コンテンツゲートウェイなし', publicOnly: 'ソースとアカウントのアクセス権限が適用されます。',
    search: 'リストを絞り込む', fullscreen: '全画面', exitFullscreen: '全画面を終了', read: '読む',
  },
}

export type Locale = keyof typeof messages
export const localeOptions = { en: 'English', cn: '简体中文', tw: '繁體中文', ja: '日本語' } as const
function initialLocale(): Locale {
  let stored: string | null = null
  try { stored = localStorage.getItem('otakuroom-language') } catch { /* use browser preference */ }
  if (stored && Object.hasOwn(messages, stored)) return stored as Locale
  for (const tag of navigator.languages?.length ? navigator.languages : [navigator.language]) {
    if (!tag) continue
    try {
      const { language, script, region } = new Intl.Locale(tag)
      if (language === 'en' || language === 'ja') return language
      if (language === 'zh') {
        if (script === 'Hans') return 'cn'
        if (script === 'Hant') return 'tw'
        return region === 'TW' || region === 'HK' || region === 'MO' ? 'tw' : 'cn'
      }
    } catch { /* skip invalid preferences */ }
  }
  return 'en'
}
export const locale = ref(initialLocale())
export const t = computed(() => messages[locale.value])
watch(locale, value => {
  document.documentElement.lang = { cn: 'zh-Hans', tw: 'zh-Hant', en: 'en', ja: 'ja' }[value]
  try { localStorage.setItem('otakuroom-language', value) } catch { /* optional persistence */ }
}, { immediate: true })
