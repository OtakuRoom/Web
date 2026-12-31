<script setup lang="ts">
import { ref } from 'vue'
import { personalScope } from '../account/personalScope'
import { t } from '../locales'
import Icon from '../ui/Icon.vue'
import { labels } from './labels'

// Filter saved titles in place. Let each layout adapt to the screen so
// readers can switch views without adjusting the spacing themselves.
const query = defineModel<string>('query', { required: true })
const list = defineModel<boolean>('list', { required: true })
const input = ref<HTMLInputElement>()
defineExpose({ focus: () => input.value?.focus({ preventScroll: true }) })
</script>

<template>
  <div class="tools row">
    <label class="row">
      <Icon name="search" :size="20" />
      <input ref="input" v-model="query" name="record-filter" class="list-filter" type="search" autocomplete="off"
             :aria-label="t.search" :placeholder="labels.search" :disabled="!personalScope" maxlength="300">
    </label>
    <slot />
    <button class="icon-button" :aria-label="list ? labels.grid : labels.list" :title="list ? labels.grid : labels.list"
            @click="list = !list"><Icon :name="list ? 'grid' : 'list'" /></button>
  </div>
</template>

<style scoped>
.tools { gap: 4px }
label { flex: 1; border-radius: 999px; padding: 0 14px; background: var(--soft); color: var(--muted); max-width: 34rem }
label:focus-within { outline: 2px solid var(--primary) }
input { width: 100%; min-height: 44px; color: var(--ink) }
input:focus-visible { outline: 2px solid transparent }
.tools :deep(.button) { max-width: 43%; padding-inline: 10px }
</style>
