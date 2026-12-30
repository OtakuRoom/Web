import { afterEach, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'

const sceneKey = 'otakuroom-scene-grid-density'
const albumKey = 'otakuroom-album-grid-ratio'

afterEach(() => vi.unstubAllGlobals())

it('commits only changed scene density, independently of album density, and keeps a failed save in this tab', async () => {
  const values = new Map([[sceneKey, 'invalid'], [albumKey, '0.7']])
  let rejectInitialSceneSave = true
  const store = {
    getItem: vi.fn((key: string) => values.get(key) ?? null),
    setItem: vi.fn((key: string, value: string) => {
      if (key === sceneKey && rejectInitialSceneSave) {
        rejectInitialSceneSave = false
        throw Error('quota')
      }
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

  const { sceneGridDensity, sceneGridUnsaved, albumGridRatio } = await import('../../src/app/preferences')
  expect(sceneGridDensity?.value).toBe('default')
  expect(sceneGridUnsaved?.value).toBe(false)
  expect(store.setItem).toHaveBeenCalledWith(sceneKey, 'default')
  expect(values.get(sceneKey)).toBe('invalid')
  expect(albumGridRatio.value).toBe(.7)
  store.setItem.mockClear()
  sceneGridDensity.value = 'compact'
  await nextTick()
  expect(store.setItem.mock.calls).toEqual([[sceneKey, 'compact']])
  expect(sceneGridUnsaved?.value).toBe(false)
  sceneGridDensity.value = 'compact'
  await nextTick()
  expect(store.setItem).toHaveBeenCalledTimes(1)
  store.setItem.mockImplementationOnce(() => { throw Error('quota') })
  sceneGridDensity.value = 'spacious'
  await nextTick()
  expect(sceneGridDensity.value).toBe('spacious')
  expect(sceneGridUnsaved?.value).toBe(true)
  expect(values.get(sceneKey)).toBe('compact')
  expect(values.get(albumKey)).toBe('0.7')
  expect(albumGridRatio.value).toBe(.7)

  sceneGridDensity.value = 'default'
  await nextTick()
  expect(sceneGridUnsaved?.value).toBe(false)
  expect(values.get(sceneKey)).toBe('default')
  expect(values.get(albumKey)).toBe('0.7')
})
