import { ouvrir, brancher, journal, calme, cap, texte, ecrire, BASE, BUREAU } from './outils.mjs'
const j = journal()
const { browser, page } = await ouvrir('rev_directeur', BUREAU); brancher(page, j); await calme(page)
const log = (k, v) => { j.etapes[k] = v; console.log(k, JSON.stringify(v)) }
try {
  await page.goto(BASE + '/crm'); await calme(page)
  const r = page.locator('tr', { hasText: 'essai-l5-etape0' }).first()
  await r.locator('button').last().click(); await calme(page, 400)
  await page.getByRole('menuitem', { name: /Nouveau devis/ }).click(); await calme(page, 1500)
  await cap(page, 'bureau-directeur-devis-1')
  log('ecran', { url: page.url().replace(BASE, ''), texte: await texte(page, 2500, '[role=dialog]'), boutons: (await page.locator('main button, [role=dialog] button').allTextContents()).map((s) => s.trim()).filter(Boolean).slice(0, 60) })
} catch (e) { j.erreur = String(e).slice(0, 500); console.log(j.erreur); await cap(page, 'bureau-directeur-devis-erreur') }
ecrire('12-devis.json', j); await browser.close()
