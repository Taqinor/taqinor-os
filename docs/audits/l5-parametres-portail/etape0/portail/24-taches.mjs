import { journal, calme, cap, ecrire, texte, BASE } from './outils.mjs'
import { navigateurClient, ETAT } from './client.mjs'
const j = journal()
const log = (k, v) => { j.etapes[k] = v; console.log(k, JSON.stringify(v)) }
const main = async (p) => (await texte(p, 2500, 'main')).replace(/\n+/g, ' | ')
const boite = async (l) => { const b = await l.boundingBox(); return b ? { x: Math.round(b.x), fin: Math.round(b.x + b.width), y: Math.round(b.y), h: Math.round(b.height) } : null }
for (const tel of [true, false]) {
  const v = tel ? 'tel' : 'bureau'
  const n = await navigateurClient(j, tel); const p = n.page
  try {
    await p.goto(BASE + '/portail/client/factures'); await calme(p, 900)
    const payer = p.getByRole('button', { name: 'Payer' })
    const av = await boite(payer); let t0 = Date.now()
    await payer.click(); await calme(p, 900)
    log(v + ' payer', { bouton: av, ms: Date.now() - t0, url: p.url().replace(BASE, ''), texte: await main(p), dialogue: await p.locator('[role=dialog]').allInnerTexts() })
    await cap(p, `${v}-client-payer-1`, !tel)
    await p.goto(BASE + '/portail/client/chantiers'); await calme(p, 900)
    const s = p.getByText('Voir le suivi'); const bs = await boite(s); t0 = Date.now(); await s.click(); await calme(p, 900)
    log(v + ' suivi', { bouton: bs, ms: Date.now() - t0, url: p.url().replace(BASE, ''), texte: await main(p), dialogue: await p.locator('[role=dialog]').allInnerTexts() })
    await cap(p, `${v}-client-suivi-1`, !tel)
    await p.goto(BASE + '/portail/client'); await calme(p, 900)
    const q = p.getByPlaceholder(/Rechercher/); await q.fill('FAC-202701-0001'); await q.press('Enter'); await calme(p, 1200)
    log(v + ' recherche', { url: p.url().replace(BASE, ''), texte: await main(p) })
    await cap(p, `${v}-client-recherche-1`, !tel)
    // tuiles cliquables ?
    await p.goto(BASE + '/portail/client'); await calme(p, 900)
    await p.getByText('Factures impayées').click(); await p.waitForTimeout(800)
    log(v + ' tuile', { url: p.url().replace(BASE, '') })
  } catch (e) { j.etapes[v + ' erreur'] = String(e).slice(0, 400); console.log(v, String(e).slice(0, 400)); await cap(p, `${v}-client-taches-erreur`) }
  await n.context.storageState({ path: ETAT }); await n.browser.close()
}
ecrire('24-taches.json', j); console.log(JSON.stringify(j.reseau))
