// Planche Inventaire : données de la table de vérité, dans la forme de lieux_stock, comptage_par_lieu et journal_stock.
import { readFileSync } from 'node:fs'
import { page, produit } from '../base.mjs'

// La réponse de `aujourdhui/` : l'échantillon du serveur (droits compris).
export const AUJOURDHUI = JSON.parse(readFileSync(new URL('../../../../../backend/django_core/apps/stock/contract_samples/aujourdhui_stock.json', import.meta.url))).exemple

// Heure UTC : le Maroc est à UTC+0 à cette date, la planche affiche donc ces heures telles quelles.
export const jour = (d, h) => `2026-12-${String(d).padStart(2, '0')}T${h}:00+00:00`

const PAR = 'Omar'
const L = [['OND-HW-6K', 5, 5, '08:06'], ['OND-DY-12K', 3, 3, '08:07'], ['VAR-VE-55', 3, 4, '08:10'], ['BAT-DN-5K', 8, 8, '08:15'],
  ['COF-AC-63', 0, 0, '08:20'], ['COF-DC-2', 9, 8, '08:39'], ['Disjoncteur DC 16 A', 24, 24, '08:25'], ['Disjoncteur AC 32 A', 18, 18, '08:27'],
  ['Parafoudre DC 1000 V', 12, 12, '08:29'], ['Sectionneur DC 32 A'], ["Compteur d'énergie triphasé"], ["Compteur d'énergie monophasé"]]
const CASES = ['B1', 'B1', 'B2', 'B2', 'B3', 'B3', 'B4', 'B4', 'B4', 'B5', 'B5', 'B5']
// `nom_court` et `rangement` comme le serveur les sert ; les articles absents du catalogue commun sont ajoutés.
export const CATALOGUE = L.map(([qui], i) => ({
  ...(produit(qui) || { id: 100 + i, nom: qui, nom_court: qui, unite: 'u', image_url: null }), rangement: `allée B, ${CASES[i]}`,
}))
export const RAISONS = { 53: 'retour_oublie', 56: 'sortie_oubliee' }
export function feuille(raisons = RAISONS, heures = {}) {
  const lignes = L.map(([qui, attendu, vu, h], i) => {
    const id = 51 + i; const p = produit(qui)
    const compte = vu !== undefined
    return {
      id, produit: p ? p.id : 100 + i, designation: p ? p.nom : qui, quantite_theorique: compte ? attendu : null, quantite_comptee: compte ? vu : null,
      ecart: compte ? vu - attendu : null, compte, compte_par: compte ? PAR : '', compte_le: compte ? jour(28, heures[id] || h) : null,
      raison: raisons[id] || '', raison_note: '', applique_le: null,
      sku: p?.sku || '', unite: p?.unite_stock || 'u', rangement: CATALOGUE[i].rangement, nom_court: CATALOGUE[i].nom_court,
    }
  })
  return { id: 6, reference: 'CYC-202612-0002', intitule: 'Allée B', emplacement: 1, emplacement_nom: 'Dépôt principal', statut: 'en_cours', comptes: 9, total: 12, ecarts: 2, lignes }
}
const lieu = (id, nom, camion, date, ecarts, encours = null) => ({
  id, nom, est_principal: id === 1, est_camionnette: camion, equipe: null, articles: 12,
  dernier_comptage: date ? { id, reference: `CYC-${id}`, date, ecarts, par: PAR } : null, comptage_en_cours: encours,
})
// Les « allées » de la planche : le serveur ne sert que des lieux, les tuiles sont donc des lieux.
export const LIEUX_PLANCHE = [
  lieu(11, 'Allée A1', false, '2026-12-14', 1), lieu(12, 'Allée A2', false, '2026-12-14', 0),
  lieu(1, 'Allée B', false, '2026-11-30', 0, { id: 6, reference: 'CYC-202612-0002', comptes: 9, total: 12, par: PAR, depuis: jour(28, '08:05') }),
  lieu(13, 'Allée C', false, '2026-11-30', 2), lieu(2, 'Camionnette Hamza', true, '2026-12-07', 0),
  lieu(4, 'Camionnette Youssef', true, '2026-12-07', 0), lieu(3, 'Camionnette Karim', true, '2026-11-16', 1),
]
const geste = (cle, genre, date, qui, produit_id, quantite, reste, annulee = null) => ({
  cle, genre, date, par: { id: 2, nom: PAR }, installation: null, reference: '', note: qui, deplace: false, annulee_par: annulee, annule_ligne: null,
  articles: [{ produit_id, nom: '', quantite, unite: 'u', soldes: [{ emplacement_id: 1, nom: 'Dépôt principal', quantite: reste }] }],
})
const DC = produit('COF-DC-2').id; const VAR = produit('VAR-VE-55').id
export const JOURNAL = {
  [DC]: [geste('m1', 'sortie', jour(28, '07:38'), 'Boulangerie Nour', DC, -1, 9), geste('m2', 'sortie', jour(24, '15:10'), 'vente au comptoir', DC, -2, 10), geste('m3', 'entree', jour(21, '11:20'), 'Électro Casa', DC, 6, 12)],
  [VAR]: [geste('m0', 'sortie', jour(27, '10:00'), 'saisie deux fois', VAR, -1, 3, 'm9'), geste('m4', 'sortie', jour(28, '07:30'), 'Ferme Ouled Saïd', VAR, -1, 3), geste('m5', 'sortie', jour(22, '14:05'), 'Ferme Ouled Saïd', VAR, -1, 4), geste('m6', 'entree', jour(8, '10:30'), 'Pompes du Sud', VAR, 3, 5)],
}

export default {
  url: '/stock/inventaire?comptage=6',
  maintenant: jour(28, '08:40'),
  reponse(p, q) {
    if (p === '/stock/produits/') return page(CATALOGUE)
    if (p === '/stock/aujourdhui/') return AUJOURDHUI
    if (p === '/stock/lieux/') return { lieux: LIEUX_PLANCHE }
    if (p === '/installations/sessions-comptage/6/') return feuille()
    if (p === '/stock/journal/') return page(JOURNAL[q.get('produit')] || [])
    return undefined
  },
}
