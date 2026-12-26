// ASTK334 — les états de l'inventaire au bureau : `ETAT=<nom> node capturer.mjs InventaireEtat`.
import base, { feuille, LIEUX_PLANCHE, jour} from './Inventaire.mjs'

const ETAT = process.env.ETAT || 'vide'
const lignes = feuille().lignes
const appliquees = lignes.map((l) => (l.ecart ? { ...l, applique_le: jour(28, '08:41') } : l))
const FEUILLES = {
  vide: [], juste: lignes.map((l) => ({ ...l, quantite_comptee: l.compte ? l.quantite_theorique : 3, quantite_theorique: l.compte ? l.quantite_theorique : 3, ecart: 0, compte: true, compte_le: l.compte_le ?? jour(28, '08:30'), compte_par: 'Omar' })),
  deja: appliquees, camionnette: lignes.map((l) => ({ ...l, rangement: null })),
}
const panne = async (page, motif, status, detail) => page.route(motif, (r) => r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(detail ? { detail } : {}) }))
const lieux = LIEUX_PLANCHE.map((l) => ({
  ...l, comptage_en_cours: null,
  ...(ETAT === 'droit' ? { peut_compter: false } : {}), ...(ETAT === 'premier' ? { dernier_comptage: null } : {}),
}))
let applique = false

export default {
  ...base,
  url: ['droit', 'premier'].includes(ETAT) ? '/stock/inventaire' : '/stock/inventaire?comptage=6',
  planche: 'aucune',
  reponse(p, q, methode) {
    if (ETAT === 'camionnette' && p === '/stock/produits/') { const r = base.reponse(p, q); return { ...r, results: r.results.map((a) => ({ ...a, rangement: null })) } }
    if (p === '/stock/lieux/' && ['droit', 'premier'].includes(ETAT)) return { lieux }
    if (p.endsWith('/appliquer/') && methode === 'POST') { applique = true; return {} }
    if (p === '/installations/sessions-comptage/6/') {
      const f = feuille()
      if (ETAT === 'enregistre' && applique) return { ...f, lignes: appliquees }
      return FEUILLES[ETAT] ? { ...f, lignes: FEUILLES[ETAT] } : f
    }
    return base.reponse(p, q)
  },
  async prep(page) {
    const appliquer = () => page.getByRole('button', { name: 'Appliquer les 2 écarts' }).click()
    if (ETAT === 'erreur') {
      await panne(page, '**/sessions-comptage/6/', 500)
      await page.reload(); await page.getByRole('button', { name: /Réessayer/ }).first().waitFor({ timeout: 40000 })
    }
    if (ETAT === 'refus') { await panne(page, '**/appliquer/', 400, `La raison d'une ligne manque.`); await appliquer() }
    if (ETAT === 'enregistre') await appliquer()
    await page.waitForTimeout(600)
  },
}

