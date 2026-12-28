import { describe, expect, it } from 'vitest'
import { TabVisits, viewHints, type Tab } from '../../src/app/tabs'

describe('site navigation', () => {
  function history() {
    const visits = new TabVisits<number>()
    let position = 0
    const open = (path: string, name: string, replace = false) =>
      visits.record(path, name, replace ? position : ++position, {}, false)
    const select = (tab: Tab) => {
      const target = visits.target(tab)
      const path = target.saved?.path ?? (tab === 'workshop' ? '/' : '/settings')
      return visits.record(path, '', ++position, target.saved?.hints ?? {}, false, target)
    }
    const back = (path: string, name: string) => visits.record(path, name, --position, {}, true)
    return { visits, open, select, back }
  }

  it('keeps a replaced scene attached to its album after other-tab visits', () => {
    const { visits, open, select } = history()
    const album = open('/album', 'album')
    open('/first', 'scene')
    const second = open('/second', 'scene', true)
    second.place = 84
    select('settings')
    const profile = open('/account', 'account')
    open('/account/security', 'security')
    expect(select('workshop')).toMatchObject({ path: '/second', place: 84 })
    expect(visits.parent).toBe(album)
    expect(select('settings').path).toBe('/account/security')
    expect(visits.parent).toBe(profile)
  })

  it('keeps a pruned tab entry apart from a new visit at the same position and URL', () => {
    const { visits, open, back, select } = history()
    const search = open('/search', 'search')
    const settings = select('settings')
    const first = open('/account', 'account')
    first.place = 22
    expect(back('/settings', 'settings')).toBe(settings)
    expect(back('/search', 'search')).toBe(search)
    const album = open('/album', 'album')
    const second = open('/account', 'account')
    second.place = 31
    expect(first.position).toBeUndefined()
    expect(second.place).toBe(31)
    expect(visits.parent).toBe(album)
    expect(select('settings')).toMatchObject({ path: '/settings', place: undefined })
    expect(select('workshop')).toMatchObject({ path: '/account', place: 31 })
    expect(visits.parent).toBe(album)
  })

  it('resets only the reselected tab and clears both stacks on an identity boundary', () => {
    const { visits, open, select } = history()
    open('/search', 'search')
    select('settings')
    open('/account', 'account')
    expect(select('workshop').path).toBe('/search')
    expect(select('workshop').path).toBe('/')
    expect(visits.parent).toBeUndefined()
    expect(select('settings').path).toBe('/account')
    visits.clear()
    expect(visits.parent).toBeUndefined()
    expect(select('workshop').path).toBe('/')
    expect(select('settings').path).toBe('/settings')
  })

  it('preserves shallow parent chains when repeated switches exceed the view budget', () => {
    const { visits, open, select } = history()
    const search = open('/search', 'search')
    open('/album', 'album')
    const settings = select('settings')
    open('/account', 'account')
    for (let i = 0; i < 30; i++) {
      expect(select('workshop').path).toBe('/album')
      expect(visits.parent).toBe(search)
      expect(select('settings').path).toBe('/account')
      expect(visits.parent).toBe(settings)
    }
  })

  it('transfers browsing hints only, excluding playback, account and confirmation state', () => {
    const data = viewHints({
      records: { query: 'winter' }, sourceVisits: true, resumePath: '/scene', sceneHistory: 'list',
      tabMove: 12, forward: '/private', slideApproval: true, account: 'user', grant: 'no', playing: true,
    })
    expect(JSON.parse(JSON.stringify(data))).toEqual({
      records: { query: 'winter' }, sourceVisits: true, resumePath: '/scene', sceneHistory: 'list',
    })
  })
})
