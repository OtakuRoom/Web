<script setup lang="ts">
import '@pixi/unsafe-eval'
import { createCanvasRenderer, type TextureProvider } from '@otakuroom/canvas-renderer'
import { ALPHA_MODES, BaseTexture, Texture } from 'pixi.js'
import { ref, watch } from 'vue'
import { checkDimensions, maxImagePixels } from '../media/images'
import { visualMedia, type ReaderCanvas } from './state'
import { hasPixels } from './visibility'

const props = defineProps<{ scene: ReaderCanvas; label: string; zoom?: number }>()
const emit = defineEmits<{ ready: [frame: HTMLCanvasElement]; error: [reason: unknown] }>()
const host = ref<HTMLElement>()
const loading = ref(true)

watch([host, () => props.scene], async ([element, scene], _, dispose) => {
  if (!element) return
  loading.value = true
  let stopped = false
  let renderer: ReturnType<typeof createCanvasRenderer> | undefined
  let frame = 0
  const sources = new Map<string, { bitmap: ImageBitmap; texture: Texture }>()
  const references = new Map<Texture, number>()
  const size = scene.config.canvasSize

  function resize() {
    const { clientWidth, clientHeight } = element!
    if (!clientWidth || !clientHeight) return
    const ratio = Math.min(devicePixelRatio || 1, 2, 4096 / Math.max(clientWidth, clientHeight))
    renderer?.resize(clientWidth, clientHeight, ratio)
  }
  const observer = new ResizeObserver(resize)
  function stop() {
    if (stopped) return
    stopped = true
    cancelAnimationFrame(frame)
    observer.disconnect()
    renderer?.dispose()
    for (const { bitmap, texture } of sources.values()) {
      texture.destroy(true)
      bitmap.close()
    }
    sources.clear()
    references.clear()
    element!.replaceChildren()
  }
  dispose(stop)
  try {
    if (!size || !scene.config.layers?.length) throw Error('Missing canvas geometry.')
    checkDimensions(size.width, size.height)
    let area = 0
    for (const { id, width, height, source } of scene.textures) {
      checkDimensions(width, height)
      area += width * height
      if (!id || sources.has(id) || area > maxImagePixels || visualMedia(source.type) !== 'image') {
        throw Error('Invalid canvas texture.')
      }
      const bitmap = await createImageBitmap(source, { premultiplyAlpha: 'premultiply' })
      if (stopped) { bitmap.close(); return }
      try {
        if (bitmap.width !== width || bitmap.height !== height) throw Error('Invalid canvas texture dimensions.')
        const texture = new Texture(new BaseTexture(bitmap, { alphaMode: ALPHA_MODES.PMA }))
        sources.set(id, { bitmap, texture })
        // Keep a host reference until disposal. A background preload can finish
        // and release its reference before a layer requests the same texture.
        references.set(texture, 1)
      } catch (error) {
        bitmap.close()
        throw error
      }
    }
    const textures: TextureProvider = {
      acquire({ id, size }) {
        const entry = sources.get(id)
        if (!entry || entry.bitmap.width !== size.width || entry.bitmap.height !== size.height) {
          throw Error('Missing canvas texture.')
        }
        const texture = entry.texture
        references.set(texture, references.get(texture)! + 1)
        return texture
      },
      release(texture) {
        const count = references.get(texture)
        if (count && count > 1) references.set(texture, count - 1)
      },
    }
    renderer = createCanvasRenderer({ element, textures, editable: false, width: 1, height: 1 })
    resize()
    observer.observe(element)
    await renderer.apply({
      ...scene.config,
      enableGizmo: false,
      layers: scene.config.layers.map(layer => ({ ...layer, enableGizmo: false })),
    })
    if (stopped) return
    const canvas = element.querySelector('canvas')
    if (!canvas) throw Error('Canvas unavailable.')
    canvas.addEventListener('webglcontextlost', () => {
      if (stopped) return
      stop()
      emit('error', Error('Lost rendering context.'))
    }, { once: true })
    // Pixi paints on its own ticker. An applied scene is not itself evidence
    // that anything reached the framebuffer.
    let checks = 0
    const confirmFrame = () => {
      if (stopped) return
      if (!hasPixels(canvas)) {
        if (++checks < 8) { frame = requestAnimationFrame(confirmFrame); return }
        stop()
        loading.value = false
        emit('error', Error('Empty canvas.'))
        return
      }
      loading.value = false
      emit('ready', canvas)
    }
    frame = requestAnimationFrame(confirmFrame)
  } catch (reason) {
    if (stopped) return
    stop()
    loading.value = false
    emit('error', reason)
  }
}, { flush: 'post' })
</script>

<template>
  <div ref="host" class="shared-canvas" role="img" :aria-busy="loading" :aria-label="label"
       :style="{ aspectRatio: scene.config.canvasSize?.width + '/' + scene.config.canvasSize?.height }" />
</template>

<style scoped>
.shared-canvas { width: 100%; min-width: 0; overflow: hidden; }
.shared-canvas :deep(canvas) { display: block; width: 100% !important; height: 100% !important; }
</style>
