import { expect, test } from '@playwright/test'
import { prepareCatalog } from './app-catalog'
import { purchases } from './reader-actions'

test('an unrecognized share link explains how to recover without opening automatically', async ({ page }) => {
  const catalog = await prepareCatalog(page, { locale: 'en', fixed: 'single' })
  await page.goto('/')
  await page.getByRole('button', { name: 'OtakuRoom share link', exact: true }).click()
  const dialog = page.getByRole('dialog')
  const input = dialog.getByRole('textbox', { name: 'OtakuRoom share link', exact: true })
  const open = dialog.getByRole('button', { name: 'Open link', exact: true })
  await input.fill('[A copied share title]')
  await open.click()
  await expect(dialog.getByRole('alert')).toHaveText('Enter a valid source, album or scene link. Paste only the share URL.')
  await expect(input).toHaveValue('[A copied share title]')
  await expect(page).toHaveURL('/')

  const path = '/source/view/' + catalog.sourceName
  await input.fill('https://go.otakuroom.net' + path)
  await expect(dialog.getByRole('alert')).toHaveCount(0)
  await expect(page).toHaveURL('/')
  await open.click()
  await expect(page).toHaveURL(path)
  await expect(dialog).toHaveCount(0)
  expect(await purchases(page)).toBe(0)
  expect(catalog.outside).toEqual([])
})
