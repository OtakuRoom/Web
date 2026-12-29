import { createApp, h, ref, shallowRef, watch } from 'vue'
import { createRouter, createWebHistory } from 'vue-router'
import { accountRevision, accountState } from '../../src/account/browser'
import { routes } from '../../src/app/routes'
import { trackNavigation } from '../../src/app/navigation'
import Shell from '../../src/app/Shell.vue'
import type { ChatCapability } from '../../src/chat/entry'
import '../../src/ui/base.css'

// The media fixture alone owns this synthetic capability. Production main.ts
// does not provide one and this module is never a production entry.
const enabled = ref(true)
const chat = shallowRef<ChatCapability>()
let calls = 0
let cancelled = 0
let finish: (() => void) | undefined
const dispatch: ChatCapability['dispatch'] = (turn, changed) => {
  calls++
  turn.append('First frame')
  changed()
  return new Promise<void>(resolve => {
    const settle = () => {
      turn.signal.removeEventListener('abort', abort)
      finish = undefined
      resolve()
    }
    const abort = () => { cancelled++; settle() }
    finish = () => {
      turn.append(' and complete')
      turn.complete()
      changed()
      settle()
    }
    if (turn.signal.aborted) abort()
    else turn.signal.addEventListener('abort', abort, { once: true })
  })
}
watch([enabled, accountState, accountRevision], ([available, account, revision]) => {
  if (!available || account.status !== 'signed-in') chat.value = undefined
  else if (chat.value?.userId !== account.userId || chat.value.accountRevision !== revision) {
    chat.value = { userId: account.userId, accountRevision: revision, dispatch }
  }
}, { immediate: true, flush: 'sync' })

const router = createRouter({ history: createWebHistory(), routes, strict: true })
trackNavigation(router)
const app = createApp({ setup: () => () => h(Shell, { chat: chat.value }) }).use(router)
void router.isReady().then(() => app.mount('#app'))
Object.assign(window, { chatShellFixture: {
  calls: () => calls,
  cancelled: () => cancelled,
  finish: () => finish?.(),
  disable: () => { enabled.value = false },
} })
