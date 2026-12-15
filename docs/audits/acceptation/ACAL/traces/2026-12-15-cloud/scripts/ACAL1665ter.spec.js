import { test } from '@playwright/test'
import { readFileSync } from 'fs'
import { carteRefusee, amorcer, ouvrir, cap, ecrire, OUT } from './_t1lib'
test('ACAL1665 ter', async ({ page }) => {
  test.setTimeout(300_000)
  await carteRefusee(page.context()); await amorcer(page)
  await page.setViewportSize({ width: 1440, height: 900 })
  await ouvrir(page, 141)
  await page.getByRole('button', { name: 'Expert', exact: true }).click(); await page.waitForTimeout(2000)
  await page.getByTestId('cal-rail-etapes').getByText('Panneaux', { exact: true }).click(); await page.waitForTimeout(2500)
  const el = page.getByText(/La plus dense en plein sud/).first()
  await el.scrollIntoViewIfNeeded(); await page.waitForTimeout(500)
  const r = { html: await el.evaluate(e => (e.closest('div')?.parentElement || e).outerHTML.replace(/\s+/g, ' ').slice(0, 1800)), texte: await el.evaluate(e => e.parentElement.innerText) }
  await cap(page, 'ACAL1665bis_4_phrase_carte')
  const prev = JSON.parse(readFileSync(`${OUT}/ACAL1665.json`, 'utf8')); prev.reprise.phraseCarte = r; ecrire('ACAL1665', prev)
})
