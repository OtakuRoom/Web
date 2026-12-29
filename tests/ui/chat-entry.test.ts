import { describe, expect, it, vi } from 'vitest'
import { ChatAction, currentChatCapability, type ChatCapability } from '../../src/chat/entry'

const texts = (action: ChatAction) => action.messages.map(({ role, text }) => [role, text])
const capability = (dispatch: ChatCapability['dispatch'] = async () => {}): ChatCapability => ({
  userId: 'fixture-a', accountRevision: 4, dispatch,
})

describe('explicit internal chat capability', () => {
  it('requires a capability for the current signed account and revision', () => {
    const available = capability()
    expect(currentChatCapability(undefined, 'fixture-a', 4)).toBeUndefined()
    expect(currentChatCapability(available, undefined, 4)).toBeUndefined()
    expect(currentChatCapability(available, 'fixture-b', 4)).toBeUndefined()
    expect(currentChatCapability(available, 'fixture-a', 5)).toBeUndefined()
    expect(currentChatCapability(available, 'fixture-a', 4)).toBe(available)
  })

  it('opens without sending and dispatches only an explicit current prompt', async () => {
    const dispatch = vi.fn<ChatCapability['dispatch']>(async (turn, changed) => {
      expect(turn.context.map(({ role, text }) => [role, text])).toEqual([['user', 'question']])
      turn.append('one')
      changed()
      turn.append(' two')
      turn.complete()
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
    expect(load).toHaveBeenCalledTimes(1)
    expect(dispatch).not.toHaveBeenCalled()
    await action.open(load)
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
    const next = new ChatAction({ ...capability(dispatch), userId: 'fixture-b', accountRevision: 5 }, vi.fn())
    await next.open(async () => {})
    failOld(new Error('obsolete module failure'))
    await loading
    expect(old.visible).toBe(false)
    expect(next.visible).toBe(true)
    expect(dispatch).not.toHaveBeenCalled()
  })

  it('stops obsolete streams and fails an incomplete active response without blocking the next send', async () => {
    let previous: Parameters<ChatCapability['dispatch']>[0] | undefined
    let release!: () => void
    const dispatch = vi.fn<ChatCapability['dispatch']>()
      .mockImplementationOnce(async (turn, changed) => {
        previous = turn
        turn.append('partial')
        changed()
        await new Promise<void>(resolve => { release = resolve })
      })
      .mockImplementationOnce(async (turn, changed) => {
        turn.append('incomplete')
        changed()
      })
      .mockImplementationOnce(async turn => {
        turn.append('fresh answer')
        turn.complete()
      })
    const action = new ChatAction(capability(dispatch), vi.fn())
    action.open()
    const oldResponse = action.send('old')
    expect(action.busy).toBe(true)
    action.stop()
    expect(previous?.signal.aborted).toBe(true)
    expect(action.messages).toEqual([])
    await action.send('incomplete')
    expect(action.busy).toBe(false)
    expect(action.messages).toEqual([])
    await action.send('fresh')
    release()
    await oldResponse
    expect(previous?.append('late')).toBe(false)
    expect(texts(action)).toEqual([['user', 'fresh'], ['assistant', 'fresh answer']])
    expect(dispatch).toHaveBeenCalledTimes(3)
    action.reset()
    expect(action.messages).toEqual([])
  })
})
