<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import { loadSourcePreview, type PublicAlbum, type PublicationSource } from '../app/runtime'
import { abortScope, waitFor } from '../network/abort-scope'
import { t, useLabels } from '../locales'
import { sourceEntry } from '../records/edition'
import FollowButton from '../records/FollowButton.vue'
import Artwork from '../ui/Artwork.vue'
import ShareButton from '../ui/ShareButton.vue'
import AlbumTile from './AlbumTile.vue'
import SourceSubscription from './SourceSubscription.vue'
import SourceFacts from './SourceFacts.vue'
import { sourceLabels as labels } from './sourceLabels'

// Previewing a recommendation must leave the subscription decision to the reader.
// Keep descriptions as text so they cannot load external content on preview.
const props = defineProps<{ source: PublicationSource }>()
// The first eight entries follow the published directory order, which can differ from release order.
const words = useLabels({
  preview: ['相册预览', '相簿預覽', 'Album preview', 'アルバムのプレビュー'],
  collapse: ['收起', '收起', 'Show less', '閉じる'],
})
const description = ref<HTMLParagraphElement>()
const descriptionToggle = ref<HTMLButtonElement>()
const expanded = ref(false)
const clipped = ref(false)
watch([description, () => props.source.description, expanded], ([el, , open], _, cleanup) => {
  if (!el || open) return
  let frame = 0
  const measure = () => {
    const overflow = el.scrollHeight > el.clientHeight + 1
    if (!overflow && descriptionToggle.value === document.activeElement) el.focus({ preventScroll: true })
    clipped.value = overflow
  }
  measure()
  const observer = new ResizeObserver(() => {
    cancelAnimationFrame(frame)
    frame = requestAnimationFrame(measure)
  })
  observer.observe(el)
  cleanup(() => { observer.disconnect(); cancelAnimationFrame(frame) })
}, { flush: 'post' })
const albums = shallowRef<PublicAlbum[]>([])
const state = ref<'loading' | 'done' | 'failed'>('loading')
const lifetime = new AbortController()

async function preview() {
  state.value = 'loading'
  const { signal, dispose } = abortScope(45_000, lifetime.signal)
  try {
    albums.value = await waitFor(loadSourcePreview(props.source, 8, signal), signal)
    state.value = 'done'
  } catch {
    if (!lifetime.signal.aborted) state.value = 'failed'
  } finally { dispose() }
}
onMounted(preview)
onBeforeUnmount(() => lifetime.abort())
</script>

<template>
  <article class="source-preview stack" :data-panel="source.sourceName" :data-loading="state === 'loading'">
    <div class="source-heading">
      <div class="icon"><Artwork :source="source" /></div>
      <h2>{{ source.name || source.sourceName }}</h2>
      <p v-if="source.publisherName" class="muted">{{ labels.publisher }} · {{ source.publisherName }}</p>
      <SourceFacts :source="source" show-tags />
    </div>
    <div class="row actions">
      <SourceSubscription :name="source.sourceName" :title="source.name" />
      <FollowButton :entry="sourceEntry(source)" :signed-path="source.signedPath" compact />
      <ShareButton :target="{ kind: 'source', sourceName: source.sourceName }" compact />
    </div>
    <div v-if="source.description" class="source-description">
      <p ref="description" tabindex="-1" class="description" :class="{ clipped: !expanded }">{{ source.description }}</p>
      <button v-if="clipped || expanded" ref="descriptionToggle" type="button" class="button description-toggle" :aria-expanded="expanded"
              @click="expanded = !expanded">{{ expanded ? words.collapse : t.more }}</button>
    </div>
    <section v-if="albums.length || state !== 'done'">
      <h3>{{ words.preview }}</h3>
      <div v-if="state === 'failed'" class="row">
        <span role="alert">{{ t.failed }}</span>
        <button class="button" type="button" @click="preview">{{ t.retry }}</button>
      </div>
      <div v-else class="preview-strip" data-shelf="preview" :aria-busy="state === 'loading'">
        <template v-if="state === 'loading'"><div v-for="n in 4" :key="n" class="skeleton" /></template>
        <AlbumTile v-for="item of albums" :key="item.ipfsHash" :album="item" :source="source" />
      </div>
    </section>
    <RouterLink class="button tonal" data-place="open-preview" :to="'/source/view/' + source.sourceName">{{ labels.open }}</RouterLink>
    <code class="muted">{{ source.sourceName }}</code>
  </article>
</template>

<style scoped>
.source-heading { display: grid; gap: 6px; justify-items: center; text-align: center }
.icon { width: 110px; aspect-ratio: 1; border-radius: 20% }
.actions { justify-content: center; flex-wrap: wrap }
.source-description { display: grid; gap: 4px; min-width: 0 }
.description { white-space: pre-line; overflow-wrap: anywhere }
.description.clipped { max-height: 12em; overflow: hidden }
.description-toggle { justify-self: start }
.preview-strip { display: grid; grid-auto-flow: column; grid-auto-columns: clamp(118px, 27%, 172px); gap: 8px; padding: 8px 4px; overflow-x: auto; overscroll-behavior-inline: contain }
.skeleton { aspect-ratio: 4/5 }
code { text-align: center; font-size: 12px }
</style>
