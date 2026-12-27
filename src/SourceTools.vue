<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, useId } from 'vue'
import { useRouter } from 'vue-router'
import { currentPolicy, type PublicationSource } from './browse-content'
import { addSource, customSources, fixedSources, moveSource, orderableSources, removeSource } from './source-preferences'
import { guardListPress } from './press-guard'
import { parseShare, sharedSource } from './share'
import { t } from './i18n'

const props = defineProps<{ editable: boolean; sources: readonly {source?: PublicationSource}[] }>()
const emit = defineEmits<{ added: [] }>()
const router = useRouter()
const id = useId()
const panel = ref<HTMLDialogElement>()
const managing = ref(false)
const saving = ref(false)
const input = ref('')
const message = ref<'invalid'|'sourceInvalid'|'sourceBlocked'|'sourceDuplicate'|'sourceStorage'|'sourceAdded'>()
const error = computed(() => message.value && message.value !== 'sourceAdded')
const names = computed(() => {
  const saved = props.sources.flatMap(({source}) => source?.name && customSources.value.includes(source.sourceName) ? [source] : [])
  return new Map(saved.map(({sourceName, name}) => {
    const others = saved.filter(s => s.name === name && s.sourceName !== sourceName)
    if (!others.length) return [sourceName, name]
    const suffix = sourceName.slice(-6)
    const hint = others.some(s => s.sourceName.endsWith(suffix)) ? sourceName : '…' + suffix
    return [sourceName, name + ' · ' + hint]
  }))
})
const order = computed(() => orderableSources(customSources.value, currentPolicy.value))
const listNote = ref<'orderSaved'|'orderChanged'|'sourceRemoved'|'sourceStorage'>()
const listError = computed(() => listNote.value === 'orderChanged' || listNote.value === 'sourceStorage')
const guard = guardListPress()
let edits: AbortController

function close() {
  edits?.abort()
  saving.value = false
  panel.value?.close()
}
onBeforeUnmount(close)

async function open(manage: boolean) {
  if (saving.value || fixedSources.value || (manage && !props.editable)) return
  managing.value = manage
  edits = new AbortController()
  listNote.value = undefined
  message.value = undefined
  input.value = ''
  await nextTick()
  const dialog = panel.value
  if (!dialog) return
  dialog.classList.toggle('keep-gutter', innerWidth > document.documentElement.clientWidth)
  dialog.showModal()
  dialog.scrollTop = 0
}

async function submit() {
  if (saving.value || fixedSources.value) return
  const link = parseShare(input.value)
  if (!managing.value) {
    if (!link) { message.value = 'invalid'; return }
    close()
    void router.push(link)
    return
  }
  if (!props.editable || !currentPolicy.value) return
  const address = sharedSource(link) ?? input.value.trim()
  saving.value = true
  message.value = undefined
  listNote.value = undefined
  const { signal } = edits
  const result = await addSource(address, currentPolicy, 'Unknown', signal)
  if (signal.aborted) return
  saving.value = false
  message.value = ({
    added:'sourceAdded', invalid:'sourceInvalid', duplicate:'sourceDuplicate',
    blocked:'sourceBlocked', storage:'sourceStorage',
  } as const)[result]
  if (result === 'added') {
    input.value = ''
    emit('added')
  }
}

async function edit(name: string, event: MouseEvent, direction?: -1 | 1) {
  if (saving.value || fixedSources.value || !props.editable) return
  const position = customSources.value.indexOf(name)
  const index = order.value.indexOf(name)
  if (direction && (index < 0 || !order.value[index + direction])) return
  const button = event.currentTarget as HTMLButtonElement
  button.focus({preventScroll:true})
  const { signal } = edits
  saving.value = true
  message.value = undefined
  listNote.value = undefined
  if (direction) {
    const first = direction < 0 ? index - 1 : index
    const result = await moveSource(order.value[first], order.value[first + 1], currentPolicy, signal)
    if (signal.aborted) return
    listNote.value = ({saved:'orderSaved', changed:'orderChanged', storage:'sourceStorage'} as const)[result]
  } else {
    const removed = await removeSource(name, signal)
    if (signal.aborted) return
    listNote.value = removed || !customSources.value.includes(name) ? 'sourceRemoved' : 'sourceStorage'
  }
  saving.value = false
  await nextTick()
  const dialog = panel.value
  if (signal.aborted || !dialog?.open || (document.activeElement !== button && document.activeElement !== document.body)) return
  // If the control disappeared, focus a row, never the next destructive action.
  const rows = dialog.querySelectorAll('li')
  const target = button.isConnected ? button : rows[Math.min(position, rows.length - 1)] ?? dialog.querySelector('input')!
  target.focus({preventScroll:true})
  target.scrollIntoView({block:'nearest'})
}
</script>

<template>
  <div v-if="!fixedSources" class="source-tools">
    <RouterLink v-if="editable" to="/explore" class="explore-link">
      <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="m16 8-2.6 5.4L8 16l2.6-5.4Z"/></svg>
      {{ t.exploreSources }}
    </RouterLink>
    <button type="button" class="secondary compact share-link" aria-haspopup="dialog" :aria-controls="id"
      :aria-label="t.linkLabel" :title="t.linkLabel" @click="open(false)">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 15l6-6m-8 1-3 3a5 5 0 0 0 7 7l3-3m3-3 3-3a5 5 0 0 0-7-7l-3 3"/></svg>
      <span>{{ t.open }}</span>
    </button>
    <button v-if="editable" type="button" class="secondary compact" aria-haspopup="dialog" :aria-controls="id"
      :aria-label="t.manageSources" :title="t.manageSources" @click="open(true)">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h16M4 12h7M4 19h6m8-7v8m-4-4h8"/></svg>
      <span>{{ t.manageSources }}</span>
    </button>
    <dialog :id="id" ref="panel" class="source-dialog" :aria-labelledby="id+'-title'" @click.self="close" @cancel.prevent="close">
      <section :aria-busy="saving">
        <header>
          <h2 :id="id+'-title'">{{ managing ? t.manageSources : t.linkLabel }}</h2>
          <button type="button" class="secondary" :aria-label="t.close" @click="close">×</button>
        </header>
        <form @submit.prevent="submit">
          <label v-if="managing" :for="id+'-value'">{{ t.sourceAddress }}</label>
          <input :id="id+'-value'" v-model="input" :readonly="saving" type="text" dir="ltr" autocapitalize="none" autocomplete="off"
            autocorrect="off" spellcheck="false" autofocus :aria-label="managing ? t.sourceAddress : t.linkLabel"
            :aria-invalid="!!error" :aria-describedby="message ? id+'-message' : undefined" @input="message = undefined" />
          <p v-if="message" :id="id+'-message'" :role="error ? 'alert' : 'status'" :class="{error}">{{ t[message] }}</p>
          <p v-else-if="managing && !currentPolicy" role="status">{{ t.sourceChecking }}</p>
          <button :disabled="saving || !input.trim() || (managing && !currentPolicy)" type="submit">{{ managing ? t.addSource : t.open }}</button>
        </form>
        <template v-if="managing">
          <p v-if="listNote" class="list-note" :role="listError ? 'alert' : 'status'" :class="{error:listError}">{{ t[listNote] }}</p>
          <p v-else>{{ t.sourcesLocal }}</p>
          <ul @click.capture="guard">
            <li v-for="name in customSources" :key="name" tabindex="-1">
              <div><strong v-if="names.get(name)">{{ names.get(name) }}</strong><code>{{ name }}</code></div>
              <template v-if="order.length > 1 && order.includes(name)">
                <button type="button" class="secondary move" :aria-label="t.moveUp + ' · ' + (names.get(name) || name)" :title="t.moveUp"
                  :aria-disabled="saving || order[0] === name" @click="edit(name,$event,-1)">
                  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12l7-7 7 7M12 5v14"/></svg>
                </button>
                <button type="button" class="secondary move" :aria-label="t.moveDown + ' · ' + (names.get(name) || name)" :title="t.moveDown"
                  :aria-disabled="saving || order.at(-1) === name" @click="edit(name,$event,1)">
                  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12l7 7 7-7M12 19V5"/></svg>
                </button>
              </template>
              <button type="button" class="secondary compact" :disabled="saving" :aria-label="t.remove + ' · ' + (names.get(name) || name)" @click="edit(name,$event)">{{ t.remove }}</button>
            </li>
          </ul>
        </template>
      </section>
    </dialog>
  </div>
</template>

<style scoped>
.source-tools, .source-tools > button, header, li { display: flex; align-items: center; gap: .45rem; }
.explore-link { display: flex; min-height: 44px; align-items: center; gap: .3rem; font-size: .9rem; font-weight: 600; color: var(--accent); }
@media (max-width: 760px), (max-height: 480px) {
  .source-tools > button span { display: none; }
  .explore-link { font-size: .81rem; }
}
.source-tools button { min-width: 44px; min-height: 44px; }
svg { width: 20px; height: 20px; fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linecap: round; }
.source-dialog { width: min(440px, 96vw); max-height: 88dvh; border: 1px solid var(--line); background: var(--surface); color: inherit; padding: 0; border-radius: 18px; overscroll-behavior: contain; }
.source-dialog::backdrop { background: #09071696; }
section, form { display: grid; gap: .75rem; }
section { padding: 1.1rem; }
header, li { justify-content: space-between; }
header button { padding: 0; font-size: 1.4rem; }
form, input { width: 100%; min-width: 0; }
ul { padding: 0; margin: 0; }
li { padding-block: .8rem; border-top: 1px solid var(--line); scroll-margin-block: 3rem .5rem; }
li div { flex: 1; min-width: 0; overflow-wrap: anywhere; }
li code { display: block; font-size: .76rem; color: var(--muted); }
li button { flex-shrink: 0; scroll-margin-block: 3rem .5rem; }
button.move { padding: 0; background: none; border: 0; }
.move[aria-disabled=true] { opacity: .38; cursor: default; }
.list-note { position: sticky; top: 0; background: var(--surface); z-index: 1; padding: .35rem 0; border-bottom: 1px solid var(--line); }
p { font-size: .88rem; }
@media (max-width: 620px) {
  .share-link span { display: none; }
  .source-tools > button { padding-inline: .5rem; }
  .source-dialog { width: 100vw; max-width: 100%; margin: auto 0 0; border-radius: 18px 18px 0 0; padding-bottom: env(safe-area-inset-bottom); }
}
</style>
