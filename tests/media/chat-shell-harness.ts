import { createApp, h, ref, shallowRef, watch } from 'vue'
import { createRouter, createWebHistory } from 'vue-router'
import { accountRevision, accountState } from '../../src/account/browser'
import { personalScope, retirePersonalScope, setPersonalScope } from '../../src/account/personalScope'
import { routes } from '../../src/app/routes'
import { trackNavigation } from '../../src/app/navigation'
import Shell from '../../src/app/Shell.vue'
import type { ChatCapability } from '../../src/chat/entry'
import { readChatStream } from '../../src/chat/stream'
import { delta, headers, start, tail } from '../ui/chat-stream-fixture'
import '../../src/ui/base.css'

// The media fixture alone owns this synthetic capability. Production main.ts
// does not provide one and this module is never a production entry.
const enabled = ref(true)
const chat = shallowRef<ChatCapability>()
let calls = 0
let cancelled = 0
const encoder = new TextEncoder()
let stream: ReadableStreamDefaultController<Uint8Array>
function terminal() {
  stream.enqueue(encoder.encode(delta(' and complete') + tail('First frame and complete')))
}
let grant = new AbortController()
let failBeforeSend = false
const dispatch: ChatCapability['dispatch'] = (_, observer, signal) => {
  calls++
  if (failBeforeSend) {
    failBeforeSend = false
    return Promise.resolve({ kind: 'failed' })
  }
  if (!observer.dispatched() || !observer.accepted()) return Promise.resolve({ kind: 'unknown' })
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      stream = controller
      controller.enqueue(encoder.encode(start + delta('First frame')))
    },
    cancel() { cancelled++ },
  })
  return readChatStream(new Response(body, { headers }), observer, signal)
}
function issue() {
  const account = accountState.value
  const owner = personalScope.value
  if (!enabled.value || account.status !== 'signed-in' || owner?.kind !== 'account' || owner.key !== account.userId) chat.value = undefined
  else {
    grant = new AbortController()
    chat.value = { owner, accountRevision: accountRevision.value, signal: grant.signal, dispatch }
  }
}
watch([enabled, personalScope, accountRevision], () => {
  if (!enabled.value || !chat.value || chat.value.accountRevision !== accountRevision.value) issue()
}, { immediate: true, flush: 'sync' })

const router = createRouter({ history: createWebHistory(), routes, strict: true })
trackNavigation(router)
const app = createApp({ setup: () => () => h(Shell, { chat: chat.value }) }).use(router)
void router.isReady().then(() => app.mount('#app'))
Object.assign(window, { chatShellFixture: {
  issue,
  revoke: () => grant.abort(),
  unsent: () => { failBeforeSend = true },
  reconfirm() {
    const owner = personalScope.value!
    retirePersonalScope()
    setPersonalScope(owner.kind, owner.key)
    return cancelled
  },
  calls: () => calls,
  cancelled: () => cancelled,
  terminal,
  finish() { terminal(); stream.close() },
  corruptTail() { stream.enqueue(encoder.encode('data:')); stream.close() },
  disable: () => { enabled.value = false },
} })
