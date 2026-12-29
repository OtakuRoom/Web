<script setup lang="ts">
import { ref } from 'vue'
import { openPage } from './navigation'
import { parseShareInput, shareInputLimit } from './links'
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
// Single-line inputs strip line breaks and truncate at maxlength before the input event.
function checkTransfer(event: ClipboardEvent | DragEvent) {
  const input = event.currentTarget as HTMLInputElement
  const paste = 'clipboardData' in event
  const text = (paste ? event.clipboardData : event.dataTransfer)?.getData('text/plain')
  const replaced = paste ? input.selectionEnd! - input.selectionStart! : 0
  if (text && input.value.length - replaced + text.length <= shareInputLimit && !/[\r\n]/.test(text)) return
  event.preventDefault()
  link.value = ''
  invalid.value = true
}
function submit() {
  const path = parseShareInput(link.value)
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
             autocomplete="off" spellcheck="false" inputmode="url" :maxlength="shareInputLimit"
             @paste="checkTransfer" @drop="checkTransfer"
             placeholder="https://go.otakuroom.net/…" @input="invalid = false">
      <p v-if="invalid" class="danger" role="alert">{{ appearance.invalid }}</p>
      <button class="button primary">{{ appearance.open }}</button>
    </form>
  </Sheet>
</template>
