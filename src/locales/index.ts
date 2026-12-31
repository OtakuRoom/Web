import { computed, ref, watch } from 'vue'

export const localeOptions = { cn: '简体中文', tw: '繁體中文', en: 'English', ja: '日本語' } as const
export type Locale = keyof typeof localeOptions
const lang = { cn: 'zh-Hans', tw: 'zh-Hant', en: 'en', ja: 'ja' }
const preference = 'otakuroom-language'

function detect(): Locale {
  try {
    const choice = localStorage.getItem(preference)
    if (choice && Object.hasOwn(localeOptions, choice)) return choice as Locale
  } catch { /* Browser preferences remain available without persistent storage. */ }
  const browser = globalThis.navigator
  for (const name of browser?.languages?.length ? browser.languages : [browser?.language]) {
    if (!name) continue
    try {
      const tag = new Intl.Locale(name)
      if (tag.language === 'en' || tag.language === 'ja') return tag.language
      if (tag.language === 'zh') return tag.maximize().script === 'Hant' ? 'tw' : 'cn'
    } catch { continue }
  }
  return 'en'
}

export const locale = ref<Locale>(detect())
export const languageTag = computed(() => lang[locale.value])
export const languageUnsaved = ref(false)
watch(locale, (choice, previous) => {
  if (globalThis.document) document.documentElement.lang = lang[choice]
  try {
    localStorage.setItem(preference, choice)
    languageUnsaved.value = false
  } catch { /* Keep the selection for this tab; initialization is not a user edit. */
    if (previous !== undefined) languageUnsaved.value = true
  }
}, { immediate: true })

type Translation = readonly [cn: string, tw: string, en: string, ja: string]
const column = { cn: 0, tw: 1, en: 2, ja: 3 } as const

/** Keep all four variants beside the feature that uses them. Order is cn, tw, en, ja. */
export function useLabels<K extends string>(messages: Record<K, Translation>) {
  return computed(() => {
    const index = column[locale.value]
    const lines = {} as Record<K, string>
    for (const key in messages) lines[key] = messages[key][index]
    return lines
  })
}

export const t = useLabels({
  workshop: ['创意工坊', '創意工坊', 'Workshop', 'ワークショップ'],
  settings: ['设置', '設定', 'Settings', '設定'],
  languageUnsaved: ['无法保存语言，刷新后可能恢复原设置。', '無法儲存語言，重新整理後可能恢復原設定。', 'Language could not be saved and may reset on reload.', '言語を保存できません。再読み込みすると元の設定に戻る場合があります。'],
  subscribed: ['订阅', '訂閱', 'Subscribed', '購読中'],
  explore: ['探索', '探索', 'Explore', '探す'],
  categories: ['分类', '分類', 'Category', 'カテゴリ'],
  globalSearch: ['全局搜索', '全域搜尋', 'Global Search', 'グローバル検索'],
  search: ['搜索', '搜尋', 'Search', '検索'],
  watchlist: ['关注', '關注', 'Watchlist', 'ウォッチリスト'],
  history: ['历史记录', '歷史記錄', 'History', '履歴'],
  account: ['账号', '帳號', 'Account', 'アカウント'],
  gifts: ['礼物', '禮物', 'Gift', 'ギフト'],
  coins: ['金币', '金幣', 'Coins', 'コイン'],
  invitation: ['邀请码', '邀請碼', 'Invitation Code', '招待コード'],
  security: ['账号与安全', '帳號與安全性', 'Account and Security', 'アカウントとセキュリティ'],
  personal: ['个人信息', '個人資訊', 'Personal Information', '個人情報'],
  wallet: ['钱包', '錢包', 'Wallet', 'ウォレット'],
  switchUser: ['切换用户', '切換使用者', 'Switch User', 'ユーザーを切り替え'],
  resume: ['继续阅读', '繼續閱讀', 'Continue reading', '続きを読む'],
  share: ['分享', '分享', 'Share', '共有'],
  back: ['返回', '返回', 'Back', '戻る'],
  cancel: ['取消', '取消', 'Cancel', 'キャンセル'],
  close: ['关闭', '關閉', 'Close', '閉じる'],
  more: ['更多', '更多', 'More', 'その他'],
  retry: ['重试', '重試', 'Retry', '再試行'],
  confirm: ['确认', '確認', 'Confirm', '確認'],
  refresh: ['刷新', '重新整理', 'Refresh', '更新'],
  copy: ['复制', '複製', 'Copy', 'コピー'],
  remove: ['移除', '移除', 'Remove', '削除'],
  clear: ['清空', '清空', 'Clear', 'クリア'],
  select: ['选择', '選擇', 'Select', '選択'],
  edit: ['编辑', '編輯', 'Edit', '編集'],
  add: ['添加', '新增', 'Add', '追加'],
  loading: ['加载中', '載入中', 'Loading', '読み込み中'],
  offline: ['网络已断开，请检查连接。', '網路已中斷，請檢查連線。', 'You’re offline. Check your connection.', 'オフラインです。接続を確認してください。'],
  empty: ['暂无内容', '暫無內容', 'Nothing here yet', 'まだ何もありません'],
  failed: ['加载失败', '載入失敗', 'Could not load', '読み込めませんでした'],
  subscribe: ['订阅', '訂閱', 'Subscribe', '購読'],
  subscriptionSaved: ['已订阅', '已訂閱', 'Subscribed', '購読済み'],
  unsubscribe: ['取消订阅', '取消訂閱', 'Unsubscribe', '購読を解除'],
  album: ['相册', '相簿', 'Album', 'アルバム'],
  scene: ['场景', '場景', 'Scene', 'シーン'],
  source: ['来源', '來源', 'Source', 'ソース'],
  follow: ['关注', '關注', 'Add to watchlist', 'ウォッチリストに追加'],
  unfollow: ['取消关注', '取消關注', 'Remove from watchlist', 'ウォッチリストから削除'],
  yes: ['是', '是', 'Yes', 'はい'],
  no: ['否', '否', 'No', 'いいえ'],
  english: ['英文', '英文', 'English', '英語'],
  chinese: ['中文', '中文', 'Chinese', '中国語'],
})
