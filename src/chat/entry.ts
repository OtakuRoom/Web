import { ChatSession, oversizedPrompt } from './session'
import type { ChatMessage } from './history'
import { waitFor } from '../network/abort-scope'
import type { PersonalScope } from '../account/personalScope'

export interface ChatObserver {
  // Call immediately before the first possible external effect. False on
  // any callback means the adapter must stop without starting further work.
  dispatched(): boolean
  accepted(): boolean
  append(delta: string): boolean
}

// This interface allows no billable operations. A paid adapter needs an
// account-owned settlement contract that survives the dialog and its signals.
export interface ChatCapability {
  readonly owner: PersonalScope
  readonly accountRevision: number
  readonly signal: AbortSignal
  dispatch(
    request: { readonly context: readonly ChatMessage[] },
    observer: ChatObserver,
    signal: AbortSignal,
  ): Promise<{ kind: 'completed'; text: string } | { kind: 'refused' | 'failed' | 'unknown' }>
}

export type ChatNotice = 'tooLong' | 'unsent' | 'refused' | 'incomplete' | 'unknown'

export function currentChatCapability(
  capability: ChatCapability | undefined, owner: PersonalScope | undefined, userId: string | undefined, revision: number,
) {
  return userId && owner?.kind === 'account' && owner.key === userId && capability?.owner === owner &&
    capability.accountRevision === revision && !capability.signal.aborted
    ? capability : undefined
}

interface Attempt {
  phase: 'preparing' | 'dispatched' | 'accepted'
}

export class ChatAction {
  private readonly session = new ChatSession()
  visible = false
  openFailed = false
  notice?: ChatNotice
  restore?: { text: string }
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
    if (active && active.phase !== 'preparing') this.notice = 'unknown'
  }

  stop() {
    this.interrupt()
    this.session.stop()
    this.changed()
  }

  reset() {
    this.restore = undefined
    this.notice = undefined
    this.interrupt()
    this.session.reset()
    this.changed()
  }

  async send(text: string) {
    if (!this.visible || this.disposed || this.capability.signal.aborted || this.busy) return
    if (oversizedPrompt(text.trim())) {
      this.notice = 'tooLong'
      this.changed()
      return
    }
    const turn = this.session.send(text)
    if (!turn) return
    const attempt: Attempt = { phase: 'preparing' }
    this.attempt = attempt
    this.notice = undefined
    this.restore = undefined
    this.changed()
    const current = () => this.attempt === attempt && !this.disposed && !this.capability.signal.aborted
    const fail = (notice: ChatNotice) => {
      if (!current()) return false
      this.attempt = undefined
      this.notice = notice
      if (notice === 'unsent' || notice === 'refused') this.restore = { text }
      turn.fail()
      this.changed()
      return false
    }
    // The adapter must also observe the turn signal. Deadlines end local
    // waiting even if its completion is delayed after cancellation.
    const timeout = () => fail(attempt.phase === 'preparing' ? 'unsent' : 'unknown')
    const deadline = setTimeout(timeout, 300_000)
    let idle = setTimeout(timeout, 30_000)
    function received() {
      clearTimeout(idle)
      idle = setTimeout(timeout, 45_000)
    }
    const observer: ChatObserver = {
      dispatched: () => {
        if (!current()) return false
        if (attempt.phase !== 'preparing') return fail('unknown')
        attempt.phase = 'dispatched'
        return true
      },
      accepted: () => {
        if (!current()) return false
        if (attempt.phase !== 'dispatched') return fail('unknown')
        attempt.phase = 'accepted'
        received()
        return true
      },
      append: delta => {
        if (!current()) return false
        if (attempt.phase !== 'accepted') return fail('unknown')
        if (delta === '') return true
        if (!turn.append(delta)) return fail('unknown')
        received()
        this.changed()
        return true
      },
    }
    let result: Awaited<ReturnType<ChatCapability['dispatch']>>
    try {
      if (!current()) return
      const pending = this.capability.dispatch({ context: turn.context }, observer, turn.signal)
      result = await waitFor(pending, turn.signal)
    } catch {
      // A transport exception cannot prove refusal after the dispatch point.
      // Never pass raw errors (which may contain private text) to the view.
      fail(attempt.phase === 'preparing' ? 'unsent' : 'unknown')
      return
    } finally {
      clearTimeout(deadline)
      clearTimeout(idle)
    }
    if (!current()) return
    if (result?.kind === 'completed' && attempt.phase === 'accepted' &&
        typeof result.text === 'string' && turn.complete(result.text)) {
      this.attempt = undefined
      this.changed()
    } else if (result?.kind === 'refused' && attempt.phase !== 'accepted') {
      fail('refused')
    } else if (result?.kind === 'failed') {
      fail(attempt.phase === 'preparing' ? 'unsent' : 'incomplete')
    } else {
      fail('unknown')
    }
  }
}
