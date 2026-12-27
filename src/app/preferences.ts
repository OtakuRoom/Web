import { computed, ref, watchEffect } from 'vue'
import { useLabels } from '../locales'

export const appearance = useLabels({
  language: ['语言', '語言', 'Language', '言語'],
  theme: ['外观', '外觀', 'Appearance', '外観'],
  light: ['浅色', '淺色', 'Light', 'ライト'],
  dark: ['深色', '深色', 'Dark', 'ダーク'],
  system: ['跟随系统', '跟隨系統', 'System', 'システムに合わせる'],
  collapse: ['收起导航栏', '收合導覽列', 'Collapse navigation', 'ナビゲーションを折りたたむ'],
  expand: ['展开导航栏', '展開導覽列', 'Expand navigation', 'ナビゲーションを展開'],
  open: ['打开链接', '開啟連結', 'Open link', 'リンクを開く'],
  paste: ['御宅室分享链接', '御宅室分享連結', 'OtakuRoom share link', '御宅室の共有リンク'],
  invalid: ['请输入有效的来源、相册或场景链接。', '請輸入有效的來源、相簿或場景連結。', 'Enter a valid source, album or scene link.', '有効なソース、アルバム、シーンのリンクを入力してください。'],
  skip: ['跳到正文', '跳至內容', 'Skip to content', 'コンテンツへ移動'],
})

function preference<T extends string>(key: string, allowed: readonly T[], initial: T) {
  let saved = initial
  try {
    const stored = localStorage.getItem(key)
    saved = allowed.find(item => item === stored) ?? initial
  } catch { /* Continue with defaults for this tab. */ }
  const choice = ref<T>(saved)
  watchEffect(() => {
    try { localStorage.setItem(key, choice.value) } catch { /* Persistence is optional. */ }
  })
  return choice
}

export const themes = ['system', 'light', 'dark'] as const
export const theme = preference('otakuroom-theme', themes, 'system')
export const rail = preference('otakuroom-navigation', ['expanded', 'collapsed'] as const, 'expanded')
const system = window.matchMedia('(prefers-color-scheme: dark)')
const dark = ref(system.matches)
system.addEventListener('change', event => { dark.value = event.matches })
const resolved = computed(() => theme.value === 'system' ? dark.value ? 'dark' : 'light' : theme.value)
watchEffect(() => {
  document.documentElement.dataset.theme = resolved.value
  document.documentElement.dataset.rail = rail.value
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', resolved.value === 'dark' ? '#141218' : '#fffbfe')
})
