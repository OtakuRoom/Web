import type { RouteRecordRaw } from 'vue-router'

const gallery = () => import('../workshop/GalleryPage.vue')
const publication = () => import('../workshop/AlbumPage.vue')
const missing = () => import('./UnavailablePage.vue')

export const routes: RouteRecordRaw[] = [
  { path: '/', name: 'home', component: () => import('../workshop/SubscriptionsPage.vue') },
  { path: '/explore', name: 'explore', component: () => import('../workshop/ExplorePage.vue') },
  { path: '/categories/:category?', name: 'categories', component: gallery },
  { path: '/search', name: 'search', component: gallery },
  { path: '/favorites', name: 'favorites', component: () => import('../records/WatchlistPage.vue') },
  { path: '/history', name: 'history', component: () => import('../records/HistoryPage.vue') },
  { path: '/source/view/:name', name: 'source', component: gallery },
  { path: '/album/view/:cid', name: 'album', component: publication },
  { path: '/album/view/:cid/scene/:sceneIdentity', name: 'scene', component: publication },
  { path: '/account', name: 'account', component: () => import('../account/AccountPage.vue') },
  { path: '/account/security', name: 'security', component: () => import('../account/SecurityPage.vue') },
  { path: '/account/invitations', name: 'invitations', component: () => import('../account/InvitationPage.vue') },
  { path: '/gifts', name: 'gifts', component: () => import('../account/GiftPage.vue') },
  { path: '/settings', name: 'settings', component: () => import('./SettingsPage.vue') },
  { path: '/:pathMatch(.*)*', name: 'not-found', component: missing },
]
