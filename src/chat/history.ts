export interface ChatMessage {
  id: string
  role: 'user' | 'assistant'
  text: string
}

export const chatHistoryLimit = 1000

/** Completed exchanges only, isolated by the caller's verified account scope.
 * This is an in-memory store; it defines no durable key or cross-tab protocol.
 */
export class ChatHistory {
  private readonly accounts = new Map<string, ChatMessage[]>()

  read(owner: string): ChatMessage[] {
    return (this.accounts.get(owner) ?? []).map(message => ({ ...message }))
  }

  complete(owner: string, user: ChatMessage & { role: 'user' }, assistant: ChatMessage & { role: 'assistant' }) {
    const previous = this.accounts.get(owner) ?? []
    // Retire whole exchanges, never an isolated user or assistant message.
    this.accounts.set(owner, [...previous, { ...user }, { ...assistant }].slice(-chatHistoryLimit))
  }

  clear(owner: string) {
    this.accounts.delete(owner)
  }
}
