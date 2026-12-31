import { expect, test } from '@playwright/test'
import { base36 } from 'multiformats/bases/base36'
import { CID } from 'multiformats/cid'
import { prepareCatalog } from './app-catalog'
import { fixtureAccountKey } from './personal-fixture'

for (const view of ['history', 'favorites']) {
  test(view + ' keeps private titles hidden after a verification failure and retries on demand or reconnect', async ({ page, context }) => {
    const catalog = await prepareCatalog(page, { fixed: 'single', locale: 'en' })
    const entries = [
      { title: catalog.albumTitle, sourceName: catalog.sourceName },
      { title: 'Hidden publishing group', sourceName: catalog.names[2] },
    ].map(({ title, sourceName }) => {
      const entry = { title, path: catalog.album.replace(catalog.sourceName, sourceName) }
      if (view === 'history') return entry
      const signer = CID.parse(sourceName, base36).toString()
      return { ...entry, album: { signer, identity: 'edition-0', version: 1 } }
    })
    const key = fixtureAccountKey('otakuroom-' + view)
    await page.addInitScript(({ entries, key }) => {
      localStorage.setItem(key, JSON.stringify(entries))
      sessionStorage.setItem('policy-unavailable', 'yes')
    }, { entries, key })
    await page.goto('/' + view)
    const status = page.locator('.library-view [role=status]')
    const links = page.locator('.saved-list a')
    const retry = status.getByRole('button', { name: 'Retry', exact: true })
    await expect(status).toContainText('Records are hidden')
    await expect(page.locator('main')).not.toContainText(entries[0].title)
    await expect(page.locator('main')).not.toContainText(entries[1].title)
    await expect(links).toHaveCount(0)
    await page.evaluate(() => sessionStorage.removeItem('policy-unavailable'))
    await retry.click()
    await expect(links).toHaveText([entries[0].title])
    await expect(links).toHaveAttribute('href', entries[0].path)
    await page.evaluate(() => {
      sessionStorage.setItem('policy-unavailable', 'yes')
      dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }))
    })
    await expect(retry).toBeVisible()
    await expect(links).toHaveCount(0)
    await context.setOffline(true)
    await expect(status).toContainText('offline')
    await page.evaluate(() => sessionStorage.removeItem('policy-unavailable'))
    await context.setOffline(false)
    await expect(links).toHaveText([entries[0].title])
    await expect(page.locator('main')).not.toContainText(entries[1].title)
    expect(await page.evaluate(key => JSON.parse(localStorage.getItem(key)!), key)).toEqual(entries)
    expect(await page.evaluate(() => Number(localStorage.getItem('test-purchases')))).toBe(0)
    expect(catalog.outside).toEqual([])
  })
}
