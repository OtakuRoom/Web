import { computed } from 'vue'
import { useLabels } from '../locales'
import { categoryIds, type CategoryKey } from './query'
import type { IconName } from '../ui/Icon.vue'

export const types = useLabels({
  all: ['全部', '全部', 'All', 'すべて'],
  album: ['相册', '相簿', 'Album', 'アルバム'],
  manga: ['漫画', '漫畫', 'Manga', '漫画'],
  webtoon: ['条漫', '條漫', 'Webtoon', 'ウェブトゥーン'],
  anime: ['动画', '動畫', 'Anime', 'アニメ'],
  movie: ['电影', '電影', 'Movie', '映画'],
  game: ['游戏', '遊戲', 'Game', 'ゲーム'],
  galgame: ['Galgame', 'Galgame', 'Galgame', 'ギャルゲー'],
})
const icons: Record<CategoryKey, IconName> = {
  all: 'grid', album: 'image', manga: 'book', webtoon: 'list', anime: 'play',
  movie: 'video', game: 'category', galgame: 'heart',
}
export const categoryOptions = computed(() => (Object.keys(categoryIds) as CategoryKey[]).map(key => ({
  key, id: categoryIds[key], name: types.value[key], icon: icons[key],
})))

export const status = useLabels({
  invalid: ['此内容暂时无法加载。', '此內容暫時無法載入。', 'This publication could not be loaded.', 'このコンテンツを読み込めませんでした。'],
  outside: ['此链接的来源不在本站范围内。', '此連結的來源不在本站範圍內。', 'This link is outside the sources available on this site.', 'このサイトの対象外のソースです。'],
  openApp: ['在御宅室中打开', '在御宅室中開啟', 'Open in OtakuRoom', '御宅室で開く'],
  partial: ['部分内容未能加载', '部分內容無法載入', 'Some items could not be loaded', '一部を読み込めませんでした'],
  offline: ['网络已断开，当前显示上次加载的内容。', '網路已中斷，目前顯示上次載入的內容。', 'Offline. Showing the last loaded list.', 'オフラインです。前回の一覧を表示しています。'],
  slow: ['仍在加载，可以随时返回。', '仍在載入，可以隨時返回。', 'Still loading. You can go back at any time.', '読み込み中です。いつでも戻れます。'],
  current: ['正在验证来源权限', '正在驗證來源權限', 'Checking source permissions', 'ソースの権限を確認中'],
})
