<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import { personalScope } from '../account/personalScope'
import { t } from '../locales'
import Icon from '../ui/Icon.vue'
import { followChoice } from './edition'
import { labels } from './labels'
import { inScope, waiting } from './scope'
import type { FavoriteEntry } from './storage'
import WatchlistActions from './WatchlistActions.vue'

type Actions = InstanceType<typeof WatchlistActions>
const props = defineProps<{ entry: FavoriteEntry; signedPath: string; compact?: boolean; shared?: Actions }>()
const emit = defineEmits<{ select: [trigger: HTMLButtonElement]; invalid: [signedPath: string] }>()
const local = ref<Actions>()
const actions = computed(() => props.shared ?? local.value)
const trigger = ref<HTMLButtonElement>()
const choice = computed(() => followChoice(props.entry))
const label = computed(() => {
  switch (choice.value.action) {
    case 'add': return t.value.follow
    case 'remove': return t.value.unfollow
    case 'update': return labels.value.update
    case 'conflict': return labels.value.conflict
  }
})
const binding = computed(() => {
  const { path, album } = props.entry
  return JSON.stringify([path, album?.signer, album?.identity, album?.version, props.signedPath])
})

function change() {
  if (!personalScope.value || actions.value?.busy || waiting.value || !inScope(props.entry.path)) return
  const next = choice.value
  if (trigger.value && next.action !== 'conflict') emit('select', trigger.value)
  actions.value?.choose(next, props.entry, props.signedPath)
}
async function restoreFocus() {
  await nextTick()
  if (document.activeElement === document.body) trigger.value?.focus({ preventScroll: true })
}
</script>

<template>
  <button ref="trigger" type="button" class="bookmark" :data-intent="'follow:' + choice.action + ':' + binding" :class="compact ? 'icon-button' : 'button tonal'"
          :aria-pressed="choice.action === 'remove'" :aria-haspopup="choice.action === 'update' ? 'dialog' : undefined" :aria-label="label" :title="label"
          :aria-disabled="!personalScope || waiting || !!actions?.busy || choice.action === 'conflict'" @click="change">
    <Icon :name="choice.action === 'conflict' ? 'alert' : choice.action === 'remove' ? 'starFill' : 'star'" :size="compact ? 23 : 20" />
    <span v-if="!compact">{{ label }}</span>
  </button>
  <WatchlistActions v-if="!shared && choice.action !== 'conflict'" :key="binding" ref="local"
                    @changed="restoreFocus" @invalid="(_, path) => emit('invalid', path)" />
</template>

<style scoped>
.bookmark[aria-pressed=true]:is(.icon-button) { color: var(--primary) }
</style>
