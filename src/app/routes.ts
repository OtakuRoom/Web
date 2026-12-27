import type { RouteLocationGeneric, RouteRecordRaw } from 'vue-router'
import { parseShare } from './links'

const gallery = () => import('../workshop/GalleryPage.vue')
const publication = () => import('../workshop/AlbumPage.vue')
const missing = () => import('./UnavailablePage.vue')

// App paths map to the same verified public location as a Web link.
// Only a signed directory can turn the hint into an available scene.
function publicationPath(to: RouteLocationGeneric) {
  const { cid, sceneIdentity, name } = to.params
  const url = '/album/view/' + cid + (sceneIdentity ? '/scene/' + sceneIdentity : '') +
    (name ? '?source=' + name : '')
  return parseShare(url) ?? '/unavailable'
}

export const routes: RouteRecordRaw[] = [
  { path: '/', alias: ['/workshop', '/workshop/subscriptions'], name: 'home', component: () => import('../workshop/SubscriptionsPage.vue') },
  { path: '/explore', alias: '/workshop/explore', name: 'explore', component: () => import('../workshop/ExplorePage.vue') },
  { path: '/categories/:category?', alias: '/workshop/categories/:category?', name: 'categories', component: gallery },
  { path: '/search', alias: '/workshop/search', name: 'search', component: gallery },
  { path: '/favorites', alias: '/workshop/watchlist', name: 'favorites', component: () => import('../records/WatchlistPage.vue') },
  { path: '/history', alias: '/workshop/history', name: 'history', component: () => import('../records/HistoryPage.vue') },
  { path: '/source/view/:name', name: 'source', component: gallery },
  { path: '/album/view/:cid', name: 'album', component: publication },
  { path: '/album/view/:cid/scene/:sceneIdentity', name: 'scene', component: publication },
  { path: '/workshop/subscriptions/sources/:name', redirect: to => '/source/view/' + to.params.name },
  ...['/workshop/:tab(subscriptions|explore)/sources/:name', '/workshop/categories/:category',
    '/workshop/:tab(search|watchlist|history)'].flatMap(prefix => [
    { path: prefix + '/albums/:cid', redirect: publicationPath },
    { path: prefix + '/albums/:cid/scenes/:sceneIdentity', redirect: publicationPath },
    { path: prefix + '/sections/:section/albums/:cid', redirect: publicationPath },
    { path: prefix + '/sections/:section/albums/:cid/scenes/:sceneIdentity', redirect: publicationPath },
  ]),
  { path: '/account', name: 'account', component: () => import('../account/AccountPage.vue') },
  { path: '/account/security', name: 'security', component: () => import('../account/SecurityPage.vue') },
  { path: '/account/invitations', name: 'invitations', component: () => import('../account/InvitationPage.vue') },
  { path: '/gifts', name: 'gifts', component: () => import('../account/GiftPage.vue') },
  { path: '/settings', name: 'settings', component: () => import('./SettingsPage.vue') },
  { path: '/:pathMatch(.*)*', name: 'not-found', component: missing },
]
