<script setup lang="ts">
import { computed, nextTick, ref, shallowRef, watch } from 'vue'
import { accountRevision } from '../account/browser'
import { personalScope } from '../account/personalScope'
import { socialShareLinks } from '../app/links'
import { previewSourceNames, sourceCatalogRevision } from '../app/runtime'
import type { PublicationSource, PublicAlbum } from '../catalog/publications'
import { t, useLabels } from '../locales'
import { favoriteEntry, followChoice } from '../records/edition'
import { labels } from '../records/labels'
import { inScope, waiting } from '../records/scope'
import { favorites, type FavoriteEdit, type FavoriteEntry } from '../records/storage'
import WatchlistActions from '../records/WatchlistActions.vue'
import Icon from '../ui/Icon.vue'
import ShareMethods from '../ui/ShareMethods.vue'
import Sheet from '../ui/Sheet.vue'
import { pathFor } from './gallery'
import type { AlbumEntry } from './query'

const props = defineProps<{
  items: AlbumEntry[]
  current: (source: PublicationSource, album?: PublicAlbum) => boolean
}>()
const emit = defineEmits<{ invalid: [before: FavoriteEntry, signedPath: string] }>()
const words = useLabels({
  share: ['生成分享链接', '生成分享連結', 'Generate Share Link', '共有リンクを生成'],
  add: ['添加到关注列表', '新增到關注清單', 'Add to watchlist', 'ウォッチリストに追加'],
  remove: ['从关注列表移除', '從關注清單移除', 'Remove from watchlist', 'ウォッチリストから削除'],
  reopen: ['如需操作关注列表，请关闭并重新打开菜单。', '如需操作關注清單，請關閉並重新開啟選單。', 'To use watchlist actions, close and reopen this menu.', 'ウォッチリストを操作するには、このメニューを閉じて開き直してください。'],
})
const actions = ref<InstanceType<typeof WatchlistActions>>()
const menu = shallowRef<{ item: AlbumEntry; entry: FavoriteEntry; anchor: HTMLButtonElement; owner: typeof personalScope.value }>()
const sharing = ref(false)
// The menu can close or another card can be inspected while a previous edit
// is pending. Keep its original publication through confirmation, retry and undo.
const target = shallowRef<{ source: PublicationSource; album?: PublicAlbum; place?: string; button?: HTMLButtonElement }>()
function current() {
  const row = target.value
  return !!row && props.current(row.source, row.album)
}
function selectSource(source: PublicationSource, button: HTMLButtonElement) {
  target.value = { source, button }
}

// Keep the exact signed row that was on screen. A new publication at the
// same path or a change of account must not retarget a pending choice.
const links = computed(() => {
  const selected = menu.value
  if (!selected || waiting.value || !inScope(selected.entry.path)) return
  const { album, source } = selected.item
  if (album.sourceName !== source.sourceName || !props.current(source, album) || !props.items.some(row =>
    row.album === album && row.source === source)) return
  return socialShareLinks({ kind: 'album', sourceName: source.sourceName, albumCid: album.ipfsHash }, previewSourceNames())
})
const choice = computed(() => {
  const selected = menu.value
  return selected?.owner && selected.owner === personalScope.value ? followChoice(selected.entry) : undefined
})
function close() {
  menu.value = undefined
  sharing.value = false
}
watch([accountRevision, sourceCatalogRevision], close, { flush: 'sync' })
watch(personalScope, (next, previous) => {
  // An ownerless menu is public-only. A real retirement still closes it.
  if (previous || !next) close()
  target.value = undefined
}, { flush: 'sync' })
watch(links, value => { if (!value) close() })

function open(item: AlbumEntry, anchor: HTMLButtonElement) {
  if (!anchor.isConnected || menu.value) return
  menu.value = { item, anchor, entry: favoriteEntry(pathFor(item), item.album), owner: personalScope.value }
  if (!links.value) close()
}
defineExpose({ open, watchlist: actions, selectSource })

function change() {
  const selected = menu.value
  const next = choice.value
  if (!personalScope.value || !selected || !next || !links.value || !selected.anchor.isConnected ||
      actions.value?.busy || next.action === 'conflict') return
  target.value = { ...selected.item, place: selected.anchor.dataset.place }
  close()
  actions.value?.choose(next, selected.entry, selected.item.source.signedPath)
}

// A watchlist-only result can disappear on removal. Restore focus by position
// only when it was lost, including after a change from another tab.
watch(favorites, async () => {
  const anchor = menu.value?.anchor ?? document.activeElement
  // Do not change the action under the user's pointer. Sharing the same
  // signed album, however, is independent of its watchlist state.
  if (!sharing.value && menu.value?.owner) close()
  if (!(anchor instanceof HTMLButtonElement) || !anchor.matches('.album-more')) return
  const page = anchor.closest<HTMLElement>('.search-view')
  if (!page) return
  const buttons = () => [...page.querySelectorAll<HTMLButtonElement>('.album-more')]
  const index = buttons().indexOf(anchor)
  await nextTick()
  if (!page.isConnected || anchor.isConnected) return
  if (menu.value?.anchor === anchor) {
    close()
    await nextTick()
  }
  if (document.activeElement !== document.body) return
  const next = buttons()
  const target = next[Math.min(index, next.length - 1)] ?? page.querySelector<HTMLElement>('.grid-heading') ?? page
  target.focus({ preventScroll: true })
  if (target !== page) (target.closest('.album-tile') ?? target).scrollIntoView({ block: 'nearest', inline: 'nearest' })
}, { flush: 'sync' })

// Return to a surviving card before the list changes so preserveListFocus
// can offset the inserted shelf. A removed card can only be found afterwards.
function focusOrigin() {
  const row = target.value
  if (!row) return
  const trigger = row.place
    ? document.querySelector<HTMLButtonElement>('.album-more[data-place="' + CSS.escape(row.place) + '"]')
    : row.button
  trigger?.focus({ preventScroll: true })
  trigger?.closest('.album-tile')?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
}

async function afterEdit(edit: FavoriteEdit) {
  if (edit.index === undefined) return
  await nextTick()
  if (document.activeElement === document.body) focusOrigin()
}
</script>

<template>
  <Sheet v-if="menu && links" class="album-actions" :class="{ 'share-dialog': sharing }"
         :title="sharing ? t.share : menu.entry.title" :anchor="menu.anchor" @close="close">
    <ShareMethods v-if="sharing" :key="links.url" :links="links" />
    <div v-else class="menu-items">
      <button type="button" class="button" autofocus @click="sharing = true">
        <Icon name="share" :size="21" />{{ words.share }}
      </button>
      <p v-if="choice?.action === 'conflict'" role="status">{{ labels.conflict }}</p>
      <button v-else-if="choice" type="button" class="button" :aria-disabled="!!actions?.busy"
              :aria-haspopup="choice.action === 'update' ? 'dialog' : undefined"
              :data-intent="'follow:' + choice.action + ':' + menu.entry.path" @click="change">
        <Icon :name="choice.action === 'remove' ? 'starFill' : 'star'" :size="21" />
        {{ choice.action === 'update' ? labels.update : words[choice.action] }}
      </button>
      <p v-else-if="personalScope && !menu.owner" class="owner-reopen-hint" role="status">{{ words.reopen }}</p>
    </div>
  </Sheet>
  <WatchlistActions ref="actions" :current="current" announce-add
                    @undoing="focusOrigin" @changed="afterEdit" @invalid="(row, path) => emit('invalid', row, path)" />
</template>

<style scoped>
:global(.album-actions header h2) {
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  overflow: hidden;
  overflow-wrap: anywhere;
}
.menu-items { display: grid; gap: 4px }
.menu-items .button { justify-content: flex-start; gap: 14px; text-align: start }
.menu-items p { color: var(--muted); font-size: .93rem; padding: 8px }
</style>
