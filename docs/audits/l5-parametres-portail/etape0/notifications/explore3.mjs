import { session, shot, dump, get, champs } from './lib.mjs'
const s = await session('rev_directeur', false, 500)
const { page } = s
const B = 'http://127.0.0.1:5261'
const out = {}
for (const [k, p] of [['lead','/crm/leads?lead=2403'],['sav','/sav?id=5'],['ch','/chantiers?id=83'],['dv','/ventes/devis?devis=2276']]) {
  await page.goto(B + p); await page.waitForTimeout(3500)
  await shot(page, `bur-dir-explore-fiche-${k}`)
  out[k] = (await champs(page)).filter((x) => !/Clair|Système|Sombre|Réduire|Déconnexion|Accueil|Notifications|Langue|Toutes les apps|Copilote|Sélectionner|Actions du lead|Devis auto|\|\?$|Trier|colonne/.test(x))
}
dump('explore3', out)
await s.close()
