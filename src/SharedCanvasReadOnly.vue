<script setup lang="ts">
import { computed, ref, watch } from 'vue'
// Pixi's official CSP adapter replaces generated shader-uniform functions.
import '@pixi/unsafe-eval'
import { createCanvasRenderer, type TextureProvider } from '@otakuroom/canvas-renderer'
import { ALPHA_MODES, BaseTexture, Texture } from 'pixi.js'
import type { ReaderCanvas } from './reader-state'
import { t } from './i18n'

const props = defineProps<{ scene: ReaderCanvas; zoom: number; cascade?: boolean; label: string }>()
const emit = defineEmits<{ error: [reason: unknown]; ready: [] }>()
const host = ref<HTMLDivElement>()
const ready = ref(false)
const failed = ref(false)
const ratio = computed(() => {
  const size = props.scene.config.canvasSize
  return size && Number.isFinite(size.width / size.height) && size.width > 0 && size.height > 0
    ? size.width / size.height : 1
})
const hostStyle = computed(() => ({
  aspectRatio: String(ratio.value),
  maxWidth: props.cascade ? '100%' : `min(100%, calc(100cqh * ${props.zoom * ratio.value}))`,
}))

// Renderer receives only pre-decoded, already authorized local texture bytes.
// It cannot fetch a URL or obtain a new key from this host.
watch([host, () => props.scene], async ([element, scene], _, onCleanup) => {
  if (!element) return
  ready.value = false
  failed.value = false
  const owned = new Map<string, {texture: Texture; bitmap: ImageBitmap; references: number}>()
  const textureIds = new Map<Texture, string>()
  let renderer: ReturnType<typeof createCanvasRenderer> | undefined
  let observer: ResizeObserver | undefined
  let closed = false
  function dispose() {
    if (closed) return
    closed = true
    observer?.disconnect()
    try { renderer?.dispose() }
    finally {
      renderer = undefined
      for (const item of owned.values()) {
        try { item.texture.destroy(true) } finally { item.bitmap.close() }
      }
      owned.clear()
      textureIds.clear()
    }
  }
  onCleanup(dispose)
  try {
    const size = scene.config.canvasSize
    if (!size || !Number.isSafeInteger(size.width) || !Number.isSafeInteger(size.height) || size.width < 1 ||
        size.height < 1 || size.width > 8192 || size.height > 8192 ||
        !scene.config.layers?.length || scene.config.layers.length > 64 ||
        scene.textures.length < 1 || scene.textures.length > 128) throw new Error('Unsupported canvas size.')
    // Bound the decoded resources before allocating WebGL textures.
    let pixels = 0
    for (const source of scene.textures) {
      pixels += source.width * source.height
      if (!source.id || owned.has(source.id) || !Number.isSafeInteger(source.width) || !Number.isSafeInteger(source.height) ||
          source.width < 1 || source.height < 1 || source.width > 8192 || source.height > 8192 ||
          pixels > 64 * 1024 * 1024 || !/^image\/(png|jpeg|webp|gif)$/.test(source.source.type)) {
        throw new Error('Unsupported canvas texture.')
      }
      // WebGL ignores unpack-premultiplication for ImageBitmap sources. Supply
      // premultiplied pixels explicitly to match Pixi’s PMA blend mode.
      const bitmap = await createImageBitmap(source.source, {premultiplyAlpha:'premultiply'})
      if (closed) { bitmap.close(); return }
      if (bitmap.width !== source.width || bitmap.height !== source.height) {
        bitmap.close()
        throw new Error('Canvas texture size does not match.')
      }
      try {
        const texture = new Texture(new BaseTexture(bitmap, {alphaMode:ALPHA_MODES.PMA}))
        owned.set(source.id,{texture,bitmap,references:0})
        textureIds.set(texture,source.id)
      } catch (error) { bitmap.close(); throw error }
    }
    if (closed) return
    const textures: TextureProvider = {
      acquire(request) {
        const item = owned.get(request.id)
        if (!item || item.bitmap.width !== request.size.width || item.bitmap.height !== request.size.height) {
          throw new Error('Unverified canvas texture.')
        }
        item.references++
        return item.texture
      },
      release(texture) {
        const id = textureIds.get(texture)
        const item = id === undefined ? undefined : owned.get(id)
        if (item && item.references > 0) item.references--
      },
    }
    const viewport = element.getBoundingClientRect()
    renderer = createCanvasRenderer({
      element, textures, width: Math.max(1, Math.round(viewport.width)), height: Math.max(1, Math.round(viewport.height)),
      resolution: Math.min(devicePixelRatio || 1, 2), editable: false,
    })
    // Never permit an editable action, even if a producer accidentally included
    // a layer-level editor flag.
    await renderer.apply({
      ...scene.config, configType:'build', enableGizmo:false,
      layers:scene.config.layers.map(layer => ({...layer,enableGizmo:false})),
    })
    if (closed) return
    observer = new ResizeObserver(entries => {
      const {width,height} = entries[0]?.contentRect ?? {width:0,height:0}
      if (width > 0 && height > 0) renderer?.resize(Math.round(width),Math.round(height))
    })
    observer.observe(element)
    ready.value = true
    emit('ready')
  } catch (error) {
    if (!closed) {
      dispose()
      failed.value = true
      emit('error', error)
    }
  }
}, {immediate:true,flush:'post'})
</script>

<template>
  <div class="shared-canvas" :style="hostStyle" :aria-label="label" :aria-busy="!ready && !failed">
    <div ref="host" class="canvas-surface" />
    <div v-if="!ready" class="canvas-loading" role="status">{{ failed ? t.authorizedLoadFailed : t.loading }}</div>
  </div>
</template>

<style scoped>
.shared-canvas { position:relative; width:100%; min-width:0; overflow:hidden; }
.canvas-surface { width:100%; height:100%; position:absolute; inset:0; pointer-events:none; }
.canvas-surface :deep(canvas) { display:block; width:100%; height:100%; }
.canvas-loading { position:absolute; inset:0; display:grid; place-items:center; color:#bcb6c7; font-size:.9rem; }
</style>
