<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { personalScope } from '../account/personalScope'
import { languageTag, t } from '../locales'
import Icon from '../ui/Icon.vue'
import { useEditionCheck } from './checkEditions'
import type { EditionOffer } from './edition'
import { labels } from './labels'
import RecordAccess from './RecordAccess.vue'
import RecordLink from './RecordLink.vue'
import RecordTools from './RecordTools.vue'
import { useRecordView, waiting } from './scope'
import { favoritesUnavailable, refreshFavorites, type FavoriteEdit, type FavoriteEntry } from './storage'
import WatchlistActions from './WatchlistActions.vue'
import './records.css'

const { query, needle, list, online } = useRecordView()
const { entries, groups, checking, checked, done, total, updates, incomplete, check, stop, invalidate } = useEditionCheck(online)
const onlyNew = ref(false)
const tools = ref<InstanceType<typeof RecordTools>>()
const actions = ref<InstanceType<typeof WatchlistActions>>()
const shelf = ref<HTMLElement>()
const rows = computed(() => entries.value.flatMap(entry => {
  const offer = updates.value.get(entry.path)
  if ((onlyNew.value && !offer) || !entry.title.toLocaleLowerCase().includes(needle.value)) return []
  return [{ entry, offer }]
}))
watch(updates, offers => { if (!offers.size) onlyNew.value = false }, { flush: 'sync' })

// Checking refreshes RecordLink. Restore only the control lost in that refresh.
watch(checked, async () => {
  const active = document.activeElement
  const row = active?.closest('li')
  if (!row || !shelf.value?.contains(row)) return
  const selector = active?.matches('a[data-place]') ? 'a[data-place]' :
    active?.matches('.remove-favorite') ? '.remove-favorite' : ''
  if (!selector) return
  await nextTick()
  if (!row.isConnected || active?.isConnected || document.activeElement !== document.body) return
  row.querySelector<HTMLElement>(selector)?.focus({ preventScroll: true })
})

let index = 0
function remove(before: FavoriteEntry, at: number, event: MouseEvent) {
  if (actions.value?.busy) return
  index = at
  void actions.value?.apply({ before }, event.currentTarget as HTMLButtonElement)
}
function offerUpdate(before: FavoriteEntry, offer: EditionOffer, at: number, event: MouseEvent) {
  index = at
  actions.value?.confirm(before, offer, event.currentTarget as HTMLButtonElement)
}
async function focusRow(edit: FavoriteEdit) {
  await nextTick()
  if (document.activeElement !== document.body && !document.activeElement?.closest('.favorite-notice')) return
  const links = [...shelf.value?.querySelectorAll<HTMLAnchorElement>('a[data-place]') ?? []]
  const link = links.find(link => link.dataset.place === edit.after?.path) ?? links[Math.min(index, links.length - 1)]
  if (!link) return tools.value?.focus()
  link.focus({ preventScroll: true })
  link.scrollIntoView({ block: 'nearest' })
}
</script>

<template>
  <section class="page stack library-view">
    <RecordTools ref="tools" v-model:query="query" v-model:list="list">
      <button v-if="checking || (groups.size && !favoritesUnavailable)" class="button"
              :disabled="!checking && (waiting || !online || actions?.busy)" @click="checking ? stop() : check()">
        <Icon :name="checking ? 'stop' : 'refresh'" :size="18" />{{ checking ? labels.stop : labels.check }}
      </button>
    </RecordTools>
    <p v-if="!personalScope" class="status" role="status">{{ labels.scopeUnavailable }}</p>
    <div v-else-if="waiting || favoritesUnavailable || checking || checked || updates.size || incomplete.size" class="row status" role="status">
      <RecordAccess v-if="waiting" :online="online" />
      <template v-else-if="favoritesUnavailable">
        <span>{{ labels.unavailable }}</span><button class="button" @click="refreshFavorites()">{{ t.retry }}</button>
      </template>
      <template v-else-if="checking">
        <span class="spinner" />
        <span>{{ labels.checking }} {{ done.toLocaleString(languageTag) }} / {{ total.toLocaleString(languageTag) }}</span>
      </template>
      <template v-else>
        <button v-if="updates.size" class="button" :class="{ tonal: onlyNew }" :aria-pressed="onlyNew" @click="onlyNew = !onlyNew">
          <Icon v-if="onlyNew" name="check" :size="18" />{{ labels.onlyNew }}
        </button>
        <template v-if="incomplete.size">
          <span>{{ labels.partial }}</span>
          <button class="button" :disabled="!online || actions?.busy" @click="check(true)">{{ labels.retryCheck }}</button>
        </template>
        <span v-else-if="checked && !updates.size">{{ labels.current }}</span>
      </template>
    </div>
    <div v-if="personalScope && !rows.length && !waiting && !favoritesUnavailable" class="empty-state">
      <Icon name="star" :size="42" />
      <p>{{ needle || onlyNew ? labels.noResults : labels.emptyWatchlist }}</p>
    </div>
    <ul v-if="rows.length" ref="shelf" class="saved-list" :class="{ rows: list }">
      <li v-for="({ entry, offer }, at) in rows" :key="entry.path" :class="{ card: list }">
        <RecordLink :key="String(checked)" :list="list" :entry="entry">
          <button type="button" class="icon-button remove-favorite" :data-intent="'remove:' + entry.path"
                  :aria-label="t.unfollow + ' · ' + entry.title" :title="t.unfollow"
                  :aria-disabled="!!actions?.busy || waiting" @click="remove(entry, at, $event)">
            <Icon name="starFill" :size="20" />
          </button>
        </RecordLink>
        <button v-if="offer" class="button tonal update" aria-haspopup="dialog" :disabled="checking || !online || actions?.busy || waiting"
                :aria-label="labels.newer + ' · ' + entry.title" @click="offerUpdate(entry, offer, at, $event)">
          {{ labels.newer }}
        </button>
      </li>
    </ul>
    <WatchlistActions ref="actions" :offer="path => checking ? undefined : updates.get(path)" @changed="focusRow" @invalid="invalidate" />
  </section>
</template>

<style scoped>
.update { width: 100%; margin-top: 5px; padding-inline: 6px }
.rows .update { margin-top: 0; border-radius: 0 0 12px 12px }
.saved-list :deep(a) { scroll-margin-block-end: 68px }
</style>
