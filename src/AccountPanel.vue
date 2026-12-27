<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { t as common } from './i18n'
import { accountState } from './account/browser'
import { accountLink, amount, balance, coinUnit, issueText, statusText, t, triggerLabel } from './account-ui'

const router = useRouter()
const quick = computed(() => ['album', 'scene'].includes(String(route.name)))
const open = ref(false)
const route = useRoute()
const id = useId()
const root = ref<HTMLElement>()
const panel = ref<HTMLElement>()
const trigger = ref<HTMLButtonElement>()
const closeButton = ref<HTMLButtonElement>()
const nativePopover = typeof HTMLElement.prototype.showPopover === 'function'
let headerResize: ResizeObserver | undefined
function positionPopover() {
  const anchor = trigger.value
  if (!anchor || !open.value) return
  const top = (anchor.closest('header') ?? anchor).getBoundingClientRect().bottom
  const right = document.documentElement.clientWidth - anchor.getBoundingClientRect().right
  panel.value?.style.setProperty('--panel-top', Math.ceil(top) + 8 + 'px')
  panel.value?.style.setProperty('--panel-right', Math.max(12, right) + 'px')
}
function setOpen(value: boolean) {
  open.value = value
  if (!value) return
  positionPopover()
  void nextTick(() => {
    if (!open.value || !panel.value) return
    panel.value.scrollTop = 0
    closeButton.value?.focus({ preventScroll: true })
  })
}
function closePanel(returnFocus = true) {
  if (!open.value) return
  if (nativePopover) panel.value?.hidePopover()
  else setOpen(false)
  if (returnFocus) trigger.value?.focus({ preventScroll: true })
}
function leavePanel(event: Event) {
  if (open.value && !event.composedPath().includes(root.value!)) closePanel(false)
}

function activate() {
  if (!quick.value) void router.push(accountLink(route, '/account'))
  else if (!nativePopover) setOpen(!open.value)
}
watch(() => route.fullPath, () => closePanel(false), { flush: 'sync' })
onMounted(() => {
  const header=trigger.value?.closest('header')
  if (header) {
    headerResize=new ResizeObserver(positionPopover)
    headerResize.observe(header)
  }
  document.addEventListener('focusin', leavePanel)
  if (!nativePopover) document.addEventListener('pointerdown', leavePanel)
})
onBeforeUnmount(() => {
  headerResize?.disconnect()
  document.removeEventListener('focusin', leavePanel)
  document.removeEventListener('pointerdown', leavePanel)
})
</script>

<template>
  <div ref="root" class="account-panel" @keydown.esc.stop.prevent="closePanel()">
    <button ref="trigger" class="secondary compact" type="button" :aria-expanded="quick ? open : undefined"
      :aria-current="route.name === 'account' ? 'page' : route.path.startsWith('/account/') ? 'location' : undefined"
      :aria-controls="quick ? id : undefined" :aria-haspopup="quick ? 'dialog' : undefined" :aria-label="triggerLabel" :title="triggerLabel"
      :popovertarget="quick ? id : undefined" @click="activate">
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="8" r="4" /><path d="M4 21v-1a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v1" />
      </svg>
      <span class="account-label">
        <span :class="{ 'account-prefix': balance }">{{ balance ? t.account + ' · ' : t.account }}</span>{{ amount }}<span v-if="balance" :class="{ 'account-unit': amount.length > 2 }">{{ ' ' + coinUnit(amount) }}</span>
      </span>
    </button>
    <section v-if="quick" ref="panel" :id="id" popover="auto" role="dialog" :aria-label="t.account"
      :class="{ 'account-popover': open }" :hidden="!open"
      @beforetoggle="setOpen(($event as ToggleEvent).newState === 'open')" @keydown.stop @keydown.esc.prevent="closePanel()">
      <template v-if="open">
        <div class="account-heading">
          <h2>{{ t.account }}</h2>
          <button ref="closeButton" class="account-close" type="button" :aria-label="common.close" @click="closePanel()">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>
          </button>
        </div>
        <div v-if="accountState.status === 'signed-in'" class="account-wallet">
          <strong>{{ balance || t.balanceUnknown }}</strong>
          <p v-if="accountState.lastCost !== undefined">{{ t.lastCost }}: {{ accountState.lastCost }} {{ coinUnit(accountState.lastCost) }}</p>
        </div>
        <p v-else role="status">{{ statusText }}</p>
        <p v-if="issueText" role="status">{{ issueText }}</p>
        <RouterLink :to="accountLink(route, '/account')" class="button secondary">{{ t.account }}</RouterLink>
        <RouterLink :to="accountLink(route, '/account/security')" class="button secondary">{{ t.security }}</RouterLink>
      </template>
    </section>
  </div>
</template>

<style scoped>
.account-panel { min-width: 0; max-width: 20rem; }
.account-panel > button {
  position: relative; gap: .4rem; max-width: 100%; min-height: 44px; white-space: nowrap;
}
.account-label { min-width: 0; overflow: hidden; text-overflow: ellipsis; }
.account-panel svg { width: 20px; height: 20px; flex: none; stroke: currentColor; fill: none; stroke-width: 1.8; stroke-linecap: round; }
.account-popover {
  position: fixed; inset: var(--panel-top) var(--panel-right) auto auto; margin: 0; z-index: 15;
  width: min(26rem, 100% - 1.5rem); max-height: calc(100dvh - var(--panel-top) - max(.75rem, env(safe-area-inset-bottom)));
  display: grid; grid-template-columns: minmax(0, 1fr); gap: .75rem; padding: 0 1rem 1rem;
  color: inherit; background: var(--surface); border: 1px solid var(--line); border-radius: 16px;
  overflow: auto; overflow-wrap: anywhere; overscroll-behavior: contain; scroll-padding-top: 3.5rem;
  box-shadow: 0 14px 40px #0006;
}
.account-heading { display: flex; align-items: center; justify-content: space-between; padding-top: .35rem; margin-right: -.5rem; }
.account-close { width: 44px; padding: 0; color: inherit; background: transparent; }
.account-close:hover { background: var(--surface-raised); }
.account-wallet { display: flex; flex-wrap: wrap; gap: .5rem; align-items: center; padding-bottom: .75rem; border-bottom: 1px solid var(--line); }
.account-wallet strong { font-size: 1.2rem; color: var(--accent); flex: 1 1 auto; }
.account-wallet p { flex-basis: 100%; font-size: .85rem; }
.account-panel > button[aria-current] { border-color: var(--accent); box-shadow: inset 0 -2px var(--accent); }
.account-popover .button { min-height: 44px; }
@media (min-height: 360px) {
  .account-heading { position: sticky; top: 0; background: var(--surface); z-index: 1; }
}
@media (max-width: 620px) {
  .account-panel { max-width: clamp(100px, 100vw - 220px, 12rem); }
  .account-panel > button { gap: .2rem; font-size: .82rem; padding: .45rem .3rem; }
  .account-panel > button svg { width: 18px; height: 18px; }
  .account-prefix { position: absolute; inset: 0; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
  .account-popover { inset-inline: .75rem; width: auto; }
}
@media (max-width: 370px) {
  .account-unit { position: absolute; inset: 0; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
}
</style>
