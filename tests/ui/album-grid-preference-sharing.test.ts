import { afterEach, expect, it, vi } from 'vitest'
// Initialize Vue before installing the partial document fixture below.
import 'vue'

afterEach(() => vi.unstubAllGlobals())

it('shares only committed album grid sizes and preserves this tab’s unfinished or failed choice', async () => {
  const key = 'otakuroom-album-grid-ratio'
  const values = new Map([[key, '0.4']])
  let readBlocked = false
  let writeBlocked = false
  const store = {
    getItem: vi.fn((name: string) => {
      if (name === key && readBlocked) throw Error('unreadable')
      return values.get(name) ?? null
    }),
    setItem: vi.fn((name: string, value: string) => {
      if (name === key && writeBlocked) throw Error('quota')
      values.set(name, value)
    }),
  }
  const media = Object.assign(new EventTarget(), { matches: false })
  vi.stubGlobal('window', Object.assign(new EventTarget(), { matchMedia: () => media }))
  vi.stubGlobal('document', Object.assign(new EventTarget(), {
    documentElement: { lang: '', dataset: {}, style: { setProperty() {} }, toggleAttribute() {} },
    querySelector: () => null,
  }))
  vi.stubGlobal('localStorage', store)
  const { albumGridRatio, gridUnsaved, saveAlbumGridRatio } = await import('../../src/app/preferences')
  expect(albumGridRatio.value).toBe(.4)
  store.setItem.mockClear()

  function update(value: string | null, area = store) {
    if (value === null) values.delete(key)
    else values.set(key, value)
    window.dispatchEvent(Object.assign(new Event('storage'), { key, storageArea: area, newValue: 'stale' }))
  }
  update('0.7')
  expect(albumGridRatio.value).toBe(.7)
  for (const invalid of [null, 'invalid', '"0.5"', '-1', '1.01']) {
    update(invalid)
    expect(albumGridRatio.value).toBe(.7)
  }
  readBlocked = true
  update('0.6')
  expect(albumGridRatio.value).toBe(.7)
  readBlocked = false
  window.dispatchEvent(Object.assign(new Event('pageshow'), { persisted: true }))
  expect(albumGridRatio.value).toBe(.6)
  values.set(key, '0.8')
  document.dispatchEvent(new Event('visibilitychange'))
  expect(albumGridRatio.value).toBe(.8)
  expect(store.setItem).not.toHaveBeenCalled()

  albumGridRatio.value = .2
  update('0.9')
  expect(albumGridRatio.value).toBe(.2)
  expect(gridUnsaved.value).toBe(false)
  expect(store.setItem).not.toHaveBeenCalled()
  saveAlbumGridRatio()
  expect(store.setItem.mock.calls).toEqual([[key, '0.2']])
  expect(gridUnsaved.value).toBe(false)

  writeBlocked = true
  albumGridRatio.value = .5
  saveAlbumGridRatio()
  expect(gridUnsaved.value).toBe(true)
  store.setItem.mockClear()
  update('0.3')
  expect(albumGridRatio.value).toBe(.5)
  expect(gridUnsaved.value).toBe(true)
  expect(store.setItem).not.toHaveBeenCalled()
  writeBlocked = false
  albumGridRatio.value = .55
  saveAlbumGridRatio()
  expect(store.setItem.mock.calls).toEqual([[key, '0.55']])
  expect(gridUnsaved.value).toBe(false)
  update('0.4')
  expect(albumGridRatio.value).toBe(.4)
  expect(store.setItem.mock.calls).toEqual([[key, '0.55']])
})
