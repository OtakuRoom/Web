import { computed, ref, watch } from 'vue'
import type { useDirectory } from './directory'

type Directory = ReturnType<typeof useDirectory>

export function useSourceRetry(list: Directory['list'], refresh: Directory['refresh']) {
  const requested = ref<string>()
  // Another source can keep the directory busy after this retry finishes.
  const retrying = computed(() => !!requested.value && list.value.some(row => row.name === requested.value && row.loading))
  watch(retrying, pending => { if (!pending) requested.value = undefined })

  function retry(event: MouseEvent, name: string) {
    // Retry disappears during the read. Move keyboard focus to the stable
    // row now, never back from another control when the response arrives.
    const button = event.currentTarget
    if (event.detail === 0 && button instanceof HTMLElement && document.activeElement === button) {
      button.closest('li')?.focus({ preventScroll: true })
    }
    requested.value = name
    void refresh('retry', name)
  }
  return { retry, retrying }
}
