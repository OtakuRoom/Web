import { describe, expect, it, vi } from 'vitest'
import { AccountSession, accountStorageKey, type AccountAdapter, type AccountState } from '../../src/account/session'

const id = 'A'.repeat(32)
const otherId = 'B'.repeat(32)
function fixture() {
  const raw = new Map<string, string>()
  const storage = { getItem: async (key: string) => raw.get(key) ?? null, setItem: async (key: string, value: string) => { raw.set(key, value) } }
  let lock: Promise<unknown> = Promise.resolve()
  const exclusive = <T>(action: () => Promise<T>): Promise<T> => {
    const next = lock.then(action)
    lock = next.catch(() => undefined)
    return next
  }
  const make = (adapter?: AccountAdapter) => {
    const states: AccountState[] = []
    const owners: (string | null | undefined)[] = []
    const session = new AccountSession({storage,exclusive,newInstallationId:()=> 'local-installation',adapter:()=>adapter,
      onState:state=>states.push(state),onPersonalOwner:owner=>owners.push(owner)})
    return {session, states, owners, state:()=>states.at(-1)}
  }
  const adapter = () => ({
    peerIdentity: vi.fn(async()=> 'fixture-authenticated-peer'),
    createTemporary: vi.fn(async()=>({userId:'user-a',signInId:id,coin:21.5})),
    signIn: vi.fn(async(_installationId:string, signInId:string)=>({userId:signInId===id?'user-a':'user-b',signInId,coin:3})),
    reauthenticate: vi.fn(async(_installationId:string, signInId:string, userId:string)=>({userId,signInId,coin:7})),
    disconnect: vi.fn(async()=>{}),
    userDetail: vi.fn(async()=>({coin:7})),
    purchase: vi.fn(async()=>({key:'0123456789abcdef',coin:20,costCoin:1.5})),
  })
  return {raw,storage,make,adapter}
}

describe('account identity and authoritative wallet',()=>{
  it('retires the personal scope while an account switch is queued and ignores ordinary late wallet states', async () => {
    const { make, adapter } = fixture()
    const api = adapter()
    const { session, owners, state } = make(api)
    await session.start()
    expect(owners.at(-1)).toBe('user-a')
    let started!: () => void, release!: (value: { coin: number }) => void
    const entered = new Promise<void>(resolve => { started = resolve })
    const held = new Promise<{ coin: number }>(resolve => { release = resolve })
    api.userDetail.mockImplementationOnce(() => { started(); return held })
    const refresh = session.syncWallet()
    await entered
    const switching = session.signIn(otherId)
    expect(owners.at(-1)).toBeUndefined()
    // The normal wallet observer may still render the previously confirmed account.
    session.invalidateWallet()
    expect(state()).toMatchObject({ status: 'signed-in', userId: 'user-a' })
    expect(owners.at(-1)).toBeUndefined()
    release({ coin: 8 })
    await refresh
    await switching
    expect(owners.filter(owner => owner !== undefined)).toEqual(['user-a', 'user-b'])
  })

  it('does not publish the intermediate owner when a later identity command is already queued', async () => {
    const { make, adapter } = fixture()
    const { session, owners } = make(adapter())
    await session.start()
    const switching = session.signIn(otherId)
    const signingOut = session.signOut()
    expect(owners.at(-1)).toBeUndefined()
    await Promise.all([switching, signingOut])
    expect(owners.filter(owner => owner !== undefined)).toEqual(['user-a', null])
  })

  it('distinguishes an unverified saved identity in another tab from a confirmed sign-out', async () => {
    const { make, adapter } = fixture()
    const first = make(adapter()), second = make(adapter())
    await first.session.start()
    await second.session.start()
    await second.session.signIn(otherId)
    await first.session.storageChanged()
    expect(first.state()?.status).toBe('signed-out')
    expect(first.owners.at(-1)).toBeUndefined()
    await second.session.signOut()
    await first.session.storageChanged()
    expect(first.owners.at(-1)).toBeNull()
  })

  it('only creates once across tabs, restores the exact installation and account, and never puts its private ID into state',async()=>{
    const {make,adapter}=fixture()
    const a=adapter(), b=adapter()
    const first=make(a), second=make(b)
    await Promise.all([first.session.start(),second.session.start()])
    expect(a.createTemporary).toHaveBeenCalledExactlyOnceWith('local-installation')
    expect(b.createTemporary).not.toHaveBeenCalled()
    expect(b.signIn).toHaveBeenCalledExactlyOnceWith('local-installation',id)
    expect(first.state()).toEqual({status:'signed-in',userId:'user-a',coin:21.5})
    expect(second.state()).toEqual({status:'signed-in',userId:'user-a',coin:3})
    expect(JSON.stringify(first.states)).not.toContain(id)
    const reload=make(b)
    await reload.session.start()
    expect(b.signIn).toHaveBeenLastCalledWith('local-installation',id)
    expect(b.createTemporary).not.toHaveBeenCalled()
  })
  it('reveals only the current persisted identity on demand, never introducing it into state',async()=>{
    const {make,adapter}=fixture()
    const a=adapter(), first=make(a), second=make(adapter())
    await expect(first.session.revealSignInId('user-a')).rejects.toThrow('not signed in')
    await first.session.start()
    expect(await first.session.revealSignInId('user-a')===id).toBe(true)
    await expect(first.session.revealSignInId('user-b')).rejects.toThrow('Account changed')
    expect(JSON.stringify(first.states).includes(id)).toBe(false)
    expect(a.createTemporary).toHaveBeenCalledTimes(1)
    expect(a.signIn).not.toHaveBeenCalled()
    await second.session.start()
    await second.session.signIn(otherId)
    // A stale tab cannot reveal the previous local credential before receiving its broadcast.
    await expect(first.session.revealSignInId('user-a')).rejects.toThrow('not signed in')
    expect(await second.session.revealSignInId('user-b')===otherId).toBe(true)
    await second.session.signOut()
    await expect(second.session.revealSignInId('user-b')).rejects.toThrow('not signed in')
  })
  it.each(['late success', 'late denial', 'timeout'])('rechecks an invitation copy after %s even without a broadcast', async outcome => {
    const { make, adapter } = fixture()
    const api = adapter()
    const code = 'io2r' + 'a'.repeat(26)
    const receipt = { userId: 'user-a', signInId: id, coin: 4, invitation: { code, invitedCount: 0, bound: false } }
    api.createTemporary.mockResolvedValue(receipt)
    const first = make(api).session
    const other = make(adapter()).session
    await first.start()
    await other.start()
    const timeout = new AbortController()
    const create = AbortSignal.timeout.bind(AbortSignal)
    const timer = vi.spyOn(AbortSignal, 'timeout').mockImplementation(ms => ms === 10_000 ? timeout.signal : create(ms))
    let start!: () => void, finish!: () => void
    const started = new Promise<void>(resolve => { start = resolve })
    const prompt = new Promise<void>((resolve, reject) => {
      finish = outcome === 'late denial' ? () => reject(Error('Denied')) : resolve
    })
    const write = vi.fn(() => { start(); return prompt })
    try {
      const copied = first.copyInvitationCode('user-a', code, write)
      await started
      expect(write).toHaveBeenCalledExactlyOnceWith(code)
      if (outcome === 'timeout') {
        timeout.abort()
        await expect(copied).resolves.toBe(false)
      } else {
        expect(await other.signIn(otherId)).toBe(true)
        finish()
        await expect(copied).rejects.toThrow('Account changed')
      }
    } finally {
      finish()
      timer.mockRestore()
    }
    expect(write).toHaveBeenCalledTimes(1)
  })

  it('serializes clipboard writes against account replacement and rejects a stale tab',async()=>{
    const {make,adapter,raw}=fixture()
    const first=make(adapter()), secondAdapter=adapter(), second=make(secondAdapter)
    await first.session.start()
    await second.session.start()
    let release:()=>void=()=>{}, started:()=>void=()=>{}
    const wait=new Promise<void>(resolve=>{release=resolve})
    const copying=new Promise<void>(resolve=>{started=resolve})
    const writer=vi.fn(async(value:string)=>{
      expect(value===id).toBe(true)
      started()
      await wait
    })
    const copy=first.session.copySignInId('user-a',id,writer)
    await copying
    const replace=second.session.signIn(otherId)
    await Promise.resolve()
    expect(secondAdapter.signIn).toHaveBeenCalledTimes(1)
    expect(JSON.parse(raw.get(accountStorageKey)!).account.signInId===id).toBe(true)
    release()
    await copy
    expect(await replace).toBe(true)
    // The first tab still has its old UI state; the replacement notification is delayed.
    expect(first.state()?.status).toBe('signed-in')
    await expect(first.session.copySignInId('user-a',id,writer)).rejects.toThrow('not signed in')
    expect(writer).toHaveBeenCalledTimes(1)
    const anotherWriter=vi.fn(async()=>{})
    await expect(second.session.copySignInId('user-b',id,anotherWriter)).rejects.toThrow('Account changed')
    expect(anotherWriter).not.toHaveBeenCalled()
  })
  it.each(['reveal','copy'])('does not %s a credential after its pending request was cancelled',async(mode)=>{
    const {make,adapter,storage}=fixture()
    const {session}=make(adapter())
    await session.start()
    const read=storage.getItem
    let release:()=>void=()=>{}, started:()=>void=()=>{}
    const wait=new Promise<void>(resolve=>{release=resolve})
    const reading=new Promise<void>(resolve=>{started=resolve})
    storage.getItem=async key=>{started();await wait;return read(key)}
    const controller=new AbortController(), writer=vi.fn(async()=>{})
    const result=mode==='reveal'
      ? session.revealSignInId('user-a',controller.signal)
      : session.copySignInId('user-a',id,writer,controller.signal)
    await reading
    controller.abort()
    release()
    await expect(result).rejects.toMatchObject({name:'AbortError'})
    expect(writer).not.toHaveBeenCalled()
  })
  it('persists an uncertain invitation independently of purchases and never automatically sends it again',async()=>{
    const {make,adapter,raw}=fixture()
    const own='io2r'+'a'.repeat(26), code='io2r'+'b'.repeat(26), different='io2r'+'c'.repeat(26)
    let bound=false, coin=21.5
    const wallet=()=>({coin,invitation:{code:own,invitedCount:0,bound}})
    const exchangeInvitation=vi.fn(async(_code:string)=>{
      return {...wallet(),invitation:{...wallet().invitation,bound:true}}
    })
    const base=adapter()
    const a={...base,
      createTemporary:async()=>({userId:'user-a',signInId:id,...wallet()}),
      signIn:async()=>({userId:'user-a',signInId:id,...wallet()}),
      userDetail:async()=>wallet(),exchangeInvitation}
    const first=make(a)
    await first.session.start()
    const purchaseKey='otakuroom-pending-purchases-v1'
    raw.set(purchaseKey,JSON.stringify(['old purchase']))
    exchangeInvitation.mockRejectedValueOnce(Object.assign(Error('Database outcome unknown'),{code:10001}))
    expect(await first.session.redeemInvitation('user-a',code)).toBe('unknown-outcome')
    expect(first.state()).toMatchObject({invitationUncertain:true})
    const marker='otakuroom-pending-invitations-v1'
    expect(JSON.parse(raw.get(marker)!)).toEqual([['user-a',{code,attempt:expect.any(String)}]])
    const reload=make(a)
    await reload.session.start()
    await reload.session.start()
    expect(reload.state()).toMatchObject({invitationUncertain:true})
    expect(reload.state()).not.toHaveProperty('invitationRetryAllowed')
    expect(await reload.session.redeemInvitation('user-a',code)).toBe('unknown-outcome')
    expect(exchangeInvitation).toHaveBeenCalledTimes(1)
    await reload.session.refreshBalance()
    expect(reload.state()).not.toHaveProperty('invitationRetryAllowed')
    await reload.session.checkInvitation('user-a')
    expect(reload.state()).toMatchObject({invitationUncertain:true,invitationRetryAllowed:true})
    expect(await reload.session.redeemInvitation('user-a',different)).toBe('unknown-outcome')
    expect(exchangeInvitation).toHaveBeenCalledTimes(1)
    expect(await reload.session.redeemInvitation('wrong-user',code)).toBe('unavailable')
    expect(exchangeInvitation).toHaveBeenCalledTimes(1)
    for (const reason of [13000,15000]) {
      exchangeInvitation.mockRejectedValueOnce(Object.assign(Error('Definite refusal'),{code:reason}))
      expect(await reload.session.redeemInvitation('user-a',code)).toBe('unknown-outcome')
      expect(JSON.parse(raw.get(marker)!)).toEqual([['user-a',{code,attempt:expect.any(String)}]])
      expect(reload.state()).toMatchObject({invitationUncertain:true})
      expect(reload.state()).not.toHaveProperty('invitationRetryAllowed')
      expect(await reload.session.redeemInvitation('user-a',different)).toBe('unknown-outcome')
      await reload.session.checkInvitation('user-a')
    }
    expect(exchangeInvitation).toHaveBeenCalledTimes(3)
    exchangeInvitation.mockImplementationOnce(async()=>{
      bound=true; coin=31.5
      return {...wallet(),invitation:{...wallet().invitation,bound:true}}
    })
    expect(await reload.session.redeemInvitation('user-a',code)).toBe('redeemed')
    expect(reload.state()).toMatchObject({coin:31.5,invitation:{bound:true}})
    expect(JSON.parse(raw.get(marker)!)).toEqual([])
    expect(JSON.parse(raw.get(purchaseKey)!)).toEqual(['old purchase'])
    expect(await reload.session.redeemInvitation('user-a',code)).toBe('already-bound')
    expect(exchangeInvitation).toHaveBeenCalledTimes(4)
  })
  it('consumes a per-attempt retry permission across tabs before sending again',async()=>{
    const {make,adapter,raw}=fixture()
    const own='io2r'+'a'.repeat(26),code='io2r'+'b'.repeat(26)
    const wallet={coin:21.5,invitation:{code:own,invitedCount:0,bound:false}}
    const exchangeInvitation=vi.fn(async()=>{throw Object.assign(Error('Database unknown'),{code:10001})})
    const a={...adapter(),createTemporary:async()=>({userId:'user-a',signInId:id,...wallet}),
      signIn:async()=>({userId:'user-a',signInId:id,...wallet}),userDetail:async()=>wallet,exchangeInvitation}
    const first=make(a),second=make(a)
    await first.session.start()
    expect(await first.session.redeemInvitation('user-a',code)).toBe('unknown-outcome')
    await second.session.start()
    await first.session.checkInvitation('user-a')
    await second.session.checkInvitation('user-a')
    expect(first.state()).toMatchObject({invitationRetryAllowed:true})
    expect(second.state()).toMatchObject({invitationRetryAllowed:true})
    const marker='otakuroom-pending-invitations-v1'
    const attempt=JSON.parse(raw.get(marker)!)[0][1].attempt
    expect(await second.session.redeemInvitation('user-a',code)).toBe('unknown-outcome')
    expect(exchangeInvitation).toHaveBeenCalledTimes(2)
    expect(JSON.parse(raw.get(marker)!)[0][1]).toMatchObject({code})
    expect(JSON.parse(raw.get(marker)!)[0][1].attempt===attempt).toBe(false)
    expect(first.state()).toMatchObject({invitationRetryAllowed:true})
    expect(await first.session.redeemInvitation('user-a',code)).toBe('unknown-outcome')
    expect(exchangeInvitation).toHaveBeenCalledTimes(2)
    expect(first.state()).not.toHaveProperty('invitationRetryAllowed')
    await first.session.checkInvitation('user-a')
    expect(await first.session.redeemInvitation('user-a',code)).toBe('unknown-outcome')
    expect(exchangeInvitation).toHaveBeenCalledTimes(3)
  })
  it('rechecks an uncertain binding without granting a retry after a failed or unrelated query',async()=>{
    const {make,adapter}=fixture()
    const code='io2r'+'b'.repeat(26)
    const wallet={coin:10,invitation:{code:'io2r'+'a'.repeat(26),invitedCount:0,bound:false}}
    const exchangeInvitation=vi.fn(async()=>{throw Error('Lost response')})
    const userDetail=vi.fn(async()=>wallet)
    const a=adapter(), {session,state}=make({...a,exchangeInvitation,userDetail})
    await session.start()
    expect(await session.redeemInvitation('user-a',code)).toBe('unknown-outcome')
    await session.checkInvitation('user-a')
    expect(state()).toMatchObject({invitationRetryAllowed:true})
    userDetail.mockRejectedValueOnce(Error('Offline'))
    await session.checkInvitation('user-a')
    expect(state()).toMatchObject({status:'signed-in',invitationUncertain:true})
    expect(state()).not.toHaveProperty('invitationRetryAllowed')
    expect(state()).not.toHaveProperty('coin')
    await session.syncWallet()
    await session.refreshBalance()
    await session.checkInvitation('user-b')
    expect(state()).not.toHaveProperty('invitationRetryAllowed')
    await session.checkInvitation('user-a')
    expect(state()).toMatchObject({invitationRetryAllowed:true})
    const controller=new AbortController()
    userDetail.mockImplementationOnce(async()=>{controller.abort();return wallet})
    await session.checkInvitation('user-a',controller.signal)
    expect(state()).not.toHaveProperty('invitationRetryAllowed')
    await session.checkInvitation('user-a')
    expect(state()).toMatchObject({invitationRetryAllowed:true})
    session.invalidateWallet()
    expect(state()).not.toHaveProperty('invitationRetryAllowed')
    expect(await session.redeemInvitation('user-a',code)).toBe('unknown-outcome')
    expect(exchangeInvitation).toHaveBeenCalledTimes(1)
    await session.checkInvitation('user-a')
    a.purchase.mockRejectedValueOnce(Error('Lost purchase receipt'))
    const item={kind:'scene' as const,sourceAddress:'source',sceneIdentity:'one',sceneIpfsHash:'cid',edition:'album-1',packet:'packet'}
    await expect(session.purchase(item)).rejects.toThrow('unknown')
    expect(state()).toMatchObject({issue:'unknown-outcome',invitationUncertain:true})
    expect(state()).not.toHaveProperty('invitationRetryAllowed')
  })
  it('a contradictory successful invitation receipt for a different own code remains unknown',async()=>{
    const {make,adapter,raw}=fixture()
    const own='io2r'+'a'.repeat(26),code='io2r'+'b'.repeat(26)
    const wallet={coin:21.5,invitation:{code:own,invitedCount:0,bound:false}}
    const a={...adapter(),createTemporary:async()=>({userId:'user-a',signInId:id,...wallet}),userDetail:async()=>wallet,
      exchangeInvitation:async()=>({coin:31.5,invitation:{code:'io2r'+'c'.repeat(26),invitedCount:0,bound:true}})}
    const {session,state}=make(a);await session.start()
    expect(await session.redeemInvitation('user-a',code)).toBe('unknown-outcome')
    expect(JSON.parse(raw.get('otakuroom-pending-invitations-v1')!)).toEqual([['user-a',{code,attempt:expect.any(String)}]])
    expect(state()).toMatchObject({invitation:{code:own,bound:false},invitationUncertain:true})
  })
  it('does not exchange when an older server omits authoritative invitation info',async()=>{
    const {make,adapter}=fixture()
    const exchangeInvitation=vi.fn(async()=>{throw Error('must never call')})
    const {session,state}=make({...adapter(),exchangeInvitation})
    await session.start()
    expect(await session.redeemInvitation('user-a','io2r'+'b'.repeat(26))).toBe('unavailable')
    expect(exchangeInvitation).not.toHaveBeenCalled()
    expect(state()).toMatchObject({status:'signed-in',coin:7})
  })
  it('reconciles a lost successful invitation only from foreground server state',async()=>{
    const {make,adapter,raw}=fixture()
    const own='io2r'+'a'.repeat(26),code='io2r'+'b'.repeat(26)
    let bound=false
    const wallet=()=>({coin:bound?31.5:21.5,invitation:{code:own,invitedCount:0,bound}})
    const exchangeInvitation=vi.fn(async()=>{bound=true;throw Error('Lost response')})
    const a={...adapter(),createTemporary:async()=>({userId:'user-a',signInId:id,...wallet()}),userDetail:async()=>wallet(),exchangeInvitation}
    const {session,state}=make(a);await session.start()
    expect(await session.redeemInvitation('user-a',code)).toBe('unknown-outcome')
    await session.refreshBalance()
    expect(state()).toMatchObject({coin:31.5,invitation:{bound:true}})
    expect(JSON.parse(raw.get('otakuroom-pending-invitations-v1')!)).toEqual([])
    expect(exchangeInvitation).toHaveBeenCalledTimes(1)
  })
  it('recovers a lost creation receipt once with the same authenticated peer and restores the original wallet',async()=>{
    const {make,adapter,raw}=fixture()
    const a=adapter(); a.createTemporary.mockRejectedValueOnce(new Error('Timeout'))
    const first=make(a)
    await first.session.start()
    expect(first.state()).toEqual({status:'creation-uncertain'})
    expect(JSON.parse(raw.get(accountStorageKey)!)).toMatchObject({phase:'creating',creationPeerId:'fixture-authenticated-peer'})
    const second=make(a)
    await second.session.start()
    expect(second.state()).toEqual({status:'signed-in',userId:'user-a',coin:21.5})
    expect(a.createTemporary).toHaveBeenCalledTimes(2)
    await first.session.start()
    expect(a.createTemporary).toHaveBeenCalledTimes(2)
    expect(a.signIn).toHaveBeenCalledExactlyOnceWith('local-installation',id)
  })
  it('never retries uncertain creation for a changed or unavailable authenticated peer',async()=>{
    const {make,adapter,raw}=fixture()
    const a=adapter(); a.createTemporary.mockRejectedValueOnce(new Error('Timeout'))
    await make(a).session.start()
    const saved=raw.get(accountStorageKey)!
    a.peerIdentity.mockResolvedValueOnce('different-peer')
    const changed=make(a); await changed.session.start()
    expect(changed.state()).toEqual({status:'creation-uncertain'})
    a.peerIdentity.mockRejectedValueOnce(new Error('Identity unavailable'))
    const unavailable=make(a); await unavailable.session.start()
    expect(unavailable.state()).toEqual({status:'creation-uncertain'})
    expect(raw.get(accountStorageKey)).toBe(saved)
    expect(a.createTemporary).toHaveBeenCalledTimes(1)
    expect(a.signIn).not.toHaveBeenCalled()
  })
  it.each([undefined, '', 'x'.repeat(257), 7])('fails closed when a creation record has peer %j', async creationPeerId => {
    const { make, adapter, raw, storage } = fixture()
    const activeAdapter = adapter(), reloadAdapter = adapter()
    const active = make(activeAdapter), reload = make(reloadAdapter)
    await active.session.start()
    const authorize = active.session.authorizer()
    raw.set(accountStorageKey, JSON.stringify({ installationId: 'local-installation', phase: 'creating', creationPeerId }))
    raw.set('otakuroom-pending-purchases-v1', JSON.stringify([JSON.stringify(['user-a', 'source', 'one', 'cid', 'scene'])]))
    raw.set('otakuroom-pending-invitations-v1', JSON.stringify([['user-b', {
      code: 'io2r' + 'b'.repeat(26), attempt: '00000000-0000-4000-8000-000000000001',
    }]]))
    const persisted = new Map(raw)
    const writes = vi.spyOn(storage, 'setItem')

    await expect(authorize({ kind: 'scene', sourceAddress: 'source', sceneIdentity: 'one', sceneIpfsHash: 'cid',
      edition: 'album-1', packet: 'packet' })).rejects.toThrow('Account storage unavailable')
    expect(active.state()).toEqual({ status: 'error' })
    await expect(active.session.revealSignInId('user-a')).rejects.toThrow('not signed in')
    await reload.session.start()
    expect(reload.state()).toEqual({ status: 'error' })
    expect(await reload.session.signIn(otherId)).toBe(false)
    expect(reload.state()).toEqual({ status: 'sign-in-failed' })
    await reload.session.signOut()
    expect(reload.state()).toEqual({ status: 'error' })

    expect(activeAdapter.createTemporary).toHaveBeenCalledTimes(1)
    expect(activeAdapter.purchase).not.toHaveBeenCalled()
    expect(reloadAdapter.peerIdentity).not.toHaveBeenCalled()
    expect(reloadAdapter.createTemporary).not.toHaveBeenCalled()
    expect(reloadAdapter.signIn).not.toHaveBeenCalled()
    expect(writes).not.toHaveBeenCalled()
    expect(raw).toEqual(persisted)
  })
  it('a failed switch requires an explicit return to the original wallet or a fresh login',async()=>{
    const {make,adapter,raw}=fixture()
    const a=adapter(), first=make(a)
    await first.session.start()
    a.signIn.mockRejectedValueOnce(new Error('Unavailable'))
    expect(await first.session.signIn(otherId)).toBe(false)
    expect(first.state()).toEqual({status:'sign-in-failed',previousUserId:'user-a'})
    expect(JSON.stringify(first.states)).not.toContain(otherId)
    expect(raw.get(accountStorageKey)).toContain(id)
    expect(raw.get(accountStorageKey)).not.toContain(otherId)
    await first.session.start()
    expect(a.signIn).toHaveBeenCalledTimes(1)
    await first.session.resumeSaved()
    expect(a.signIn).toHaveBeenLastCalledWith('local-installation',id)
    expect(a.createTemporary).toHaveBeenCalledTimes(1)
    expect(await first.session.signIn(otherId)).toBe(true)
    expect(first.state()).toEqual({status:'signed-in',userId:'user-b',coin:3})
    const reload=make(a); await reload.session.start()
    expect(a.signIn).toHaveBeenLastCalledWith('local-installation',otherId)
    await reload.session.signOut(); await reload.session.start()
    expect(reload.state()).toEqual({status:'signed-out'})
    expect(raw.get(accountStorageKey)).not.toContain(otherId)
    expect(a.createTemporary).toHaveBeenCalledTimes(1)
  })
  it.each(['sign out','switch','new installation'])('does not resume a stale wallet after another tab changes it via %s',async(change)=>{
    const {make,adapter,raw}=fixture()
    const a=adapter(), first=make(a), second=make(adapter())
    await first.session.start()
    a.signIn.mockRejectedValueOnce(Error('Offline'))
    await first.session.signIn(otherId)
    if (change==='sign out') await second.session.signOut()
    else if (change==='switch') await second.session.signIn(otherId)
    else raw.set(accountStorageKey,JSON.stringify({...JSON.parse(raw.get(accountStorageKey)!),installationId:'other'}))
    await first.session.resumeSaved()
    expect(first.state()).toEqual({status:'signed-out'})
    expect(a.signIn).toHaveBeenCalledTimes(1)
    expect(a.createTemporary).toHaveBeenCalledTimes(1)
  })
  it('does not auto-create after attempted existing sign-in, corruption, unavailable service, or malformed receipt',async()=>{
    const {make,adapter,storage}=fixture()
    const a=adapter(), first=make(a)
    a.signIn.mockRejectedValueOnce(new Error('Unavailable'))
    expect(await first.session.signIn(id)).toBe(false)
    expect(first.state()).toEqual({status:'sign-in-failed'})
    await first.session.resumeSaved()
    expect(a.signIn).toHaveBeenCalledTimes(1)
    await make(a).session.start()
    expect(a.createTemporary).not.toHaveBeenCalled()
    await storage.setItem(accountStorageKey,'corrupt')
    await first.session.storageChanged()
    expect(first.state()).toEqual({status:'error'})
    expect(a.createTemporary).not.toHaveBeenCalled()
    const fresh=fixture(), missing=fresh.make()
    await missing.session.start()
    expect(fresh.raw.size).toBe(0)
    const malformed=fresh.adapter(); malformed.createTemporary.mockResolvedValueOnce({userId:'x',signInId:id,coin:NaN})
    const attempt=fresh.make(malformed)
    await attempt.session.start()
    expect(attempt.state()).toEqual({status:'creation-uncertain'})
    await attempt.session.start(); expect(malformed.createTemporary).toHaveBeenCalledTimes(2)
    expect(attempt.state()?.status).toBe('signed-in')
  })
  it('refuses automatic creation before durable storage or without an exclusive cross-tab lock',async()=>{
    const {adapter,storage}=fixture()
    const a=adapter()
    const states: AccountState[]=[]
    const session=new AccountSession({storage,exclusive:async()=>{throw new Error('Web Locks unavailable')},newInstallationId:()=> 'installation',adapter:()=>a,onState:state=>states.push(state)})
    await session.start()
    expect(states.at(-1)).toEqual({status:'error'})
    expect(a.createTemporary).not.toHaveBeenCalled()
    const unavailableStorage={...storage,setItem:()=>{throw new Error('Disk unavailable')}}
    const persisted=new AccountSession({storage:unavailableStorage,exclusive:run=>run(),newInstallationId:()=> 'installation',adapter:()=>a,onState:state=>states.push(state)})
    await persisted.start()
    expect(states.at(-1)).toEqual({status:'error'})
    expect(a.createTemporary).not.toHaveBeenCalled()
  })
  it('never sends a purchase when its durable preflight marker cannot be committed',async()=>{
    const {adapter,storage,make}=fixture()
    const a=adapter(), first=make(a)
    await first.session.start()
    storage.setItem=async()=>{throw Error('IDB commit rejected')}
    await expect(first.session.purchase({kind:'scene',sourceAddress:'source',sceneIdentity:'one',sceneIpfsHash:'cid',edition:'album-1',packet:'packet'})).rejects.toThrow('storage unavailable')
    expect(a.purchase).not.toHaveBeenCalled()
    expect(first.state()).toEqual({status:'error'})
  })
  it('allows safe retry only when transport confirms sign-in was never sent and preserves numeric refusal',async()=>{
    const {make,adapter,raw}=fixture()
    const a=adapter(), first=make(a)
    a.createTemporary.mockRejectedValueOnce(Object.assign(new Error('minimum version'),{code:11000,beforeSignIn:true}))
    await first.session.start()
    expect(first.state()).toEqual({status:'error',issue:11000})
    expect(raw.get(accountStorageKey)).toContain('"phase":"new"')
    await first.session.start()
    expect(a.createTemporary.mock.calls).toEqual([['local-installation'],['local-installation']])
    expect(first.state()).toEqual({status:'signed-in',userId:'user-a',coin:21.5})
    const uncertain=fixture(), b=uncertain.adapter(), next=uncertain.make(b)
    b.createTemporary.mockRejectedValueOnce(Object.assign(new Error('response lost'),{code:'unknown-outcome'}))
    await next.session.start()
    b.createTemporary.mockRejectedValueOnce(Object.assign(new Error('Connect unavailable'),{code:'unavailable',beforeSignIn:true}))
    await next.session.start()
    expect(next.state()?.status).toBe('creation-uncertain')
    expect(b.createTemporary).toHaveBeenCalledTimes(2)
    expect(JSON.parse(uncertain.raw.get(accountStorageKey)!)).toMatchObject({phase:'creating',creationPeerId:'fixture-authenticated-peer'})
  })
  it('recovers an expired saved wallet during foreground activity without replacing its identity or keys',async()=>{
    const {make,adapter}=fixture()
    const a=adapter(),first=make(a)
    await first.session.start()
    const authorize=first.session.authorizer()
    const scene={kind:'scene' as const,sourceAddress:'source',sceneIdentity:'one',sceneIpfsHash:'cid',edition:'album-1',packet:'packet'}
    await authorize(scene)
    a.userDetail.mockRejectedValueOnce(Object.assign(Error('Expired'),{code:13000}))
    await first.session.refreshBalance()
    expect(a.reauthenticate).toHaveBeenCalledExactlyOnceWith('local-installation',id,'user-a')
    expect(a.createTemporary).toHaveBeenCalledTimes(1)
    expect(a.disconnect).not.toHaveBeenCalled()
    expect(await authorize(scene)).toBe('0123456789abcdef')
    expect(a.purchase).toHaveBeenCalledTimes(1)
    expect(await authorize({...scene,sceneIdentity:'two'})).toBe('0123456789abcdef')
    expect(a.purchase).toHaveBeenCalledTimes(2)
  })
  it('never records a pending debit when foreground recovery fails before authorization',async()=>{
    const {make,adapter,raw}=fixture()
    const a=adapter(),first=make(a)
    await first.session.start()
    a.userDetail.mockRejectedValueOnce(Object.assign(Error('Expired'),{code:13000}))
    a.reauthenticate.mockRejectedValueOnce(Object.assign(Error('Unavailable'),{code:'unavailable'}))
    const scene={kind:'scene' as const,sourceAddress:'source',sceneIdentity:'one',sceneIpfsHash:'cid',edition:'album-1',packet:'packet'}
    await expect(first.session.purchase(scene)).rejects.toThrow()
    expect(a.purchase).not.toHaveBeenCalled()
    expect(raw.has('otakuroom-pending-purchases-v1')).toBe(false)
    expect(a.createTemporary).toHaveBeenCalledTimes(1)
  })
  it.each([13000,10004])('a complete session denial %s never retries the debit automatically',async(code)=>{
    const {make,adapter}=fixture()
    const a=adapter(),first=make(a)
    await first.session.start()
    const scene={kind:'scene' as const,sourceAddress:'source',sceneIdentity:'one',sceneIpfsHash:'cid',edition:'album-1',packet:'packet'}
    a.purchase.mockRejectedValueOnce(Object.assign(Error('Session expired'),{code}))
    await expect(first.session.purchase(scene)).rejects.toThrow('Purchase denied')
    expect(a.purchase).toHaveBeenCalledTimes(1)
    expect(await first.session.purchase(scene)).toBe('0123456789abcdef')
    expect(a.purchase).toHaveBeenCalledTimes(2)
  })
  it('records server balance and cost with separate per-kind session caches without repeating a purchase',async()=>{
    const {make,adapter,raw}=fixture()
    const a=adapter(), first=make(a)
    await first.session.start()
    const request={kind:'scene' as const,sourceAddress:'source',sceneIdentity:'scene',sceneIpfsHash:'cid',edition:'album-1',packet:'real-packet'}
    expect(await first.session.purchase(request)).toBe('0123456789abcdef')
    expect(first.state()).toEqual({status:'signed-in',userId:'user-a',coin:20,lastCost:1.5})
    expect(await first.session.purchase(request)).toBe('0123456789abcdef')
    expect(a.purchase).toHaveBeenCalledExactlyOnceWith({kind:'scene',sourceAddress:'source',packet:'real-packet'},undefined)
    a.purchase.mockResolvedValueOnce({key:'fedcba9876543210',coin:18,costCoin:2})
    expect(await first.session.purchase({...request,kind:'attachment'})).toBe('fedcba9876543210')
    expect(first.state()).toEqual({status:'signed-in',userId:'user-a',coin:18,lastCost:2})
    expect([...raw.values()].join(' ')).not.toContain('real-packet')
    expect([...raw.values()].join(' ')).not.toContain('0123456789abcdef')
    await first.session.signIn(otherId)
    a.purchase.mockResolvedValueOnce({key:'newwallet0123456',coin:2,costCoin:1})
    expect(await first.session.purchase(request)).toBe('newwallet0123456')
    expect(a.purchase).toHaveBeenCalledTimes(3)
  })
  it('persists unknown purchase outcome across reload and balance refresh, but confirmed no-coin denial can be retried by the user',async()=>{
    const {make,adapter,raw}=fixture()
    const a=adapter(), first=make(a)
    await first.session.start()
    const request={kind:'scene' as const,sourceAddress:'source',sceneIdentity:'scene',sceneIpfsHash:'cid',edition:'album-1',packet:'packet'}
    a.purchase.mockRejectedValueOnce(Object.assign(new Error('lost'),{code:'unknown-outcome'}))
    await expect(first.session.purchase(request)).rejects.toThrow('unknown')
    expect(first.state()).toEqual({status:'signed-in',userId:'user-a',issue:'unknown-outcome'})
    const second=make(a); await second.session.start(); await second.session.refreshBalance()
    expect(second.state()).toEqual({status:'signed-in',userId:'user-a',coin:7})
    await expect(second.session.purchase(request)).rejects.toThrow('unknown')
    expect(a.purchase).toHaveBeenCalledTimes(1)
    const other={...request,sceneIdentity:'other'}
    a.purchase.mockRejectedValueOnce(Object.assign(new Error('denied'),{code:'not-enough-coin'}))
    await expect(second.session.purchase(other)).rejects.toThrow('denied')
    expect(second.state()).toMatchObject({coin:7,issue:'not-enough-coin'})
    expect(await second.session.purchase(other)).toBe('0123456789abcdef')
    expect(a.purchase).toHaveBeenCalledTimes(3)
    expect([...raw.values()].join(' ')).not.toContain('packet')
  })
  it('cannot authorize a later attachment with a scene reader captured before an account switch',async()=>{
    const {make,adapter}=fixture()
    const a=adapter(), first=make(a)
    await first.session.start()
    const authorize=first.session.authorizer()
    const request={kind:'scene' as const,sourceAddress:'source',sceneIdentity:'scene',sceneIpfsHash:'cid',edition:'album-1',packet:'packet'}
    await authorize(request)
    await first.session.signIn(otherId)
    await expect(authorize({...request,kind:'attachment'})).rejects.toThrow('Account changed')
    expect(a.purchase).toHaveBeenCalledTimes(1)
  })
  it('honors cancellation after a confirmed charge without issuing a duplicate',async()=>{
    const {make,adapter}=fixture()
    const a=adapter(), first=make(a)
    await first.session.start()
    const request={kind:'scene' as const,sourceAddress:'source',sceneIdentity:'scene',sceneIpfsHash:'cid',edition:'album-1',packet:'packet'}
    const abort=new AbortController()
    a.purchase.mockImplementationOnce(async()=>{abort.abort(); return {key:'0123456789abcdef',coin:19,costCoin:2.5}})
    await expect(first.session.purchase(request,abort.signal)).rejects.toThrow()
    expect(first.state()).toEqual({status:'signed-in',userId:'user-a',coin:19,lastCost:2.5})
    expect(await first.session.purchase(request)).toBe('0123456789abcdef')
    expect(a.purchase).toHaveBeenCalledTimes(1)
  })
  it('invalidates another tab’s balance after switching or signing out, without automatically creating or switching sessions',async()=>{
    const {make,adapter}=fixture()
    const a=adapter(), b=adapter(), first=make(a), second=make(b)
    await first.session.start(); await second.session.start(); await first.session.signIn(otherId)
    await second.session.storageChanged()
    expect(second.state()).toEqual({status:'signed-out'})
    expect(b.disconnect).toHaveBeenCalledTimes(1)
    expect(b.createTemporary).not.toHaveBeenCalled()
    expect(b.signIn).toHaveBeenCalledTimes(1)
  })
})

it('only clears this unwired purchase marker when the source is revoked during durable storage or transport opening',async()=>{
  for(const phase of ['storage','stream'] as const){
    const {make,adapter,storage,raw}=fixture(), base=adapter()
    let allowed=true
    const sent=vi.fn()
    const a={...base,purchase:vi.fn(async(_request:unknown,_signal?:AbortSignal,guard?:()=>void)=>{
      allowed=false;guard?.();sent()
      return {key:'0123456789abcdef',coin:6,costCoin:1}
    })}
    const {session}=make(a);await session.start()
    const key='otakuroom-pending-purchases-v1',previous='unrelated previous unknown purchase'
    raw.set(key,JSON.stringify([previous]))
    if(phase==='storage'){
      const set=storage.setItem
      storage.setItem=async(k,v)=>{await set(k,v);if(k===key && JSON.parse(v).length>1)allowed=false}
    }
    const authorize=session.authorizer(()=>{if(!allowed)throw Error('Source revoked')})
    const target={kind:'scene' as const,sourceAddress:'source',sceneIdentity:'scene',sceneIpfsHash:'cid',edition:'album-1',packet:'AQID'}
    await expect(authorize(target)).rejects.toThrow('policy refused')
    expect(sent).not.toHaveBeenCalled()
    expect(a.purchase).toHaveBeenCalledTimes(phase==='storage'?0:1)
    expect(JSON.parse(raw.get(key)!)).toEqual([previous])
  }
})

it('limits recovery to this account, source, version and kind while keeping keys in memory', async () => {
  const {make,adapter,raw} = fixture()
  const a = adapter()
  const {session} = make(a)
  await session.start()
  const item = {sourceAddress:'source',sceneIdentity:'one',sceneIpfsHash:'cid',edition:'album-1'}
  const scene = {...item,kind:'scene' as const,packet:'scene-packet'}
  const file = {...item,kind:'attachment' as const,packet:'file-packet'}
  await session.purchase(scene)
  const retry = session.authorizer(undefined,'reload')
  expect(await session.readingAccess(item)).toBe('authorized')
  expect(await retry(scene)).toBe('0123456789abcdef')
  for (const request of [file,{...scene,sceneIpfsHash:'v2'},{...scene,sourceAddress:'other'}]) {
    await expect(retry(request)).rejects.toThrow('authorization is unavailable')
  }
  const other = make(a).session
  await other.start()
  expect(await other.readingAccess(item)).toBe('interrupted')
  await expect(other.purchase(scene)).rejects.toThrow('authorization is unavailable')
  expect(a.purchase).toHaveBeenCalledTimes(1)
  await session.authorizer(undefined,'attachment')(file)
  await retry(file)
  expect(a.purchase).toHaveBeenCalledTimes(2)
  await session.confirmDisplayed(item)
  expect(await other.readingAccess(item)).toBe('new')
  expect([...raw.values()].join()).not.toMatch(/scene-packet|file-packet|0123456789abcdef/)
  await session.signOut()
  await expect(retry(scene)).rejects.toThrow('Account changed')
})

it('opening a video scene only reuses attachment authorization until explicit play', async () => {
  const {make,adapter}=fixture()
  const a=adapter(),{session}=make(a)
  await session.start()
  const target={sourceAddress:'source',sceneIdentity:'video',sceneIpfsHash:'cid',edition:'album-1'}
  const scene={...target,kind:'scene' as const,packet:'scene-packet'}
  const attachment={...target,kind:'attachment' as const,packet:'file-packet'}
  const open=session.authorizer(undefined,'scene')
  await expect(open(scene)).resolves.toBe('0123456789abcdef')
  await expect(open(attachment)).rejects.toThrow('authorization is unavailable')
  expect(a.purchase).toHaveBeenCalledTimes(1)
  await expect(session.authorizer(undefined,'attachment')(attachment)).resolves.toBe('0123456789abcdef')
  await expect(open(attachment)).resolves.toBe('0123456789abcdef')
  expect(a.purchase).toHaveBeenCalledTimes(2)
})

it('reports only the display status of each grant in this tab and edition', async () => {
  const { make, adapter } = fixture()
  const api = adapter()
  const { session } = make(api)
  const item = { sourceAddress: 'source', sceneIdentity: 'one', sceneIpfsHash: 'cid', edition: 'album-1' }
  const empty = { scene: undefined, attachment: undefined }
  expect(session.readingGrants(item)).toBeUndefined()
  await session.start()
  await session.purchase({ ...item, kind: 'scene', packet: 'scene' })
  expect(session.readingGrants(item)).toStrictEqual({ scene: 'unseen', attachment: undefined })
  await session.purchase({ ...item, kind: 'attachment', packet: 'file' })
  expect(session.readingGrants(item)).toStrictEqual({ scene: 'unseen', attachment: 'unseen' })
  expect(session.readingGrants({ ...item, edition: 'album-2' })).toStrictEqual(empty)
  const other = make(adapter()).session
  await other.start()
  expect(other.readingGrants(item)).toStrictEqual(empty)
  await session.confirmDisplayed(item, 'scene')
  expect(session.readingGrants(item)).toStrictEqual({ scene: 'displayed', attachment: 'unseen' })
  await session.confirmDisplayed(item)
  expect(session.readingGrants(item)).toStrictEqual({ scene: 'displayed', attachment: 'displayed' })
  session.revokeReadingGrants('source')
  expect(session.readingGrants(item)).toStrictEqual(empty)
  expect(api.purchase).toHaveBeenCalledTimes(2)
})

it('keeps a missing attachment receipt separate from a successful scene charge', async () => {
  const {make,adapter} = fixture()
  const a = adapter()
  const {session} = make(a)
  await session.start()
  const item = {sourceAddress:'source',sceneIdentity:'one',sceneIpfsHash:'cid',edition:'album-1'}
  const attachment = {...item,kind:'attachment' as const,packet:'file'}
  await session.purchase({...item,kind:'scene',packet:'scene'})
  a.purchase.mockRejectedValueOnce(Object.assign(new Error('lost reply'),{code:'unknown-outcome'}))
  await expect(session.purchase(attachment)).rejects.toThrow('unknown')
  expect(await session.readingAccess(item)).toBe('pending')
  const afterReload = make(a).session
  await afterReload.start()
  await afterReload.refreshBalance()
  expect(await afterReload.readingAccess(item)).toBe('pending')
  await expect(afterReload.purchase(attachment)).rejects.toThrow('unknown')
  expect(a.purchase).toHaveBeenCalledTimes(2)
})

describe('read-only wallet review', () => {
  const pending = 'otakuroom-pending-purchases-v1'
  const unseen = 'otakuroom-undisplayed-grants-v1:user-a'
  const source = 'k51qzi5uqu5djmw2yvf8kk5cdjc1ddc00o4d5sjwi6f79xzcay9j3gkddw5uu4'
  const other = 'k51qzi5uqu5djejcj9das04p3wen7mowcz0z5iq3tw0yxaa8ko01odjley7fdg'
  const scene = { kind: 'scene' as const, sourceAddress: source, sceneIdentity: 'one', sceneIpfsHash: 'cid', edition: 'v1', packet: 'AQID' }
  const marker = JSON.stringify(['user-a', source, 'one', 'cid', 'scene'])
  const review = (session: AccountSession, sources: readonly string[] = [source], signal = new AbortController().signal) =>
    session.readingReview('user-a', sources, signal)

  async function setup() {
    const kit = fixture()
    const api = kit.adapter()
    const { session, states } = kit.make(api)
    await session.start()
    for (const method of Object.values(api)) method.mockClear()
    const write = vi.spyOn(kit.storage, 'setItem')
    const before = [...states]
    function unchanged() {
      expect(states).toEqual(before)
      expect(write).not.toHaveBeenCalled()
      for (const method of Object.values(api)) expect(method).not.toHaveBeenCalled()
    }
    return { ...kit, session, api, unchanged }
  }

  it('counts each scoped v1 tuple once, keeping scene and attachment outcomes separate', async () => {
    const { raw, session, unchanged } = await setup()
    expect(await review(session)).toStrictEqual({ unknown: 0, unseen: 0 })
    const file = JSON.stringify(['user-a', source, 'one', 'cid', 'attachment'])
    raw.set(pending, JSON.stringify([marker, file, file,
      JSON.stringify(['user-a', source, 'one', 'next-cid', 'scene']),
      JSON.stringify(['user-a', other, 'one', 'cid', 'scene']),
      JSON.stringify(['user-b', source, 'one', 'cid', 'scene']),
    ]))
    raw.set(unseen, JSON.stringify([marker, marker, JSON.stringify(['user-a', other, 'two', 'cid', 'attachment'])]))
    const allowed = [source]
    const queued = review(session, allowed)
    allowed.push(other)
    expect(await queued).toStrictEqual({ unknown: 2, unseen: 1 })
    expect(await review(session, [])).toStrictEqual({ unknown: 0, unseen: 0 })
    expect(await review(session, [source, other, source])).toStrictEqual({ unknown: 3, unseen: 2 })
    unchanged()
  })

  it('distinguishes a live receipt from another tab’s uncertainty and an already displayed older edition', async () => {
    const { make, storage, adapter, session, api } = await setup()
    const second = make(adapter()).session
    await second.start()
    const commit = storage.setItem
    storage.setItem = async (name, value) => {
      if (name === unseen) throw Error('Receipt storage unavailable')
      await commit(name, value)
    }
    await session.purchase(scene)
    storage.setItem = commit
    expect(await review(session)).toStrictEqual({ unknown: 0, unseen: 1 })
    expect(await review(second)).toStrictEqual({ unknown: 1, unseen: 0 })
    await session.confirmDisplayed(scene)
    expect(await review(session)).toStrictEqual({ unknown: 0, unseen: 0 })
    api.purchase.mockRejectedValueOnce(Error('Lost reply'))
    await expect(session.purchase({ ...scene, edition: 'v2' })).rejects.toThrow('unknown')
    expect(await review(session)).toStrictEqual({ unknown: 1, unseen: 0 })
    expect(api.purchase).toHaveBeenCalledTimes(2)
  })

  it('waits for another tab to commit the receipt before reading its reservation', async () => {
    const { make, adapter, storage, session, api } = await setup()
    const second = make(adapter()).session
    await second.start()
    let queued: ReturnType<typeof review> | undefined
    let readsDuringPurchase = 0
    api.purchase.mockImplementationOnce(async () => {
      const read = vi.spyOn(storage, 'getItem')
      queued = review(second)
      await Promise.resolve()
      readsDuringPurchase = read.mock.calls.length
      return { key: '0123456789abcdef', coin: 7, costCoin: 1 }
    })
    await session.purchase(scene)
    expect(readsDuringPurchase).toBe(0)
    expect(await queued).toStrictEqual({ unknown: 0, unseen: 1 })
    expect(api.purchase).toHaveBeenCalledTimes(1)
  })

  it('rejects a stale tab and the wrong principal before reading any markers', async () => {
    const { make, adapter, storage, session, api } = await setup()
    const second = make(adapter()).session
    await second.start()
    await second.signIn(otherId)
    const read = vi.spyOn(storage, 'getItem')
    await expect(review(session)).rejects.toThrow()
    await expect(review(second)).rejects.toThrow()
    expect(read).toHaveBeenCalledWith(accountStorageKey)
    expect(read.mock.calls.every(([name]) => name === accountStorageKey)).toBe(true)
    expect(api.disconnect).not.toHaveBeenCalled()
  })

  it.each(['abort', 'revoke', 'switch'])('rejects stale counts after %s during a ledger read', async action => {
    const { session, storage, raw } = await setup()
    raw.set(pending, JSON.stringify([marker]))
    const controller = new AbortController()
    let replacement: Promise<boolean> | undefined
    const get = storage.getItem
    storage.getItem = async name => {
      const value = await get(name)
      if (name === pending) {
        if (action === 'abort') controller.abort()
        if (action === 'revoke') session.revokeReadingGrants(source)
        if (action === 'switch') replacement = session.signIn(otherId)
      }
      return value
    }
    await expect(review(session, [source], controller.signal)).rejects.toThrow()
    if (action === 'switch') expect(await replacement).toBe(true)
    expect(raw.get(pending)).toBe(JSON.stringify([marker]))
  })

  it.each([accountStorageKey, pending, unseen])('releases the account lock on an unresponsive %s read', async key => {
    const { session, storage, unchanged } = await setup()
    const get = storage.getItem
    const timeout = new AbortController()
    const deadline = vi.spyOn(AbortSignal, 'timeout').mockReturnValueOnce(timeout.signal)
    let started!: () => void, settle!: () => void
    const reading = new Promise<void>(resolve => { started = resolve })
    const stalled = new Promise<void>(resolve => { settle = resolve })
    storage.getItem = async name => {
      if (name === key) {
        started()
        await stalled
        throw Error('Late read failure')
      }
      return get(name)
    }
    try {
      const counts = review(session)
      await reading
      timeout.abort()
      await expect(counts).rejects.toMatchObject({ name: 'AbortError' })
      expect(deadline).toHaveBeenCalledWith(3_000)
      storage.getItem = get
      expect(await review(session)).toEqual({ unknown: 0, unseen: 0 })
    } finally {
      settle()
      deadline.mockRestore()
    }
    await Promise.resolve()
    unchanged()
  })

  it('distinguishes unreadable or malformed records from an empty ledger without repair or network calls', async () => {
    const { session, storage, raw, unchanged } = await setup()
    vi.spyOn(storage, 'getItem').mockRejectedValueOnce(Error('Storage denied'))
    await expect(review(session)).rejects.toThrow()
    const invalidKind = JSON.stringify(['user-a', source, 'one', 'cid', 'file'])
    for (const invalid of ['{', JSON.stringify([' ' + marker]), JSON.stringify([invalidKind])]) {
      raw.set(pending, invalid)
      await expect(review(session)).rejects.toThrow()
    }
    raw.set(pending, JSON.stringify([marker]))
    raw.set(unseen, 'null')
    await expect(review(session)).rejects.toThrow()
    raw.set(unseen, '[]')
    expect(await review(session)).toStrictEqual({ unknown: 1, unseen: 0 })
    unchanged()
  })
})
