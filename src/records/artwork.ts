import { ref, watch } from 'vue'
import { accountRevision } from '../account/browser'
import { albumPath, historyAlbumKey, sourceHintOf } from '../app/links'
import { previewSourceNames, sourceCatalogRevision } from '../app/runtime'
import type { PublicAlbum, PublicScene, PublicationSource } from '../catalog/publications'

type Preview = { album: PublicAlbum } | { scene: PublicScene } | { source: PublicationSource }

// Reuse only objects issued by the current reader. Looking at a saved list must
// never enumerate manifests, open a scene or follow an arbitrary stored URL.
const generation = ref(0)
const recent = new Map<string, Preview>()
const sources = new Map<string, WeakRef<PublicationSource>>()

function clear() {
  recent.clear()
  sources.clear()
  generation.value++
}
watch([() => accountRevision.value, () => sourceCatalogRevision.value], clear, { flush: 'sync' })
globalThis.window?.addEventListener('pagehide', clear)

function store<T>(map: Map<string, T>, key: string, value: T) {
  map.delete(key)
  map.set(key, value)
  if (map.size > 96) map.delete(map.keys().next().value!)
}

export function rememberSource(source: PublicationSource) {
  store(sources, source.sourceName, new WeakRef(source))
}

export function rememberArtwork(album: PublicAlbum, scene?: PublicScene) {
  store(recent, albumPath(album.ipfsHash, album.sourceName), { album })
  if (scene) store(recent, albumPath(album.ipfsHash, album.sourceName, scene.identity), { scene })
}

export function recordPreview(path: string): Preview | undefined {
  // Notify already mounted cards after invalidating the non-reactive object cache.
  void generation.value
  const name = sourceHintOf(path)
  if (!name || !previewSourceNames().includes(name)) return
  if (path.startsWith('/source/')) {
    const source = sources.get(name)?.deref()
    return source && { source }
  }
  return recent.get(path) ?? recent.get(historyAlbumKey(path) ?? '')
}
