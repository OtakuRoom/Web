import { ChatHistory, chatHistoryLimit, textBytes, type ChatMessage } from './history'

const promptLimit = 16 * 1024
const replyLimit = 256 * 1024
export function oversizedPrompt(text: string) {
  return text.length > promptLimit || textBytes(text) > promptLimit
}

interface Pending {
  owner: string
  controller: AbortController
  user: ChatMessage & { role: 'user' }
  assistant: ChatMessage & { role: 'assistant' }
}

/** Local view/session state. The caller must supply the current verified
 * account scope; these methods do not authenticate it or dispatch a request.
 */
export class ChatSession {
  private readonly history = new ChatHistory()
  private owner?: string
  private pending?: Pending
  private sequence = 0

  get busy() { return !!this.pending }

  get messages(): ChatMessage[] {
    if (!this.owner) return []
    const previous = this.history.read(this.owner)
    const run = this.pending
    if (!run) return previous
    return [
      ...previous.slice(-(chatHistoryLimit - 2)), { ...run.user },
      ...(run.assistant.text ? [{ ...run.assistant, partial: true }] : []),
    ]
  }

  open(owner?: string) {
    this.close()
    this.owner = owner || undefined
  }

  close() {
    this.owner = undefined
    this.stop()
  }

  dispose() {
    this.history.clearAll()
    this.close()
  }

  stop() {
    const run = this.pending
    // Invalidate before abort: an abort observer can respond synchronously.
    this.pending = undefined
    run?.controller.abort()
  }

  reset() {
    if (this.owner) this.history.clear(this.owner)
    this.stop()
  }

  send(text: string) {
    const owner = this.owner
    const prompt = text.trim()
    if (!owner || !prompt || this.pending || oversizedPrompt(prompt)) return
    const id = String(++this.sequence)
    const run: Pending = {
      owner, controller: new AbortController(),
      user: { id: id + ':user', role: 'user', text: prompt },
      assistant: { id: id + ':assistant', role: 'assistant', text: '' },
    }
    this.pending = run
    const current = () => this.pending === run && this.owner === run.owner && !run.controller.signal.aborted

    // This is a local context snapshot, not a transport or billing schema.
    // Leave room for the new exchange while retaining complete previous pairs.
    const budget = 128 * 1024 - textBytes(prompt)
    const context = [...this.history.read(owner, budget, chatHistoryLimit - 2), { ...run.user }]
    let remaining = replyLimit
    return {
      context, signal: run.controller.signal,
      append: (delta: string) => {
        if (!current()) return false
        const size = typeof delta === 'string' && delta.length <= remaining ? textBytes(delta) : Infinity
        if (size > remaining) {
          this.stop()
          return false
        }
        remaining -= size
        run.assistant.text += delta
        return true
      },
      complete: (terminal: string = run.assistant.text) => {
        if (!current()) return false
        this.pending = undefined
        if (!run.assistant.text.trim() || terminal !== run.assistant.text) return false
        this.history.complete(run.owner, run.user, run.assistant)
        return true
      },
      fail: () => {
        if (!current()) return false
        this.stop()
        return true
      },
    }
  }
}
