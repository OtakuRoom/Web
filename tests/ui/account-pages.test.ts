import { afterEach, describe, expect, it, vi } from 'vitest'
import { createSSRApp } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { createMemoryHistory, createRouter, RouterView } from 'vue-router'
import { base36 } from 'multiformats/bases/base36'
import { CID } from 'multiformats/cid'
import { create } from 'multiformats/hashes/digest'
import AccountPage from '../../src/account/AccountPage.vue'
import GiftPage from '../../src/account/GiftPage.vue'
import InvitationPage from '../../src/account/InvitationPage.vue'
import SecurityPage from '../../src/account/SecurityPage.vue'
import { accountSession, accountState, invitationRules } from '../../src/account/browser'
import { labels, rewardText } from '../../src/account/labels'
import { accountLink, giftSource, walletSources } from '../../src/account/links'
import { canSignIn } from '../../src/account/view'
import { catalogSources } from '../../src/catalog/policy'
import { locale, t } from '../../src/locales'

const key = (n: number) => CID.createV1(0x72, create(0x12, new Uint8Array(32).fill(n))).toString(base36)
const first = key(3)
const second = key(4)
const foreign = key(5)
const invitation = { code: 'io2r' + 'b'.repeat(26), invitedCount: 5, bound: false }
const reader = { status: 'signed-in', userId: 'test-reader', invitation } as const

function router() {
  return createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/account', name: 'account', component: AccountPage },
      { path: '/account/security', name: 'security', component: SecurityPage },
      { path: '/account/invitations', name: 'invitations', component: InvitationPage },
      { path: '/gifts', name: 'gifts', component: GiftPage },
      { path: '/source/view/:name', name: 'source', component: GiftPage },
      { path: '/album/view/:cid/scene/:scene', name: 'scene', component: GiftPage },
    ],
  })
}

async function render(path: string) {
  const routes = router()
  await routes.push(path)
  const page = createSSRApp(RouterView)
  page.use(routes)
  return renderToString(page)
}

afterEach(() => {
  accountState.value = { status: 'idle' }
  invitationRules.value = undefined
  locale.value = 'en'
  vi.restoreAllMocks()
})

describe('account navigation', () => {
  it('carries just one canonical source across account pages', () => {
    const routes = router()
    const source = routes.resolve('/source/view/' + first + '?invitation=' + invitation.code + '&user=private')
    const account = accountLink(source, '/account')
    expect(account).toBe('/account?source=' + first)
    expect(accountLink(routes.resolve(account), '/gifts')).toBe('/gifts?source=' + first)
    expect(accountLink(routes.resolve('/account?source=/ipns/' + second), '/account/security'))
      .toBe('/account/security?source=' + second)
  })

  it('keeps explicit invalid or missing publication hints ineligible after a round trip', () => {
    const routes = router()
    for (const path of [
      '/source/view/' + first + '?source=' + second,
      '/album/view/a/scene/b',
      '/gifts?source=' + first + '&source=' + first,
      '/gifts?source', '/gifts?source=', '/account?source=not-a-key',
    ]) {
      const source = routes.resolve(path)
      const account = accountLink(source, '/account')
      expect(account).toBe('/account?source=')
      expect(giftSource(source, [first])).toBeUndefined()
      expect(giftSource(routes.resolve(account), [first])).toBeUndefined()
      expect(walletSources(routes.resolve(account), [first, second])).toEqual([])
    }
  })

  it('shows wallet markers for the configured catalog or the one explicit publication only', () => {
    const routes = router()
    const page = routes.resolve('/account')
    const catalog = [first, second]
    expect(walletSources(page, catalog)).toBe(catalog)
    const specific = routes.resolve('/account?source=/ipns/' + second)
    expect(walletSources(specific, catalog)).toEqual([second])
    expect(walletSources(specific, [first])).toEqual([])
    expect(walletSources(page, [])).toEqual([])
  })

  it('uses one eligible official source or a matching hint, never a blocked or foreign source', () => {
    const routes = router()
    const page = routes.resolve('/gifts')
    expect(giftSource(page, [first, second])).toBeUndefined()
    expect(giftSource(page, [first])).toBe(first)
    const policy = {
      official: [first, second, foreign], great: [], blockedViewAndAdd: [second], blockedAdd: [], regionAccessPolicies: [],
    }
    const inventory = catalogSources(policy, 'Unknown', { fixed: [second, first] }).official
    expect(inventory).toEqual([first])
    for (const blocked of [second, foreign]) {
      expect(giftSource(routes.resolve('/gifts?source=' + blocked), inventory)).toBeUndefined()
    }
    const scene = routes.resolve('/album/view/a/scene/b?source=' + second)
    expect(giftSource(scene, [first, second], first)).toBeUndefined()
    expect(giftSource(scene, [first, second], second)).toBe(second)
    expect(giftSource(routes.resolve('/album/view/a/scene/b'), [first, second], first)).toBe(first)
  })
})

describe('account pages with a synthetic wallet', () => {
  it('updates the sign-in entry after the adapter becomes available on a direct visit', async () => {
    const available = vi.spyOn(accountSession, 'canSignIn', 'get').mockReturnValue(false)
    accountState.value = { status: 'signed-out' }
    expect(canSignIn.value).toBe(false)
    expect(await render('/account/security')).not.toContain(labels.value.useToken)
    expect(await render('/account/security')).toContain(t.value.retry)
    available.mockReturnValue(true)
    accountState.value = { status: 'connecting' }
    expect(canSignIn.value).toBe(false)
    accountState.value = { status: 'signed-out' }
    expect(canSignIn.value).toBe(true)
    expect(await render('/account/security')).toContain(labels.value.useToken)
    expect(await render('/account/security')).not.toContain(t.value.retry)
  })

  it('keeps token, invitation and ad content out of overview and direct navigation', async () => {
    locale.value = 'cn'
    accountState.value = reader
    const reveal = vi.spyOn(accountSession, 'revealSignInId')
    const exchange = vi.spyOn(accountSession, 'redeemInvitation')
    const account = await render('/account?source=' + first)
    expect(account).toContain('个人信息')
    expect(account).toContain('账号与安全')
    expect(account).toContain('余额暂不可查')
    expect(account).toContain('href="/gifts?source=' + first + '"')
    expect(account).not.toContain(invitation.code)
    expect(account).not.toContain('0 金币')
    const security = await render('/account/security')
    expect(security).toContain('我的登录令牌')
    expect(security).toContain('••••••••')
    expect(security).not.toContain(invitation.code)
    const gifts = await render('/gifts?source=' + first)
    expect(gifts).toContain('查看广告')
    expect(gifts).not.toMatch(/<dialog|<iframe|<img|<video|<form|gift-ad|gift-sample/)
    const code = await render('/account/invitations?invitation=' + 'io2r' + 'c'.repeat(26))
    expect(code).toContain(invitation.code)
    expect(code).not.toContain('c'.repeat(26))
    expect(reveal).not.toHaveBeenCalled()
    expect(exchange).not.toHaveBeenCalled()
  })

  it('offers recovery only for a saved account and distinguishes startup failure', async () => {
    accountState.value = { status: 'sign-in-failed' }
    expect(await render('/account/security')).not.toContain(labels.value.resumeSaved)
    accountState.value = { status: 'sign-in-failed', previousUserId: 'saved' }
    expect(await render('/account/security')).toContain(labels.value.resumeSaved)
    accountState.value = { status: 'creation-uncertain' }
    const startup = await render('/account/security')
    expect(startup).toContain(labels.value.uncertain)
    expect(startup).toContain(t.value.retry)
    expect(startup).not.toContain('type="password"')
  })

  it('hides privileged data and gift actions on sign-out', async () => {
    accountState.value = { status: 'signed-out' }
    for (const path of ['/account', '/account/security', '/account/invitations', '/gifts']) {
      const html = await render(path)
      expect(html).toContain(labels.value.signedOut)
      expect(html).not.toMatch(/<input|<dialog|gift-action|recovery-value|invitation-code/)
    }
  })

  it('distinguishes a lost receipt from a confirmed binding in all languages', async () => {
    for (const language of ['cn', 'tw', 'en', 'ja'] as const) {
      locale.value = language
      accountState.value = { ...reader, invitationUncertain: true }
      const lost = await render('/account/invitations')
      expect(lost).toContain(labels.value.exchangeUnknown)
      expect(lost).toContain(labels.value.check)
      expect(lost).toMatch(/<input[^>]+disabled/)
      expect(lost).not.toContain('>' + labels.value.redeemed + '<')
      accountState.value = { ...reader, invitationUncertain: true, invitationRetryAllowed: true }
      const attempt = await render('/account/invitations')
      expect(attempt).toContain(labels.value.retrySame)
      expect(attempt).not.toMatch(/<input[^>]+disabled/)
      accountState.value = { ...reader, invitation: { ...invitation, bound: true } }
      const bound = await render('/account/invitations')
      expect(bound).toContain(labels.value.bound)
      expect(bound).not.toContain('>' + labels.value.redeemed + '<')
      expect(bound).not.toContain('<input')
    }
  })

  it('presents the exact verified eligibility threshold and suppresses claims when data is missing', async () => {
    locale.value = 'en'
    const settings = { feedbackDuration: 3600, inviterCoin: 1, inviteeCoin: 2.5 }
    expect(rewardText(settings).inviter).toContain('1 coin only after the invitee spends more than 1 hour')
    expect(rewardText(settings).invitee).toContain('2.5 coins')
    expect(rewardText({ ...settings, feedbackDuration: 61 }).inviter).toContain('61 seconds')
    expect(rewardText({ ...settings, feedbackDuration: 0 }).inviter).toContain('0 seconds')
    accountState.value = reader
    expect(await render('/account/invitations')).toContain(labels.value.rulesMissing)
    invitationRules.value = settings
    expect(await render('/account/invitations')).toContain('2.5 coins')
    accountState.value = { status: 'signed-in', userId: reader.userId }
    const missing = await render('/account/invitations')
    expect(missing).toContain(labels.value.codesMissing)
    expect(missing).not.toMatch(/2\.5 coins|<details|<input/)
  })
})
