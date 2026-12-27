<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { socialShareLinks, type PublicShareTarget } from '../app/links'
import { previewSourceNames } from '../app/runtime'
import { t } from '../locales'
import ShareMethods from './ShareMethods.vue'
import Sheet from './Sheet.vue'
import Icon from './Icon.vue'

const props = defineProps<{ target: PublicShareTarget; compact?: boolean; title?: string }>()
const links = computed(() => socialShareLinks(props.target, previewSourceNames()))
const trigger = ref<HTMLButtonElement>()
const opened = ref(false)

watch(() => links.value?.url, () => { opened.value = false })
</script>

<template>
  <button v-if="links" ref="trigger" type="button" class="publication-share"
          :class="compact ? 'icon-button' : 'button'" :title="title ?? t.share" :aria-label="t.share"
          aria-haspopup="dialog" :aria-expanded="opened" @click="opened = true">
    <Icon name="share" :size="21" /><span v-if="!compact">{{ t.share }}</span>
  </button>
  <Sheet v-if="opened && links" class="share-dialog" :title="t.share" :anchor="trigger" @close="opened = false">
    <ShareMethods :key="links.url" :links="links" />
  </Sheet>
</template>
