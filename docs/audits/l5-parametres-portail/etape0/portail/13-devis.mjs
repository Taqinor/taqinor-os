import { ouvrir, brancher, journal, calme, cap, texte, ecrire, BASE, BUREAU } from './outils.mjs'
const j = journal()
const { browser, page } = await ouvrir('rev_directeur', BUREAU); brancher(page, j); await calme(page)
const log = (k, v) => { j.etapes[k] = v; console.log(k, JSON.stringify(v)) }
const toasts = () => page.evaluate(() => [...document.querySelectorAll('[data-sonner-toast]')].map((e) => e.innerText.trim()))
try {
  await page.goto(BASE + '/crm'); await calme(page)
  const id = '2644'
  await page.goto(BASE + '/ventes/devis/nouveau?client=' + id); await calme(page, 2000)
  await page.getByLabel(/Nombre de panneaux/).fill('8').catch(async () => { await page.locator('label:has-text("Nombre de panneaux") + input, label:has-text("Nombre de panneaux") ~ input').first().fill('8') })
  await calme(page, 500)
  await page.getByRole('button', { name: /Auto-remplir depuis le stock/ }).click(); await calme(page, 2000)
  await cap(page, 'bureau-directeur-devis-2')
  await page.getByRole('button', { name: 'Créer le devis' }).last().click(); await calme(page, 3000)
  await cap(page, 'bureau-directeur-devis-3')
  log('cree', { url: page.url().replace(BASE, ''), toasts: await toasts(), texte: await texte(page, 1500, 'main') })
  await page.goto(BASE + '/ventes/devis'); await calme(page, 1500)
  await cap(page, 'bureau-directeur-devis-4')
  const r = page.locator('tr', { hasText: 'essai-l5-etape0' }).first()
  log('ligne', await r.innerText().catch(() => null))
  log('boutonsLigne', await r.locator('button').evaluateAll((e) => e.map((b) => b.textContent.trim() || b.getAttribute('aria-label') || b.title)).catch(() => null))
} catch (e) { j.erreur = String(e).slice(0, 500); console.log(j.erreur); await cap(page, 'bureau-directeur-devis-erreur') }
ecrire('13-devis.json', j); console.log(JSON.stringify(j.reseau)); await browser.close()
