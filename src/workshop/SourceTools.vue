<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, shallowRef, useId, watch } from 'vue'
import { personalScope } from '../account/personalScope'
import { sharedSource, parseShare } from '../app/links'
import { currentPolicy, loadSourceNames, type PublicationSource } from '../app/runtime'
import { parseSourceList } from '../catalog/config'
import {
  addSources, customSources, fixedSources, moveSource, orderableSources, removeSources, subscriptionsUnavailable, type SourceAddition,
} from '../catalog/subscriptions'
import { t } from '../locales'
import Icon from '../ui/Icon.vue'
import Sheet from '../ui/Sheet.vue'
import { sourceTitle } from './metadataFormat'
import { sourceLabels as labels } from './sourceLabels'

const props = defineProps<{ sources: readonly PublicationSource[] }>()
const opened = ref<'add' | 'manage'>()
const address = ref('')
const addButton = ref<HTMLButtonElement>()
defineExpose({ opened, focusAdd: () => addButton.value?.focus({ preventScroll: true }) })
const doneButton = ref<HTMLButtonElement>()
const active = shallowRef<AbortController>()
const pending = computed(() => !!active.value)
type EditResult = SourceAddition['outcome'] | 'failure' | 'removed' | 'changed' | 'saved' | 'tooLong'
const result = ref<EditResult>()
type Batch = {
  counts: Record<SourceAddition['outcome'], number>
  lines: Record<'invalid' | 'blocked' | 'storage', number[]>
}
const batch = shallowRef<Batch>()
const hintId = useId()
const selected = ref<string[]>([])
let selectionAnchor: string | undefined
const remove = ref<readonly string[]>()
const sourceOrder = ref<HTMLElement>()
const saved = computed(() => customSources.value.filter(name => !currentPolicy.value?.official.includes(name)))
const visible = computed(() => orderableSources(saved.value, currentPolicy.value))
const canSelectAll = computed(() => !!currentPolicy.value && !pending.value && !remove.value && selected.value.length < saved.value.length)
const canClear = computed(() => !pending.value && !remove.value && selected.value.length > 0)
const titles = computed(() => {
  const names = new Map(saved.value.map(id => [id, '']))
  for (const { sourceName, name } of props.sources) {
    const title = sourceTitle(name)
    names.set(sourceName, title === sourceName ? '' : title)
  }
  return names
})
const subscriptions = computed(() => {
  const counts = new Map<string, number>()
  for (const [id, title] of titles.value) {
    const text = title || id
    counts.set(text, (counts.get(text) ?? 0) + 1)
  }
  return saved.value.map(id => {
    const title = titles.value.get(id)
    const showId = !title || counts.get(title) !== 1
    const label = title && showId ? title + ' · ' + id : title || id
    return { id, title, showId, label }
  })
})
const failed = computed(() => result.value && !['added', 'removed', 'saved'].includes(result.value))
const batchSummary = computed(() => {
  if (!batch.value) return ''
  const { counts } = batch.value
  return [
    [counts.added, labels.value.batchAdded], [counts.duplicate, labels.value.batchDuplicate],
    [counts.invalid, labels.value.batchInvalid], [counts.blocked, labels.value.batchBlocked],
    [counts.storage, labels.value.batchStorage],
  ].filter(([count]) => count).map(([count, text]) => String(text).replace('{count}', String(count))).join(' · ')
})
const batchHint = computed(() => {
  if (!batch.value) return ''
  const { counts, lines } = batch.value
  const groups = [
    ['invalid', labels.value.batchInvalid], ['blocked', labels.value.batchBlocked], ['storage', labels.value.batchStorage],
  ] as const
  const hints = groups.filter(([kind]) => counts[kind]).map(([kind, label]) => {
    const numbers = lines[kind].join(labels.value.lineSeparator)
    const more = counts[kind] > lines[kind].length
    return label.replace('{count}', more ? labels.value.moreLines.replace('{lines}', numbers) : numbers)
  })
  return hints.length > 1 ? [labels.value.remainingLines, ...hints].join(' · ') : ''
})
let timer: ReturnType<typeof setTimeout> | undefined

function cancelEdit() {
  active.value?.abort()
  active.value = undefined
  result.value = undefined
  batch.value = undefined
  remove.value = undefined
}

function open(panel: 'add' | 'manage') {
  if (!personalScope.value || subscriptionsUnavailable.value) return
  clearTimeout(timer)
  result.value = undefined
  batch.value = undefined
  opened.value = panel
}

function setSelection(names: string[] = []) {
  selectionAnchor = undefined
  selected.value = names
}

function selectSource(id: string, event: MouseEvent) {
  const names = saved.value
  const target = names.indexOf(id)
  if (!personalScope.value || opened.value !== 'manage' || pending.value || remove.value ||
      subscriptionsUnavailable.value || fixedSources.value || target < 0) {
    event.preventDefault()
    return
  }
  const input = event.currentTarget as HTMLInputElement
  const anchor = selectionAnchor === undefined ? -1 : names.indexOf(selectionAnchor)
  if (event.shiftKey && currentPolicy.value && anchor >= 0) {
    selected.value = names.slice(Math.min(anchor, target), Math.max(anchor, target) + 1)
    // A native click can have unchecked an already selected range endpoint.
    input.checked = true
  } else {
    selectionAnchor = id
    if (input.checked) {
      if (!selected.value.includes(id)) selected.value = [...selected.value, id]
    } else selected.value = selected.value.filter(name => name !== id)
  }
}

watch(saved, (names, previous) => {
  if (names.length !== previous.length || names.some((name, index) => name !== previous[index])) selectionAnchor = undefined
}, { flush: 'sync' })
watch([currentPolicy, subscriptionsUnavailable], () => { selectionAnchor = undefined }, { flush: 'sync' })

function close() {
  cancelEdit()
  opened.value = undefined
  address.value = ''
  setSelection()
}
watch(personalScope, () => { close(); clearTimeout(timer) }, { flush: 'sync' })

async function edit(write: (signal: AbortSignal) => Promise<EditResult | { rows: SourceAddition[]; lines: string[] }>) {
  if (!personalScope.value || pending.value || fixedSources.value) return
  clearTimeout(timer)
  const run = new AbortController()
  active.value = run
  result.value = undefined
  batch.value = undefined
  try {
    await loadSourceNames(run.signal, true)
    run.signal.throwIfAborted()
    let outcome = await write(run.signal)
    run.signal.throwIfAborted()
    if (typeof outcome !== 'string') {
      const { rows, lines } = outcome
      if (rows.length === 1) outcome = rows[0].outcome
      else {
        const counts = { added: 0, duplicate: 0, invalid: 0, blocked: 0, storage: 0 }
        const remaining: Batch['lines'] = { invalid: [], blocked: [], storage: [] }
        const retry: string[] = []
        // Number the lines left in the field, keeping unsaved aliases there without repeating addresses in the hint.
        for (const [index, row] of rows.entries()) {
          const kind = row.outcome
          counts[kind]++
          if (kind === 'added' || kind === 'duplicate') continue
          retry.push(lines[index])
          if (remaining[kind].length < 3) remaining[kind].push(retry.length)
        }
        if (retry.length) address.value = retry.join('\n')
        else if (counts.added) {
          close()
          timer = setTimeout(() => { batch.value = undefined }, 3000)
        }
        batch.value = { counts, lines: remaining }
        return
      }
    }
    if (outcome === 'added') close()
    if (outcome === 'changed' && remove.value) resetSelection()
    if (outcome === 'removed') {
      remove.value = undefined
      setSelection()
      if (!saved.value.length) {
        close()
        void nextTick(() => addButton.value?.focus({ preventScroll: true }))
      } else {
        // The confirmation's trigger disappears with the removed row or selection.
        void nextTick(() => {
          if (document.activeElement === document.body) doneButton.value?.focus({ preventScroll: true })
        })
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
  if (!personalScope.value || pending.value || fixedSources.value) return
  if (address.value.length > 65536) {
    result.value = 'tooLong'
    batch.value = undefined
    return
  }
  const lines = address.value.split(/\r\n?|\n/).map(line => line.trim()).filter(Boolean)
  if (!lines.length) return
  // Check pasted addresses locally so typing cannot trigger a preview request.
  // Keep titled shares in Open Link so readers can check the destination before subscribing.
  const names = lines.map(line => line.length <= 4096 ? sharedSource(parseShare(line)) ?? line : line)
  // A wholly malformed batch cannot write anything and needs no policy refresh.
  const hasCandidate = names.some(name => {
    try { parseSourceList([name]); return true } catch { return false }
  })
  if (!hasCandidate) {
    clearTimeout(timer)
    result.value = lines.length === 1 ? 'invalid' : undefined
    batch.value = undefined
    if (lines.length > 1) {
      address.value = lines.join('\n')
      batch.value = {
        counts: { added: 0, duplicate: 0, invalid: lines.length, blocked: 0, storage: 0 },
        lines: { invalid: lines.slice(0, 3).map((_, index) => index + 1), blocked: [], storage: [] },
      }
    }
    return
  }
  void edit(async signal => ({ rows: await addSources(names, currentPolicy, 'Unknown', signal), lines }))
}
function fullyVisible(control: HTMLElement, panel: HTMLElement) {
  const bounds = panel.getBoundingClientRect()
  const { top, bottom } = control.getBoundingClientRect()
  return top >= bounds.top && bottom <= bounds.bottom
}

async function reorder(name: string, delta: number, button: HTMLButtonElement) {
  if (pending.value || selected.value.length) return
  const index = visible.value.indexOf(name)
  const other = visible.value[index + delta]
  const list = sourceOrder.value
  const panel = list?.parentElement
  if (!other || index < 0 || !list || !panel) return
  // Save one adjacent move at a time so a stale list cannot overwrite another tab's edits.
  const pair = delta > 0 ? [name, other] : [other, name]
  let chosen: HTMLElement = button
  let scrollTop: number | undefined = panel.scrollTop
  const choose = ({ target }: FocusEvent) => {
    // Restoring focus to the same keyed control must not erase a user's scroll.
    if (!(target instanceof HTMLElement) || target === chosen) return
    chosen = target
    scrollTop = fullyVisible(chosen, panel) ? panel.scrollTop : undefined
  }
  const followTab = () => {
    // Some browsers scroll a newly focused control into view after focusin.
    if (scrollTop === undefined && document.activeElement === chosen && fullyVisible(chosen, panel)) {
      scrollTop = panel.scrollTop
    }
  }
  const move = edit(signal => moveSource(pair[0], pair[1], currentPolicy, signal))
  const signal = active.value?.signal
  if (!signal) return move
  list.addEventListener('focusin', choose, { signal })
  panel.addEventListener('scroll', followTab, { signal })
  try {
    await move
    await nextTick()
    if (!signal.aborted && sourceOrder.value === list && chosen.isConnected && list.contains(chosen) &&
        document.activeElement === chosen && panel.scrollTop === scrollTop && !fullyVisible(chosen, panel)) {
      chosen.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    }
  } finally {
    list.removeEventListener('focusin', choose)
    panel.removeEventListener('scroll', followTab)
  }
}
function askToRemove(names: readonly string[]) {
  if (pending.value || !names.length) return
  selectionAnchor = undefined
  result.value = undefined
  remove.value = [...names]
}

function resetSelection() {
  remove.value = undefined
  setSelection()
  focusFirstSource()
}

function focusFirstSource() {
  void nextTick(() => {
    if (document.activeElement === document.body) sourceOrder.value?.querySelector<HTMLInputElement>('input[type=checkbox]')?.focus({ preventScroll: true })
  })
}

function forget() {
  const names = remove.value
  if (names) void edit(signal => {
    if (remove.value !== names) return Promise.resolve('changed' as const)
    return removeSources(names, currentPolicy, signal)
  })
}
watch([saved, pending], ([names, busy], [previous]) => {
  // The lock publishes our own edit before its promise settles.
  if (busy) {
    if (names === previous || opened.value !== 'manage' || remove.value) return
    // Moving a keyed row can blur the control chosen while waiting for the lock.
    const focused = document.activeElement
    const run = active.value
    const list = sourceOrder.value
    if (!(focused instanceof HTMLElement) || !list?.contains(focused)) return
    void nextTick(() => {
      if (active.value !== run || opened.value !== 'manage' || remove.value || sourceOrder.value !== list ||
          !focused.isConnected || !list.contains(focused)) return
      if (document.activeElement === document.body) focused.focus({ preventScroll: true })
    })
    return
  }
  if (!names.length && opened.value === 'manage') {
    // A successful local removal already closed Manage. Its trigger is
    // gone on an external change, even before the user asks to confirm.
    close()
    clearTimeout(timer)
    result.value = 'changed'
    timer = setTimeout(() => { if (!opened.value) result.value = undefined }, 3000)
    void nextTick(() => {
      if (document.activeElement === document.body) addButton.value?.focus({ preventScroll: true })
    })
    return
  }
  if (remove.value?.some(name => !names.includes(name))) {
    resetSelection()
    result.value = 'changed'
  } else {
    selected.value = selected.value.filter(name => names.includes(name))
    // Both selection buttons disappear when only one subscription remains.
    if (names.length === 1 && opened.value === 'manage') focusFirstSource()
  }
})
onBeforeUnmount(() => { clearTimeout(timer); active.value?.abort() })
</script>

<template>
  <button v-if="saved.length" type="button" class="icon-button" :title="labels.manage" :aria-label="labels.manage"
          aria-haspopup="dialog" @click="open('manage')"><Icon name="sort" :size="21" /></button>
  <button ref="addButton" type="button" class="button tonal" aria-haspopup="dialog" :disabled="!personalScope || subscriptionsUnavailable" @click="open('add')">
    <Icon name="add" :size="20" />{{ labels.add }}
  </button>
  <span v-if="!opened && (result || batchSummary)" role="status" class="saved-notice">{{ result ? labels[result] : batchSummary }}</span>
  <Sheet v-if="opened === 'add'" :title="labels.add" @close="close">
    <form class="stack" @submit.prevent="submit">
      <label>{{ labels.address }}
        <textarea v-model="address" class="field source-input" rows="5" autofocus autocapitalize="off" autocomplete="off"
                  :readonly="pending" :aria-describedby="batchHint ? hintId : undefined"
                  spellcheck="false" placeholder="/ipns/…" @input="cancelEdit"/>
        <span class="muted">{{ labels.onePerLine }}</span>
      </label>
      <p v-if="result && failed" class="danger" role="alert">{{ labels[result] }}</p>
      <p v-if="batchSummary" class="danger" role="alert">{{ batchSummary }}</p>
      <p v-if="batchHint" :id="hintId">{{ batchHint }}</p>
      <p class="muted">{{ labels.local }}</p>
      <button type="submit" class="button primary" data-intent="commit-add-source" :disabled="!address.trim()" :aria-disabled="pending">
        <span v-if="pending" class="spinner" />{{ t.add }}
      </button>
    </form>
  </Sheet>
  <Sheet v-if="opened === 'manage'" :title="labels.manage" wide @close="close">
    <div v-if="saved.length > 1" class="row selection">
      <button type="button" class="button" :aria-disabled="!canSelectAll" @click="canSelectAll && setSelection([...saved])">{{ labels.selectAll }}</button>
      <button type="button" class="button" :aria-disabled="!canClear" @click="canClear && setSelection()">{{ labels.clearSelection }}</button>
    </div>
    <div ref="sourceOrder" class="source-order">
      <div v-for="{ id, title, showId, label } in subscriptions" :key="id" class="row ordered">
        <label class="row" :title="id">
          <input type="checkbox" :checked="selected.includes(id)" :value="id" :aria-label="t.select + ' · ' + label"
                 :disabled="pending" @click="selectSource(id, $event)">
          <span>
            <bdi v-if="title">{{ title }}</bdi>
            <bdi v-if="showId" dir="ltr" class="source-id">{{ id }}</bdi>
          </span>
        </label>
        <template v-if="visible.length > 1 && visible.includes(id)">
          <button v-for="delta in [-1, 1]" :key="delta" type="button" class="icon-button" :data-intent="'order-' + id + delta"
                  :aria-label="(delta < 0 ? labels.up : labels.down) + ' · ' + label"
                  :aria-disabled="pending || selected.length > 0 || !visible[visible.indexOf(id) + delta]" @click="reorder(id, delta, $event.currentTarget as HTMLButtonElement)">
            <Icon :name="delta < 0 ? 'up' : 'down'" />
          </button>
        </template>
        <button type="button" :aria-label="t.unsubscribe + ' · ' + label" :data-intent="'forget-' + id"
                :disabled="selected.length > 0" :aria-disabled="pending" class="icon-button danger" @click="askToRemove([id])"><Icon name="trash" :size="20" /></button>
      </div>
    </div>
    <template #actions>
      <p v-if="pending && !remove" class="row manage-feedback" role="status"><span class="spinner" />{{ t.loading }}</p>
      <p v-else-if="result && !remove" class="manage-feedback" :role="failed ? 'alert' : 'status'"
         :class="{ danger: failed }">{{ labels[result] }}</p>
      <button v-if="selected.length" class="button danger" :aria-disabled="pending" @click="askToRemove(selected)">{{ t.unsubscribe }} ({{ selected.length }})</button>
      <button ref="doneButton" class="button primary" :disabled="pending" @click="!pending && close()">{{ labels.done }}</button>
    </template>
  </Sheet>
  <Sheet v-if="remove" :title="labels.remove" @close="cancelEdit">
    <p v-if="remove.length > 1">{{ labels.removeCount.replace('{count}', String(remove.length)) }}</p>
    <ul class="removals">
      <li v-for="id in remove" :key="id">
        <bdi v-if="titles.get(id)">{{ titles.get(id) }}</bdi>
        <bdi dir="ltr" class="source-id">{{ id }}</bdi>
      </li>
    </ul>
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
.source-input { width: 100%; resize: vertical }
.selection { flex-wrap: wrap }
.manage-feedback { flex: 1 1 11rem; min-width: 0 }
.source-order { overflow-anchor: none }
.ordered { min-height: 56px; gap: 0 }
.ordered label { flex: 1; min-height: 44px; padding-block: 6px }
.ordered input { flex: none }
.ordered bdi, .removals bdi { overflow-wrap: anywhere }
.source-id { display: block; font-size: 14px; color: var(--muted) }
.removals { padding: 0; list-style: none }
.removals li + li { margin-top: 12px }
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
