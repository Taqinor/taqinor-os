// Planche Fiche : l'onduleur Huawei 6 kW (table de vérité), vu par Reda.
import { PRODUITS, page, jour } from '../base.mjs'

const P = {
  ...PRODUITS[1], garantie: '10 ans', suivi_serie: true, delai_appro_jours: 5, quantite_suggeree: 5, quantite_reappro_cible: 6,
  is_low_stock_disponible: true,
  stock_par_emplacement: PRODUITS[1].stock_par_emplacement.filter((l) => l.quantite),
}
const chantier = (id, nom, date_pose, equipe, series) => ({
  installation_id: id, reference: `CHT-202612-00${id}`, nom, ville: '', quantite: 1, date_pose, equipe, votre_chantier: false, numeros_serie: series,
})
const PROMIS = {
  produit_id: 2, total: 4, lignes: [
    chantier(41, 'Villa Idrissi', '2026-12-29', 'Youssef', ['HW6K-2611-0412']), chantier(42, 'Riad Fassi', '2026-12-30', 'Karim', []),
    chantier(43, 'Villa Bennani', '2027-01-04', '', []), chantier(44, 'Villa El Amrani', null, '', []),
  ],
}
const quand = (mois, j) => `2026-${mois}-${String(j).padStart(2, '0')}T09:00:00+01:00`
const serie = (n, statut, extra = {}) => ({
  id: n, produit: 2, produit_nom: P.nom, numero_serie: `HW6K-2611-0${n}`, emplacement: 1, bin: 3, bin_code: 'allée B', statut, statut_display: '',
  installation: null, reference_reception: '', note: '', date_creation: quand(11, 12), date_modification: quand(11, 12), ...extra,
})
const SERIES = [
  serie(409, 'sorti'), serie(410, 'sorti'), serie(411, 'sorti'), serie(412, 'en_stock'), serie(413, 'en_stock'),
  serie(414, 'retourne', { date_modification: jour(11) }), serie(415, 'en_stock'), serie(416, 'en_stock'),
]
const lieu = (id, nom) => ({ id, nom, est_camionnette: id !== 1 })
const depot = lieu(1, 'Dépôt principal')
const karim = lieu(3, 'Camionnette Karim')
const youssef = lieu(4, 'Camionnette Youssef')
const geste = (n, genre, date, par, q, total, extra = {}) => ({
  cle: `geste-${n}`, genre, date, par: { id: 1, nom: par }, installation: null, reference: '', note: '', de: null, vers: null, deplace: false,
  articles: [{ produit_id: 2, nom: P.nom, quantite: q, unite: 'u', en_tout: total, soldes: [] }],
  annulable: false, annulee_par: null, annule_ligne: null, a_verifier: false, ...extra,
})
const pose = (n, date, par, total, nom) => geste(n, 'pose', date, par, -1, total, { installation: { id: n, reference: '', nom, ville: '', date_pose: null } })
const JOURNAL = page([
  geste(7, 'retour', jour(11), 'Youssef', 1, 5, { deplace: true, de: youssef, vers: depot, note: 'non posé', annulable: true }),
  pose(6, jour(4), 'Youssef', 5, 'Clinique Anfa'),
  geste(5, 'chargement', jour(3), 'Omar', 2, 6, { deplace: true, de: depot, vers: youssef }),
  pose(4, quand(11, 25), 'Karim', 6, 'Villa Tazi, Rabat'),
  geste(3, 'chargement', quand(11, 24), 'Omar', 1, 7, { deplace: true, de: depot, vers: karim }),
  pose(2, quand(11, 17), 'Youssef', 7, 'Ferme Sebti, Berrechid'),
  geste(1, 'entree', quand(11, 12), 'Omar', 8, 8, { vers: depot, note: 'Atlas Solaire' }),
])
const LIEUX = [depot, lieu(2, 'Camionnette Hamza'), karim, youssef].map((l) => ({ ...l, est_principal: l.id === 1 }))

export default {
  url: '/stock/produits/2',
  qui: 'reda',
  reponse(chemin) {
    if (chemin === '/stock/produits/2/') return P
    if (chemin === '/stock/produits/2/promis/') return PROMIS
    if (chemin === '/stock/journal/') return JOURNAL
    if (chemin === '/stock/lieux/') return { lieux: LIEUX }
    if (chemin === '/installations/series-entrepot/') return page(SERIES)
    return undefined
  },
}
