import { afterEach, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'

afterEach(() => vi.unstubAllGlobals())

it('accepts current saved device choices without echoing them or losing a failed local edit', async () => {
  const themeKey = 'otakuroom-theme'
  const railKey = 'otakuroom-navigation'
  const sceneKey = 'otakuroom-scene-grid-density'
  const languageKey = 'otakuroom-language'
  const values = new Map([[themeKey, 'system'], [railKey, 'expanded'], [sceneKey, 'default'], [languageKey, 'en']])
  const blocked = new Set<string>()
  const store = {
    getItem: vi.fn((key: string) => values.get(key) ?? null),
    setItem: vi.fn((key: string, value: string) => {
      if (blocked.has(key)) throw Error('quota')
      values.set(key, value)
    }),
  }
  const media = Object.assign(new EventTarget(), { matches: false })
  vi.stubGlobal('window', Object.assign(new EventTarget(), { matchMedia: () => media }))
  vi.stubGlobal('document', Object.assign(new EventTarget(), {
    documentElement: { lang: '', dataset: {}, style: { setProperty() {} }, toggleAttribute() {} },
    querySelector: () => null,
  }))
  vi.stubGlobal('localStorage', store)
  const { locale, languageTag, languageUnsaved } = await import('../../src/locales')
  const { theme, rail, sceneGridDensity, themeUnsaved, railUnsaved, sceneGridUnsaved } = await import('../../src/app/preferences')
  store.setItem.mockClear()

  const update = (key: string, value: string) => {
    values.set(key, value)
    window.dispatchEvent(Object.assign(new Event('storage'), { key, storageArea: store, newValue: 'stale' }))
  }
  update(themeKey, 'dark')
  update(railKey, 'collapsed')
  update(sceneKey, 'compact')
  update(languageKey, 'ja')
  await nextTick()
  expect([theme.value, rail.value, sceneGridDensity.value, locale.value]).toEqual(['dark', 'collapsed', 'compact', 'ja'])
  expect(document.documentElement.dataset.theme).toBe('dark')
  expect(document.documentElement.dataset.rail).toBe('collapsed')
  expect(document.documentElement.lang).toBe('ja')
  expect(languageTag.value).toBe('ja')
  expect([themeUnsaved.value, railUnsaved.value, sceneGridUnsaved.value, languageUnsaved.value]).toEqual([false, false, false, false])
  expect(store.setItem).not.toHaveBeenCalled()

  update(sceneKey, 'invalid')
  expect(sceneGridDensity.value).toBe('compact')
  blocked.add(themeKey)
  theme.value = 'light'
  expect(themeUnsaved.value).toBe(true)
  store.setItem.mockClear()
  update(themeKey, 'system')
  values.set(languageKey, 'tw')
  values.set(railKey, 'expanded')
  window.dispatchEvent(Object.assign(new Event('pageshow'), { persisted: true }))
  await nextTick()
  expect(theme.value).toBe('light')
  expect(themeUnsaved.value).toBe(true)
  expect(rail.value).toBe('expanded')
  expect(locale.value).toBe('tw')
  expect(document.documentElement.lang).toBe('zh-Hant')
  expect(store.setItem).not.toHaveBeenCalled()

  blocked.delete(themeKey)
  theme.value = 'dark'
  expect(values.get(themeKey)).toBe('dark')
  expect(themeUnsaved.value).toBe(false)
  expect(store.setItem.mock.calls).toEqual([[themeKey, 'dark']])
})
