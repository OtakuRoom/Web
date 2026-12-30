<script setup lang="ts">
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import { resumeReading } from '../app/navigation'
import { parseShare } from '../app/links'
import { openBrowseRecord } from '../reader/browseIntent'
import { t } from '../locales'
import Artwork from '../ui/Artwork.vue'
import Icon from '../ui/Icon.vue'
import { recordPreview } from './artwork'
import { openVisit } from './sceneHistory'
import type { LibraryEntry } from './storage'

const props = defineProps<{
  entry: LibraryEntry
  list?: boolean
  resume?: boolean
  detail?: string
  visits?: readonly LibraryEntry[]
}>()
const router = useRouter()
// A saved title and preview can outlive the edition. Offer album actions on verified catalog cards and details.
const path = computed(() => parseShare(props.entry.path)!)
const preview = computed(() => recordPreview(path.value))
const kind = computed(() => path.value.startsWith('/source/') ? 'source' : path.value.includes('/scene/') ? 'scene' : 'album')
const title = computed(() => props.entry.title.trim() || t.value[kind.value])
const hue = computed(() => {
  let hash = 0
  for (const c of path.value) hash = (hash * 31 + c.charCodeAt(0)) % 360
  return hash
})
const initial = computed(() => String.fromCodePoint(title.value.codePointAt(0)!))
function openRecord(event: MouseEvent) {
  if (kind.value !== 'scene') return
  openBrowseRecord(router, path.value, event)
}
</script>

<template>
  <div class="record" :class="{ horizontal: list, poster: !list }">
    <div class="art">
      <Artwork v-if="preview" v-bind="preview" />
      <div v-else class="initial" aria-hidden="true" :style="{ '--hue': hue }">
        <Icon v-if="kind !== 'album'" :name="kind === 'scene' ? 'image' : 'broadcast'" :size="list ? 20 : 32" />
        <span v-else>{{ initial }}</span>
      </div>
    </div>
    <div class="caption">
      <h2 v-if="resume">{{ t.resume }}</h2>
      <small v-else-if="detail" class="edition" :title="detail" dir="auto">{{ detail }}</small>
      <small v-else-if="list" class="muted">{{ t[kind] }}</small>
      <a v-if="resume" :href="path" :data-place="'resume:' + path" :title="title" :aria-description="t.resume"
         @click="resumeReading($event, path)"><span dir="auto">{{ title }}</span></a>
      <a v-else-if="visits" :href="path" :data-place="path" :title="title"
         @click="openVisit($event, router, path, visits)"><span dir="auto">{{ title }}</span></a>
      <RouterLink v-else :to="path" :data-place="path" :title="title" @click.capture="openRecord"
                  :aria-description="detail"><span dir="auto">{{ title }}</span></RouterLink>
    </div>
    <div v-if="$slots.default" class="actions"><slot /></div>
  </div>
</template>

<style scoped>
.record { position: relative; min-width: 0; isolation: isolate; border-radius: 9px }
.art { display: grid; place-items: center; color: var(--muted); border-radius: inherit; background: var(--soft) }
.initial {
  display: grid;
  place-items: center;
  width: 100%;
  height: 100%;
  border-radius: inherit;
  color: hsl(var(--hue) 27% 31%);
  background: hsl(var(--hue) 34% 90%);
  font-size: 2.35rem;
  font-weight: 600;
}
:root[data-theme="dark"] .initial { color: hsl(var(--hue) 32% 84%); background: hsl(var(--hue) 24% 25%) }
.horizontal .initial { font-size: 1.6rem }
.horizontal { display: flex; align-items: center; gap: 12px; padding: 8px; min-height: 88px }
.horizontal .art { width: 60px; height: 75px; flex: none; border-radius: 6px }
.horizontal .caption { min-width: 0; flex: 1 }
.horizontal .actions { display: flex; align-items: center; flex-wrap: wrap; justify-content: end; max-width: 40% }
.poster { aspect-ratio: 4 / 5; display: flex; align-items: end; color: white; background: #302a39 }
.poster .art { position: absolute; inset: 0; z-index: -1 }
.poster .actions { position: absolute; top: 0; right: 0 }
.poster .caption { width: 100%; background: #131019ca; border-radius: 0 0 8px 8px; padding: 6px 8px; font-size: .9rem }
.actions { position: relative; z-index: 2 }
.edition { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; text-wrap: balance; font-size: .75rem }
.horizontal .edition { color: var(--muted) }
h2 { color: var(--primary); font-size: .9rem; margin-block-end: 3px }
a { display: block; font-weight: 550; line-height: 1.38; min-width: 0 }
a span { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden }
a::after { content: ''; position: absolute; inset: 0; z-index: 1; border-radius: 9px }
.record:has(.thumbnail-retry) .art { z-index: 2 }
.poster:has(.thumbnail-retry) .art { bottom: 54px }
.poster:has(.thumbnail-retry) .actions { top: auto; bottom: 52px }
a:focus-visible::after { outline: 3px solid var(--primary); outline-offset: 1px }
@media (hover: hover) {
  .horizontal:hover { background: var(--pressed) }
  .poster a:hover::after { box-shadow: inset 0 0 0 2px var(--primary) }
}
</style>
