<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import { t } from '../locales'
import Icon from '../ui/Icon.vue'
import { previousEdition } from './edition'
import { labels } from './labels'
import { inScope, waiting } from './scope'
import { favorites, historyAlbumKey, type FavoriteEntry } from './storage'
import WatchlistActions from './WatchlistActions.vue'

const props = defineProps<{ entry: FavoriteEntry; compact?: boolean }>()
const actions = ref<InstanceType<typeof WatchlistActions>>()
const trigger = ref<HTMLButtonElement>()
const saved = computed(() => {
  const { path } = props.entry
  const direct = favorites.value.find(row => row.path === path)
  if (direct || !props.entry.album) return direct
  const key = historyAlbumKey(path)
  if (key) return favorites.value.find(row =>
    !row.path.includes('/scene/') && !row.path.includes('scene=') && historyAlbumKey(row.path) === key)
})
const older = computed(() => !saved.value && previousEdition(props.entry))
const label = computed(() => saved.value ? t.value.unfollow : older.value ? labels.value.update : t.value.follow)

function change() {
  if (actions.value?.busy || waiting.value || !inScope(props.entry.path)) return
  if (saved.value) void actions.value?.apply({ before: saved.value })
  else if (older.value) actions.value?.confirm(older.value, props.entry)
  else void actions.value?.apply({ after: props.entry })
}
async function restoreFocus() {
  await nextTick()
  if (document.activeElement === document.body) trigger.value?.focus({ preventScroll: true })
}
</script>

<template>
  <button ref="trigger" type="button" class="bookmark" :data-intent="(saved ? 'unfollow:' : 'follow:') + entry.path" :class="compact ? 'icon-button' : 'button tonal'"
          :aria-pressed="!!saved" :aria-haspopup="older ? 'dialog' : undefined" :aria-label="label" :title="label"
          :aria-disabled="waiting || !!actions?.busy" @click="change">
    <Icon :name="saved ? 'starFill' : 'star'" :size="compact ? 23 : 20" />
    <span v-if="!compact">{{ label }}</span>
  </button>
  <WatchlistActions :key="entry.path" ref="actions" @changed="restoreFocus" />
</template>

<style scoped>
.bookmark[aria-pressed=true]:is(.icon-button) { color: var(--primary) }
</style>
