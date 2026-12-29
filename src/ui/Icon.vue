<script lang="ts">
const symbols = {
  globe: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM3 12h18M12 3c-5 5-5 13 0 18 5-5 5-13 0-18Z',
  pin: 'm14 3 7 7-2 1-3 4 .4 3.5-3 1.3L4.2 10.6l1.3-3L9 8l4-3 1-2Zm-5 12-6 6',
  broadcast: 'M13.7 12a1.7 1.7 0 1 1-3.4 0 1.7 1.7 0 1 1 3.4 0ZM8 7.6a6 6 0 0 0 0 8.8m8-8.8a6 6 0 0 1 0 8.8M5 4.5a10 10 0 0 0 0 15m14-15a10 10 0 0 1 0 15',
  category: 'm12 2 4.5 7h-9L12 2ZM11 17a4 4 0 1 1-8 0 4 4 0 1 1 8 0Zm3-4h7v8h-7z',
  settings: 'm9.5 5 .8-2.5h3.4l.8 2.5 2 .9 2.4-1.1 2.2 2.9-1.6 2.1.3 2.2 2 1.7-1.3 3.4-2.7-.1-1.6 1.5-.3 2.6-3.5.7-1.4-2.3-2.1-.8-2.5 1L4 17.1l1-2.4-.8-2-2.2-1.3.6-3.6 2.6-.3L7 5.9 9.5 5ZM15.5 12a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0Z',
  account: 'M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM4 21a8 6 0 0 1 16 0',
  gift: 'M3 9h18v4H3zM5 13v8h14v-8m-7-4v12M12 9c-7.5 0-8.2-6-4.8-6C10 3 12 7 12 9c0-2 2-6 4.8-6 3.4 0 2.7 6-4.8 6Z',
  assistant: 'M4 10V5l5 4a9 9 0 0 1 6 0l5-4v5l1 4c0 5-4 7-9 7s-9-2-9-7l1-4Zm4 4h.01M16 14h.01M10 17h4',
  wallet: 'M20 9V7H5a2 2 0 0 1 0-4h12v4M3 5v13a2 2 0 0 0 2 2h15v-4m1-5h-5a2.5 2.5 0 1 0 0 5h5v-5Z',
  coin: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM15 8a5 5 0 1 0 0 8M8 12h6',
  shield: 'm12 2 8 3v6c0 5-4 9-8 11-4-2-8-6-8-11V5l8-3Zm-4 10 3 3 5-6',
  key: 'M20 4a5.7 5.7 0 0 0-9.5 5.6L3 17v4h4v-3h3v-3l4-1A5.7 5.7 0 0 0 20 4ZM17 7h.01',
  swap: 'M3 7h18l-4-4M21 17H3l4 4',
  eye: 'M1.5 12Q12-4 22.5 12 12 28 1.5 12Zm14 0a3.5 3.5 0 1 0-7 0 3.5 3.5 0 0 0 7 0Z',
  eyeOff: 'M3 3l18 18M9 5q7-2 13 7l-3 4M5 8l-3 4q6 9 14 7M9 10a3 3 0 0 0 5 5',
  lock: 'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3m-4 5v2',
  star: 'm12 2 3.1 6.4 7 .95-5 5 1.1 7-6.2-3.3-6.2 3.3 1.1-7-5-5 7-.95L12 2Z',
  heart: 'M12 21 3.5 12A5.4 5.4 0 0 1 12 5.5 5.4 5.4 0 0 1 20.5 12L12 21Z',
  history: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM12 6v6l4 2',
  image: 'M3 4h18v16H3ZM3 17l6-6 5 5 2-2 5 5M17 9a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0Z',
  attachment: 'M20 12 11 21A6 6 0 0 1 3 13L13 3A4 4 0 1 1 19 9L9 19A2 2 0 0 1 6 16L15 7',
  video: 'M2 5h15v14H2Zm15 5 5-3v10l-5-3',
  book: 'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14',
  folder: 'M2 5h8l2 3h10v11H2Z',
  home: 'M2 11 12 2l10 9M5 9v12h5v-7h4v7h5V9',
  grid: 'M3 3h7v7H3Zm11 0h7v7h-7ZM3 14h7v7H3Zm11 0h7v7h-7Z',
  list: 'M8 5h13M8 12h13M8 19h13M3 5h.5M3 12h.5M3 19h.5',
  menu: 'M3 5h18M3 12h18M3 19h18',
  add: 'M12 4v16M4 12h16',
  remove: 'M4 12h16',
  close: 'M5 5l14 14M5 19 19 5',
  check: 'm4 12 5 5L20 6',
  checkCircle: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM7.5 12l3 3 6-6',
  more: 'M5.2 12a.7.7 0 1 1-1.4 0 .7.7 0 0 1 1.4 0Zm7.5 0a.7.7 0 1 1-1.4 0 .7.7 0 0 1 1.4 0Zm7.5 0a.7.7 0 1 1-1.4 0 .7.7 0 0 1 1.4 0Z',
  back: 'M21 12H3m8-8-8 8 8 8',
  forward: 'M3 12h18m-8-8 8 8-8 8',
  down: 'm6 9 6 6 6-6',
  up: 'm6 15 6-6 6 6',
  left: 'm15 5-7 7 7 7',
  right: 'm9 5 7 7-7 7',
  first: 'M5 5v14M19 5l-8 7 8 7',
  last: 'M19 5v14M5 5l8 7-8 7',
  expand: 'M3 4h18v16H3Zm6 0v16m4-11 3 3-3 3',
  collapse: 'M3 4h18v16H3Zm6 0v16m7-11-3 3 3 3',
  refresh: 'M20 9a8.5 8.5 0 1 0 .3 5M20 3v6h-6',
  search: 'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0Zm-2 5 6 6',
  edit: 'm14.5 5.5 4 4M4 20l4.5-1L21 6.5l-4-4L4.5 15Z',
  filter: 'M3 7h4m4 0h10M3 17h10m4 0h4M11 7a2 2 0 1 1-4 0 2 2 0 0 1 4 0Zm6 10a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z',
  sort: 'M4 5h15M4 12h10M4 19h5M19 10v11m-3-3 3 3 3-3',
  share: 'M21 5a3 3 0 1 1-6 0 3 3 0 1 1 6 0ZM9 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0Zm12 7a3 3 0 1 1-6 0 3 3 0 1 1 6 0ZM8.5 10.5l7-4M8.5 13.5l7 4',
  copy: 'M8 8h12v13H8zM4 16V3h12',
  external: 'M13 4h7v7M20 4 10 14M10 5H4v15h15v-6',
  link: 'm9 15 6-6M8 10l-4 4a4 4 0 0 0 6 6l4-4M10 8l4-4a4 4 0 0 1 6 6l-4 4',
  trash: 'M3 6h18M5 6l1 15h12l1-15M9 6V3h6v3m-5 4v7m4-7v7',
  info: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM12 11v6m0-10v.2',
  alert: 'M12 3 1.8 21h20.4L12 3Zm0 6v5m0 3v.25',
  help: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM9 9a3 3 0 1 1 4 3c-1 .5-1 1-1 2m0 3h.01',
  language: 'M2 6h12M8 3v3m4 0Q10 14 3 17M5 9q2 4 6 6m0 6 5-12 5 12m-8-4h6',
  sun: 'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0ZM12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1',
  moon: 'M20 15A9 9 0 0 1 9 4a9 9 0 1 0 11 11Z',
  play: 'M6 3v18l15-9L6 3Z',
  pause: 'M8 4v16m8 0V4',
  stop: 'M5 5h14v14H5Z',
  next: 'M4 4v16l12-8ZM20 4v16',
  previous: 'M20 4v16L8 12ZM4 4v16',
  zoomIn: 'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0Zm-2 5 6 6M7 10h6m-3 3V7',
  zoomOut: 'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0Zm-2 5 6 6M7 10h6',
  full: 'M3 9V3h6m6 0h6v6M3 15v6h6m6 0h6v-6',
  exitFull: 'M3 9h6V3m6 0v6h6M3 15h6v6m6 0v-6h6',
  text: 'M4 8V4h16v4m-8-4v16m-4 0h8',
  speed: 'M3 18a10 10 0 1 1 18 0H3Zm9-3 5-7M5 10l2 1m5-6v2',
  volume: 'M3 9h4l5-5v16l-5-5H3Zm13-1a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14',
  muted: 'M3 9h4l5-5v16l-5-5H3Zm13 0 6 6m0-6-6 6',
  download: 'M12 3v12m-6-6 6 6 6-6M4 16v5h16v-5',
  random: 'M3 6h3c6 0 6 12 12 12h3m-3-3 3 3-3 3M3 18h3c2 0 3-1 4-3m4-6c1-2 2-3 4-3h3m-3-3 3 3-3 3',
}
const paths = {
  ...symbols, retry: symbols.refresh, rotate: symbols.refresh, starFill: symbols.star,
  heartFill: symbols.heart, clear: symbols.close, time: symbols.history,
}
export type IconName = keyof typeof paths
</script>

<script setup lang="ts">
withDefaults(defineProps<{ name: IconName; size?: number }>(), { size: 24 })
</script>

<template>
  <svg aria-hidden="true" viewBox="0 0 24 24" :width="size" :height="size" stroke="currentColor"
       stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"
       :fill="name.endsWith('Fill') ? 'currentColor' : 'none'" focusable="false">
    <path :d="paths[name]" />
  </svg>
</template>
