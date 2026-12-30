import { afterEach, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'

const sceneKey = 'otakuroom-scene-grid-density'
const albumKey = 'otakuroom-album-grid-ratio'

afterEach(() => vi.unstubAllGlobals())

it('commits only changed scene density, independently of album density, and keeps a failed save in this tab', async () => {
  const values = new Map([[sceneKey, 'invalid'], [albumKey, '0.7']])
  const store = {
    getItem: vi.fn((key: string) => values.get(key) ?? null),
    setItem: vi.fn((key: string, value: string) => { values.set(key, value) }),
  }
  const media = Object.assign(new EventTarget(), { matches: false })
  vi.stubGlobal('window', Object.assign(new EventTarget(), { matchMedia: () => media }))
  vi.stubGlobal('document', Object.assign(new EventTarget(), {
    documentElement: { dataset: {}, style: { setProperty() {} }, toggleAttribute() {} },
    querySelector: () => null,
  }))
  vi.stubGlobal('localStorage', store)

  const { sceneGridDensity, albumGridRatio } = await import('../../src/app/preferences')
  expect(sceneGridDensity?.value).toBe('default')
  expect(albumGridRatio.value).toBe(.7)
  store.setItem.mockClear()
  sceneGridDensity.value = 'compact'
  await nextTick()
  expect(store.setItem.mock.calls).toEqual([[sceneKey, 'compact']])
  sceneGridDensity.value = 'compact'
  await nextTick()
  expect(store.setItem).toHaveBeenCalledTimes(1)
  store.setItem.mockImplementationOnce(() => { throw Error('quota') })
  sceneGridDensity.value = 'spacious'
  await nextTick()
  expect(sceneGridDensity.value).toBe('spacious')
  expect(values.get(sceneKey)).toBe('compact')
  expect(values.get(albumKey)).toBe('0.7')
  expect(albumGridRatio.value).toBe(.7)
})
