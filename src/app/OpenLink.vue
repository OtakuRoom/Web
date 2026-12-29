<script setup lang="ts">
import { ref } from 'vue'
import { openPage } from './navigation'
import { parseShare } from './links'
import { appearance } from './preferences'
import Sheet from '../ui/Sheet.vue'
import Icon from '../ui/Icon.vue'

const open = ref(false)
// Wait for explicit input. Reading the clipboard on open could expose
// unrelated private text.
const link = ref('')
const invalid = ref(false)
function close() {
  open.value = false
  invalid.value = false
  link.value = ''
}
function submit() {
  const path = parseShare(link.value)
  if (!path) {
    invalid.value = true
    return
  }
  close()
  openPage(path)
}
</script>

<template>
  <button class="icon-button" type="button" :aria-label="appearance.paste" :title="appearance.open"
          aria-haspopup="dialog" @click="open = true"><Icon name="link" :size="22" /></button>
  <Sheet v-if="open" :title="appearance.paste" @close="close">
    <form class="stack" @submit.prevent="submit">
      <input v-model="link" class="field" autofocus :aria-label="appearance.paste"
             autocomplete="off" spellcheck="false" inputmode="url" maxlength="4096"
             placeholder="https://go.otakuroom.net/…" @input="invalid = false">
      <p v-if="invalid" class="danger" role="alert">{{ appearance.invalid }}</p>
      <button class="button primary">{{ appearance.open }}</button>
    </form>
  </Sheet>
</template>
