import { ChatSession, oversizedPrompt } from './session'
import type { ChatMessage } from './history'
import { waitFor } from '../network/abort-scope'
import type { ChatRefusal } from '../account/session'
import type { PersonalScope } from '../account/personalScope'

export type ChatReceipt = { cost: number; dayCount: number }
export type ChatDraft = { text: string; price?: number }

export interface ChatObserver {
  // Call immediately before the first possible external effect. False on
  // any callback means the adapter must stop without starting further work.
  dispatched(): boolean
  accepted(receipt?: ChatReceipt): boolean
  append(delta: string): boolean
}

// Only an explicit confirmation of the restored draft can raise its cost cap.
// The account owns the admission receipt even if the view has stopped waiting.
export interface ChatCapability {
  readonly owner: PersonalScope
  readonly accountRevision: number
  readonly signal: AbortSignal
  dispatch(
    request: { readonly context: readonly ChatMessage[]; readonly maxCoinCost: number },
    observer: ChatObserver,
    signal: AbortSignal,
  ): Promise<{ kind: 'completed'; text: string } | { kind: 'refused'; reason?: ChatRefusal; price?: number } | { kind: 'failed' | 'unknown' }>
}

export type ChatNotice = 'tooLong' | 'unsent' | ChatRefusal | 'incomplete' | 'unknown' | 'chargeUnknown'

export function currentChatCapability(
  capability: ChatCapability | undefined, owner: PersonalScope | undefined, userId: string | undefined, revision: number,
) {
  return userId && owner?.kind === 'account' && owner.key === userId && capability?.owner === owner &&
    capability.accountRevision === revision && !capability.signal.aborted
    ? capability : undefined
}

interface Attempt {
  paid: boolean
  phase: 'preparing' | 'dispatched' | 'accepted'
}

export class ChatAction {
  private readonly session = new ChatSession()
  visible = false
  openFailed = false
  notice?: ChatNotice
  restore?: ChatDraft
  receipt?: ChatReceipt
  private opening?: object
  private attempt?: Attempt
  private disposed = false

  constructor(private readonly capability: ChatCapability, private readonly changed: () => void) {
    capability.signal.addEventListener('abort', this.dispose, { once: true })
  }

  get messages() { return this.session.messages }
  get busy() { return this.session.busy }

  async open(load?: () => Promise<void>) {
    if (this.disposed || this.capability.signal.aborted || this.visible || this.opening) return
    const attempt = {}
    this.opening = attempt
    if (this.openFailed) {
      this.openFailed = false
      this.changed()
    }
    try {
      if (load) await load()
      if (this.opening !== attempt) return
    } catch {
      // The dialog never mounted. Only the initiating Shell can report the
      // failure, and a retired attempt must not prompt a new owner to retry.
      if (this.opening === attempt) {
        this.openFailed = true
        this.changed()
      }
      return
    } finally {
      if (this.opening === attempt) this.opening = undefined
    }
    if (this.disposed || this.capability.signal.aborted) return
    this.session.open(this.capability.owner.key)
    this.visible = true
    this.changed()
  }

  dispose = () => {
    if (this.disposed) return
    this.disposed = true
    this.capability.signal.removeEventListener('abort', this.dispose)
    this.opening = undefined
    this.openFailed = false
    this.attempt = undefined
    this.restore = undefined
    this.receipt = undefined
    this.notice = undefined
    this.visible = false
    this.session.dispose()
    this.changed()
  }

  close() {
    this.opening = undefined
    this.openFailed = false
    this.visible = false
    this.restore = undefined
    this.interrupt()
    this.session.close()
    this.changed()
  }

  private interrupt() {
    const active = this.attempt
    this.attempt = undefined
    if (active && active.phase !== 'preparing') {
      this.notice = active.paid && !this.receipt ? 'chargeUnknown' : 'unknown'
    }
  }

  stop() {
    this.interrupt()
    this.session.stop()
    this.changed()
  }

  reset() {
    if (!this.busy) this.receipt = undefined
    this.restore = undefined
    this.notice = undefined
    this.interrupt()
    this.session.reset()
    this.changed()
  }

  async send(text: string, maxCoinCost = 0) {
    if (maxCoinCost !== 0 && (this.restore?.price !== maxCoinCost || this.restore.text !== text)) return
    if (!this.visible || this.disposed || this.capability.signal.aborted || this.busy) return
    if (oversizedPrompt(text.trim())) {
      this.notice = 'tooLong'
      this.changed()
      return
    }
    const turn = this.session.send(text)
    if (!turn) return
    const attempt: Attempt = { phase: 'preparing', paid: maxCoinCost > 0 }
    this.attempt = attempt
    this.receipt = undefined
    this.notice = undefined
    this.restore = undefined
    this.changed()
    const current = () => this.attempt === attempt && !this.disposed && !this.capability.signal.aborted
    const fail = (notice: ChatNotice, price?: number) => {
      if (!current()) return false
      this.attempt = undefined
      this.notice = notice === 'unknown' && attempt.paid && !this.receipt ? 'chargeUnknown' : notice
      if (notice !== 'unknown' && notice !== 'incomplete') this.restore = { text, price }
      turn.fail()
      this.changed()
      return false
    }
    // The agent can spend up to 240 seconds working silently. After admission,
    // only the absolute deadline bounds the stream, including its final marker.
    const timeout = () => fail(attempt.phase === 'preparing' ? 'unsent' : 'unknown')
    const deadline = setTimeout(timeout, 300_000)
    const admissionDeadline = setTimeout(timeout, 30_000)
    const observer: ChatObserver = {
      dispatched: () => {
        if (!current()) return false
        if (attempt.phase !== 'preparing') return fail('unknown')
        attempt.phase = 'dispatched'
        return true
      },
      accepted: receipt => {
        if (!current()) return false
        if (attempt.phase !== 'dispatched') return fail('unknown')
        attempt.phase = 'accepted'
        clearTimeout(admissionDeadline)
        this.receipt = receipt
        this.changed()
        return true
      },
      append: delta => {
        if (!current()) return false
        if (attempt.phase !== 'accepted') return fail('unknown')
        if (delta === '') return true
        if (!turn.append(delta)) return fail('unknown')
        this.changed()
        return true
      },
    }
    let result: Awaited<ReturnType<ChatCapability['dispatch']>>
    try {
      if (!current()) return
      const pending = this.capability.dispatch({ context: turn.context, maxCoinCost }, observer, turn.signal)
      result = await waitFor(pending, turn.signal)
    } catch {
      // A transport exception cannot prove refusal after the dispatch point.
      // Never pass raw errors (which may contain private text) to the view.
      fail(attempt.phase === 'preparing' ? 'unsent' : 'unknown')
      return
    } finally {
      clearTimeout(deadline)
      clearTimeout(admissionDeadline)
    }
    if (!current()) return
    if (result?.kind === 'completed' && attempt.phase === 'accepted' &&
        typeof result.text === 'string' && turn.complete(result.text)) {
      this.attempt = undefined
      this.changed()
    } else if (result?.kind === 'refused' && attempt.phase !== 'accepted') {
      fail(result.reason ?? 'refused', result.price)
    } else if (result?.kind === 'failed') {
      fail(attempt.phase === 'preparing' ? 'unsent' : 'incomplete')
    } else {
      fail('unknown')
    }
  }
}
