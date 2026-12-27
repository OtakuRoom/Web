<script setup lang="ts">
import { computed, ref, shallowRef, watch } from 'vue'
import { accountState } from './account/browser'
import ConfirmAction from './ConfirmAction.vue'
import { guardListPress } from './press-guard'
import { sourceCatalogRevision } from './browse-content'
import { t } from './i18n'
import { clearHistory, history, historyAlbumKey, historyVersion, forgetLastRead, lastReadFor, type LibraryEntry } from './library'
import { fixedSources } from './source-preferences'

const guard = guardListPress()
const props = defineProps<{
  allowed: (path:string) => boolean
  continuation?: LibraryEntry
  waiting: boolean
  failed: boolean
  offline: boolean
}>()
const filter = defineModel<string>({ required:true })
defineEmits<{ retry: [] }>()
const owner = computed(() => accountState.value.status === 'signed-in' ? accountState.value.userId : undefined)
const visible = computed(() => history.value.filter(item => props.allowed(item.path)))
const hasHistory = computed(() => fixedSources.value ? visible.value.length || props.continuation :
  history.value.length || (owner.value && lastReadFor(owner.value)))

type Row = { album?:string; entry:LibraryEntry; earlier:LibraryEntry[] }
const rows = computed(() => {
  const query = filter.value.trim().toLocaleLowerCase()
  const groups = new Map<string,Row>()
  const entries = props.continuation ? [props.continuation, ...visible.value] : visible.value
  for (const entry of entries) {
    if (!entry.title.toLocaleLowerCase().includes(query)) continue
    const album = historyAlbumKey(entry.path)
    const key = album ?? entry.path
    const row = groups.get(key)
    if (!row) groups.set(key,{album,entry,earlier:[]})
    else if (entry.path !== row.entry.path) row.earlier.push(entry)
  }
  return [...groups.values()]
})

const title = ref<HTMLElement>()
type Removal = { album?:string; version?:string }
type ClearFailure = 'historyNotCleared' | 'progressNotCleared' | 'bothNotCleared'
const confirmation = shallowRef<Removal & {title?:string}>()
const failedClear = shallowRef<Removal & {message:ClearFailure}>()
const warning = ref<'historyChanged'|'historyUnreadable'>()
function reset() {
  confirmation.value = undefined
  failedClear.value = undefined
  warning.value = undefined
}
watch([owner,sourceCatalogRevision], reset, {flush:'sync'})
watch(() => props.waiting, waiting => { if (waiting) confirmation.value = undefined })

function ask(row?:Row) {
  if (props.waiting && (row || fixedSources.value)) return
  confirmation.value = {album:row?.album, title:row?.entry.title, version:historyVersion(owner.value)}
}

// Both a confirmation and a retry refer to the records the reader actually saw.
// Never let a late storage event turn either one into a different removal.
function clear(target: Removal | undefined) {
  if (!target || (props.waiting && (fixedSources.value || target.album || failedClear.value))) return
  const user = owner.value
  const previous = failedClear.value
  reset()
  const version = historyVersion(user)
  if (!target.version || target.version !== version) {
    warning.value = target.version && version ? 'historyChanged' : 'historyUnreadable'
    title.value?.focus()
    return
  }
  const {album} = target
  const inScope = album ? (path:string) => props.allowed(path) && historyAlbumKey(path) === album :
    fixedSources.value ? props.allowed : undefined
  const cleared = previous?.message === 'progressNotCleared' || clearHistory(inScope)
  const forgotten = !user || previous?.message === 'historyNotCleared' || forgetLastRead(user, inScope)
  if (!cleared || !forgotten) {
    const message = cleared ? 'progressNotCleared' : forgotten ? 'historyNotCleared' : 'bothNotCleared'
    failedClear.value = {album, message, version:historyVersion(user)}
  }
  if (!previous || !failedClear.value) title.value?.focus()
}
</script>

<template>
  <section class="directory-view library-view">
    <div class="section-heading heading-page">
      <h1 ref="title" tabindex="-1">{{ t.history }}</h1>
      <button v-if="hasHistory && !failedClear" class="secondary compact"
        aria-haspopup="dialog" :disabled="!!fixedSources && waiting" @click.capture="guard" @click="ask()">{{ t.clearHistory }}</button>
    </div>
    <div v-if="waiting && (offline || failed)" class="catalog-warning">
      <span role="status">{{ offline ? t.offline : t.sourceUnavailable }}</span>
      <button v-if="!offline" class="secondary compact" @click="$emit('retry')">{{ t.retry }}</button>
    </div>
    <div v-else-if="failedClear || waiting || warning" class="catalog-warning">
      <span role="status">{{ waiting ? t.sourceChecking : failedClear ? t[failedClear.message] : warning && t[warning] }}</span>
      <button v-if="failedClear" class="secondary compact" :disabled="waiting" @click="clear(failedClear)">{{ t.retry }}</button>
    </div>
    <input v-model="filter" type="search" :placeholder="t.search" :aria-label="t.search" class="list-filter" />
    <div v-if="!rows.length && !waiting && !failedClear && !warning" class="empty-state" role="status"><p>{{ filter ? t.noResults : t.noItems }}</p></div>
    <ul v-if="rows.length" class="saved-list" @click.capture="guard">
      <li v-for="row in rows" :key="row.album ?? row.entry.path">
        <h2 v-if="row.entry === continuation">{{ t.continueReading }}</h2>
        <div class="history-card">
          <div class="history-row">
            <RouterLink :to="row.entry.path">
              <span>
                <small v-if="row.entry !== continuation && row.entry.path.includes('/album/')">{{ row.entry.path.includes('/scene/') ? t.scene : t.categoryLabels[0] }}</small>
                {{ row.entry.title }}
              </span>
            </RouterLink>
            <button v-if="row.album" class="remove" :disabled="!!failedClear" :title="t.removeBook"
              :aria-label="t.removeBook + ' · ' + row.entry.title" aria-haspopup="dialog" @click="ask(row)">
              <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true">
                <path d="M4 6h16M9 6V3h6v3M6 6l1 14h10l1-14M10 10v6m4-6v6"/>
              </svg>
            </button>
          </div>
          <details v-if="row.earlier.length">
            <summary>{{ t.earlierVisits(row.earlier.length) }}</summary>
            <RouterLink v-for="item in row.earlier" :key="item.path" :to="item.path">{{ item.title }}</RouterLink>
          </details>
        </div>
      </li>
    </ul>
    <ConfirmAction v-if="confirmation" @click.capture="guard" :title="confirmation.album ? t.removeBook : t.clearHistory"
      :confirm="confirmation.album ? t.remove : t.clearAll" @cancel="confirmation = undefined" @confirm="clear(confirmation)">
      <strong v-if="confirmation.album">{{ confirmation.title }}</strong>
      <p>{{ confirmation.album ? t.removeBookDetail : t.clearHistoryDetail(!!fixedSources,!!owner) }}</p>
    </ConfirmAction>
  </section>
</template>

<style scoped>
h2 { margin-bottom: .75rem; }
.list-filter { width: min(100%, 26rem); min-height:44px; }
.history-card { border: 1px solid var(--line); border-radius: 9px; background:var(--surface); }
.history-row { display:flex; align-items:center; }
.history-card a { border:0; min-height:44px; align-items:center; padding:.8rem 1rem; }
.history-row a { flex:1; min-width:0; }
.remove { width:44px; height:44px; margin-right:.25rem; padding:0; color:var(--muted); background:none; }
.remove:hover { color:var(--accent); background:var(--surface-raised); }
summary { min-height:44px; padding:.7rem 1rem; font-size:.84rem; color:var(--muted); cursor:pointer; }
details, details a { border-top:1px solid var(--line); }
</style>
