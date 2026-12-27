import { computed, ref, watch, type Ref } from 'vue'
import { albumGridRatio } from '../app/preferences'

export function useGalleryLayout(page: Ref<HTMLElement | undefined>) {
  // Measure the gallery itself so changing the navigation rail also resizes cards.
  const gridWidth = ref(0)
  const shelfWidth = ref(0)
  watch(page, (el, _, cleanup) => {
    if (!el) return
    let frame = 0
    const measure = () => {
      const width = el.clientWidth
      gridWidth.value = width - 2 * parseFloat(getComputedStyle(el).paddingLeft)
      shelfWidth.value = width - 2 * (gridWidth.value < 700 ? 30 : 50)
    }
    measure()
    // Reflow on the first frame of a rotation. A rail resize also changes
    // the content width, while the grid's own height changes need no work.
    window.addEventListener('resize', measure)
    const observer = new ResizeObserver(([entry]) => {
      if (Math.abs(entry.contentRect.width - gridWidth.value) < 1) return
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(measure)
    })
    observer.observe(el)
    cleanup(() => {
      window.removeEventListener('resize', measure)
      observer.disconnect()
      cancelAnimationFrame(frame)
    })
  }, { flush: 'post' })

  return computed(() => {
    const ratio = albumGridRatio.value
    const compact = gridWidth.value < 700
    const gap = Math.round(5 + ratio * (compact ? 3 : 11))
    // Keep the App's portrait scale and the Web's seven-column default at 1440px.
    const cap = compact ? 155 + 45 * ratio :
      ratio <= .4 ? 155 + 75 * ratio : 185 + 215 * (ratio - .4) / .6
    // A retry button needs 44px between the corner menu and a two-line title.
    const columns = (width: number) => Math.max(1, Math.min(
      Math.ceil((width + gap) / (cap + gap)), Math.floor((width + gap) / (106 + gap)),
    ))
    const extent = (shelfWidth.value + gap) / columns(shelfWidth.value) - gap
    return {
      '--album-gap': gap + 'px',
      '--album-columns': columns(gridWidth.value),
      '--shelf-size': Math.max(106, extent) + 'px',
    }
  })
}
