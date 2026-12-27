<script setup lang="ts">
import { onBeforeUnmount, onMounted, onUpdated, ref } from 'vue'

const list = ref<HTMLUListElement>()
const narrow = window.matchMedia('(max-width: 620px)')
const gap = 10
let cards: HTMLElement[] = []
const sizes = new ResizeObserver(place)

function place() {
  if (!list.value || !cards.length) return
  // Read all border boxes first. Keep fractional heights so a long list
  // never accumulates rounding errors, and leave links in document order.
  const heights = cards.map(card => card.getBoundingClientRect().height)
  const columns = [0, 0]
  cards.forEach((card, index) => {
    const side = columns[0] <= columns[1] ? 0 : 1
    card.toggleAttribute('data-right', side === 1)
    card.style.setProperty('--card-top', columns[side] + 'px')
    columns[side] += heights[index] + gap
  })
  list.value.style.height = Math.max(...columns) - gap + 'px'
}

function sync() {
  const grid = list.value!
  const next = narrow.matches ? Array.from(grid.children) as HTMLElement[] : []
  if (next.length === cards.length && next.every((card, i) => card === cards[i])) return
  sizes.disconnect()
  cards = next
  grid.toggleAttribute('data-packed', !!cards.length)
  if (!cards.length) grid.style.removeProperty('height')
  for (const card of cards) sizes.observe(card, { box: 'border-box' })
  place()
}

onMounted(() => {
  narrow.addEventListener('change', sync)
  sync()
})
onUpdated(sync)
onBeforeUnmount(() => {
  narrow.removeEventListener('change', sync)
  sizes.disconnect()
})
</script>

<template>
  <ul ref="list" :style="{ '--card-gap': gap + 'px' }"><slot /></ul>
</template>

<style scoped>
ul[data-packed] { display: block; position: relative; }
ul[data-packed] > :deep(.gallery-card) {
  position: absolute; top: var(--card-top); left: 0; width: calc((100% - var(--card-gap)) / 2);
}
ul[data-packed] > :deep(.gallery-card[data-right]) { left: auto; right: 0; }
ul[data-packed] :deep(:is(.gallery-link, button)) {
  scroll-margin-block: calc(var(--header-height) + .5rem) calc(var(--bottom-nav-height) + .5rem);
}
</style>
