<script setup lang="ts">
import { computed, nextTick, ref, useId } from 'vue'
import { useRouter } from 'vue-router'
import { currentPolicy, type PublicationSource } from './browse-content'
import { addSource, customSources, fixedSources, removeSource } from './source-preferences'
import { parseShare } from './share'
import { t } from './i18n'

const props = defineProps<{ editable: boolean; sources: readonly {source?: PublicationSource}[] }>()
const emit = defineEmits<{ added: [] }>()
const router = useRouter()
const id = useId()
const panel = ref<HTMLDialogElement>()
const managing = ref(false)
const saving = ref(false)
const input = ref('')
const message = ref<'invalid'|'sourceInvalid'|'sourceBlocked'|'sourceDuplicate'|'sourceStorage'|'sourceAdded'|'sourceRemoved'>()
const error = computed(() => message.value && !['sourceAdded','sourceRemoved'].includes(message.value))
const names = computed(() => new Map(props.sources.map(({source}) => [source?.sourceName, source?.name])))

async function open(manage: boolean) {
  if (saving.value || fixedSources.value || (manage && !props.editable)) return
  managing.value = manage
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
    panel.value?.close()
    void router.push(link)
    return
  }
  if (!props.editable || !currentPolicy.value) return
  const address = link?.startsWith('/source/view/') ? link.split('/').at(-1)! : input.value.trim()
  saving.value = true
  message.value = undefined
  const result = await addSource(address, currentPolicy, 'Unknown')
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
async function remove(name: string) {
  if (saving.value || fixedSources.value || !props.editable) return
  saving.value = true
  message.value = undefined
  const removed = await removeSource(name)
  saving.value = false
  message.value = removed || !customSources.value.includes(name) ? 'sourceRemoved' : 'sourceStorage'
  panel.value?.querySelector('input')?.focus({preventScroll:true})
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
    <dialog :id="id" ref="panel" class="source-dialog" :aria-labelledby="id+'-title'" @click.self="panel?.close()">
      <section :aria-busy="saving">
        <header>
          <h2 :id="id+'-title'">{{ managing ? t.manageSources : t.linkLabel }}</h2>
          <button type="button" class="secondary" :aria-label="t.close" @click="panel?.close()">×</button>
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
          <p>{{ t.sourcesLocal }}</p>
          <ul>
            <li v-for="name in customSources" :key="name">
              <div><strong v-if="names.get(name)">{{ names.get(name) }}</strong><code>{{ name }}</code></div>
              <button type="button" class="secondary compact" :disabled="saving" :aria-label="t.removeSource + ' · ' + (names.get(name) || name)" @click="remove(name)">{{ t.removeSource }}</button>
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
li { padding-block: .8rem; border-top: 1px solid var(--line); }
li div { min-width: 0; }
li code { display: block; overflow-wrap: anywhere; font-size: .78rem; color: var(--muted); }
li button { flex-shrink: 0; }
p { font-size: .88rem; }
@media (max-width: 620px) {
  .share-link span { display: none; }
  .source-tools > button { padding-inline: .5rem; }
  .source-dialog { width: 100vw; max-width: 100%; margin: auto 0 0; border-radius: 18px 18px 0 0; padding-bottom: env(safe-area-inset-bottom); }
}
</style>
