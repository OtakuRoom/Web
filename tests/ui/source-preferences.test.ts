import { afterEach, describe, expect, it, vi } from 'vitest'
import { createSSRApp, h, shallowRef } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { peerIdFromString } from '@libp2p/peer-id'
import { base36 } from 'multiformats/bases/base36'
import { CID } from 'multiformats/cid'
import { create } from 'multiformats/hashes/digest'
import { p2p } from '../../src/content/schema/user.static.js'
import { personalScope, personalStorageKey, retirePersonalScope, setPersonalScope } from '../../src/account/personalScope'
import { catalogAllowsStoredPath, decodeSourcePolicy } from '../../src/catalog/policy'
import {
  addSource, addSources, buildCatalog, canSubscribe, configureSite, customSources, fixedSources, moveSource, orderableSources,
  removeSources, setSubscription,
} from '../../src/catalog/subscriptions'

const legacyKey = 'otakuroom-custom-sources-v1'
const key = personalStorageKey(legacyKey, { kind: 'anonymous', key: '' })
const currentKey = () => personalStorageKey(legacyKey, personalScope.value!)
const id = (n: number) => CID.createV1(0x72, create(0x12, new Uint8Array(32).fill(n))).toString(base36)
const [a, b, c, d] = [1, 2, 3, 4].map(id)
const alias = (name: string) => '/ipns/' + peerIdFromString(name).toString()
function policy(source: p2p.ISourceConfig = {}) {
  return decodeSourcePolicy(p2p.Operation.encode({ source }).finish())
}

function browser() {
  const tab = new EventTarget()
  const values = new Map<string, string>()
  const storage = {
    getItem: vi.fn((k: string) => values.get(k) ?? null),
    setItem: vi.fn((k: string, value: string) => { values.set(k, value) }),
    removeItem: vi.fn((k: string) => { values.delete(k) }),
  }
  vi.stubGlobal('window', tab)
  vi.stubGlobal('localStorage', storage)
  const request = vi.fn(async (_key: string, _options: LockOptions, edit: () => unknown) => {
    await Promise.resolve()
    return edit()
  })
  vi.stubGlobal('navigator', { locks: { request } })
  configureSite({ sources: [a] })
  retirePersonalScope()
  setPersonalScope('anonymous')
  function notify(changed: string | null = key, area: object = storage) {
    tab.dispatchEvent(Object.assign(new Event('storage'), { key: changed, storageArea: area, newValue: null }))
  }
  return { values, storage, notify, request }
}
afterEach(() => {
  configureSite({ sources: [a] })
  retirePersonalScope()
  vi.unstubAllGlobals()
})

describe('source preferences and signed catalog', () => {
  it('separates anonymous and account sources, including writes queued before an account change', async () => {
    const { values, storage, notify } = browser()
    const signed = policy({ official: [d] })
    values.set(legacyKey, JSON.stringify([c]))
    configureSite({})
    expect(customSources.value).toEqual([])
    expect(await addSource(c, signed, 'Unknown')).toBe('added')

    retirePersonalScope()
    expect(customSources.value).toEqual([])
    expect(await addSource(b, signed, 'Unknown')).toBe('blocked')
    setPersonalScope('account', 'A')
    const aKey = currentKey()
    expect(customSources.value).toEqual([])
    expect(await addSource(a, signed, 'Unknown')).toBe('added')
    const queued = addSources([a, b], signed, 'Unknown')

    retirePersonalScope()
    setPersonalScope('account', 'B')
    const bKey = currentKey()
    expect(await queued).toEqual([{ input: a, outcome: 'blocked' }, { input: b, outcome: 'blocked' }])
    expect(customSources.value).toEqual([])
    expect(await addSource(b, signed, 'Unknown')).toBe('added')
    expect(buildCatalog(signed, 'Unknown').official).toEqual([d])

    values.set(aKey, JSON.stringify([a, c]))
    notify(aKey)
    expect(customSources.value).toEqual([b])
    values.set(bKey, JSON.stringify([b, c]))
    notify(bKey)
    expect(customSources.value).toEqual([b, c])

    retirePersonalScope()
    setPersonalScope('account', 'A')
    expect(customSources.value).toEqual([a, c])
    const stale = addSource(b, signed, 'Unknown')
    retirePersonalScope()
    setPersonalScope('account', 'A')
    expect(await stale).toBe('blocked')
    expect(customSources.value).toEqual([a, c])

    retirePersonalScope()
    setPersonalScope('anonymous')
    expect(customSources.value).toEqual([c])
    expect(values.get(legacyKey)).toBe(JSON.stringify([c]))
    expect(storage.getItem).not.toHaveBeenCalledWith(legacyKey)
    expect(storage.setItem).not.toHaveBeenCalledWith(legacyKey, expect.anything())
    expect(storage.removeItem).not.toHaveBeenCalledWith(legacyKey)
  })

  it('keeps official and featured membership signed and manages only local additions', async () => {
    const { values } = browser()
    const signed = policy({ official: [a], great: [b, a], blockedAdd: [a] })
    const original = JSON.stringify(signed)
    configureSite({})
    expect(fixedSources.value).toBeUndefined()
    expect(await addSource(alias(a), signed, 'Unknown')).toBe('duplicate')
    expect(await addSource(alias(b), signed, 'Unknown')).toBe('added')
    expect(await addSource(b, signed, 'Unknown')).toBe('duplicate')
    expect(await addSource('https://example.invalid/', signed, 'Unknown')).toBe('invalid')
    expect(await addSource(alias(c), signed, 'Unknown')).toBe('added')
    expect(await addSource(c, signed, 'Unknown')).toBe('duplicate')
    expect(values.get(key)).toBe(JSON.stringify([b, c]))
    expect(customSources.value).toEqual([b, c])
    expect(buildCatalog(signed, 'Unknown')).toEqual({ all: [a, b, c], official: [a], great: [b] })
    expect(await removeSources([a], signed)).toBe('changed')
    expect(await removeSources([b], signed)).toBe('removed')
    expect(buildCatalog(signed, 'Unknown').great).toEqual([b])
    expect(await removeSources([alias(c)], signed)).toBe('removed')
    expect(values.has(key)).toBe(false)
    expect(customSources.value).toEqual([])
    expect(JSON.stringify(signed)).toBe(original)
  })

  it('adds a mixed batch once in first canonical order and reports every input', async () => {
    const { values, storage, request } = browser()
    values.set(key, JSON.stringify([c]))
    configureSite({})
    const signed = policy({ official: [a], blockedAdd: [d] })
    const inputs = [alias(b), b, a, 'not a source', d, alias(c)]
    const result = await addSources(inputs, signed, 'Unknown')
    expect(result).toEqual([
      { input: inputs[0], outcome: 'added' },
      { input: inputs[1], outcome: 'duplicate' },
      { input: inputs[2], outcome: 'duplicate' },
      { input: inputs[3], outcome: 'invalid' },
      { input: inputs[4], outcome: 'blocked' },
      { input: inputs[5], outcome: 'duplicate' },
    ])
    expect(values.get(key)).toBe(JSON.stringify([c, b]))
    expect(customSources.value).toEqual([c, b])
    expect(request).toHaveBeenCalledTimes(1)
    expect(storage.setItem).toHaveBeenCalledTimes(1)
  })

  it('removes only the confirmed custom sources in one transaction, including a hidden source', async () => {
    const { values, storage, request } = browser()
    values.set(key, JSON.stringify([b, a, d, c]))
    configureSite({})
    const signed = policy({ official: [a], blockedAdd: [d] })
    expect(await removeSources([alias(d), b], signed)).toBe('removed')
    expect(values.get(key)).toBe(JSON.stringify([a, c]))
    expect(customSources.value).toEqual([a, c])
    expect(request).toHaveBeenCalledTimes(1)
    expect(storage.setItem).toHaveBeenCalledTimes(1)
  })

  it('rechecks a queued batch against the latest policy, storage and deployment mode', async () => {
    const { values, storage } = browser()
    values.set(key, JSON.stringify([c]))
    configureSite({})
    const current = shallowRef(policy())
    const pending = addSources([a, b], current, 'Unknown')
    values.set(key, JSON.stringify([c, d]))
    current.value = policy({ blockedAdd: [a] })
    expect(await pending).toEqual([{ input: a, outcome: 'blocked' }, { input: b, outcome: 'added' }])
    expect(customSources.value).toEqual([c, d, b])

    const route = new AbortController()
    const cancelled = addSources([id(5)], current, 'Unknown', route.signal)
    route.abort()
    expect(await cancelled).toEqual([{ input: id(5), outcome: 'blocked' }])
    const queued = addSources([id(6)], current, 'Unknown')
    configureSite({ sources: [a] })
    storage.getItem.mockClear()
    expect(await queued).toEqual([{ input: id(6), outcome: 'blocked' }])
    expect(await addSources([id(7)], current, 'Unknown')).toEqual([{ input: id(7), outcome: 'blocked' }])
    expect(storage.getItem).not.toHaveBeenCalled()
    expect(storage.setItem).toHaveBeenCalledTimes(1)
    expect(values.get(key)).toBe(JSON.stringify([c, d, b]))
  })

  it('does not truncate an over-cap batch or claim additions after a failed write', async () => {
    const { values, storage } = browser()
    const existing = Array.from({ length: 127 }, (_, i) => id(i))
    const raw = JSON.stringify(existing)
    values.set(key, raw)
    configureSite({})
    const inputs = [id(128), id(129)]
    expect(await addSources(inputs, policy(), 'Unknown')).toEqual(inputs.map(input => ({ input, outcome: 'storage' })))
    expect(storage.setItem).not.toHaveBeenCalled()
    expect(values.get(key)).toBe(raw)
    storage.setItem.mockImplementationOnce(() => { throw Error('quota') })
    expect(await addSources([id(128), alias(id(128))], policy(), 'Unknown')).toEqual([
      { input: id(128), outcome: 'storage' }, { input: alias(id(128)), outcome: 'storage' },
    ])
    expect(values.get(key)).toBe(raw)
    expect(customSources.value).toEqual(existing)
  })

  it.each(['capacity', 'quota'])('keeps independent batch outcomes when %s prevents every addition', async failure => {
    const { values, storage, request } = browser()
    const existing = Array.from({ length: failure === 'capacity' ? 127 : 1 }, (_, i) => id(i + 4))
    const raw = JSON.stringify(existing)
    values.set(key, raw)
    configureSite({})
    if (failure === 'quota') storage.setItem.mockImplementationOnce(() => { throw new DOMException('Full', 'QuotaExceededError') })
    const inputs = [alias(existing[0]), b, 'not a source', c, a, alias(b), id(200), alias(id(200))]
    const result = await addSources(inputs, policy({ official: [a], blockedAdd: [c] }), 'Unknown')
    expect(result.map(row => row.input)).toEqual(inputs)
    expect(result.map(row => row.outcome)).toEqual([
      'duplicate', 'storage', 'invalid', 'blocked', 'duplicate', 'storage', 'storage', 'storage',
    ])
    expect(request).toHaveBeenCalledTimes(1)
    expect(storage.setItem).toHaveBeenCalledTimes(failure === 'capacity' ? 0 : 1)
    expect(values.get(key)).toBe(raw)
    expect(customSources.value).toEqual(existing)
  })

  it('distinguishes a policy refresh from a missing selection inside the removal lock', async () => {
    const { values, storage } = browser()
    const current = shallowRef<ReturnType<typeof policy> | undefined>(policy())
    values.set(key, JSON.stringify([a, b]))
    configureSite({})
    const queued = removeSources([a, b], current)
    current.value = undefined
    expect(await queued).toBe('failure')
    expect(values.get(key)).toBe(JSON.stringify([a, b]))
    expect(customSources.value).toEqual([a, b])

    values.set(key, JSON.stringify([a]))
    expect(await removeSources([a, b], current)).toBe('changed')
    expect(customSources.value).toEqual([a])
    expect(storage.setItem).not.toHaveBeenCalled()
    expect(storage.removeItem).not.toHaveBeenCalled()
  })

  it('requires fresh confirmation when selected membership or official status changes before removal', async () => {
    const { values, storage } = browser()
    const current = shallowRef(policy())
    values.set(key, JSON.stringify([a, b, c]))
    configureSite({})
    const removedElsewhere = removeSources([a, b], current)
    values.set(key, JSON.stringify([a, c]))
    expect(await removedElsewhere).toBe('changed')
    expect(customSources.value).toEqual([a, c])

    const newlyOfficial = removeSources([a, c], current)
    current.value = policy({ official: [a] })
    expect(await newlyOfficial).toBe('changed')
    expect(await removeSources([a, c], current)).toBe('changed')
    expect(values.get(key)).toBe(JSON.stringify([a, c]))
    expect(storage.setItem).not.toHaveBeenCalled()
    expect(storage.removeItem).not.toHaveBeenCalled()

    current.value = policy()
    const accepted = removeSources([a, c], current)
    values.set(key, JSON.stringify([a, d, c]))
    expect(await accepted).toBe('removed')
    expect(customSources.value).toEqual([d])
    expect(storage.setItem).toHaveBeenCalledTimes(1)
  })

  it('subscribes once, tracks other tabs and keeps the signed recommendation after removal', async () => {
    const { values, storage, notify } = browser()
    configureSite({})
    const signed = policy({ official: [a], great: [a, b, alias(b), c] })
    expect(canSubscribe(a, signed)).toBe(false)
    expect(canSubscribe(b, signed)).toBe(true)
    expect(canSubscribe(d, signed)).toBe(false)
    expect(await setSubscription(alias(b), true, signed)).toBe('saved')
    expect(await setSubscription(b, true, signed)).toBe('duplicate')
    expect(storage.setItem).toHaveBeenCalledTimes(1)
    configureSite({})
    expect(customSources.value).toEqual([b])
    values.set(key, JSON.stringify([c, b]))
    notify()
    expect(customSources.value).toEqual([c, b])
    expect(await setSubscription(b, false, signed)).toBe('saved')
    expect(customSources.value).toEqual([c])
    expect(await setSubscription(b, false, signed)).toBe('duplicate')
    expect(buildCatalog(signed, 'Unknown')).toEqual({ all: [a, b, c], official: [a], great: [b, c] })
  })

  it('moves only the two visible subscriptions and keeps the network catalog stable', async () => {
    const { values, storage } = browser()
    const signed = policy({ official: [d, c], great: [b, a], blockedAdd: [id(5)] })
    const first = id(7), second = id(6)
    values.set(key, JSON.stringify([first, c, id(5), second, a]))
    configureSite({})
    expect(orderableSources(customSources.value, signed)).toEqual([first, second, a])
    const catalog = buildCatalog(signed, 'Unknown')
    expect(catalog).toEqual({ all: [d, c, b, a, second, first], official: [d, c], great: [b, a] })
    const pending = moveSource(first, second, signed)
    // A subscription saved in another tab before we obtained the lock must survive.
    values.set(key, JSON.stringify([...customSources.value, b]))
    expect(await pending).toBe('saved')
    expect(customSources.value).toEqual([second, c, id(5), first, a, b])
    expect(await moveSource(a, b, signed)).toBe('saved')
    expect(storage.setItem).toHaveBeenCalledTimes(2)
    expect(values.get(key)).toBe(JSON.stringify([second, c, id(5), first, b, a]))
    configureSite({})
    expect(orderableSources(customSources.value, signed)).toEqual([second, first, b, a])
    expect(buildCatalog(signed, 'Unknown')).toEqual(catalog)
  })

  it('refreshes a stale move without overriding a removal, reverse move or insertion in another tab', async () => {
    const { values, storage } = browser()
    for (const latest of [[b], [b, a], [a, c, b]]) {
      values.set(key, JSON.stringify([a, b]))
      configureSite({})
      const pending = moveSource(a, b, policy())
      values.set(key, JSON.stringify(latest))
      expect(await pending).toBe('changed')
      expect(customSources.value).toEqual(latest)
    }
    expect(storage.setItem).not.toHaveBeenCalled()
    expect(storage.removeItem).not.toHaveBeenCalled()
  })

  it('rechecks permissions, cancellation and site mode under the lock and publishes only successful moves', async () => {
    const { values, storage } = browser()
    values.set(key, JSON.stringify([a, b]))
    configureSite({})
    const current = shallowRef<ReturnType<typeof policy>>()
    for (const revoked of [undefined, policy({ official: [a] }), policy({ blockedAdd: [b] }),
      policy({ blockedViewAndAdd: [a] })]) {
      current.value = policy()
      const pending = moveSource(a, b, current)
      current.value = revoked
      expect(await pending).toBe('changed')
    }
    const route = new AbortController()
    const cancelled = moveSource(a, b, policy(), route.signal)
    route.abort()
    expect(await cancelled).toBe('changed')
    expect(storage.setItem).not.toHaveBeenCalled()
    storage.setItem.mockImplementationOnce(() => { throw Error('quota') })
    expect(await moveSource(a, b, policy())).toBe('storage')
    expect(customSources.value).toEqual([a, b])
    storage.getItem.mockClear()
    const pending = moveSource(a, b, policy())
    configureSite({ sources: [b, a] })
    expect(await pending).toBe('changed')
    expect(orderableSources([a, b], policy())).toEqual([])
    expect(await moveSource(a, b, policy())).toBe('changed')
    expect(storage.getItem).not.toHaveBeenCalled()
    expect(storage.setItem).toHaveBeenCalledTimes(1)
    expect(buildCatalog(policy(), 'Unknown').all).toEqual([b, a])
  })

  it('rechecks signed membership, view and add permission inside the lock for both subscription actions', async () => {
    const { values, storage } = browser()
    const recommended = policy({ great: [b] })
    for (const subscribe of [true, false]) {
      if (!subscribe) values.set(key, JSON.stringify([b]))
      configureSite({})
      const current = shallowRef<typeof recommended>()
      for (const revoked of [
        undefined, policy(), policy({ official: [b], great: [b] }),
        policy({ great: [b], blockedAdd: [b] }),
        policy({ great: [b], regionAccessPolicies: [{ countryCode: 'JP', allowedAdd: [b], allowedViewAndAdd: [a] }] }),
      ]) {
        current.value = recommended
        const pending = setSubscription(b, subscribe, current, 'JP')
        current.value = revoked
        expect(await pending).toBe('blocked')
      }
      expect(customSources.value).toEqual(subscribe ? [] : [b])
      const queued = setSubscription(b, subscribe, recommended)
      configureSite({ sources: [b] })
      expect(await queued).toBe('blocked')
      expect(canSubscribe(b, recommended)).toBe(false)
    }
    expect(storage.setItem).not.toHaveBeenCalled()
    expect(storage.removeItem).not.toHaveBeenCalled()
  })

  it('renders translated subscription state only for an eligible recommendation', async () => {
    browser()
    configureSite({})
    vi.stubGlobal('document', { documentElement: { lang: '' } })
    const signed = policy({ official: [a], great: [a, b] })
    const currentPolicy = shallowRef<typeof signed>()
    vi.doMock('../../src/app/runtime', () => ({ currentPolicy, isProductionReading: () => true }))
    const { default: SourceSubscription } = await import('../../src/workshop/SourceSubscription.vue')
    const { locale } = await import('../../src/locales')
    const render = (name: string) => renderToString(createSSRApp({ render: () => h(SourceSubscription, { name }) }))
    expect(await render(b)).not.toContain('<button')
    currentPolicy.value = signed
    expect(await render(a)).not.toContain('<button')
    expect(await render(c)).not.toContain('<button')
    for (const [lang, add, saved] of [
      ['en', 'Subscribe', 'Subscribed'], ['cn', '订阅', '已订阅'], ['tw', '訂閱', '已訂閱'], ['ja', '購読', '購読済み'],
    ] as const) {
      locale.value = lang
      expect(await render(b)).toContain('>' + add + '<')
      await setSubscription(b, true, signed)
      const html = await render(b)
      expect(html).toContain('>' + saved + '<')
      expect(html).toContain('aria-pressed="true"')
      await setSubscription(b, false, signed)
    }
    configureSite({ sources: [b] })
    expect(await render(b)).not.toContain('<button')
    vi.doUnmock('../../src/app/runtime')
  })

  it('never reads, modifies or follows browser preferences in fixed mode', async () => {
    const { storage, values, notify } = browser()
    values.set(key, JSON.stringify([d]))
    const signed = policy({ official: [a, d], great: [b], blockedAdd: [a] })
    configureSite({ sources: [c, alias(b), a, b] })
    expect(fixedSources.value).toEqual([c, b, a])
    expect(await addSource(d, signed, 'Unknown')).toBe('blocked')
    expect(await removeSources([c], signed)).toBe('changed')
    notify()
    notify(null)
    expect(storage.getItem).not.toHaveBeenCalled()
    expect(storage.setItem).not.toHaveBeenCalled()
    expect(storage.removeItem).not.toHaveBeenCalled()
    expect(customSources.value).toEqual([])
    expect(buildCatalog(signed, 'Unknown')).toEqual({ all: [c, b, a], official: [a], great: [b] })
    configureSite({ sources: [c] })
    const revoked = buildCatalog(policy({ official: [a], blockedAdd: [c] }), 'Unknown')
    expect(revoked).toEqual({ all: [], official: [], great: [] })
    expect(catalogAllowsStoredPath('/source/view/' + a, revoked.all)).toBe(false)
  })

  it('rechecks regional add and view restrictions on both saved and fixed sources', async () => {
    browser()
    const signed = policy({ official: [a], great: [b], regionAccessPolicies: [{
      countryCode: 'JP', allowedViewAndAdd: [a, b, c], allowedAdd: [d], blockedAdd: [a, c], blockedViewAndAdd: [b],
    }] })
    configureSite({})
    for (const address of [b, c, d]) expect(await addSource(address, signed, 'jp')).toBe('blocked')
    expect(await addSource(c, signed, 'Unknown')).toBe('added')
    expect(await addSource(d, signed, 'Unknown')).toBe('added')
    expect(buildCatalog(signed, 'JP').all).toEqual([a])
    expect(buildCatalog(signed, 'Unknown').all).toEqual([a, b, c, d])
    expect(buildCatalog(policy({ blockedViewAndAdd: [c], blockedAdd: [d] }), 'Unknown').all).toEqual([])
    expect(buildCatalog(policy({ official: [d], great: [c, d] }), 'Unknown')).toEqual({
      all: [d, c], official: [d], great: [c],
    })
    configureSite({ sources: [d, c, b, a] })
    expect(buildCatalog(signed, 'JP').all).toEqual([a])
    expect(buildCatalog(signed, 'Unknown').all).toEqual([d, c, b, a])
  })

  it('restores on reload and follows the latest localStorage snapshot, including clear and mode changes', async () => {
    const { values, notify, storage } = browser()
    values.set(key, JSON.stringify([alias(a), a]))
    configureSite({})
    expect(customSources.value).toEqual([a])
    values.set(key, JSON.stringify([b]))
    notify('other-key')
    notify(key, {})
    expect(customSources.value).toEqual([a])
    notify()
    expect(customSources.value).toEqual([b])
    // A local edit can arrive before the event for another tab's edit.
    values.set(key, JSON.stringify([b, c]))
    expect(await addSource(d, policy(), 'Unknown')).toBe('added')
    expect(customSources.value).toEqual([b, c, d])
    configureSite({ sources: [a] })
    storage.getItem.mockClear()
    notify()
    expect(storage.getItem).not.toHaveBeenCalled()
    expect(customSources.value).toEqual([])
    configureSite({})
    expect(customSources.value).toEqual([b, c, d])
    values.clear()
    notify(null)
    expect(customSources.value).toEqual([])
  })

  it('rechecks policy, site mode and the saved list when a queued edit acquires its lock', async () => {
    const { values, storage } = browser()
    configureSite({})
    const current = shallowRef(policy())
    const stale = addSource(a, current, 'Unknown')
    current.value = policy({ blockedAdd: [a] })
    expect(await stale).toBe('blocked')
    const addition = addSource(b, current, 'Unknown')
    values.set(key, JSON.stringify([c]))
    expect(await addition).toBe('added')
    expect(customSources.value).toEqual([c, b])
    storage.getItem.mockClear()
    const removal = removeSources([c], current)
    const pending = addSource(d, current, 'Unknown')
    configureSite({ sources: [a] })
    expect(await removal).toBe('changed')
    expect(await pending).toBe('blocked')
    expect(storage.getItem).not.toHaveBeenCalled()
    expect(values.get(key)).toBe(JSON.stringify([c, b]))
  })

  it('does not write after cancellation, even if the lock grants late', async () => {
    const { request, storage } = browser()
    configureSite({})
    const route = new AbortController()
    const pending = addSource(a, policy(), 'Unknown', route.signal)
    route.abort()
    expect(await pending).toBe('blocked')
    expect(request.mock.calls[0][1].signal?.aborted).toBe(true)
    expect(storage.setItem).not.toHaveBeenCalled()
    expect(customSources.value).toEqual([])
    expect(await addSource(a, policy(), 'Unknown')).toBe('added')
    const dialog = new AbortController()
    const removal = removeSources([a], policy(), dialog.signal)
    dialog.abort()
    expect(await removal).toBe('changed')
    expect(storage.removeItem).not.toHaveBeenCalled()
    expect(customSources.value).toEqual([a])
  })

  it('never writes without the shared lock or after a lock timeout', async () => {
    const { values, request, storage } = browser()
    values.set(key, JSON.stringify([a]))
    configureSite({})
    request.mockRejectedValueOnce(new DOMException('timeout', 'TimeoutError'))
    expect(await addSource(b, policy(), 'Unknown')).toBe('storage')
    expect(request).toHaveBeenCalledWith(key, { signal: expect.any(AbortSignal) }, expect.any(Function))
    vi.stubGlobal('navigator', {})
    const unknown = await addSources([a, b, 'invalid'], policy({ blockedAdd: [b] }), 'Unknown')
    expect(unknown.map(row => row.outcome)).toEqual(['storage', 'storage', 'invalid'])
    expect(await removeSources([a], policy())).toBe('storage')
    expect(await addSource(b, policy(), 'Unknown')).toBe('storage')
    expect(storage.setItem).not.toHaveBeenCalled()
    expect(storage.removeItem).not.toHaveBeenCalled()
    expect(customSources.value).toEqual([a])
  })

  it('rejects corrupt, oversized and over-cap storage and never publishes failed writes', async () => {
    const { values, storage, notify } = browser()
    configureSite({})
    for (const payload of ['{', JSON.stringify([b, 'invalid']), JSON.stringify([b]).padEnd(65537),
      JSON.stringify(Array(129).fill(b))]) {
      values.set(key, payload)
      notify()
      expect(customSources.value).toEqual([])
      expect(await addSource(c, policy(), 'Unknown')).toBe('storage')
      expect(values.get(key)).toBe(payload)
    }
    expect(storage.setItem).not.toHaveBeenCalled()
    const full = Array.from({ length: 128 }, (_, i) => id(i))
    values.set(key, JSON.stringify(full))
    notify()
    expect(await addSource(id(128), policy(), 'Unknown')).toBe('storage')
    expect(customSources.value).toEqual(full)
    storage.setItem.mockImplementation(() => { throw Error('quota') })
    expect(await removeSources([b], policy())).toBe('storage')
    expect(customSources.value).toEqual(full)
    storage.getItem.mockImplementation(() => { throw Error('disabled') })
    configureSite({})
    expect(await addSource(b, policy(), 'Unknown')).toBe('storage')
    expect(buildCatalog(policy({ official: [a] }), 'Unknown').all).toEqual([a])
  })
})
