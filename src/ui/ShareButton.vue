<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { socialShareLinks, type PublicShareTarget } from '../app/links'
import { previewSourceNames } from '../app/runtime'
import { t, useLabels } from '../locales'
import ShareMethods from './ShareMethods.vue'
import Sheet from './Sheet.vue'
import Icon from './Icon.vue'

const props = defineProps<{
  target: PublicShareTarget
  compact?: boolean
  title?: string
  available?: () => boolean
  scenes?: readonly { scene: { identity: string }; index: number; title: string }[]
}>()
const labels = useLabels({
  target: ['分享相册或本页场景', '分享相簿或本頁場景', 'Share album or scene on this page', 'アルバムまたはこのページのシーンを共有'],
})
const links = computed(() => props.available && !props.available() ? undefined : socialShareLinks(props.target, previewSourceNames()))
const trigger = ref<HTMLButtonElement>()
const opened = ref(false)
const choice = ref<string>()
const selected = computed(() => {
  if (!links.value || !choice.value) return links.value
  const row = props.scenes?.find(row => row.scene.identity === choice.value)
  if (props.target.kind !== 'album' || !row) return
  return socialShareLinks({ ...props.target, kind: 'scene', sceneIdentity: row.scene.identity }, previewSourceNames())
})

function open() {
  if (links.value) opened.value = true
}

function close() {
  opened.value = false
  choice.value = undefined
}

// A publisher or account can change during the click, before Vue removes the sheet.
function checkOpen(event: Event) {
  if (opened.value && selected.value) return
  event.preventDefault()
  event.stopPropagation()
}
defineExpose({ close })
watch(() => links.value?.url, close, { flush: 'sync' })
</script>

<template>
  <button v-if="links" ref="trigger" type="button" class="publication-share"
          :class="compact ? 'icon-button' : 'button'" :title="title ?? t.share" :aria-label="title ?? t.share"
          aria-haspopup="dialog" :aria-expanded="opened" @click="open">
    <Icon name="share" :size="21" /><span v-if="!compact">{{ t.share }}</span>
  </button>
  <Sheet v-if="opened && selected" class="share-dialog" :title="t.share" :anchor="trigger"
         @click.capture="checkOpen" @auxclick.capture="checkOpen" @close="close">
    <select v-if="scenes?.length" class="field" :aria-label="labels.target" :value="choice ?? ''"
            @change="choice = ($event.target as HTMLSelectElement).value">
      <option value="">{{ t.album }}</option>
      <option v-for="{ scene, index, title } in scenes" :key="scene.identity" :value="scene.identity">
        {{ t.scene }} {{ index + 1 }}{{ title ? ' · ' + title.slice(0, 80) : '' }}
      </option>
    </select>
    <ShareMethods :key="selected.url" :links="selected" :focus-copy="choice === undefined" />
  </Sheet>
</template>

<style scoped>
select { margin-bottom: 10px }
</style>
