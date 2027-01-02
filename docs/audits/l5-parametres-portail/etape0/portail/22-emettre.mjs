import { ouvrir, brancher, journal, calme, cap, ecrire, BASE, BUREAU } from './outils.mjs'
const j = journal()
const { browser, context, page } = await ouvrir('rev_directeur', BUREAU); brancher(page, j); await calme(page)
await context.route('**/*', (r) => (r.request().url().startsWith(BASE) ? r.continue() : r.abort()))
const log = (k, v) => { j.etapes[k] = v; console.log(k, JSON.stringify(v)) }
const toasts = () => page.evaluate(() => [...document.querySelectorAll('[data-sonner-toast]')].map((e) => e.innerText.trim()))
const dial = () => page.locator('[role=dialog],[role=alertdialog]').allInnerTexts()
try {
  await page.goto(BASE + '/ventes/factures'); await calme(page, 2000)
  const r = page.locator('tr', { hasText: 'essai-l5-etape0' }).first()
  log('ligne', await r.innerText())
  log('boutons', await r.locator('button').allInnerTexts())
  const b = r.getByRole('button', { name: /Émettre/ })
  if (await b.count()) await b.first().click()
  else { await r.getByRole('button', { name: /Plus d'actions/ }).click(); await calme(page, 500); log('menu', await page.locator('[role=menuitem]').allTextContents()); await page.getByRole('menuitem', { name: /Émettre/ }).first().click() }
  await calme(page, 1200); log('dialogue', await dial())
  const c = page.locator('[role=dialog],[role=alertdialog]').getByRole('button', { name: /Émettre|Confirmer/ })
  if (await c.count()) { await c.last().click(); await calme(page, 2500) }
  log('apres', { toasts: await toasts(), ligne: await r.innerText().catch(() => '') })
  await cap(page, 'bureau-directeur-facture-1')
} catch (e) { j.erreur = String(e).slice(0, 500); console.log(j.erreur); await cap(page, 'bureau-directeur-facture-erreur') }
ecrire('22-emettre.json', j); console.log(JSON.stringify(j.reseau)); await browser.close()
