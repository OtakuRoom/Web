import { createApp } from 'vue'
import { createRouter, createWebHistory } from 'vue-router'
import { routes } from './app/routes'
import { trackNavigation } from './app/navigation'
import Shell from './app/Shell.vue'
import './ui/base.css'

const router = createRouter({ history: createWebHistory(), routes, strict: true })
trackNavigation(router)
// A quick account response can precede a slow first route. Keep source-bound
// actions out of the DOM until the actual deep link is resolved. On failure
// leave the original document's same-address reload action usable.
const app = createApp(Shell).use(router)
void router.isReady().then(
  () => app.mount('#app'),
  () => document.querySelector<HTMLElement>('.startup-reload')?.focus({ preventScroll: true }),
)
