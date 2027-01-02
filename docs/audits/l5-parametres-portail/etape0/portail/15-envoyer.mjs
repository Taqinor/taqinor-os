import { ouvrir, brancher, journal, calme, cap, texte, ecrire, BASE, BUREAU } from './outils.mjs'
const j = journal()
const { browser, context, page } = await ouvrir('rev_directeur', BUREAU); brancher(page, j); await calme(page)
// aucun autre hôte que l'instrument
await context.route('**/*', (r) => (r.request().url().startsWith(BASE) ? r.continue() : r.abort()))
await context.grantPermissions(['clipboard-read','clipboard-write'], { origin: BASE })
const log = (k, v) => { j.etapes[k] = v; console.log(k, JSON.stringify(v)) }
const toasts = () => page.evaluate(() => [...document.querySelectorAll('[data-sonner-toast]')].map((e) => e.innerText.trim()))
try {
  await page.goto(BASE + '/ventes/devis'); await calme(page, 1500)
  const r = page.locator('tr', { hasText: 'essai-l5-etape0' }).first()
  await r.getByRole('button', { name: 'Envoyer' }).click(); await calme(page, 1500)
  await page.getByRole('button', { name: 'Copier le lien' }).click().catch(() => {}); await calme(page, 1500)
  log('lien', { presse: await page.evaluate(() => navigator.clipboard.readText()).catch((e) => String(e)), toasts: await toasts() })
  await page.reload(); await calme(page, 1500)
  await r.getByRole('button', { name: /Plus d'actions/ }).click(); await calme(page, 500)
  log('menu', await page.locator('[role=menuitem]').allTextContents())
  const m = page.getByRole('menuitem', { name: /Marquer.*envoy|Envoyé/i })
  if (await m.count()) { await m.first().click(); await calme(page, 1500); log('marque', { dialogue: await page.locator('[role=dialog],[role=alertdialog]').allInnerTexts(), toasts: await toasts(), ligne: await r.innerText() }) }
} catch (e) { j.erreur = String(e).slice(0, 500); console.log(j.erreur); await cap(page, 'bureau-directeur-devis-erreur') }
ecrire('15-envoyer.json', j); console.log(JSON.stringify(j.reseau)); await browser.close()
