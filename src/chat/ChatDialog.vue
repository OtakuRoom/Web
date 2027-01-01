<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { t, useLabels } from '../locales'
import { sanitizeReadingText } from '../reader/text'
import Icon from '../ui/Icon.vue'
import Sheet from '../ui/Sheet.vue'
import type { ChatMessage } from './history'
import type { ChatDraft, ChatNotice, ChatReceipt } from './entry'
import { oversizedPrompt } from './session'

const props = defineProps<{
  messages: readonly ChatMessage[]
  busy: boolean
  notice?: ChatNotice
  restore?: ChatDraft
  receipt?: ChatReceipt
}>()
const emit = defineEmits<{ send: [text: string, price?: number]; stop: []; reset: []; close: [] }>()
const labels = useLabels({
  title: ['AI 对话', 'AI 對話', 'AI Chat', 'AI チャット'],
  message: ['消息', '訊息', 'Message', 'メッセージ'],
  send: ['发送', '傳送', 'Send', '送信'],
  stop: ['停止', '停止', 'Stop', '停止'],
  tooLong: ['消息过长，请缩短后发送。', '訊息過長，請縮短後傳送。', 'Shorten your message before sending.', 'メッセージを短くしてください。'],
  unsent: ['消息未发出，请稍后再试。', '訊息未送出，請稍後再試。', 'Message not sent. Try again later.', '送信できませんでした。後でもう一度お試しください。'],
  payment: ['免费次数已用完，上一条消息未受理，未扣费。', '免費次數已用完，上一則訊息未受理，未扣費。', 'No free turns left. The previous message was declined. No coins were charged.', '無料回数を使い切りました。前のメッセージは受け付けられず、課金されていません。'],
  chargeTerms: ['确认后，受理时立即扣费，停止或断线不退费。', '確認後，受理時立即扣費，停止或斷線不退費。', 'Charged on acceptance, even if stopped or disconnected.', '確認後、受付時に課金され、停止・切断しても返金されません。'],
  pay: ['确认发送，最多扣', '確認傳送，最多扣', 'Send for up to', '送信する（上限）'],
  insufficient: ['金币不足。', '金幣不足。', 'Not enough coins.', 'コインが足りません。'],
  limit: ['已达到今日对话上限。', '已達今日對話上限。', 'Daily chat limit reached.', '本日のチャット上限に達しました。'],
  busy: ['已有对话进行中，请稍后再试。', '已有對話進行中，請稍後再試。', 'Another reply is in progress. Try later.', '返信中です。しばらくお待ちください。'],
  charged: ['本轮已扣', '本輪已扣', 'Charged this turn', '今回の消費'],
  free: ['本轮免费', '本輪免費', 'Free turn', '今回は無料'],
  today: ['今日已用次数', '今日已用次數', 'Turns today', '本日の利用回数'],
  chargeUnknown: ['可能已扣费，请勿重复发送。', '可能已扣費，請勿重複傳送。', 'You may have been charged. Do not resend.', '課金された可能性があります。再送しないでください。'],
  refused: ['请求被拒绝，请检查使用权限。', '請求遭拒，請檢查使用權限。', 'Request declined. Check your access.', 'リクエストが拒否されました。利用権限をご確認ください。'],
  incomplete: ['回复未完成，未保存本轮对话。', '回覆未完成，未儲存本輪對話。', 'The reply was incomplete. This exchange was not saved.', '返信が未完了のため、このやり取りは保存されませんでした。'],
  unknown: ['无法确认请求结果，请勿重复发送。', '無法確認請求結果，請勿重複傳送。', 'The outcome is unknown. Avoid sending the same message again.', '処理結果を確認できません。同じメッセージの再送はお控えください。'],
})
const draft = ref('')
const input = ref<HTMLTextAreaElement>()
const transcript = ref<HTMLElement>()
let following = true

function markdown(text: string) {
  // Bound Markdown expansion and parsing. Long replies stay readable as text.
  if (text.length > 32 * 1024) return
  try {
    const html = sanitizeReadingText(text, 'text/markdown')
    return html.length <= 64 * 1024 ? html : undefined
  } catch {
    // Any parsing or sanitizing error leaves only Vue's escaped plain text.
    return undefined
  }
}

// Stream plain text. Parse only completed answers, once per retained row.
let rendered = new Map<string, { text: string; html?: string }>()
const rows = computed(() => {
  const next: typeof rendered = new Map()
  const result = props.messages.map(message => {
    let html: string | undefined
    if (message.role === 'assistant' && !message.partial) {
      const previous = rendered.get(message.id)
      html = previous?.text === message.text ? previous.html : markdown(message.text)
      next.set(message.id, { text: message.text, html })
    }
    return { ...message, html }
  })
  rendered = next
  return result
})
const tooLong = computed(() => oversizedPrompt(draft.value.trim()))
const price = ref<number>()
let editedSinceSend = false
watch(() => props.restore, value => {
  price.value = undefined
  if (value && !editedSinceSend && !draft.value) {
    draft.value = value.text
    price.value = value.price
  }
})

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
function send(cost = 0) {
  const text = draft.value.trim()
  if (props.busy || !text || tooLong.value || cost !== (price.value ?? 0)) return
  price.value = undefined
  editedSinceSend = false
  draft.value = ''
  following = true
  emit('send', text, cost)
  input.value?.focus({ preventScroll: true })
}

function stop() {
  if (props.busy) emit('stop')
  input.value?.focus({ preventScroll: true })
}

function reset() {
  price.value = undefined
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
      <form class="composer" @submit.prevent="send()">
        <p v-if="receipt" role="status">
          {{ receipt.cost ? [labels.charged, receipt.cost, t.coins].join(' ') : labels.free }} · {{ labels.today }} {{ receipt.dayCount }}
        </p>
        <p v-if="notice" role="status">
          {{ labels[notice] }} <span v-if="price">{{ labels.chargeTerms }}</span>
        </p>
        <p v-if="tooLong && notice !== 'tooLong'" role="status">{{ labels.tooLong }}</p>
        <textarea ref="input" v-model="draft" class="field" rows="2" autofocus @input="editedSinceSend = true; price = undefined"
                  :aria-label="labels.message" :placeholder="labels.message" />
        <div class="spread">
          <button type="button" class="button" @click="reset"><Icon name="trash" :size="18" />{{ t.clear }}</button>
          <button v-if="busy" type="button" class="button primary" @click="stop">
            <Icon name="stop" :size="18" />{{ labels.stop }}
          </button>
          <button v-else-if="price" type="button" class="button primary" @click="send(price)">
            {{ labels.pay }} {{ price }} {{ t.coins }}
          </button>
          <button v-else type="submit" class="button primary" :disabled="!draft.trim() || tooLong">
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
.composer .spread { flex-wrap: wrap }
.composer textarea { resize: vertical; max-height: 120px }
.composer button { display: inline-flex; align-items: center; gap: 6px }
</style>
