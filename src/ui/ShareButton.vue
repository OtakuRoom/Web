<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { socialShareLinks, type PublicShareTarget } from '../app/links'
import { previewSourceNames } from '../app/runtime'
import { t, useLabels } from '../locales'
import Sheet from './Sheet.vue'
import Icon from './Icon.vue'

const props = defineProps<{ target: PublicShareTarget; compact?: boolean; title?: string }>()
const labels = useLabels({
  app: ['分享至其他应用', '分享到其他應用程式', 'Share with another app', '他のアプリで共有'],
  copy: ['复制链接', '複製連結', 'Copy link', 'リンクをコピー'],
  copied: ['链接已复制', '已複製連結', 'Link copied.', 'リンクをコピーしました'],
  manual: ['请手动复制链接', '請手動複製連結', 'Copy the link manually', 'リンクを選択してコピーしてください'],
})
const links = computed(() => socialShareLinks(props.target, previewSourceNames()))
const trigger = ref<HTMLButtonElement>()
const input = ref<HTMLInputElement>()
const opened = ref(false)
const supported = ref(false)
const status = ref<'pending' | 'manual' | 'copied'>()
let generation = 0

function close() {
  generation++
  opened.value = false
  status.value = undefined
}
watch(() => links.value?.url, close)

function show() {
  const data = links.value
  if (!data) return
  try {
    supported.value = !!navigator.share && (!navigator.canShare || navigator.canShare({ url: data.url }))
  } catch { supported.value = false }
  opened.value = true
}

async function send(method: 'app' | 'copy') {
  const url = links.value?.url
  if (!url || status.value === 'pending') return
  const own = ++generation
  status.value = 'pending'
  try {
    if (method === 'app') await navigator.share({ url })
    else await navigator.clipboard.writeText(url)
    if (own === generation) status.value = method === 'copy' ? 'copied' : undefined
  } catch (error) {
    if (own !== generation) return
    if (method === 'app' && error instanceof Error && error.name === 'AbortError') {
      status.value = undefined
      return
    }
    status.value = 'manual'
    await nextTick()
    if (own === generation) {
      input.value?.focus({ preventScroll: true })
      input.value?.select()
    }
  }
}
</script>

<template>
  <button v-if="links" ref="trigger" type="button" class="publication-share"
          :class="compact ? 'icon-button' : 'button'" :title="title ?? t.share" :aria-label="t.share"
          aria-haspopup="dialog" :aria-expanded="opened" @click="show">
    <Icon name="share" :size="21" /><span v-if="!compact">{{ t.share }}</span>
  </button>
  <Sheet v-if="opened && links" class="share-dialog" :title="t.share" :anchor="trigger" @close="close">
    <div class="share-methods">
      <button type="button" class="button tonal" autofocus :aria-disabled="status === 'pending'" @click="send('copy')">
        <Icon name="copy" :size="20" />{{ labels.copy }}
      </button>
      <button v-if="supported" type="button" class="button" :aria-disabled="status === 'pending'" @click="send('app')">
        <Icon name="external" :size="20" />{{ labels.app }}
      </button>
      <p v-if="status === 'copied'" role="status">{{ labels.copied }}</p>
      <label v-if="status === 'manual'">{{ labels.manual }}
        <input ref="input" type="url" readonly class="field" :value="links.url" @click="input?.select()">
      </label>
      <div class="social">
        <a v-for="[name, link] of [['X', links.x], ['Telegram', links.telegram], ['Facebook', links.facebook]]"
           :key="name" :href="link" target="_blank" rel="noopener noreferrer">{{ name }}</a>
      </div>
    </div>
  </Sheet>
</template>

<style scoped>
.share-methods { display: grid; gap: 8px }
.share-methods p { text-align: center; color: var(--muted) }
.social { display: flex; gap: 6px; justify-content: space-evenly; border-top: 1px solid var(--line); padding-top: 6px }
.social a { display: inline-flex; justify-content: center; align-items: center; min-height: 44px; min-width: 44px; padding-inline: 5px; font-weight: 600; color: var(--primary) }
.social a:hover { text-decoration: underline }
</style>
