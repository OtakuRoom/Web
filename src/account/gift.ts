import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { currentPolicy, isProductionReading, previewSourceNames } from '../app/runtime'
import { giftSource } from './links'
import { signedIn } from './view'

export function useGiftSource(readerSource?: () => string | undefined) {
  const route = useRoute()
  return computed(() => {
    if (signedIn.value && isProductionReading() && currentPolicy.value) {
      return giftSource(route, previewSourceNames('official'), readerSource?.())
    }
  })
}
