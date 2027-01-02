import { ouvrir, brancher, journal, calme, cap, ecrire, BASE, BUREAU } from './outils.mjs'
const j = journal()
const { browser, context, page } = await ouvrir('rev_directeur', BUREAU); brancher(page, j); await calme(page)
await context.route('**/*', (r) => (r.request().url().startsWith(BASE) ? r.continue() : r.abort()))
await context.grantPermissions(['clipboard-read','clipboard-write'], { origin: BASE })
const log = (k, v) => { j.etapes[k] = v; console.log(k, JSON.stringify(v)) }
const toasts = () => page.evaluate(() => [...document.querySelectorAll('[data-sonner-toast]')].map((e) => e.innerText.trim()))
const dial = () => page.locator('[role=dialog],[role=alertdialog]').allInnerTexts()
try {
  await page.goto(BASE + '/ventes/devis'); await calme(page, 1500)
  const r = page.locator('tr', { hasText: 'essai-l5-etape0' }).first()
  await r.getByRole('button', { name: /Plus d'actions/ }).click(); await calme(page, 400)
  await page.getByRole('menuitem', { name: 'Copier le lien de la proposition' }).click(); await calme(page, 2000)
  log('lien', { presse: await page.evaluate(() => navigator.clipboard.readText()).catch((e) => String(e)), toasts: await toasts(), dial: await dial(), ligne: await r.innerText() })
  await cap(page, 'bureau-directeur-devis-6')
  await page.reload(); await calme(page, 1500)
  await r.getByRole('button', { name: /Plus d'actions/ }).click(); await calme(page, 400)
  await page.getByRole('menuitem', { name: 'Envoyer par email' }).click(); await calme(page, 1500)
  log('email', { dial: await dial(), toasts: await toasts() })
  await cap(page, 'bureau-directeur-devis-7')
  const b = page.locator('[role=dialog]').getByRole('button', { name: /^Envoyer/ })
  if (await b.count()) { await b.first().click(); await calme(page, 2500); log('envoye', { dial: await dial(), toasts: await toasts() }); await cap(page, 'bureau-directeur-devis-8') }
  await page.reload(); await calme(page, 1500)
  log('ligneApres', await r.innerText())
} catch (e) { j.erreur = String(e).slice(0, 500); console.log(j.erreur); await cap(page, 'bureau-directeur-devis-erreur') }
ecrire('16-envoyer-mail.json', j); console.log(JSON.stringify(j.reseau)); await browser.close()
