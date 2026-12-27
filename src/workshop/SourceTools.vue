<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import { sharedSource, parseShare } from '../app/links'
import { currentPolicy, loadSourceNames, type PublicationSource } from '../app/runtime'
import {
  addSource, customSources, fixedSources, moveSource, orderableSources, removeSource,
} from '../catalog/subscriptions'
import { t } from '../locales'
import Icon from '../ui/Icon.vue'
import Sheet from '../ui/Sheet.vue'
import { sourceLabels as labels } from './sourceLabels'

const props = defineProps<{ sources: readonly PublicationSource[] }>()
const opened = ref<'add' | 'manage'>()
const address = ref('')
const addButton = ref<HTMLButtonElement>()
const active = shallowRef<AbortController>()
const pending = computed(() => !!active.value)
const result = ref<'invalid' | 'blocked' | 'failure' | 'duplicate' | 'storage' | 'added' | 'removed' | 'changed' | 'saved'>()
const remove = ref<string>()
const saved = computed(() => customSources.value.filter(name => !currentPolicy.value?.official.includes(name)))
const visible = computed(() => orderableSources(saved.value, currentPolicy.value))
const title = (name: string) => props.sources.find(item => item.sourceName === name)?.name || name
const failed = computed(() => result.value && !['added', 'removed', 'saved'].includes(result.value))
let timer: ReturnType<typeof setTimeout> | undefined

function cancelEdit() {
  active.value?.abort()
  active.value = undefined
  result.value = undefined
  remove.value = undefined
}

function close() {
  cancelEdit()
  opened.value = undefined
  address.value = ''
}

async function edit(write: (signal: AbortSignal) => Promise<typeof result.value>) {
  if (pending.value || fixedSources.value) return
  clearTimeout(timer)
  const run = new AbortController()
  active.value = run
  result.value = undefined
  try {
    await loadSourceNames(run.signal, true)
    run.signal.throwIfAborted()
    const outcome = await write(run.signal)
    run.signal.throwIfAborted()
    if (outcome === 'added') close()
    if (outcome === 'removed') {
      remove.value = undefined
      if (!saved.value.length) {
        close()
        void nextTick(() => addButton.value?.focus({ preventScroll: true }))
      }
    }
    result.value = outcome
    if (!failed.value) timer = setTimeout(() => { result.value = undefined }, 3000)
  } catch {
    // Writes return their own errors. A rejected policy refresh cannot authorize a write.
    if (!run.signal.aborted) result.value = 'failure'
  } finally {
    if (active.value === run) active.value = undefined
  }
}
function submit() {
  const input = address.value.trim()
  const name = sharedSource(parseShare(input)) ?? input
  void edit(signal => addSource(name, currentPolicy, 'Unknown', signal))
}
async function reorder(name: string, delta: number, button: HTMLButtonElement) {
  if (pending.value) return
  const index = visible.value.indexOf(name)
  const other = visible.value[index + delta]
  if (!other || index < 0) return
  const pair = delta > 0 ? [name, other] : [other, name]
  await edit(signal => moveSource(pair[0], pair[1], currentPolicy, signal))
  await nextTick()
  if (button.isConnected && document.activeElement === document.body) button.focus({ preventScroll: true })
}
function askToRemove(name: string) {
  if (pending.value) return
  result.value = undefined
  remove.value = name
}
function forget() {
  const name = remove.value
  if (name) void edit(async signal => {
    if (remove.value !== name || !saved.value.includes(name)) return 'changed'
    return await removeSource(name, signal) ? 'removed' : 'storage'
  })
}
watch([saved, pending], ([names, busy]) => {
  // The lock publishes our own edit before its promise settles.
  if (busy) return
  if (remove.value && !names.includes(remove.value)) cancelEdit()
  if (!names.length && opened.value === 'manage') close()
})
onBeforeUnmount(() => { clearTimeout(timer); active.value?.abort() })
</script>

<template>
  <button v-if="saved.length" type="button" class="icon-button" :title="labels.manage" :aria-label="labels.manage"
          aria-haspopup="dialog" @click="opened = 'manage'"><Icon name="sort" :size="21" /></button>
  <button ref="addButton" type="button" class="button tonal" aria-haspopup="dialog" @click="opened = 'add'">
    <Icon name="add" :size="20" />{{ labels.add }}
  </button>
  <span v-if="!opened && result" role="status" class="saved-notice">{{ labels[result] }}</span>
  <Sheet v-if="opened === 'add'" :title="labels.add" @close="close">
    <form class="stack" @submit.prevent="submit">
      <label>{{ labels.address }}
        <input v-model="address" class="field" autofocus autocapitalize="off" autocomplete="off" maxlength="4096"
               :readonly="pending" spellcheck="false" placeholder="/ipns/…" @input="result = undefined">
      </label>
      <p v-if="result && failed" class="danger" role="alert">{{ labels[result] }}</p>
      <p class="muted">{{ labels.local }}</p>
      <button type="submit" class="button primary" data-intent="commit-add-source" :disabled="!address.trim()" :aria-disabled="pending">
        <span v-if="pending" class="spinner" />{{ t.add }}
      </button>
    </form>
  </Sheet>
  <Sheet v-if="opened === 'manage'" :title="labels.manage" wide @close="close">
    <div class="source-order">
      <div v-for="name in saved" :key="name" class="row ordered">
        <span class="ellipsis" :title="name">{{ title(name) }}</span>
        <template v-if="visible.length > 1 && visible.includes(name)">
          <button v-for="delta in [-1, 1]" :key="delta" type="button" class="icon-button" :data-intent="'order-' + name + delta"
                  :aria-label="(delta < 0 ? labels.up : labels.down) + ' · ' + title(name)"
                  :aria-disabled="pending || !visible[visible.indexOf(name) + delta]" @click="reorder(name, delta, $event.currentTarget as HTMLButtonElement)">
            <Icon :name="delta < 0 ? 'up' : 'down'" />
          </button>
        </template>
        <button type="button" :aria-label="t.unsubscribe + ' · ' + title(name)" :data-intent="'forget-' + name"
                :aria-disabled="pending" class="icon-button danger" @click="askToRemove(name)"><Icon name="trash" :size="20" /></button>
      </div>
    </div>
    <p v-if="result && !remove" :role="failed ? 'alert' : 'status'" :class="{ danger: failed }">{{ labels[result] }}</p>
    <template #actions><button class="button primary" @click="close">{{ labels.done }}</button></template>
  </Sheet>
  <Sheet v-if="remove" :title="labels.remove" @close="cancelEdit">
    <p>{{ title(remove) }}</p>
    <p v-if="failed && result" class="danger" role="alert">{{ labels[result] }}</p>
    <template #actions>
      <button type="button" class="button" autofocus @click="cancelEdit">{{ t.cancel }}</button>
      <button type="button" class="button primary danger" data-intent="confirm-remove"
              :aria-disabled="pending" :aria-busy="pending" @click="forget">
        <span v-if="pending" class="spinner" />{{ failed ? t.retry : t.unsubscribe }}
      </button>
    </template>
  </Sheet>
</template>

<style scoped>
.field { margin-top: 8px }
.ordered { min-height: 56px; gap: 0 }
.ordered > span { flex: 1 }
.ordered + .ordered { border-top: 1px solid var(--line) }
.saved-notice {
  position: fixed;
  bottom: calc(var(--bottom-height) + 72px);
  padding: 12px 18px;
  border-radius: 10px;
  background: var(--ink);
  color: var(--bg);
}
</style>
