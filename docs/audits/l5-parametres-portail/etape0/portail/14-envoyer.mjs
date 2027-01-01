import { ouvrir, brancher, journal, calme, cap, texte, ecrire, BASE, BUREAU } from './outils.mjs'
const j = journal()
const { browser, page } = await ouvrir('rev_directeur', BUREAU); brancher(page, j); await calme(page)
const log = (k, v) => { j.etapes[k] = v; console.log(k, JSON.stringify(v)) }
const toasts = () => page.evaluate(() => [...document.querySelectorAll('[data-sonner-toast]')].map((e) => e.innerText.trim()))
try {
  await page.goto(BASE + '/ventes/devis'); await calme(page, 1500)
  const r = page.locator('tr', { hasText: 'essai-l5-etape0' }).first()
  await r.getByRole('button', { name: 'Envoyer' }).click(); await calme(page, 1500)
  await cap(page, 'bureau-directeur-devis-5')
  log('dialogue', await page.locator('[role=dialog], [role=alertdialog], [role=menu]').allInnerTexts())
  log('apres', { toasts: await toasts(), ligne: await r.innerText() })
} catch (e) { j.erreur = String(e).slice(0, 500); console.log(j.erreur); await cap(page, 'bureau-directeur-devis-erreur') }
ecrire('14-envoyer.json', j); console.log(JSON.stringify(j.reseau)); await browser.close()
