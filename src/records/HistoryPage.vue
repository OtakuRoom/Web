<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import { accountRevision, accountState } from '../account/browser'
import { historyAlbumKey, parseShare } from '../app/links'
import { canReadScenes, pendingPolicy, previewSourceNames, sourceCatalogRevision } from '../app/runtime'
import { fixedSources } from '../catalog/subscriptions'
import { languageTag, t } from '../locales'
import Icon from '../ui/Icon.vue'
import Sheet from '../ui/Sheet.vue'
import { recordPreview } from './artwork'
import { labels } from './labels'
import RecordAccess from './RecordAccess.vue'
import RecordLink from './RecordLink.vue'
import RecordTools from './RecordTools.vue'
import ResumeLink from './ResumeLink.vue'
import { inScope, owner, resumeFor, useRecordView, waiting } from './scope'
import { favorites, history, historyUnavailable, prepareRemoval, refreshHistory, type LibraryEntry } from './storage'
import './records.css'

const { query, needle, scenes, list, expanded, online } = useRecordView()
const tools = ref<InstanceType<typeof RecordTools>>()
// A removal also edits the active reader's progress. Wait for startup to
// settle before asking for confirmation, so login cannot invalidate Undo.
const connecting = computed(() => canReadScenes() && ['idle', 'connecting'].includes(accountState.value.status))
const latest = computed(() => resumeFor(previewSourceNames()))
const visible = computed(() => history.value.filter(row => inScope(row.path)))
const hasRecords = computed(() => !!(visible.value.length || latest.value))
const limited = computed(() => !!fixedSources.value || visible.value.length !== history.value.length)

// Older Web clients also recorded source visits. Keep those links reachable
// without exposing a category for unavailable sources or mixing them with albums.
const hasSources = computed(() => visible.value.some(item => parseShare(item.path)?.startsWith('/source/')))
const sourceVisits = ref(window.history.state?.sourceVisits === true)
const category = computed(() => sourceVisits.value && hasSources.value ? 'sources' : scenes.value ? 'scenes' : 'albums')

function select(kind: 'albums' | 'scenes' | 'sources') {
  scenes.value = kind === 'scenes'
  sourceVisits.value = kind === 'sources'
  try { window.history.replaceState({ ...window.history.state, sourceVisits: sourceVisits.value }, '') }
  catch { /* Filtering remains available if the browser limits history updates. */ }
}

interface Group {
  key: string
  album?: string
  edition?: { source: string; cid: string; hint: string }
  entry: LibraryEntry
  visits: LibraryEntry[]
}

// The key is the canonical album path, never an unparsed stored link.
function edition(path: string) {
  const [cid, source] = path.slice('/album/view/'.length).split('?source=')
  const preview = recordPreview('/source/view/' + source)
  const name = preview && 'source' in preview && preview.source.name
  return { source, cid, hint: (name || t.value.source) + ' …' + source.slice(-6) + ' · CID …' + cid.slice(-6) }
}

// A visit can stop at the purchase prompt. Only the reader's displayed
// position belongs in Continue reading, independently of visit order.
const matchesTitle = (entry: LibraryEntry) => entry.title.toLocaleLowerCase().includes(needle.value)
const showResume = computed(() => category.value === 'albums' && latest.value && matchesTitle(latest.value))
const savedTitles = computed(() => new Map(favorites.value.map(entry => [entry.path, entry.title])))
const records = computed(() => {
  const rows = new Map<string, Group>()
  const displayed = new Set<string>()
  // A saved position can outlive its visit in the bounded history.
  const items = category.value === 'scenes' && latest.value ? [...visible.value, latest.value] : visible.value
  for (const item of items) {
    const path = parseShare(item.path)
    if (!path || displayed.has(path)) continue
    if (path.startsWith('/source/') !== (category.value === 'sources')) continue
    if (category.value === 'scenes' && !path.includes('/scene/')) continue
    displayed.add(path)
    const album = category.value === 'albums' ? historyAlbumKey(path) : undefined
    // Old scene links without a resolvable edition remain in Scene History.
    if (category.value === 'albums' && !album && path.includes('/scene/')) continue
    const key = album || path
    let group = rows.get(key)
    if (!group) {
      const title = (album && savedTitles.value.get(album)?.trim()) || item.title
      group = { key, album, entry: { path: key, title }, visits: [] }
      rows.set(key, group)
    }
    if (path !== key) group.visits.push({ path, title: item.title })
    // An older CID or peer-id spelling can denote the same plain album.
    if (album && !path.includes('/scene/') && !path.includes('&scene=') && item.title.trim()) {
      group.entry.title = item.title
    }
  }
  const titles = new Map<string, Group>()
  for (const group of rows.values()) {
    if (!group.album) continue
    // Prefer the verified album name, then an album visit. Legacy titles
    // can contain any separator, so keep a scene-only fallback intact.
    const preview = recordPreview(group.album)
    if (preview && 'album' in preview && preview.album.name.trim()) group.entry.title = preview.album.name
    const title = group.entry.title.trim()
    const same = titles.get(title)
    if (same?.album) {
      same.edition ??= edition(same.album)
      group.edition = edition(group.album)
    } else titles.set(title, group)
  }
  return [...rows.values()]
})
const groups = computed(() => records.value.filter(group => matchesTitle(group.entry) || group.visits.some(matchesTitle)))

const visitList = computed(() => category.value === 'scenes' ? groups.value.map(row => row.entry) : undefined)

// A visit queued behind another tab's write may arrive after Back restored
// this list. Moving a keyed row can blur its still-connected link.
watch(history, async () => {
  const link = document.activeElement
  if (!(link instanceof HTMLAnchorElement) || !link.closest('.saved-list')) return
  const top = link.getBoundingClientRect().top
  await nextTick()
  if (!link.isConnected) return
  if (document.activeElement === document.body) link.focus({ preventScroll: true })
  if (document.activeElement === link && top >= 0 && top < innerHeight) {
    window.scrollBy(0, link.getBoundingClientRect().top - top)
  }
})

// The native toggle event can arrive after a fast navigation to a visit.
// Save expansion on activation so Back can focus even the first such link.
function toggle(key: string) {
  expanded.value = expanded.value.includes(key)
    ? expanded.value.filter(item => item !== key) : [...expanded.value, key]
}

type Operation = ReturnType<typeof prepareRemoval>
type Result = Awaited<ReturnType<Operation>>
const confirmation = shallowRef<{ group?: Group; action: Operation }>()
const pending = shallowRef<Operation>()
const outcome = ref<Result>()
const busy = ref(false)
const undoing = ref(false)
const retry = computed(() => !!pending.value && outcome.value !== 'done')
let revision = 0

function reset() {
  revision++
  confirmation.value = pending.value = outcome.value = undefined
  busy.value = undoing.value = false
}
watch([owner, accountRevision, () => sourceCatalogRevision.value], reset, { flush: 'sync' })
watch(waiting, checking => { if (checking) confirmation.value = undefined })
onBeforeUnmount(reset)

function ask(group?: Group) {
  if (busy.value || waiting.value || connecting.value || retry.value) return
  const matches = (path: string) => inScope(path) && (!group ||
    (group.album ? historyAlbumKey(path) === group.album : parseShare(path) === group.key))
  const user = group?.key.startsWith('/source/') ? '' : owner.value
  confirmation.value = { group, action: prepareRemoval(user, matches) }
}

async function apply(action: Operation, undo = false) {
  if (busy.value || waiting.value || connecting.value) return
  const start = revision
  const active = () => revision === start && !waiting.value
  confirmation.value = undefined
  busy.value = true
  undoing.value = undo
  const result = await action(active)
  if (start !== revision) return
  busy.value = false
  outcome.value = result
  pending.value = result === 'changed' || result === 'read' || (undo && result === 'done') ? undefined : action
  if (result === 'changed' || result === 'read') refreshHistory(owner.value)
  await nextTick()
  if (start === revision && !document.querySelector('dialog[open]')) tools.value?.focus()
}

const notice = computed(() => {
  const text = labels.value
  switch (outcome.value) {
    case 'done': return undoing.value ? '' : text.removed
    case 'changed': return undoing.value ? text.undoChanged : text.changed
    case 'history': return text.historyWrite
    case 'progress': return text.progressWrite
    case 'both': return text.historyWrite + ' ' + text.progressWrite
    case 'read': return text.historyRead
    case 'undoFailed': return text.undoFailed
    default: return historyUnavailable.value ? text.historyRead : ''
  }
})
</script>

<template>
  <section class="page stack library-view">
    <div role="group" :aria-label="t.history" class="history-tabs row">
      <button :aria-pressed="category === 'albums'" @click="select('albums')">{{ labels.albums }}</button>
      <button :aria-pressed="category === 'scenes'" @click="select('scenes')">{{ labels.scenes }}</button>
      <button v-if="hasSources" :aria-pressed="category === 'sources'" @click="select('sources')">{{ labels.sources }}</button>
    </div>
    <RecordTools ref="tools" v-model:query="query" v-model:list="list">
      <button v-if="hasRecords && !retry" class="icon-button" :title="labels.clear" :aria-label="labels.clear"
              data-intent="clear-history" aria-haspopup="dialog" :disabled="waiting || busy || connecting" @click="ask()"><Icon name="trash" /></button>
    </RecordTools>
    <div v-if="waiting || notice" class="row status" role="status">
      <RecordAccess v-if="waiting" :online="online" />
      <span v-else>{{ notice }}</span>
      <button v-if="pending && (!waiting || pendingPolicy)" class="button" data-intent="undo-history" :disabled="waiting || busy"
              @click="apply(pending, undoing || !retry)">{{ retry ? t.retry : labels.undo }}</button>
      <button v-else-if="!waiting && (historyUnavailable || outcome === 'read')" class="button" :disabled="waiting || busy"
              @click="reset(); refreshHistory(owner)">{{ t.retry }}</button>
    </div>
    <ResumeLink v-if="showResume" :names="previewSourceNames()" />
    <div v-if="!groups.length && !showResume && !waiting && !historyUnavailable && !retry" class="empty-state">
      <Icon name="history" :size="42" />
      <p>{{ needle ? labels.noResults : hasRecords ? t.empty : labels.emptyHistory }}</p>
    </div>
    <ul v-if="groups.length" class="saved-list" :class="{ rows: list }">
      <li v-for="group in groups" :key="group.key" :class="{ card: list, open: expanded.includes(group.key) }">
        <RecordLink :entry="group.entry" :list="list" :detail="group.edition?.hint" :visits="visitList">
          <button class="icon-button" :data-intent="'forget:' + group.key" :disabled="busy || retry || waiting || connecting" aria-haspopup="dialog"
                  :aria-label="[group.album ? labels.removeBook : labels.removeOne, group.entry.title, group.edition?.hint].filter(Boolean).join(' · ')"
                  :title="group.album ? labels.removeBook : labels.removeOne" @click="ask(group)"><Icon name="trash" :size="19" /></button>
        </RecordLink>
        <details v-if="group.visits.length" :open="expanded.includes(group.key)">
          <summary @click.prevent="toggle(group.key)">
            <Icon name="right" :size="14" />
            {{ labels.visits }}
            <span>{{ group.visits.length.toLocaleString(languageTag) }}</span>
          </summary>
          <RouterLink v-for="row in group.visits" :key="row.path" class="list-row" :to="row.path"
                      :data-place="row.path" dir="auto">{{ row.title || t.scene }}</RouterLink>
        </details>
      </li>
    </ul>
    <Sheet v-if="confirmation" :title="confirmation.group ? (confirmation.group.album ? labels.removeBook : labels.removeOne) : labels.clear"
           @close="confirmation = undefined">
      <div class="stack">
        <template v-if="confirmation.group">
          <strong dir="auto">{{ confirmation.group.entry.title }}</strong>
          <dl v-if="confirmation.group.edition">
            <dt>{{ t.source }}</dt><dd translate="no">{{ confirmation.group.edition.source }}</dd>
            <dt>CID</dt><dd translate="no">{{ confirmation.group.edition.cid }}</dd>
          </dl>
          <p v-if="confirmation.group.key.startsWith('/source/')">{{ labels.removeSourceInfo }}</p>
          <p v-else>{{ confirmation.group.album ? labels.removeBookInfo : labels.removeOneInfo }}</p>
        </template>
        <p v-else>{{ limited ? labels.clearSite : labels.clearInfo }} {{ owner ? labels.clearProgress : '' }}</p>
      </div>
      <template #actions>
        <button class="button" autofocus @click="confirmation = undefined">{{ t.cancel }}</button>
        <button class="button danger primary" data-intent="confirm-history" @click="apply(confirmation.action)">{{ confirmation.group ? t.remove : labels.all }}</button>
      </template>
    </Sheet>
  </section>
</template>

<style scoped>
.history-tabs { gap: 0; border-bottom: 1px solid var(--line); margin-block-start: -12px }
.history-tabs button { min-height: 48px; flex: 1; max-width: 240px; padding-inline: 4px; text-wrap: balance; color: var(--muted); border-block-end: 3px solid transparent }
.history-tabs button:hover { background: var(--pressed) }
.history-tabs button[aria-pressed=true] { border-color: var(--primary); color: var(--primary); font-weight: 650 }
details { font-size: .92rem }
summary {
  display: flex; align-items: center; gap: 4px; min-height: 44px;
  padding: 6px 3px; color: var(--primary); font-size: .84rem;
}
summary::-webkit-details-marker { display: none }
summary span { flex: none; font-variant-numeric: tabular-nums }
details[open] summary svg { transform: rotate(90deg) }
summary:hover { text-decoration: underline }
details .list-row { min-height: 44px; padding: 8px; border-radius: 5px }
.rows details { border-block-start: 1px solid var(--line); padding-inline: 8px }
dt { color: var(--muted); font-size: .9rem }
dd { font: .85rem/1.4 ui-monospace, monospace; margin-bottom: 8px; overflow-wrap: anywhere }
@media (max-width: 719px) {
  .saved-list:not(.rows) li:has(details[open]) { grid-column: 1 / -1; background: var(--surface); border-radius: 10px }
  .saved-list:not(.rows) li:has(details[open]) .record { width: 118px }
}
</style>
