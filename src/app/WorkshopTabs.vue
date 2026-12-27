<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { fixedSources } from '../catalog/subscriptions'
import { t } from '../locales'
import { categoryOptions } from '../workshop/labels'
import Icon from '../ui/Icon.vue'

const route = useRoute()
const selected = computed(() => route.name === 'categories'
  ? categoryOptions.value.find(item => item.key === (route.params.category || 'all')) : undefined)
const firstTab = computed(() => fixedSources.value?.length === 1 ? t.value.album : fixedSources.value ? t.value.source : t.value.subscribed)
const trigger = ref<HTMLButtonElement>()
const menu = ref<HTMLElement>()
const opened = ref(false)
const actions = computed(() => [
  { href: '/search', title: t.value.globalSearch, icon: 'search' },
  { href: '/favorites', title: t.value.watchlist, icon: 'star' },
  { href: '/history', title: t.value.history, icon: 'history' },
] as const)

function hide(restore = false) {
  opened.value = false
  if (restore) trigger.value?.focus()
}
function toggle() {
  if (opened.value) return hide()
  opened.value = true
  void nextTick(() => (menu.value?.querySelector<HTMLElement>('[aria-current]') ?? menu.value?.querySelector('a'))?.focus())
}
function step(offset: number) {
  const links = [...menu.value?.querySelectorAll('a') ?? []]
  const index = links.indexOf(document.activeElement as HTMLAnchorElement)
  links[(index + offset + links.length) % links.length]?.focus()
}
watch(() => route.fullPath, () => hide())
</script>

<template>
  <nav class="workshop-tabs" :aria-label="t.workshop" :class="{ dedicated: fixedSources }">
    <RouterLink to="/" class="tab primary-tab" :title="firstTab" :aria-label="firstTab">
      <Icon :name="fixedSources ? 'grid' : 'pin'" :size="20" />
      <span>{{ firstTab }}</span>
    </RouterLink>
    <RouterLink v-if="!fixedSources" to="/explore" class="tab primary-tab" :title="t.explore" :aria-label="t.explore">
      <Icon name="broadcast" :size="21" /><span>{{ t.explore }}</span>
    </RouterLink>
    <div class="category-picker" @keydown.esc.prevent="hide(true)" @focusout="!($event.currentTarget as HTMLElement).contains($event.relatedTarget as Node) && hide()">
      <button ref="trigger" type="button" class="tab category-tab" :aria-label="selected ? selected.name + ' · ' + t.categories : t.categories" :title="t.categories"
              :aria-expanded="opened" :aria-current="selected ? 'page' : undefined"
              @click="toggle" @keydown.down.prevent="toggle">
        <Icon :name="selected?.icon ?? 'category'" :size="19" />
        <span>{{ selected?.name ?? t.categories }}</span><Icon name="down" :size="16" />
      </button>
      <template v-if="opened">
        <div class="dismiss" @pointerdown.prevent="hide(true)" />
        <div ref="menu" class="category-list" @keydown.down.prevent="step(1)" @keydown.up.prevent="step(-1)">
          <RouterLink v-for="item of categoryOptions" :key="item.key" class="list-row" :to="'/categories/' + item.key"
                      :aria-current="selected?.key === item.key ? 'page' : undefined" @click="hide()">
            <Icon :name="item.icon" :size="20" />{{ item.name }}
            <Icon v-if="selected?.key === item.key" name="check" :size="19" />
          </RouterLink>
        </div>
      </template>
    </div>
    <RouterLink v-for="item of actions" :key="item.href" :to="item.href" class="tab action"
                :aria-label="item.title" :title="item.title">
      <Icon :name="item.icon" :size="22" /><span>{{ item.title }}</span>
    </RouterLink>
  </nav>
</template>

<style scoped>
.workshop-tabs {
  height: 48px;
  display: flex;
  padding-inline: max(4px, calc(var(--gutter) - 6px));
  gap: 4px;
  align-items: stretch;
  position: relative;
  background: var(--bg);
}
.tab {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  white-space: nowrap;
  color: var(--muted);
  padding-inline: 16px;
  min-width: 44px;
  height: 48px;
  position: relative;
  font-size: 15px;
  font-weight: 500;
}
.tab:focus-visible { outline-offset: -3px }
.tab:hover { background: var(--pressed); border-radius: 12px }
.tab[aria-current] { color: var(--primary); text-shadow: 0 0 .45px currentColor }
@media (forced-colors: active) {
  .tab[aria-current]::after { border-bottom: 3px solid Highlight }
}
.tab[aria-current]::after {
  content: '';
  position: absolute;
  width: calc(100% - 16px);
  max-width: 76px;
  height: 3px;
  border-radius: 4px 4px 0 0;
  bottom: 0;
  background: currentColor;
}
.category-tab { width: 100%; gap: 5px }
.category-tab span { max-width: 10em; text-overflow: ellipsis; overflow: hidden }
.category-list {
  display: grid;
  position: absolute;
  padding: 6px;
  width: 232px;
  max-height: calc(100dvh - var(--header) - 64px);
  overflow: auto;
  top: calc(100% + 2px);
  z-index: 2;
  border-radius: 14px;
  background: var(--surface);
  box-shadow: var(--shadow);
}
.category-list .list-row { min-height: 46px; padding-block: 8px }
.category-list .list-row[aria-current] { color: var(--on-tonal); background: var(--tonal); font-weight: 600 }
.category-list .list-row svg:nth-child(2) { margin-inline-start: auto }
.dismiss { position: fixed; inset: 0; z-index: 1 }
@media (max-width: 1000px) {
  .action span { display: none }
  .tab { padding-inline: 12px }
  .category-picker { margin-inline-end: auto }
  .category-list { left: min(37%, calc(100% - 242px)) }
}
@media (max-width: 680px) {
  .workshop-tabs { gap: 0 }
  .tab { padding-inline: 4px; font-size: 14px; gap: 4px }
  .action { flex: 0 0 44px }
  .primary-tab { flex: 1 0 auto }
  .category-picker { flex: 1 1 auto; min-width: 58px }
  .category-tab { gap: 0 }
  .category-tab svg:first-child { display: none }
  .category-tab span { max-width: 6em }
  .category-tab { min-width: 44px }
  .category-tab svg { flex: none }
  .category-list { left: 50%; transform: translateX(-50%) }
}
@media (orientation: landscape) and (max-height: 560px) {
  .action span { display: none }
  .category-picker { margin-inline-end: auto }
}
@media (max-width: 365px) {
  .primary-tab svg { display: none }
  :lang(en) .category-picker { min-width: 44px }
  :lang(en) .category-tab svg:first-child { display: block }
  :lang(en) .category-tab span { display: none }
  .tab { font-size: 13px; padding-inline: 2px }
}
@media (max-width: 465px) {
  :lang(en) .primary-tab svg, :lang(ja) .primary-tab svg { display: none }
  :lang(en) .tab, :lang(ja) .tab { font-size: 13px }
}
@media (orientation: landscape) and (max-height: 560px) and (max-width: 640px) {
  .workshop-tabs { padding-inline: 2px }
  .workshop-tabs .primary-tab svg, .workshop-tabs .category-tab svg:first-child { display: block }
  .primary-tab span, .category-tab span { display: none }
  .category-picker { min-width: 44px }
  .category-tab { padding-inline: 0 }
}
</style>
