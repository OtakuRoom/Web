<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, shallowRef } from 'vue'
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
const words = useLabels({ preview: ['相册预览', '相簿預覽', 'Album preview', 'アルバムのプレビュー'] })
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
    <p v-if="source.description" class="description">{{ source.description }}</p>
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
.description { max-height: 12em; overflow: auto; white-space: pre-line }
.preview-strip { display: grid; grid-auto-flow: column; grid-auto-columns: clamp(118px, 27%, 172px); gap: 8px; padding: 8px 4px; overflow-x: auto; overscroll-behavior-inline: contain }
.skeleton { aspect-ratio: 4/5 }
code { text-align: center; font-size: 12px }
</style>
