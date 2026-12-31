import { computed, ref, shallowRef, watchEffect, watchSyncEffect } from 'vue'
import { useLabels } from '../locales'
import { devicePreference } from '../ui/devicePreference'

export const appearance = useLabels({
  language: ['语言', '語言', 'Language', '言語'],
  theme: ['外观', '外觀', 'Appearance', '外観'],
  themeUnsaved: ['无法保存外观设置，刷新后可能失效。', '無法儲存外觀設定，重新整理後可能失效。', 'Appearance settings could not be saved and may reset on reload.', '外観設定を保存できません。再読み込みすると設定が戻る場合があります。'],
  content: ['内容与封面', '內容與封面', 'Content and Covers', 'コンテンツとカバー'],
  coverDisplay: ['封面显示', '封面顯示', 'Cover Display', 'カバー表示'],
  blurCover: ['封面毛玻璃', '封面毛玻璃', 'Cover blur', 'カバーのぼかし'],
  blurStrength: ['毛玻璃强度', '毛玻璃強度', 'Blur strength', 'ぼかし強度'],
  coverUnsaved: ['无法保存封面设置，刷新后可能失效。', '無法儲存封面設定，重新整理後可能失效。', 'Cover settings could not be saved and may reset on reload.', 'カバー設定を保存できません。再読み込みすると設定が戻る場合があります。'],
  light: ['浅色', '淺色', 'Light', 'ライト'],
  dark: ['深色', '深色', 'Dark', 'ダーク'],
  system: ['跟随系统', '跟隨系統', 'System', 'システムに合わせる'],
  collapse: ['收起导航栏', '收合導覽列', 'Collapse navigation', 'ナビゲーションを折りたたむ'],
  expand: ['展开导航栏', '展開導覽列', 'Expand navigation', 'ナビゲーションを展開'],
  railUnsaved: ['无法保存导航栏布局，刷新后可能失效。', '無法儲存導覽列佈局，重新整理後可能失效。', 'Navigation layout could not be saved and may reset on reload.', 'ナビゲーションの表示を保存できません。再読み込みすると設定が戻る場合があります。'],
  open: ['打开链接', '開啟連結', 'Open link', 'リンクを開く'],
  paste: ['御宅室分享链接', '御宅室分享連結', 'OtakuRoom share link', '御宅室の共有リンク'],
  invalid: ['请输入有效的来源、相册或场景链接。请只粘贴分享网址。', '請輸入有效的來源、相簿或場景連結。請只貼上分享網址。', 'Enter a valid source, album or scene link. Paste only the share URL.', '有効なソース、アルバム、シーンのリンクを入力してください。共有URLだけを貼り付けてください。'],
  skip: ['跳到正文', '跳至內容', 'Skip to content', 'コンテンツへ移動'],
})

// Three committed presets, rather than the App's continuous slider, keep responsive column changes distinct without repeated layout work during a drag.
export const sceneGridUnsaved = ref(false)
export const sceneGridDensity = devicePreference('otakuroom-scene-grid-density', ['compact', 'default', 'spacious'] as const, 'default', sceneGridUnsaved)

const gridKey = 'otakuroom-album-grid-ratio'
export const albumGridRatio = ref(.4)
export const gridUnsaved = ref(false)
let committedGridRatio = albumGridRatio.value

function syncAlbumGridRatio(event?: StorageEvent) {
  // Do not replace a local preview or a choice whose save failed.
  if (gridUnsaved.value || albumGridRatio.value !== committedGridRatio ||
      (event?.key != null && event.key !== gridKey)) return
  try {
    if (event?.storageArea && event.storageArea !== localStorage) return
    const saved: unknown = JSON.parse(localStorage.getItem(gridKey) ?? 'null')
    if (typeof saved === 'number' && saved >= 0 && saved <= 1) {
      committedGridRatio = saved
      albumGridRatio.value = saved
    }
  } catch { /* Keep this tab's current layout if storage cannot be read. */ }
}

syncAlbumGridRatio()
window.addEventListener('storage', syncAlbumGridRatio)
window.addEventListener('pageshow', event => { if (event.persisted) syncAlbumGridRatio() })
document.addEventListener('visibilitychange', () => { if (!document.hidden) syncAlbumGridRatio() })

// Dragging previews the layout continuously. Only commit the finished selection.
export function saveAlbumGridRatio() {
  try {
    localStorage.setItem(gridKey, String(albumGridRatio.value))
    committedGridRatio = albumGridRatio.value
    gridUnsaved.value = false
  } catch { /* Retain the preview for this tab and flag a possible reset on reload. */
    gridUnsaved.value = true
  }
}

// Apply the switch and retained strength as one value, including on a restored page.
const coverKey = 'otakuroom-cover-blur'
const cover = shallowRef({ enabled: false, strength: 6 })
export const coverUnsaved = ref(false)

function syncCover(event?: StorageEvent) {
  if (coverUnsaved.value || (event?.key != null && event.key !== coverKey)) return
  try {
    if (event?.storageArea && event.storageArea !== localStorage) return
    // Events can arrive out of order. Missing or corrupt data must not clear an active blur.
    const saved = JSON.parse(localStorage.getItem(coverKey) ?? 'null')
    if (typeof saved?.enabled !== 'boolean') return
    const { enabled, strength } = saved
    if (Number.isInteger(strength) && strength >= 0 && strength <= 20 && strength % 2 === 0) {
      cover.value = { enabled, strength }
    } else if (enabled) {
      cover.value = { enabled, strength: Math.max(6, cover.value.strength) }
    }
  } catch { /* Keep this tab's current choice if storage cannot be read. */ }
}

// Only a local edit writes. Receiving a storage event must never echo it.
function setCover(enabled: boolean, strength: number) {
  if (enabled === cover.value.enabled && strength === cover.value.strength) return
  cover.value = { enabled, strength }
  try {
    localStorage.setItem(coverKey, JSON.stringify(cover.value))
    coverUnsaved.value = false
  } catch {
    coverUnsaved.value = true
  }
}

export const blurCover = computed({
  get: () => cover.value.enabled,
  set: enabled => setCover(enabled, cover.value.strength),
})
export const blurStrength = computed({
  get: () => cover.value.strength,
  set: strength => setCover(cover.value.enabled, strength),
})

syncCover()
window.addEventListener('storage', syncCover)
window.addEventListener('pageshow', event => { if (event.persisted) syncCover() })
document.addEventListener('visibilitychange', () => { if (!document.hidden) syncCover() })
watchSyncEffect(() => {
  const strength = cover.value.enabled ? cover.value.strength : 0
  document.documentElement.style.setProperty('--cover-blur', strength + 'px')
  document.documentElement.toggleAttribute('data-blur-cover', strength > 0)
})

export const themes = ['system', 'light', 'dark'] as const
export const themeUnsaved = ref(false)
export const theme = devicePreference('otakuroom-theme', themes, 'system', themeUnsaved)
export const railUnsaved = ref(false)
export const rail = devicePreference('otakuroom-navigation', ['expanded', 'collapsed'] as const, 'expanded', railUnsaved)
const system = window.matchMedia('(prefers-color-scheme: dark)')
const dark = ref(system.matches)
system.addEventListener('change', event => { dark.value = event.matches })
const resolved = computed(() => theme.value === 'system' ? dark.value ? 'dark' : 'light' : theme.value)
watchEffect(() => {
  document.documentElement.dataset.theme = resolved.value
  document.documentElement.dataset.rail = rail.value
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', resolved.value === 'dark' ? '#141218' : '#fffbfe')
})
