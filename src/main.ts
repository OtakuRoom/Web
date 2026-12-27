import { createApp } from 'vue'
import { createRouter, createWebHistory } from 'vue-router'
import App from './App.vue'
import Browse from './Browse.vue'
import AccountPage from './AccountPage.vue'
import './style.css'

const router = createRouter({
  history: createWebHistory(),
  scrollBehavior: () => ({top:0}),
  routes: [
    { path: '/', name: 'home', component: Browse },
    { path: '/explore', name: 'explore', component: () => import('./ExploreSources.vue') },
    { path: '/search', name: 'search', component: Browse },
    { path: '/source/view/:name', name: 'source', component: Browse },
    { path: '/album/view/:cid', name: 'album', component: Browse },
    { path: '/album/view/:cid/scene/:sceneIdentity', name: 'scene', component: Browse },
    { path: '/favorites', name: 'favorites', component: Browse },
    { path: '/history', name: 'history', component: Browse },
    { path: '/account', name: 'account', component: AccountPage },
    { path: '/account/security', name: 'security', component: AccountPage },
    { path: '/account/invitations', name: 'invitations', component: AccountPage },
    { path: '/gifts', name: 'gifts', component: AccountPage },
    { path: '/:pathMatch(.*)*', name: 'not-found', component: Browse },
  ],
})
createApp(App).use(router).mount('#app')
