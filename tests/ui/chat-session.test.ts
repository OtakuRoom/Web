import { describe, expect, it } from 'vitest'
import { ChatSession } from '../../src/chat/session'

const texts = (messages: readonly { role: string; text: string }[]) =>
  messages.map(({ role, text }) => [role, text])

describe('local chat lifecycle', () => {
  it('bounds input, accumulated replies and whole-pair context by UTF-8 bytes', () => {
    const chat = new ChatSession()
    chat.open('fixture')
    expect(chat.send('猫'.repeat(5500))).toBeUndefined()
    const large = chat.send('large')!
    expect(large.append('a'.repeat(128 * 1024))).toBe(true)
    expect(large.complete()).toBe(true)
    const next = chat.send('next')!
    expect(texts(next.context)).toEqual([['user', 'next']])
    expect(next.append('a'.repeat(256 * 1024 - 2))).toBe(true)
    expect(next.append('猫')).toBe(false)
    expect(next.complete()).toBe(false)
    expect(chat.messages).toHaveLength(2)
  })

  it('evicts entire exchanges when the byte budget is reached before the row limit', () => {
    const chat = new ChatSession()
    chat.open('fixture')
    for (let i = 0; i < 16; i++) {
      const turn = chat.send(String(i))!
      turn.append('x'.repeat(256 * 1024))
      expect(turn.complete()).toBe(true)
    }
    expect(chat.messages).toHaveLength(30)
    expect(chat.messages[0].text).toBe('1')
  })

  it('clears retained exchanges when the grant expires after closing the dialog', () => {
    const chat = new ChatSession()
    chat.open('fixture')
    const turn = chat.send('private')!
    turn.append('answer')
    expect(turn.complete('answer')).toBe(true)
    chat.close()
    chat.dispose()
    chat.open('fixture')
    expect(chat.messages).toEqual([])
  })

  it('admits a single prompt and commits only a completed exchange to the next context', () => {
    const chat = new ChatSession()
    expect(chat.send('no owner')).toBeUndefined()
    chat.open('fixture-a')
    expect(chat.send('  ')).toBeUndefined()
    const first = chat.send('  prompt one  ')!
    expect(chat.busy).toBe(true)
    expect(texts(first.context)).toEqual([['user', 'prompt one']])
    expect(chat.send('overlap')).toBeUndefined()
    expect(first.append('part')).toBe(true)
    expect(texts(chat.messages)).toEqual([['user', 'prompt one'], ['assistant', 'part']])
    expect(first.append(' two')).toBe(true)
    expect(first.complete()).toBe(true)
    expect(chat.busy).toBe(false)
    expect(first.append('stale')).toBe(false)
    expect(first.complete()).toBe(false)
    const next = chat.send('prompt two')!
    expect(texts(next.context)).toEqual([
      ['user', 'prompt one'], ['assistant', 'part two'], ['user', 'prompt two'],
    ])
  })

  it('stops and rejects all late chunks without retaining a partial exchange', () => {
    const chat = new ChatSession()
    chat.open('fixture-a')
    const stopped = chat.send('cancelled question')!
    stopped.append('unfinished')
    let lateAccepted: boolean | undefined
    stopped.signal.addEventListener('abort', () => { lateAccepted = stopped.complete() })
    chat.stop()
    expect(stopped.signal.aborted).toBe(true)
    expect(lateAccepted).toBe(false)
    expect(chat.messages).toEqual([])
    const next = chat.send('fresh question')!
    expect(texts(next.context)).toEqual([['user', 'fresh question']])
    expect(stopped.append('late answer')).toBe(false)
    expect(stopped.complete()).toBe(false)
    next.append('complete answer')
    expect(next.complete()).toBe(true)
    const failed = chat.send('failed question')!
    failed.append('partial answer')
    expect(failed.fail()).toBe(true)
    expect(failed.signal.aborted).toBe(true)
    expect(failed.complete()).toBe(false)
    const empty = chat.send('empty answer')!
    expect(empty.complete()).toBe(false)
    expect(texts(chat.messages)).toEqual([['user', 'fresh question'], ['assistant', 'complete answer']])
  })

  it('keeps only the selected account history and rejects obsolete replies across reset, close and switching', () => {
    const chat = new ChatSession()
    chat.open('fixture-a')
    const a = chat.send('A private question')!
    a.append('A answer')
    a.complete()
    const oldA = chat.send('A unfinished')!
    chat.open('fixture-b')
    expect(oldA.signal.aborted).toBe(true)
    expect(chat.messages).toEqual([])
    expect(oldA.append('A late')).toBe(false)
    expect(oldA.complete()).toBe(false)
    const b = chat.send('B private question')!
    expect(texts(b.context)).toEqual([['user', 'B private question']])
    b.append('B answer')
    b.complete()
    chat.open('fixture-a')
    expect(texts(chat.messages)).toEqual([['user', 'A private question'], ['assistant', 'A answer']])
    const reset = chat.send('before reset')!
    chat.reset()
    expect(reset.signal.aborted).toBe(true)
    expect(reset.complete()).toBe(false)
    expect(chat.messages).toEqual([])
    const closed = chat.send('before close')!
    chat.close()
    expect(closed.signal.aborted).toBe(true)
    expect(closed.append('late')).toBe(false)
    expect(chat.send('no open owner')).toBeUndefined()
    chat.open('fixture-b')
    expect(texts(chat.messages)).toEqual([['user', 'B private question'], ['assistant', 'B answer']])
    const replaced = chat.send('same owner but new lifetime')!
    chat.open('fixture-b')
    expect(replaced.signal.aborted).toBe(true)
    expect(replaced.complete()).toBe(false)
    expect(texts(chat.messages)).toEqual([['user', 'B private question'], ['assistant', 'B answer']])
  })

  it('bounds completed history at 1000 messages without splitting turns and protects stored messages from snapshot mutation', () => {
    const chat = new ChatSession()
    chat.open('fixture-a')
    for (let n = 0; n <= 500; n++) {
      const turn = chat.send('prompt-' + n)!
      turn.append('reply-' + n)
      expect(turn.complete()).toBe(true)
    }
    expect(chat.messages).toHaveLength(1000)
    expect(texts(chat.messages).slice(0, 2)).toEqual([['user', 'prompt-1'], ['assistant', 'reply-1']])
    expect(texts(chat.messages).slice(-2)).toEqual([['user', 'prompt-500'], ['assistant', 'reply-500']])
    const snapshot = chat.messages
    snapshot[0].text = 'tampered snapshot'
    expect(chat.messages[0].text).toBe('prompt-1')
    const next = chat.send('new prompt')!
    expect(next.context).toHaveLength(999)
    expect(texts(next.context).slice(0, 2)).toEqual([['user', 'prompt-2'], ['assistant', 'reply-2']])
    expect(next.context.at(-1)?.text).toBe('new prompt')
    next.context[0].text = 'tampered context'
    next.append('new reply')
    expect(chat.messages).toHaveLength(1000)
    expect(chat.messages[0].text).toBe('prompt-2')
    expect(next.complete()).toBe(true)
    chat.open('fixture-b')
    expect(chat.messages).toEqual([])
    chat.open('fixture-a')
    expect(chat.messages).toHaveLength(1000)
  })
})
