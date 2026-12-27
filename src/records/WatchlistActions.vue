<script setup lang="ts">
import { onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import { accountRevision } from '../account/browser'
import { sourceCatalogRevision } from '../app/runtime'
import { languageTag, t } from '../locales'
import { abortScope, waitFor } from '../network/abort-scope'
import Icon from '../ui/Icon.vue'
import Sheet from '../ui/Sheet.vue'
import { favoriteSource, verifyEdition } from './edition'
import { labels } from './labels'
import { inScope, waiting } from './scope'
import { editFavorite, favorites, sameFavorite, type FavoriteEdit, type FavoriteEntry } from './storage'

const emit = defineEmits<{ changed: [edit: FavoriteEdit] }>()
const confirmation = shallowRef<{ before: FavoriteEntry; after: FavoriteEntry }>()
const busy = ref(false)
type Message = 'conflict' | 'saveFailed' | 'changedEdition' | 'removedFavorite' | 'saved' | 'checking'
const notice = shallowRef<{ message: Message; retry?: FavoriteEdit; undo?: FavoriteEdit }>()
let controller: AbortController | undefined

function stop() {
  controller?.abort()
  controller = undefined
  confirmation.value = undefined
  notice.value = undefined
  busy.value = false
}
// A newer signed head suspends access before the catalog revision can change.
// Discard the confirmation and abort any edit even if the same sources return.
watch([accountRevision, () => sourceCatalogRevision.value, waiting], stop, { flush: 'sync' })
watch(favorites, rows => {
  const item = confirmation.value
  if (item && !rows.some(row => sameFavorite(row, item.before))) confirmation.value = undefined
})
onBeforeUnmount(stop)

function confirm(before: FavoriteEntry, after: FavoriteEntry) {
  if (busy.value || waiting.value) return
  notice.value = undefined
  confirmation.value = { before, after }
}

async function apply(edit: FavoriteEdit) {
  if (busy.value || waiting.value) return
  confirmation.value = undefined
  notice.value = undefined
  const request = new AbortController()
  controller = request
  const { signal, dispose } = abortScope(60_000, request.signal)
  const { before, after } = edit
  const updating = !!before && !!after
  const index = before ? favorites.value.findIndex(item => sameFavorite(item, before)) : -1
  busy.value = true
  try {
    if (updating) {
      notice.value = { message: 'checking' }
      const ok = await waitFor(verifyEdition(before, after, signal), signal)
      if (request.signal.aborted) return
      if (!ok) {
        notice.value = { message: 'changedEdition' }
        return
      }
    }
    const result = await editFavorite(edit, path => !waiting.value && inScope(path), signal)
    if (request.signal.aborted) return
    if (result === 'storage') notice.value = { message: 'saveFailed', retry: edit }
    else if (result === 'conflict') notice.value = { message: 'conflict' }
    else {
      if (result === 'saved' && before && !after) {
        notice.value = { message: 'removedFavorite', undo: { after: before, index } }
      } else notice.value = updating ? { message: 'saved' } : undefined
      emit('changed', edit)
    }
  } catch {
    if (!request.signal.aborted) notice.value = { message: 'changedEdition', retry: edit }
  } finally {
    dispose()
    if (request === controller) {
      controller = undefined
      busy.value = false
    }
  }
}
defineExpose({ apply, confirm, busy })
</script>

<template>
  <Sheet v-if="confirmation" :title="labels.update" @close="confirmation = undefined">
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
    <div v-if="notice" class="favorite-notice card row" role="status">
      <span v-if="busy" class="spinner" />
      <span>{{ labels[notice.message] }}</span>
      <button v-if="notice.retry || notice.undo" class="button" :disabled="waiting || busy"
              @click="apply((notice.retry || notice.undo)!)">{{ notice.retry ? t.retry : labels.undo }}</button>
      <button class="icon-button" :aria-label="busy ? labels.stop : t.close" @click="stop">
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
