<script setup lang="ts">
import { nextTick, onBeforeUnmount, ref, shallowRef, watch, watchEffect } from 'vue'
import { accountRevision } from '../account/browser'
import { personalScope } from '../account/personalScope'
import { sourceCatalogRevision } from '../app/runtime'
import { languageTag, t } from '../locales'
import { abortScope, waitFor } from '../network/abort-scope'
import Icon from '../ui/Icon.vue'
import Sheet from '../ui/Sheet.vue'
import { forgetPublication } from '../catalog/snapshots'
import { previousEdition, verifyEdition, type EditionOffer, type FollowChoice } from './edition'
import { labels } from './labels'
import { inScope, waiting } from './scope'
import { editFavorite, favoriteSource, favorites, sameFavorite, type FavoriteEdit, type FavoriteEntry } from './storage'

const props = defineProps<{
  announceAdd?: boolean
  current?: () => boolean
  offer?: (path: string) => EditionOffer | undefined
}>()
const emit = defineEmits<{ changed: [edit: FavoriteEdit]; undoing: []; invalid: [before: FavoriteEntry, signedPath: string] }>()
type Change = FavoriteEdit & { signedPath?: string }
const confirmation = shallowRef<EditionOffer & { before: FavoriteEntry }>()
const busy = ref(false)
type Message = 'conflict' | 'saveFailed' | 'changedEdition' | 'removedFavorite' | 'addedFavorite' | 'saved' | 'checking' | 'saving'
const notice = shallowRef<{ message: Message; retry?: Change; undo?: Change; updating?: boolean }>()
const panel = ref<HTMLElement>()
let trigger: HTMLButtonElement | undefined
let controller: AbortController | undefined

// The dialog cannot return focus to a disabled offer. Keep Stop and Retry
// reachable, but leave focus alone if the reader has moved on.
watch(notice, value => {
  if (!trigger?.isConnected || !value || (!busy.value && !value.retry)) return
  if (document.activeElement === document.body || panel.value?.contains(document.activeElement)) {
    panel.value?.querySelector('button')?.focus({ preventScroll: true })
  }
}, { flush: 'post' })

watch(notice, (current, _, cleanup) => {
  if (current?.message !== 'addedFavorite') return
  const timer = window.setTimeout(() => { notice.value = undefined }, 3_000)
  cleanup(() => window.clearTimeout(timer))
})

function stop() {
  controller?.abort()
  controller = undefined
  trigger = undefined
  confirmation.value = undefined
  notice.value = undefined
  busy.value = false
}
async function dismiss() {
  const button = trigger
  stop()
  await nextTick()
  if (button?.isConnected && document.activeElement === document.body) button.focus({ preventScroll: true })
}
// A newer signed head suspends access before the catalog revision can change.
// Discard the confirmation and abort any edit even if the same sources return.
watch([accountRevision, personalScope, () => sourceCatalogRevision.value, waiting], stop, { flush: 'sync' })
watch(() => props.current?.(), valid => {
  if (valid !== false) return
  const updating = notice.value?.message === 'checking' || notice.value?.updating
  stop()
  if (updating && !waiting.value) notice.value = { message: 'changedEdition' }
}, { flush: 'sync' })
// A watchlist check retires the previous offers before its first await.
function currentEdit({ before, after, signedPath }: Change) {
  if (!before || !after) return true
  const saved = previousEdition(after)
  if (!saved || !sameFavorite(saved, before)) return false
  if (!props.offer) return true
  const offer = props.offer(before.path)
  return !!offer && offer.signedPath === signedPath && offer.after === after
}
watchEffect(() => {
  if (confirmation.value && !currentEdit(confirmation.value)) confirmation.value = undefined
  const retry = notice.value?.retry
  if (retry && !currentEdit(retry)) notice.value = undefined
})
onBeforeUnmount(stop)

function choose(next: FollowChoice, entry: FavoriteEntry, signedPath: string) {
  if (next.action === 'update') confirm(next.saved, { after: entry, signedPath })
  else if (next.action === 'remove') void apply({ before: next.saved })
  else if (next.action === 'add') void apply({ after: entry })
}

function confirm(before: FavoriteEntry, offer: EditionOffer, button?: HTMLButtonElement) {
  if (!personalScope.value || busy.value || waiting.value || props.current?.() === false) return
  trigger = button
  notice.value = undefined
  confirmation.value = { before, ...offer }
}

async function apply(edit: Change, button?: HTMLButtonElement) {
  if (!personalScope.value || busy.value || waiting.value || props.current?.() === false || !currentEdit(edit)) return
  if (button) trigger = button
  confirmation.value = undefined
  notice.value = undefined
  const request = new AbortController()
  controller = request
  const { signal, dispose } = abortScope(60_000, request.signal)
  if (edit.index !== undefined) emit('undoing')
  const { before, after, signedPath } = edit
  const updating = !!before && !!after
  const index = before ? favorites.value.findIndex(item => sameFavorite(item, before)) : -1
  busy.value = true
  let delay: number | undefined
  try {
    if (updating) {
      notice.value = { message: 'checking' }
      const ok = signedPath && await waitFor(verifyEdition(before, { after, signedPath }, signal), signal)
      if (request.signal.aborted) return
      if (!ok) {
        const name = favoriteSource(before)
        if (name && signedPath) {
          forgetPublication(name, signedPath)
          emit('invalid', before, signedPath)
        }
        notice.value = { message: 'changedEdition' }
        return
      }
    }
    delay = window.setTimeout(() => {
      if (!request.signal.aborted) notice.value = { message: 'saving', updating }
    }, 350)
    const result = await editFavorite(edit, path =>
      !waiting.value && inScope(path) && props.current?.() !== false && currentEdit(edit), signal)
    if (request.signal.aborted) return
    notice.value = undefined
    if (result === 'storage') notice.value = { message: 'saveFailed', retry: edit }
    else if (result === 'conflict') notice.value = { message: 'conflict' }
    else {
      // Undo can restore a removed link. Reversing a confirmed replacement
      // would switch editions without a fresh check.
      if (result === 'saved' && before && !after) {
        notice.value = { message: 'removedFavorite', undo: { after: before, index } }
      } else if (updating) notice.value = { message: 'saved' }
      else if (props.announceAdd && after) notice.value = { message: 'addedFavorite' }
      emit('changed', edit)
    }
  } catch {
    if (!request.signal.aborted) notice.value = { message: 'changedEdition', retry: edit }
  } finally {
    window.clearTimeout(delay)
    dispose()
    if (request === controller) {
      controller = undefined
      busy.value = false
    }
  }
}
defineExpose({ apply, confirm, choose, busy })
</script>

<template>
  <Sheet v-if="confirmation" data-back-layer="cancel-and-traverse" :title="labels.update" @close="confirmation = undefined">
    <div class="stack">
      <div v-for="entry in [confirmation.before, confirmation.after]" :key="entry.path" class="edition">
        <strong dir="auto">{{ entry.title }}</strong>
        <span translate="no">v{{ entry.album?.version.toLocaleString(languageTag, { useGrouping: false }) }}</span>
      </div>
      <p>{{ labels.hint }}</p>
      <dl>
        <dt>{{ labels.publisher }}</dt>
        <dd translate="no">{{ confirmation.after.album?.signer }}</dd>
        <dt>{{ labels.identifier }}</dt>
        <dd translate="no">{{ confirmation.after.album?.identity }}</dd>
        <dt>{{ t.source }}</dt>
        <dd translate="no">{{ favoriteSource(confirmation.after) }}</dd>
      </dl>
    </div>
    <template #actions>
      <button class="button" autofocus @click="confirmation = undefined">{{ t.cancel }}</button>
      <button class="button primary" data-intent="confirm-update" :disabled="waiting || busy" @click="apply(confirmation)">{{ labels.update }}</button>
    </template>
  </Sheet>
  <Teleport to="body">
    <div v-if="notice" ref="panel" class="favorite-notice card row" role="status">
      <span v-if="busy" class="spinner" />
      <span>{{ labels[notice.message] }}</span>
      <button v-if="notice.retry || notice.undo" class="button" :disabled="waiting || busy"
              @click="apply((notice.retry || notice.undo)!)">{{ notice.retry ? t.retry : labels.undo }}</button>
      <button v-if="notice.message !== 'addedFavorite'" class="icon-button" :aria-label="busy ? labels.stop : t.close" @click="dismiss">
        <Icon :name="busy ? 'stop' : 'close'" :size="20" />
      </button>
    </div>
  </Teleport>
</template>

<style scoped>
.favorite-notice {
  position: fixed;
  z-index: 30;
  inset-inline: var(--rail) 0;
  margin: auto;
  bottom: calc(var(--bottom-height) + 12px);
  max-width: calc(100% - var(--rail) - 24px);
  width: fit-content;
  padding: 6px 6px 6px 14px;
  box-shadow: var(--shadow);
  font-size: .94rem;
}
.favorite-notice button, .spinner { flex: none }
.edition { display: flex; justify-content: space-between; align-items: baseline; gap: 8px }
.edition + .edition { color: var(--primary) }
.edition span { flex: none; font-variant-numeric: tabular-nums }
dt { color: var(--muted); font-size: .9rem }
dd { font: .85rem/1.4 ui-monospace, monospace; margin-bottom: 8px; unicode-bidi: isolate }
</style>
