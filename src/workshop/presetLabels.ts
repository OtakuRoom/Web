import type { SourceView } from '../app/runtime'
import { useLabels } from '../locales'
import type { SavedPreset } from './presets'

export const filters = useLabels({
  edit: ['编辑过滤项', '編輯篩選條件', 'Edit Filter', 'フィルターを編集'],
  all: ['全部', '全部', 'All', 'すべて'],
  enabled: ['已启用', '已啟用', 'Enabled', '有効'],
  title: ['过滤项', '篩選條件', 'Filter', 'フィルター'],
  empty: ['没有过滤项', '沒有篩選條件', 'No filters', 'フィルターがありません'],
  add: ['添加过滤项', '新增篩選條件', 'Add Filter', 'フィルターを追加'],
  intro: ['过滤项用于筛选相册，可按标签、源、评分等条件设置', '篩選條件用於篩選相簿，可依標籤、源、評分等條件設定', 'Filters screen albums by tags, sources, ratings, and other criteria', 'フィルターはタグ、ソース、評価などの条件でアルバムを絞り込みます'],
  saved: ['自定义', '自訂', 'Custom', 'カスタム'],
  copy: ['点击“完成”后，选中的源筛选器会保存为可编辑的自定义筛选器。', '點選「完成」後，所選的源篩選器會複製並儲存為可編輯的自訂篩選器。', 'Select “Done” to save editable copies of the selected source filters as custom filters.', '「完了」を押すと、選択したソースのフィルターが編集可能なカスタムフィルターとして保存されます。'],
  done: ['完成', '完成', 'Done', '完了'],
  libraryLimit: ['自定义筛选器最多可保存 {maxCount} 个，请先删除不需要的筛选器。', '自訂篩選器最多可儲存 {maxCount} 個，請先刪除不需要的篩選器。', 'You can save up to {maxCount} custom filters. Delete any filters you no longer need first.', '保存できるカスタムフィルターは最大{maxCount}個です。先に不要なフィルターを削除してください。'],
  orderLimit: ['当前列表最多可选 {maxCount} 个筛选器，请先移除一个。', '目前的清單最多可選取 {maxCount} 個篩選器，請先移除一個。', 'You can select up to {maxCount} filters for this list. Remove one first.', 'このリストで選択できるフィルターは最大{maxCount}個です。先に1つ選択を解除してください。'],
  earlier: ['上移', '上移', 'Move up', '上へ移動'],
  later: ['下移', '下移', 'Move down', '下へ移動'],
  loading: ['正在筛选相册…', '正在篩選相簿…', 'Filtering albums…', 'アルバムを絞り込み中…'],
  missingCriteria: [
    '部分筛选条件已不可用。请修改或清除筛选。',
    '部分篩選條件已無法使用。請修改或清除篩選。',
    'Some criteria are unavailable. Edit or clear your filters.',
    '利用できない条件があります。条件を編集するか、クリアしてください。',
  ],
  missing: [
    '当前过滤项或所需的源不可用。请选择其他过滤项或“全部”。',
    '目前的篩選器或所需的源無法使用。請選擇其他篩選器或「全部」。',
    'This filter or a source it needs is unavailable. Choose another filter or All.',
    'このフィルターまたは必要なソースを利用できません。別のフィルターか「すべて」を選んでください。',
  ],
  saving: ['正在等待保存过滤项…', '正在等候儲存篩選條件…', 'Waiting to save filters…', 'フィルターの保存を待っています…'],
  timeout: [
    '等待保存超时。修改仍在此窗口中，请重试。',
    '等候儲存逾時。變更仍在此視窗中，請重試。',
    'Saving timed out. Your changes are still here. Try again.',
    '保存待ちがタイムアウトしました。変更内容はこの画面に残っています。もう一度お試しください。',
  ],
  storage: [
    '无法在此浏览器中读写过滤项。请检查网站存储权限和可用空间。',
    '無法在此瀏覽器中讀寫篩選器。請檢查網站儲存權限和可用空間。',
    'The browser could not access your filters. Check site storage permissions and free space.',
    'フィルターを読み書きできません。サイトの保存権限と空き容量を確認してください。',
  ],
  conflict: [
    '过滤项已在其他页面更改。请重新打开后再编辑。',
    '篩選器已在其他頁面變更。請重新開啟後再編輯。',
    'Filters changed in another tab. Reopen the list before editing.',
    '別のタブでフィルターが変更されました。一覧を開き直してください。',
  ],
  invalid: [
    '无法确认过滤条件，已保留原设置。', '無法確認篩選條件，已保留原設定。',
    'The filters could not be verified. Your saved settings are unchanged.',
    '条件を確認できませんでした。以前の設定が保持されています。',
  ],
  limit: [
    '已达到过滤项的存储上限。请先移除不再使用的过滤项。',
    '已達到篩選器的儲存上限。請先移除不再使用的篩選器。',
    'No more filter space is available. Remove unused filters first.',
    '保存容量の上限です。不要なフィルターを削除してください。',
  ],
})

// Keep the saved title intact. Only duplicate names need a distinguishing source.
// The same source may publish several filters with the same display name.
export function presetTitles(items: SavedPreset[], views: SourceView[]) {
  const sources = new Map(views.map(({ source }) => [source.sourceName, source.name]))
  const names = new Map<string, string>()
  const groups = new Map<string, SavedPreset[]>()
  for (const item of items) {
    if (!groups.has(item.title)) groups.set(item.title, [])
    groups.get(item.title)!.push(item)
  }
  for (const [title, group] of groups) {
    const counts = new Map<string, number>()
    for (const item of group.sort((a, b) => a.id.localeCompare(b.id))) {
      const source = group.length > 1 && item.publisher && sources.get(item.publisher.source)
      const base = source ? title + ' · ' + source : title
      const number = (counts.get(base) ?? 0) + 1
      counts.set(base, number)
      names.set(item.id, number > 1 || base === filters.value.all ? base + ' · ' + number : base)
    }
  }
  return names
}
