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

// One response ID and a single final assistant text. A tool call, a second
// terminal event or a different response cannot continue this browser turn.
class TextReply {
  private responseId?: string
  private text = ''
  private bytes = 0
  private status?: 'completed' | 'failed'
  private done = false

  constructor(private readonly observer: Pick<ChatObserver, 'append'>) {}

  frame(frame: string): boolean {
    if (this.done) return false
    if (this.status) {
      this.done = frame === 'data: [DONE]'
      return this.done
    }
    const lines = frame.split(/\r?\n/)
    if (lines.length !== 2 || !lines[0].startsWith('event: ') || !lines[1].startsWith('data: ')) return false
    const type = lines[0].slice(7)
    const event: unknown = JSON.parse(lines[1].slice(6))
    if (!fields(event) || event.type !== type) return false
    const { response } = event
    if (!this.responseId) {
      if (type !== 'response.created' || !fields(response) || typeof response.id !== 'string' ||
          !response.id || response.status !== 'in_progress' || response.error !== undefined ||
          !Array.isArray(response.output) || response.output.length) return false
      this.responseId = response.id
      return true
    }
    if (type === 'response.output_text.delta') {
      if (event.response_id !== this.responseId || typeof event.delta !== 'string') return false
      this.bytes += textBytes(event.delta)
      if (this.bytes > maxText) return false
      this.text += event.delta
      return !event.delta || this.observer.append(event.delta)
    }
    if (!fields(response) || response.id !== this.responseId || !Array.isArray(response.output)) return false
    if (type === 'response.failed' && response.status === 'failed' && !response.output.length &&
        fields(response.error) && response.error.code === 'unavailable') {
      this.status = 'failed'
      return true
    }
    const [item] = response.output
    if (type !== 'response.completed' || response.status !== 'completed' || response.error !== undefined ||
        response.output.length !== 1 || !fields(item) || item.type !== 'message' || item.role !== 'assistant' ||
        !Array.isArray(item.content) || item.content.length !== 1 || !this.text.trim()) return false
    const [part] = item.content
    if (!fields(part) || part.type !== 'output_text' || part.text !== this.text) return false
    this.status = 'completed'
    return true
  }

  finish(): Result {
    if (!this.done) return { kind: 'unknown' }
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
