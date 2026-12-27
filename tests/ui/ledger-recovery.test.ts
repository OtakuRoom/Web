import { describe, expect, it, vi } from 'vitest'
import {
  AccountSession, accountStorageKey, MissingAuthorization, type AccountAdapter, type AccountState,
  type PurchaseRequest,
} from '../../src/account/session'
import { UserAccountClient } from '../../src/network/user-account'
import { user } from '../../src/content/schema/user.static.js'

const pending = 'otakuroom-pending-purchases-v1'
const undisplayed = 'otakuroom-undisplayed-grants-v1:viewer'
const scene: PurchaseRequest = {
  sourceAddress: 'first', sceneIdentity: 'scene', sceneIpfsHash: 'version', edition: 'first-edition', kind: 'scene', packet: 'AQID',
}
const key = '0123456789abcdef'
const login = 'a'.repeat(32)
const receipt = { key, coin: 7, costCoin: 3 }

function browser() {
  const records = new Map<string, string>()
  let tail = Promise.resolve()
  const exclusive = <T>(run: () => Promise<T>) => {
    const task = tail.then(run)
    tail = task.then(() => {}, () => {})
    return task
  }
  const storage = {
    getItem: async (name: string) => records.get(name) ?? null,
    setItem: async (name: string, value: string) => { records.set(name, value) },
  }
  const purchase = vi.fn<AccountAdapter['purchase']>(async () => receipt)
  const adapter: AccountAdapter = {
    peerIdentity: async () => 'local-peer',
    createTemporary: async () => ({ userId: 'viewer', signInId: login, coin: 10 }),
    signIn: async (_, signInId) => ({ userId: signInId === login ? 'viewer' : 'other', signInId, coin: 7 }),
    reauthenticate: async (_, signInId, userId) => ({ userId, signInId, coin: 7 }),
    userDetail: async () => ({ coin: 10 }),
    disconnect: async () => {},
    purchase,
  }
  const open = async () => {
    const states: AccountState[] = []
    const session = new AccountSession({
      exclusive, storage, newInstallationId: () => 'device', adapter: () => adapter,
      onState: value => { states.push(value) },
    })
    await session.start()
    return { session, states }
  }
  return { records, storage, purchase, adapter, open }
}

describe('account and publication lifetime', () => {
  it('isolates grants by verified edition while retaining the v1 holds across revisions', async () => {
    const { open, purchase, records } = browser()
    const { session } = await open()
    const newer = { ...scene, edition: 'next-edition' }
    const firstId = JSON.stringify(['viewer', 'first', 'scene', 'version', 'scene'])
    const recover = session.authorizer(undefined, 'reload')
    await session.purchase(scene)
    expect(await session.readingAccess(newer)).toBe('interrupted')
    await expect(recover(newer)).rejects.toBeInstanceOf(MissingAuthorization)
    await expect(session.purchase(newer)).rejects.toBeInstanceOf(MissingAuthorization)
    await session.confirmDisplayed(newer)
    expect(JSON.parse(records.get(undisplayed)!)).toEqual([firstId])
    await session.confirmDisplayed(scene)
    expect(await session.readingAccess(newer)).toBe('new')
    await expect(recover(newer)).rejects.toBeInstanceOf(MissingAuthorization)
    expect(purchase).toHaveBeenCalledTimes(1)
    purchase.mockResolvedValueOnce({ ...receipt, key: 'abcd0123456789ef' })
    await session.authorizer(undefined, 'scene')(newer)
    await session.confirmDisplayed(scene)
    expect(JSON.parse(records.get(undisplayed)!)).toEqual([firstId])
    expect(await recover(newer)).toBe('abcd0123456789ef')
    expect(await recover(scene)).toBe(key)
    expect(purchase).toHaveBeenCalledTimes(2)
    await session.confirmDisplayed(newer)
    expect(JSON.parse(records.get(undisplayed)!)).toEqual([])
    expect([...records.values()].join()).not.toContain('next-edition')
  })

  it('never acknowledges a replacement receipt with stale first-frame evidence', async () => {
    const { open, purchase, records } = browser()
    const { session } = await open()
    await session.purchase(scene)
    const stale = session.displayConfirmation(scene)
    await session.confirmDisplayed(scene)
    session.revokeReadingGrants(scene.sourceAddress)
    await session.purchase(scene)
    await stale()
    expect(JSON.parse(records.get(undisplayed)!)).toHaveLength(1)
    expect(purchase).toHaveBeenCalledTimes(2)
    await session.confirmDisplayed(scene)
    expect(JSON.parse(records.get(undisplayed)!)).toEqual([])
  })

  it('binds a queued purchase to the original confirmed request', async () => {
    const { open, purchase } = browser()
    const { session } = await open()
    const request = { ...scene }
    const result = session.purchase(request)
    Object.assign(request, { sourceAddress: 'second', kind: 'attachment', packet: 'BAUG' })
    await result
    expect(purchase.mock.calls[0][0]).toEqual({ kind: 'scene', sourceAddress: 'first', packet: 'AQID' })
    expect(await session.readingAccess(scene)).toBe('authorized')
    expect(await session.readingAccess(request)).toBe('new')
  })

  it('keeps a late receipt without granting a revoked source or revoking unrelated keys', async () => {
    const { open, purchase, records } = browser()
    const { session, states } = await open()
    const read = session.authorizer()
    const other = { ...scene, sourceAddress: 'second' }
    await read(other)
    purchase.mockImplementationOnce(async () => {
      session.revokeReadingGrants(scene.sourceAddress)
      return { key, coin: 4, costCoin: 3 }
    })
    await expect(read(scene)).rejects.toThrow()
    expect(states.at(-1)).toMatchObject({ coin: 4, lastCost: 3 })
    await expect(read(other)).resolves.toBe(key)
    await expect(read({ ...scene, sceneIdentity: 'two' })).rejects.toThrow()
    await session.confirmDisplayed(scene)
    expect(await session.readingAccess(scene)).toBe('interrupted')
    await expect(session.purchase(scene)).rejects.toBeInstanceOf(MissingAuthorization)
    expect(purchase).toHaveBeenCalledTimes(2)
    expect(records.get(undisplayed)).not.toContain(key)
    session.revokeReadingGrants()
    await expect(read(other)).rejects.toThrow()
    expect(await session.readingAccess(other)).toBe('interrupted')
  })

  it('stops a preflight immediately on account replacement even when the lock is busy', async () => {
    const { open, adapter, purchase } = browser()
    const { session } = await open()
    let replacement: Promise<boolean> | undefined
    adapter.userDetail = async () => {
      replacement = session.signIn('b'.repeat(32))
      return { coin: 10 }
    }
    await expect(session.authorizer()(scene)).rejects.toThrow()
    expect(await replacement).toBe(true)
    expect(purchase).not.toHaveBeenCalled()
  })

  it('ignores a stale display callback and retains the paid marker after a new installation', async () => {
    const { open, records } = browser()
    const { session } = await open()
    await session.purchase(scene)
    const saved = JSON.parse(records.get(accountStorageKey)!)
    records.set(accountStorageKey, JSON.stringify({ ...saved, installationId: 'replacement' }))
    await session.storageChanged()
    await expect(session.revealSignInId('viewer')).rejects.toThrow('not signed in')
    await session.confirmDisplayed(scene)
    expect(await (await open()).session.readingAccess(scene)).toBe('interrupted')
  })

  it('protects a completed scene when an attachment reply is lost after the scene first appeared', async () => {
    const { open, purchase } = browser()
    const { session } = await open()
    await session.purchase(scene)
    await session.confirmDisplayed(scene)
    purchase.mockRejectedValueOnce(Error('lost reply'))
    await expect(session.purchase({ ...scene, kind: 'attachment' })).rejects.toThrow('unknown')
    const reload = (await open()).session
    expect(await reload.readingAccess(scene)).toBe('pending')
    await expect(reload.authorizer(undefined, 'scene')(scene)).rejects.toThrow('unknown')
    expect(purchase).toHaveBeenCalledTimes(2)
  })

  it('keeps an attachment hold if the scene became visible before its receipt arrived', async () => {
    const { open, purchase, records } = browser()
    const { session } = await open()
    await session.purchase(scene)
    let shown: Promise<void> | undefined
    purchase.mockImplementationOnce(async () => {
      shown = session.confirmDisplayed(scene)
      return receipt
    })
    await session.purchase({ ...scene, kind: 'attachment' })
    await shown
    expect(JSON.parse(records.get(undisplayed)!)).toEqual([
      JSON.stringify(['viewer', 'first', 'scene', 'version', 'attachment']),
    ])
    const reload = (await open()).session
    await session.confirmDisplayed(scene, 'scene')
    expect(await reload.readingAccess(scene)).toBe('interrupted')
    await session.confirmDisplayed(scene, 'attachment')
    expect(await reload.readingAccess(scene)).toBe('new')
  })

  it('refuses further reservations at capacity without discarding existing authorization', async () => {
    const { open, purchase, records } = browser()
    const { session } = await open()
    await session.purchase(scene)
    records.set(pending, JSON.stringify(Array.from({ length: 512 }, (_, i) => String(i))))
    await expect(session.purchase({ ...scene, sceneIdentity: 'next' })).rejects.toThrow('limit reached')
    expect(await session.authorizer(undefined, 'reload')(scene)).toBe(key)
    expect(purchase).toHaveBeenCalledTimes(1)
    expect(JSON.parse(records.get(pending)!)).toHaveLength(512)
  })

  it('settles the original debit without handing out a key after sign-out was requested', async () => {
    const { open, purchase } = browser()
    const { session, states } = await open()
    let leaving: Promise<void> | undefined
    purchase.mockImplementationOnce(async () => {
      leaving = session.signOut()
      return receipt
    })
    await expect(session.authorizer()(scene)).rejects.toBeInstanceOf(MissingAuthorization)
    await leaving
    expect(states.at(-1)).toEqual({ status: 'signed-out' })
    await session.signIn(login)
    expect(await session.readingAccess(scene)).toBe('interrupted')
    expect(purchase).toHaveBeenCalledTimes(1)
  })

  it('rechecks invitation terms at dispatch without clearing an earlier lost receipt', async () => {
    const { open, adapter, records } = browser()
    const marker = 'otakuroom-pending-invitations-v1'
    const code = 'io2r' + 'b'.repeat(26)
    const invitation = { code: 'io2r' + 'a'.repeat(26), invitedCount: 0, bound: false }
    const send = vi.fn()
    let current = true
    const permitted = () => current
    adapter.userDetail = async () => ({ coin: 10, invitation })
    adapter.exchangeInvitation = async (_, _signal, beforeSend) => {
      current = false
      beforeSend?.()
      send()
      throw Error('Lost invitation response')
    }
    const { session, states } = await open()
    expect(await session.redeemInvitation('viewer', code, undefined, permitted)).toBe('terms-changed')
    expect(send).not.toHaveBeenCalled()
    expect(JSON.parse(records.get(marker)!)).toEqual([])
    expect(await session.redeemInvitation('viewer', code)).toBe('unknown-outcome')
    await session.checkInvitation('viewer')
    current = true
    expect(await session.redeemInvitation('viewer', code, undefined, permitted)).toBe('unknown-outcome')
    expect(send).toHaveBeenCalledTimes(1)
    expect(states.at(-1)).toMatchObject({ invitationUncertain: true })
    expect(states.at(-1)).not.toHaveProperty('invitationRetryAllowed')
    expect(JSON.parse(records.get(marker)!)).toEqual([['viewer', { code, attempt: expect.any(String) }]])
  })

  it('invalidates an invitation retry after a failed commit and preserves the older uncertainty on cancellation', async () => {
    const { open, storage, records, adapter } = browser()
    const name = 'otakuroom-pending-invitations-v1'
    const code = 'io2r' + 'b'.repeat(26)
    const invitation = { code: 'io2r' + 'a'.repeat(26), invitedCount: 0, bound: false }
    const send = vi.fn()
    const abort = new AbortController()
    adapter.userDetail = async () => ({ coin: 10, invitation })
    adapter.exchangeInvitation = async (_, signal, beforeSend) => {
      if (signal) abort.abort()
      beforeSend?.()
      send()
      throw Error('Lost exchange response')
    }
    const { session, states } = await open()
    expect(await session.redeemInvitation('viewer', code)).toBe('unknown-outcome')
    const saved = records.get(name)
    await session.checkInvitation('viewer')
    expect(states.at(-1)).toMatchObject({ invitationRetryAllowed: true })
    const commit = storage.setItem
    storage.setItem = async () => { throw Error('Storage full') }
    expect(await session.redeemInvitation('viewer', code)).toBe('unavailable')
    expect(records.get(name)).toBe(saved)
    expect(states.at(-1)).not.toHaveProperty('invitationRetryAllowed')
    storage.setItem = commit
    expect(await session.redeemInvitation('viewer', code)).toBe('unknown-outcome')
    await session.checkInvitation('viewer')
    expect(await session.redeemInvitation('viewer', code, abort.signal)).toBe('unknown-outcome')
    expect(JSON.parse(records.get(name)!)).toEqual([['viewer', { code, attempt: expect.any(String) }]])
    expect(states.at(-1)).not.toHaveProperty('invitationRetryAllowed')
    expect(send).toHaveBeenCalledTimes(1)
  })

  it.each([pending, undisplayed])('survives a failed post-receipt write to %s', async failed => {
    const { open, storage, purchase, records } = browser()
    const { session } = await open()
    const commit = storage.setItem
    storage.setItem = async (name, value) => {
      if (name === failed && purchase.mock.calls.length) throw Error('storage full')
      await commit(name, value)
    }
    expect(await session.purchase(scene)).toBe(key)
    const next = (await open()).session
    expect(await next.readingAccess(scene)).toBe(failed === pending ? 'interrupted' : 'pending')
    await expect(next.purchase(scene)).rejects.toThrow()
    storage.setItem = commit
    await session.confirmDisplayed(scene)
    expect(await next.readingAccess(scene)).toBe('new')
    expect(purchase).toHaveBeenCalledTimes(1)
    expect(records.get(pending)).toBe('[]')
  })
})

describe('authenticated user channel', () => {
  it('never opens a different peer after checking the temporary creation marker', async () => {
    const peerIdentity = vi.fn().mockResolvedValueOnce('local-peer').mockResolvedValue('other-peer')
    const openUserChannel = vi.fn()
    const client = new UserAccountClient({ peerIdentity, openUserChannel })
    await client.peerIdentity()
    await expect(client.createTemporary('device')).rejects.toMatchObject({ beforeSignIn: true })
    expect(openUserChannel).not.toHaveBeenCalled()
  })

  it('never uses a replacement private ID during a reauthentication', async () => {
    const request = vi.fn(async (method: string) => user.UserServerResponse.encode(
      method === 'connect' ? { connectResponse: { clientId: 'client' } }
        : { signInResponse: { userId: 'viewer', signInId: login, coinInfo: { coin: 1 } } },
    ).finish())
    const client = new UserAccountClient({
      peerIdentity: async () => 'local-peer', openUserChannel: async () => ({ request }),
    })
    await client.signIn('device', login)
    await expect(client.reauthenticate('device', 'b'.repeat(32), 'viewer')).rejects.toMatchObject({ code: 'not-signed-in' })
    expect(request).toHaveBeenCalledTimes(2)
  })
})
