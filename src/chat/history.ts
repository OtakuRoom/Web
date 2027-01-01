export interface ChatMessage {
  id: string
  role: 'user' | 'assistant'
  text: string
  partial?: boolean
}

export const chatHistoryLimit = 1000
const historyBytes = 4 * 1024 * 1024
const encoder = new TextEncoder()
export const textBytes = (text: string) => encoder.encode(text).byteLength

interface Exchange {
  user: ChatMessage
  assistant: ChatMessage
  bytes: number
}

/** Completed pairs stay in this page's capability lifetime only. */
export class ChatHistory {
  private readonly accounts = new Map<string, Exchange[]>()

  read(owner: string, budget = historyBytes, limit = chatHistoryLimit): ChatMessage[] {
    const pairs = this.accounts.get(owner) ?? []
    let start = pairs.length
    while (start && limit >= 2 && pairs[start - 1].bytes <= budget) {
      budget -= pairs[--start].bytes
      limit -= 2
    }
    return pairs.slice(start).flatMap(pair => [{ ...pair.user }, { ...pair.assistant }])
  }

  complete(owner: string, user: ChatMessage & { role: 'user' }, assistant: ChatMessage & { role: 'assistant' }) {
    const pairs = this.accounts.get(owner) ?? []
    pairs.push({ user: { ...user }, assistant: { ...assistant }, bytes: textBytes(user.text) + textBytes(assistant.text) })
    let bytes = pairs.reduce((sum, pair) => sum + pair.bytes, 0)
    while (pairs.length * 2 > chatHistoryLimit || bytes > historyBytes) bytes -= pairs.shift()!.bytes
    this.accounts.set(owner, pairs)
  }

  clear(owner: string) {
    this.accounts.delete(owner)
  }

  clearAll() {
    this.accounts.clear()
  }
}
