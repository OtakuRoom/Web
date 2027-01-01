import type { ChatObserver } from './entry'
import { textBytes } from './history'

type Result = { kind: 'completed'; text: string } | { kind: 'unknown' | 'failed' }
type Fields = Record<string, unknown>
const maxFrame = 512 * 1024
const maxStream = 2 * 1024 * 1024
const maxText = 256 * 1024

function fields(value: unknown): value is Fields {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function outputText(part: unknown, text: string) {
  return fields(part) && part.type === 'output_text' && part.text === text
}

// The single assistant text sequence emitted by OpenClaw's OpenResponses
// gateway (1fd44eea, openresponses-http.ts). No tool or multi-item continuation.
class TextReply {
  private stage: 'created' | 'progress' | 'item' | 'part' | 'text' | 'partDone' | 'itemDone' |
    'terminal' | 'marker' | 'eof' = 'created'
  private responseId = ''
  private itemId = ''
  private text = ''
  private bytes = 0
  private status?: 'completed' | 'failed' | 'incomplete'

  constructor(private readonly observer: Pick<ChatObserver, 'append'>) {}

  private matchesItem(item: unknown, status: string, phase: string) {
    return fields(item) && item.type === 'message' && item.role === 'assistant' && item.id === this.itemId &&
      item.phase === phase && item.status === status && Array.isArray(item.content) &&
      item.content.length === 1 && outputText(item.content[0], this.text)
  }

  private terminal(type: string, response: unknown) {
    if (!fields(response) || response.object !== 'response' || response.id !== this.responseId ||
        !Array.isArray(response.output)) return false
    const output = response.output
    const status = response.status
    if (status !== 'failed' && status !== 'incomplete' && status !== 'completed') return false
    if (type !== 'response.' + status) return false
    if (status === 'failed') {
      const error = response.error
      if (!fields(error) || typeof error.code !== 'string' || !error.code || typeof error.message !== 'string') return false
      // Direct failures with no output retain the provider's own error code.
      // The gateway fixes the code for both forms that carry a message.
      if (output.length && error.code !== (this.stage === 'text' ? 'incomplete_turn' : 'server_error')) return false
    } else if (response.error !== undefined) return false
    if (status === 'incomplete') {
      if (!fields(response.incomplete_details) || response.incomplete_details.reason !== 'max_output_tokens') return false
    } else if (response.incomplete_details !== undefined) return false

    if (this.stage === 'text') {
      // A direct run failure can end without text/part/item done events.
      if (status !== 'failed' || !(output.length === 0 ||
          (output.length === 1 && this.matchesItem(output[0], 'incomplete', 'final_answer')))) return false
    } else {
      if (status !== this.status || output.length !== 1 ||
          !this.matchesItem(output[0], status === 'incomplete' ? 'incomplete' : 'completed',
            status === 'failed' ? 'commentary' : 'final_answer')) return false
      if (status === 'completed' && !this.text.trim()) return false
    }
    this.status = status
    this.stage = 'marker'
    return true
  }

  private accept(type: string, event: Fields): boolean {
    const { response, item } = event
    if (this.stage === 'created' || this.stage === 'progress') {
      if (!fields(response) || response.object !== 'response' || response.status !== 'in_progress' ||
          typeof response.id !== 'string' || !response.id || !Array.isArray(response.output) ||
          response.output.length || response.error !== undefined || response.incomplete_details !== undefined) return false
      if (this.stage === 'created') {
        if (type !== 'response.created') return false
        this.responseId = response.id
        this.stage = 'progress'
      } else {
        if (type !== 'response.in_progress' || response.id !== this.responseId) return false
        this.stage = 'item'
      }
      return true
    }
    if (this.stage === 'terminal' || (this.stage === 'text' && type === 'response.failed')) {
      return this.terminal(type, response)
    }
    if (event.output_index !== 0) return false
    if (this.stage === 'item') {
      if (type !== 'response.output_item.added' || !fields(item) || item.type !== 'message' ||
          item.role !== 'assistant' || item.status !== 'in_progress' || typeof item.id !== 'string' ||
          !item.id || !Array.isArray(item.content) || item.content.length) return false
      this.itemId = item.id
      this.stage = 'part'
      return true
    }
    if (this.stage === 'itemDone') {
      if (type !== 'response.output_item.done') return false
      if (this.matchesItem(item, 'completed', 'final_answer')) this.status = 'completed'
      else if (this.matchesItem(item, 'incomplete', 'final_answer')) this.status = 'incomplete'
      else if (this.matchesItem(item, 'completed', 'commentary')) this.status = 'failed'
      else return false
      this.stage = 'terminal'
      return true
    }
    if (event.content_index !== 0 || event.item_id !== this.itemId) return false
    if (this.stage === 'part') {
      if (type !== 'response.content_part.added' || !outputText(event.part, '')) return false
      this.stage = 'text'
      return true
    }
    if (this.stage === 'text') {
      if (type === 'response.output_text.delta') {
        if (typeof event.delta !== 'string') return false
        this.bytes += textBytes(event.delta)
        if (this.bytes > maxText) return false
        this.text += event.delta
        return !event.delta || this.observer.append(event.delta)
      }
      if (type !== 'response.output_text.done' || event.text !== this.text) return false
      this.stage = 'partDone'
      return true
    }
    if (this.stage !== 'partDone' || type !== 'response.content_part.done' || !outputText(event.part, this.text)) return false
    this.stage = 'itemDone'
    return true
  }

  frame(frame: string): boolean {
    if (this.stage === 'eof') return false
    if (frame === ': keepalive') return true
    if (this.stage === 'marker') {
      if (frame !== 'data: [DONE]') return false
      this.stage = 'eof'
      return true
    }
    const lines = frame.split(/\r?\n/)
    if (lines.length !== 2 || !lines[0].startsWith('event: ') || !lines[1].startsWith('data: ')) return false
    const type = lines[0].slice(7)
    const event: unknown = JSON.parse(lines[1].slice(6))
    return fields(event) && event.type === type && this.accept(type, event)
  }

  finish(): Result {
    if (this.stage !== 'eof') return { kind: 'unknown' }
    return this.status === 'completed' ? { kind: 'completed', text: this.text } : { kind: 'failed' }
  }
}

// Consumes an already admitted response only. ChatAction owns deadlines,
// cancellation and the sole history commit. Neither SSE nor EOF proves payment.
export async function readChatStream(
  response: Response, observer: Pick<ChatObserver, 'append'>, signal: AbortSignal,
): Promise<Result> {
  if (!response.body || response.body.locked || response.bodyUsed) return { kind: 'unknown' }
  const reader = response.body.getReader()
  let finished = false
  function cancel() {
    if (finished) return
    finished = true
    // A rejected or stalled underlying cancel must not block local retirement
    // or turn an unverified reply into a successful result.
    void reader.cancel().catch(() => {})
  }
  signal.addEventListener('abort', cancel, { once: true })
  try {
    if (signal.aborted || response.status !== 200 || response.redirected ||
        !/^text\/event-stream(?:\s*;\s*charset=utf-8)?$/i.test(response.headers.get('content-type') ?? '')) {
      return { kind: 'unknown' }
    }
    const reply = new TextReply(observer)
    const decoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true })
    // Scan each byte once, including delimiters split across network chunks.
    const frame = new Uint8Array(maxFrame)
    let total = 0
    let size = 0
    let lineStart = 0
    for (;;) {
      const chunk = await reader.read()
      if (signal.aborted) return { kind: 'unknown' }
      if (chunk.done) {
        finished = true
        return size === 0 ? reply.finish() : { kind: 'unknown' }
      }
      total += chunk.value.byteLength
      if (total > maxStream) return { kind: 'unknown' }
      for (const byte of chunk.value) {
        if (size === maxFrame) return { kind: 'unknown' }
        frame[size++] = byte
        if (byte !== 10) continue
        const end = size - (frame[size - 2] === 13 ? 2 : 1)
        if (end === lineStart) {
          const contentEnd = lineStart - (frame[lineStart - 2] === 13 ? 2 : 1)
          if (!lineStart || !reply.frame(decoder.decode(frame.subarray(0, contentEnd))) || signal.aborted) {
            return { kind: 'unknown' }
          }
          size = 0
        }
        lineStart = size
      }
    }
  } catch {
    // Transport errors, invalid UTF-8 and malformed JSON all leave completion
    // unproven. Raw decoder errors may contain the user's private message.
    return { kind: 'unknown' }
  } finally {
    signal.removeEventListener('abort', cancel)
    cancel()
    reader.releaseLock()
  }
}
