import { createApp, h, ref, shallowRef } from 'vue'
import ChatDialog from '../../src/chat/ChatDialog.vue'
import { ChatSession } from '../../src/chat/session'
import '../../src/ui/base.css'

const session = new ChatSession()
const open = ref(false)
const owner = ref<'fixture-a' | 'fixture-b'>('fixture-a')

// Prepare one completed exchange using the real local state owner.
session.open(owner.value)
const seed = session.send('<b>literal user text</b>')!
seed.append('**Safe Markdown** and `code`\n\n[External link](https://example.invalid/)\n\n<img src="/_chat-must-not-fetch.png" onerror="window.chatMarkupExecuted=true"><script>window.chatMarkupExecuted=true</script>')
seed.complete()
session.close()

const view = shallowRef({ messages: session.messages, busy: session.busy })
const events: string[] = []
let latest: ReturnType<ChatSession['send']>
function refresh() {
  view.value = { messages: session.messages, busy: session.busy }
}

// Test-only wiring to the real local state owner. No account, transport or
// billing adapter exists here; the fixture owner is an opaque synthetic value.
createApp({
  setup: () => () => h('div', [
    h('button', { class: 'button', onClick: () => {
      session.open(owner.value); refresh(); open.value = true
    } }, 'Open chat fixture'),
    open.value && h(ChatDialog, {
      key: owner.value, messages: view.value.messages, busy: view.value.busy,
      onSend: (text: string) => {
        latest = session.send(text)
        if (latest) events.push('send:' + text)
        refresh()
      },
      onStop: () => { events.push('stop'); session.stop(); refresh() },
      onReset: () => { events.push('reset'); session.reset(); refresh() },
      onClose: () => { events.push('close'); session.close(); open.value = false; refresh() },
    }),
  ]),
}).mount('#chat-test')

Object.assign(window, { chatUiHarness: {
  events: () => [...events],
  reply(text: string) {
    const appended = latest?.append(text) ?? false
    const completed = latest?.complete(text) ?? false
    refresh()
    return { appended, completed }
  },
  switchOwner(next: 'fixture-a' | 'fixture-b') {
    owner.value = next
    session.open(next)
    refresh()
  },
} })
