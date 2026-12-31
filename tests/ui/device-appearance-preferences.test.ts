import { afterEach, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'

const themeKey = 'otakuroom-theme'
const railKey = 'otakuroom-navigation'

afterEach(() => vi.unstubAllGlobals())

it('reports only explicit appearance and navigation write failures and clears each after recovery', async () => {
  const values = new Map<string, string>()
  const blocked = new Set([themeKey, railKey])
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
    documentElement: { dataset: {}, style: { setProperty() {} }, toggleAttribute() {} },
    querySelector: () => null,
  }))
  vi.stubGlobal('localStorage', store)
  const { theme, themeUnsaved, rail, railUnsaved } = await import('../../src/app/preferences')
  expect(theme.value).toBe('system')
  expect(rail.value).toBe('expanded')
  expect(store.setItem).toHaveBeenCalledWith(themeKey, 'system')
  expect(store.setItem).toHaveBeenCalledWith(railKey, 'expanded')
  expect(themeUnsaved.value).toBe(false)
  expect(railUnsaved.value).toBe(false)

  theme.value = 'dark'
  await nextTick()
  expect(theme.value).toBe('dark')
  expect(document.documentElement.dataset.theme).toBe('dark')
  expect(themeUnsaved.value).toBe(true)
  expect(railUnsaved.value).toBe(false)
  expect(values.has(themeKey)).toBe(false)
  rail.value = 'collapsed'
  await nextTick()
  expect(document.documentElement.dataset.rail).toBe('collapsed')
  expect(railUnsaved.value).toBe(true)
  expect(values.has(railKey)).toBe(false)

  blocked.delete(themeKey)
  theme.value = 'light'
  await nextTick()
  expect(values.get(themeKey)).toBe('light')
  expect(themeUnsaved.value).toBe(false)
  expect(railUnsaved.value).toBe(true)
  blocked.delete(railKey)
  rail.value = 'expanded'
  await nextTick()
  expect(values.get(railKey)).toBe('expanded')
  expect(railUnsaved.value).toBe(false)
})
