import { ChatSession } from './session'

type ChatTurn = NonNullable<ReturnType<ChatSession['send']>>

// A current ordinary chat capability is supplied by the app's verified owner.
// It is not an endpoint, credential or billing contract.
export interface ChatCapability {
  readonly userId: string
  readonly accountRevision: number
  dispatch(turn: ChatTurn, changed: () => void): Promise<void>
}

export function currentChatCapability(capability: ChatCapability | undefined, userId: string | undefined, revision: number) {
  return userId && capability?.userId === userId && capability.accountRevision === revision ? capability : undefined
}

export class ChatAction {
  private readonly session = new ChatSession()
  visible = false
  private opening?: object

  constructor(private readonly capability: ChatCapability, private readonly changed: () => void) {}

  get messages() { return this.session.messages }
  get busy() { return this.session.busy }

  open(load?: () => Promise<void>) {
    if (this.visible || this.opening) return
    if (!load) { this.show(); return }
    const attempt = {}
    this.opening = attempt
    return this.openLoaded(attempt, load)
  }

  private async openLoaded(attempt: object, load: () => Promise<void>) {
    try {
      await load()
      if (this.opening === attempt) this.show()
    } catch {
      // A failed lazy panel is not an open conversation. A subsequent
      // explicit click may ask the loader again.
    } finally {
      if (this.opening === attempt) this.opening = undefined
    }
  }

  private show() {
    this.session.open(this.capability.userId)
    this.visible = true
    this.changed()
  }

  close() {
    this.opening = undefined
    this.visible = false
    this.session.close()
    this.changed()
  }

  stop() {
    this.session.stop()
    this.changed()
  }

  reset() {
    this.session.reset()
    this.changed()
  }

  async send(text: string) {
    if (!this.visible) return
    const turn = this.session.send(text)
    if (!turn) return
    this.changed()
    try {
      await this.capability.dispatch(turn, this.changed)
    } catch {
      // The transport owns its error and settlement contract.
    } finally {
      // A transport that ends without an accepted terminal cannot leave a
      // busy or partial turn. A stale turn cannot clear the next one.
      turn.fail()
      this.changed()
    }
  }
}
