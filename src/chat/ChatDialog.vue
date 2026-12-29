<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { t, useLabels } from '../locales'
import { sanitizeReadingText } from '../reader/text'
import Icon from '../ui/Icon.vue'
import Sheet from '../ui/Sheet.vue'

interface ChatMessage {
  id: string
  role: 'user' | 'assistant'
  text: string
}

const props = defineProps<{ messages: readonly ChatMessage[]; busy: boolean }>()
const emit = defineEmits<{ send: [text: string]; stop: []; reset: []; close: [] }>()
const labels = useLabels({
  title: ['AI 对话', 'AI 對話', 'AI Chat', 'AI チャット'],
  message: ['消息', '訊息', 'Message', 'メッセージ'],
  send: ['发送', '傳送', 'Send', '送信'],
  stop: ['停止', '停止', 'Stop', '停止'],
})
const draft = ref('')
const input = ref<HTMLTextAreaElement>()
const transcript = ref<HTMLElement>()
let following = true

function markdown(text: string) {
  try { return sanitizeReadingText(text, 'text/markdown') }
  catch { return undefined } // An unsupported sanitizer never enables HTML rendering.
}

const rows = computed(() => props.messages.map(message => ({
  ...message, html: message.role === 'assistant' ? markdown(message.text) : undefined,
})))

function bottom() {
  const el = transcript.value
  if (el && following) el.scrollTop = el.scrollHeight
}

function scrolled() {
  const el = transcript.value
  if (el) following = el.scrollHeight - el.scrollTop - el.clientHeight <= 24
}

// The dialog owns only presentation and its in-memory draft. Its owner
// supplies message snapshots and handles authorization, cancellation and settlement.
function send() {
  const text = draft.value.trim()
  if (props.busy || !text) return
  draft.value = ''
  following = true
  emit('send', text)
  input.value?.focus({ preventScroll: true })
}

function stop() {
  if (props.busy) emit('stop')
  input.value?.focus({ preventScroll: true })
}

function reset() {
  draft.value = ''
  following = true
  emit('reset')
  input.value?.focus({ preventScroll: true })
}

watch(rows, bottom, { flush: 'post' })
onMounted(bottom)
</script>

<template>
  <Sheet :title="labels.title" wide @close="emit('close')">
    <section class="chat-dialog">
      <div ref="transcript" class="chat-log" role="log" :aria-busy="busy" @scroll="scrolled">
        <div v-for="message in rows" :key="message.id" class="chat-message" :class="message.role">
          <div v-if="message.html !== undefined" class="markdown" v-html="message.html" />
          <div v-else class="plain">{{ message.text }}</div>
        </div>
      </div>
      <form class="composer" @submit.prevent="send">
        <textarea ref="input" v-model="draft" class="field" rows="2" autofocus
                  :aria-label="labels.message" :placeholder="labels.message" />
        <div class="spread">
          <button type="button" class="button" @click="reset"><Icon name="trash" :size="18" />{{ t.clear }}</button>
          <button v-if="busy" type="button" class="button primary" @click="stop">
            <Icon name="stop" :size="18" />{{ labels.stop }}
          </button>
          <button v-else type="submit" class="button primary" :disabled="!draft.trim()">
            <Icon name="forward" :size="18" />{{ labels.send }}
          </button>
        </div>
      </form>
    </section>
  </Sheet>
</template>

<style scoped>
.chat-dialog, .composer { display: grid; grid-template-columns: minmax(0, 1fr); gap: 10px }
.chat-log {
  display: flex;
  flex-direction: column;
  gap: 12px;
  min-height: min(28dvh, 220px);
  max-height: min(52dvh, 440px);
  overflow: auto;
  overscroll-behavior: contain;
}
.chat-message { min-width: 0; max-width: 100%; overflow-wrap: anywhere; padding: 10px 12px; border-radius: 12px }
.chat-message.user { align-self: flex-end; max-width: 88%; background: var(--tonal); color: var(--on-tonal) }
.chat-message.assistant { align-self: flex-start; background: var(--bg) }
.plain { white-space: pre-wrap }
.markdown :deep(:first-child) { margin-top: 0 }
.markdown :deep(:last-child) { margin-bottom: 0 }
.markdown :deep(pre) { max-width: 100%; overflow: auto; white-space: pre }
.markdown :deep(table) { max-width: 100%; table-layout: fixed; overflow-wrap: anywhere }
.composer textarea { resize: vertical; max-height: 120px }
.composer button { display: inline-flex; align-items: center; gap: 6px }
</style>
