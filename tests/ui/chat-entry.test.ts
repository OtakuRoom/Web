import { describe, expect, it, vi } from 'vitest'
import { ChatAction, currentChatCapability, type ChatCapability, type ChatObserver } from '../../src/chat/entry'

const texts = (action: ChatAction) => action.messages.map(({ role, text }) => [role, text])
const owner = { kind: 'account', key: 'fixture-a' } as const
const capability = (dispatch: ChatCapability['dispatch'] = async () => ({ kind: 'failed' })): ChatCapability => ({
  owner, accountRevision: 4, signal: new AbortController().signal, dispatch,
})

describe('explicit internal chat capability', () => {
  it('requires a capability for the current signed account and revision', () => {
    const available = capability()
    expect(currentChatCapability(undefined, owner, 'fixture-a', 4)).toBeUndefined()
    expect(currentChatCapability(available, owner, undefined, 4)).toBeUndefined()
    expect(currentChatCapability(available, owner, 'fixture-b', 4)).toBeUndefined()
    expect(currentChatCapability(available, owner, 'fixture-a', 5)).toBeUndefined()
    expect(currentChatCapability(available, undefined, 'fixture-a', 4)).toBeUndefined()
    expect(currentChatCapability(available, { ...owner }, 'fixture-a', 4)).toBeUndefined()
    expect(currentChatCapability(available, owner, 'fixture-a', 4)).toBe(available)
  })

  it('opens without sending and dispatches only an explicit current prompt', async () => {
    const dispatch = vi.fn<ChatCapability['dispatch']>(async (turn, observer) => {
      expect(turn.context.map(({ role, text }) => [role, text])).toEqual([['user', 'question']])
      observer.dispatched()
      observer.accepted()
      observer.append('one')
      observer.append(' two')
      return { kind: 'completed', text: 'one two' }
    })
    const action = new ChatAction(capability(dispatch), vi.fn())
    expect(action.visible).toBe(false)
    await action.send('hidden')
    action.open()
    expect(dispatch).not.toHaveBeenCalled()
    expect(action.visible).toBe(true)
    await action.send('question')
    expect(dispatch).toHaveBeenCalledTimes(1)
    expect(action.busy).toBe(false)
    expect(texts(action)).toEqual([['user', 'question'], ['assistant', 'one two']])
    action.close()
    expect(action.visible).toBe(false)
    expect(action.messages).toEqual([])
    action.open()
    expect(texts(action)).toEqual([['user', 'question'], ['assistant', 'one two']])
    expect(dispatch).toHaveBeenCalledTimes(1)
  })

  it('does not mark the chat open when its lazy panel fails, but the next explicit click loads again', async () => {
    const dispatch = vi.fn<ChatCapability['dispatch']>()
    const action = new ChatAction(capability(dispatch), vi.fn())
    const load = vi.fn<() => Promise<void>>()
      .mockRejectedValueOnce(new Error('synthetic module failure'))
      .mockResolvedValueOnce(undefined)
    await action.open(load)
    expect(action.visible).toBe(false)
    expect(action.openFailed).toBe(true)
    expect(load).toHaveBeenCalledTimes(1)
    expect(dispatch).not.toHaveBeenCalled()
    const retry = action.open(load)
    expect(action.openFailed).toBe(false)
    await action.open(load)
    await retry
    expect(load).toHaveBeenCalledTimes(2)
    expect(action.visible).toBe(true)
    expect(dispatch).not.toHaveBeenCalled()
  })

  it('does not let an obsolete lazy failure close a newly supplied capability', async () => {
    const dispatch = vi.fn<ChatCapability['dispatch']>()
    const old = new ChatAction(capability(dispatch), vi.fn())
    let failOld!: (reason: Error) => void
    const loading = old.open(() => new Promise<void>((_, reject) => { failOld = reject }))
    expect(old.visible).toBe(false)
    old.close()
    const next = new ChatAction({ ...capability(dispatch), owner: { kind: 'account', key: 'fixture-b' }, accountRevision: 5 }, vi.fn())
    await next.open(async () => {})
    failOld(new Error('obsolete module failure'))
    await loading
    expect(old.visible).toBe(false)
    expect(old.openFailed).toBe(false)
    expect(next.openFailed).toBe(false)
    expect(next.visible).toBe(true)
    expect(dispatch).not.toHaveBeenCalled()
  })

  it('drops panel failures from revoked and superseded attempts', async () => {
    const grant = new AbortController()
    const action = new ChatAction({ ...capability(), signal: grant.signal }, vi.fn())
    let rejectOld!: () => void
    const old = action.open(() => new Promise<void>((_, reject) => { rejectOld = reject }))
    action.close()
    await action.open(async () => {})
    rejectOld()
    await old
    expect(action.openFailed).toBe(false)
    expect(action.visible).toBe(true)
    action.close()
    const pending = action.open(async () => { throw Error('obsolete') })
    grant.abort()
    await pending
    expect(action.openFailed).toBe(false)
    expect(action.visible).toBe(false)
  })

  it('stops obsolete streams without allowing their late result to clear the next turn', async () => {
    let previous!: ChatObserver
    let signal!: AbortSignal
    let release!: () => void
    const dispatch = vi.fn<ChatCapability['dispatch']>()
      .mockImplementationOnce(async (_, observer, abort) => {
        previous = observer
        signal = abort
        observer.dispatched()
        observer.accepted()
        observer.append('partial')
        await new Promise<void>(resolve => { release = resolve })
        return { kind: 'completed', text: 'partial' }
      })
      .mockImplementationOnce(async (_, observer) => {
        observer.dispatched()
        observer.accepted()
        observer.append('incomplete')
        return { kind: 'failed' }
      })
      .mockImplementationOnce(async (_, observer) => {
        observer.dispatched()
        observer.accepted()
        observer.append('fresh answer')
        return { kind: 'completed', text: 'fresh answer' }
      })
    const action = new ChatAction(capability(dispatch), vi.fn())
    action.open()
    const oldResponse = action.send('old')
    expect(action.busy).toBe(true)
    action.stop()
    expect(signal.aborted).toBe(true)
    expect(action.notice).toBe('unknown')
    expect(action.messages).toEqual([])
    await action.send('incomplete')
    expect(action.busy).toBe(false)
    expect(action.notice).toBe('incomplete')
    expect(action.messages).toEqual([])
    await action.send('fresh')
    release()
    await oldResponse
    expect(previous.append('late')).toBe(false)
    expect(action.notice).toBeUndefined()
    expect(texts(action)).toEqual([['user', 'fresh'], ['assistant', 'fresh answer']])
    expect(dispatch).toHaveBeenCalledTimes(3)
    action.reset()
    expect(action.messages).toEqual([])
  })

  it.each(['early', 'twice', 'mismatch', 'missing', 'blank'] as const)('rejects %s stream completion', async fault => {
    const action = new ChatAction(capability(async (_, observer) => {
      expect('complete' in observer).toBe(false)
      if (fault === 'early') observer.append('early')
      observer.dispatched()
      if (fault === 'twice') observer.dispatched()
      if (fault !== 'missing') observer.accepted()
      const text = fault === 'blank' ? ' ' : 'answer'
      observer.append(text)
      return { kind: 'completed', text: fault === 'mismatch' ? 'other' : text }
    }), vi.fn())
    action.open()
    await action.send('question')
    expect(action.busy).toBe(false)
    expect(action.messages).toEqual([])
    expect(action.notice).toBe('unknown')
  })

  it.each([false, true])('preserves uncertainty without replay after dispatch=%s', async sent => {
    const dispatch = vi.fn<ChatCapability['dispatch']>(async (_, observer) => {
      if (sent) observer.dispatched()
      throw Error('private')
    })
    const action = new ChatAction(capability(dispatch), vi.fn())
    action.open()
    await action.send('prompt')
    expect(action.notice).toBe(sent ? 'unknown' : 'unsent')
    expect(action.restore?.text).toBe(sent ? undefined : 'prompt')
    action.close()
    action.open()
    expect(dispatch).toHaveBeenCalledTimes(1)
    expect(action.messages).toEqual([])
    expect(action.restore).toBeUndefined()
  })

  it('retires an open attempt on abort or close while loading', async () => {
    const controller = new AbortController()
    const action = new ChatAction({ ...capability(), signal: controller.signal }, vi.fn())
    const opening = action.open(async () => {})
    action.close()
    await opening
    expect(action.visible).toBe(false)
    const next = action.open(async () => {})
    controller.abort()
    await next
    action.open()
    expect(action.visible).toBe(false)
  })

  it.each([false, true])('bounds stalled work with accepted=%s and releases its timers', async accepted => {
    vi.useFakeTimers()
    try {
      let active!: AbortSignal
      let progress!: ChatObserver
      const action = new ChatAction(capability((_, observer, signal) => {
        active = signal
        progress = observer
        if (accepted) {
          observer.dispatched()
          observer.accepted()
          observer.append('unfinished')
        }
        return new Promise(() => {})
      }), vi.fn())
      action.open()
      const sending = action.send('question')
      if (accepted) {
        await vi.advanceTimersByTimeAsync(240_000)
        expect(active.aborted).toBe(false)
        expect(progress.append('')).toBe(true)
        await vi.advanceTimersByTimeAsync(30_000)
      }
      await vi.advanceTimersByTimeAsync(30_000)
      expect(active.aborted).toBe(true)
      await sending
      expect(action.busy).toBe(false)
      expect(action.notice).toBe(accepted ? 'unknown' : 'unsent')
      expect(action.messages).toEqual([])
      expect(vi.getTimerCount()).toBe(0)
    } finally {
      vi.useRealTimers()
    }
  })
})
