import { ouvrir, brancher, journal, calme, cap, mesure, texte, ecrire, BASE, BUREAU } from './outils.mjs'
const out = {}
for (const [role, nom] of [['directeur','rev_directeur'],['responsable','rev_responsable'],['commercial','rev_commercial'],['technicien','rev_technicien']]) {
  const j = journal(); out[role] = j
  let browser
  try {
    const o = await ouvrir(nom, BUREAU); browser = o.browser; const page = o.page; brancher(page, j); await calme(page, 1200)
    j.apresLogin = page.url().replace(BASE,'')
    j.menu = await page.evaluate(() => [...document.querySelectorAll('aside a, aside button, nav a, nav button')].map((e) => e.textContent.trim()).filter(Boolean))
    await cap(page, `bureau-${role}-accueil-1`)
    const t0 = Date.now()
    await page.goto(BASE + '/portail/administration'); await calme(page)
    j.msAdmin = Date.now() - t0
    j.urlAdmin = page.url().replace(BASE,'')
    await cap(page, `bureau-${role}-admin-0`)
    j.etapes.admin = { ...(await mesure(page)), texte: await texte(page, 2000, 'main') }
    const tabs = await page.getByRole('tab').allTextContents()
    for (let i = 0; i < tabs.length; i++) {
      await page.getByRole('tab').nth(i).click(); await calme(page)
      await cap(page, `bureau-${role}-admin-onglet${i + 1}`)
      j.etapes['onglet' + (i + 1)] = { nom: tabs[i], ...(await mesure(page)), texte: await texte(page, 1800, 'main'),
        boutons: await page.locator('main button').evaluateAll((els) => els.filter((e) => e.offsetParent).map((e) => e.textContent.trim() || e.getAttribute('aria-label') || e.title)) }
    }
  } catch (e) { j.erreur = String(e).slice(0, 600) }
  await browser?.close()
}
ecrire('01-erp.json', out)
for (const [r, j] of Object.entries(out)) {
  console.log('=====', r, j.apresLogin, '->', j.urlAdmin, j.msAdmin, j.erreur || '')
  console.log('menu', (j.menu||[]).join(' | ').slice(0, 900))
  for (const [k, e] of Object.entries(j.etapes)) console.log('--', k, e.nom || '', JSON.stringify(e.texte.slice(0, 600)), 'boutons', JSON.stringify((e.boutons||[]).slice(0,25)))
  console.log('reseau', JSON.stringify(j.reseau.slice(0, 10)))
}
