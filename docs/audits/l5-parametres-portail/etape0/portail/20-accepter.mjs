import { ouvrir, brancher, journal, calme, cap, ecrire, BASE, BUREAU } from './outils.mjs'
const j = journal()
const { browser, context, page } = await ouvrir('rev_directeur', BUREAU); brancher(page, j); await calme(page)
await context.route('**/*', (r) => (r.request().url().startsWith(BASE) ? r.continue() : r.abort()))
const log = (k, v) => { j.etapes[k] = v; console.log(k, JSON.stringify(v)) }
const toasts = () => page.evaluate(() => [...document.querySelectorAll('[data-sonner-toast]')].map((e) => e.innerText.trim()))
const dial = () => page.locator('[role=dialog],[role=alertdialog]').allInnerTexts()
try {
  await page.goto(BASE + '/ventes/devis'); await calme(page, 1500)
  const r = page.locator('tr', { hasText: 'essai-l5-etape0' }).first()
  await r.getByRole('button', { name: 'Accepter', exact: true }).click(); await calme(page, 1200)
  log('dialogue', await dial()); await cap(page, 'bureau-directeur-devis-9')
  const d = page.locator('[role=dialog]')
  await d.locator('input[type=text], input:not([type])').first().fill('essai-l5-etape0')
  await d.getByText('Avec batterie', { exact: true }).click()
  await d.getByRole('button', { name: /Confirmer/ }).click(); await calme(page, 2500)
  log('accepte', { toasts: await toasts(), dial: await dial(), ligne: await r.innerText() })
  await page.reload(); await calme(page, 1500)
  await r.getByRole('button', { name: /Générer facture|Générer/ }).first().click(); await calme(page, 2000)
  log('facture', { dial: await dial(), toasts: await toasts(), ligne: await r.innerText() })
  await cap(page, 'bureau-directeur-devis-10')
} catch (e) { j.erreur = String(e).slice(0, 500); console.log(j.erreur) }
ecrire('20-accepter.json', j); console.log(JSON.stringify(j.reseau)); await browser.close()
