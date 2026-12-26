/* Vérité de la planche « Mouvements » : lundi 28 décembre, 08:40, panneau Charger de la Villa Idrissi. */
import fs from 'node:fs'
import { jour, page, PRODUITS } from '../base.mjs'

const P = { omar: { id: 2, nom: 'Omar' }, karim: { id: 5, nom: 'Karim' }, youssef: { id: 3, nom: 'Youssef' }, hamza: { id: 4, nom: 'Hamza' } }
const DEPOT = { id: 1, nom: 'Dépôt principal', est_camionnette: false }
const van = (id, nom) => ({ id, nom: `Camionnette ${nom}`, est_camionnette: true })
const art = (produit_id, quantite, en_tout, extra = {}) => ({
  produit_id, nom: PRODUITS[produit_id - 1].nom, quantite, unite: PRODUITS[produit_id - 1].unite_stock, en_tout, soldes: [], ...extra,
})
const inst = (id, nom, ville) => ({ id, reference: `CHT-202612-000${id % 10}`, nom, ville, date_pose: '2026-12-29' })
const ligne = (cle, genre, date, par, articles, extra = {}) => ({
  cle, genre, date, par, installation: null, reference: '', note: '', de: null, vers: null, deplace: false,
  articles, annulable: true, annulee_par: null, annule_ligne: null, a_verifier: false, ...extra,
})

const JOURNAL = [
  ligne('geste-12', 'chargement', jour(28, '08:32'), P.omar, [art(1, 12, 148)], { de: DEPOT, vers: van(2, 'Hamza'), deplace: true, note: 'réserve' }),
  ligne('geste-11', 'chargement', jour(28, '08:12'), P.karim, [art(1, 24, 148), art(9, 40, 320)], { de: DEPOT, vers: van(3, 'Karim'), deplace: true, installation: inst(40, 'Hôtel Al Kasbah', 'Marrakech') }),
  ligne('mouvement-811', 'casse', jour(28, '07:55'), P.omar, [art(10, -1, 210)], { de: DEPOT, note: 'rail plié' }),
  ligne('geste-10', 'retour', jour(28, '07:46'), P.karim, [art(11, 12, 260)], { de: van(3, 'Karim'), vers: DEPOT, deplace: true }),
  ligne('mouvement-810', 'sortie', jour(28, '07:38'), P.omar, [art(7, -1, 9)], { note: 'Dépannage, Boulangerie Nour' }),
  ligne('mouvement-809', 'annulation', jour(28, '07:35'), P.omar, [art(5, 1, 3)], { annule_ligne: 'mouvement-808', annulable: false }),
  ligne('mouvement-808', 'sortie', jour(28, '07:33'), P.omar, [art(5, -1, 2)], { note: 'Saisie deux fois', annulee_par: 'mouvement-809', annulable: false }),
  ligne('mouvement-807', 'sortie', jour(28, '07:30'), P.omar, [art(5, -1, 3)], { note: 'Dépannage, Ferme Ouled Saïd' }),
  ligne('geste-9', 'pose', jour(26, '17:20'), P.hamza, [art(1, -20, 148), art(10, -34, 211), art(8, -80, 640)], { installation: inst(37, 'Usine Atlas Plast', 'Casablanca'), note: 'Déclaré par Hamza · validé par Omar' }),
  ligne('mouvement-800', 'entree', jour(26, '16:40'), P.omar, [art(4, 4, 8)], { note: 'Atlas Solaire → dépôt' }),
  ligne('geste-8', 'retour', jour(26, '11:15'), P.youssef, [art(9, 20, 320)], { de: van(4, 'Youssef'), vers: DEPOT, deplace: true }),
  ligne('geste-7', 'chargement', jour(26, '07:50'), P.hamza, [art(1, 20, 168), art(10, 40, 245), art(8, 120, 720)], { de: DEPOT, vers: van(2, 'Hamza'), deplace: true, installation: inst(37, 'Usine Atlas Plast', 'Casablanca') }),
  ligne('mouvement-790', 'sortie', jour(24, '15:10'), P.omar, [art(7, -2, 10)], { note: 'Vente au comptoir' }),
  ligne('mouvement-780', 'sortie', jour(22, '14:05'), P.omar, [art(5, -1, 4)], { note: 'Dépannage, Ferme Ouled Saïd' }),
]

const contrat = (nom) => JSON.parse(fs.readFileSync(new URL(`../../../../../backend/django_core/apps/stock/contract_samples/${nom}.json`, import.meta.url)))
const CHARGE = contrat('a_charger').exemple
const item = (produit_id, besoin, au_depot, pret, extra = {}) => ({
  produit_id, nom: PRODUITS[produit_id - 1].nom, sku: PRODUITS[produit_id - 1].sku, unite: PRODUITS[produit_id - 1].unite_stock,
  besoin, deja_charge: 0, quantite: besoin, au_depot, reste_au_depot_apres: au_depot - besoin, manque: 0,
  pret, pret_par: pret ? 'Omar' : null, numeros_serie: [], ...extra,
})
const A_CHARGER = {
  ...CHARGE,
  lignes: [item(1, 10, 112, true), item(10, 8, 204, true), item(11, 24, 260, true),
    item(2, 1, 5, false, { numeros_serie: ['HW6K-2611-0412'] }), item(8, 60, 600, false)],
}

const AUJ = contrat('aujourdhui_stock').exemple
const LIEUX = [DEPOT, van(2, 'Hamza'), van(3, 'Karim'), van(4, 'Youssef')]
  .map((l) => ({ ...l, est_principal: l.id === 1, equipe: l.id === 1 ? null : { id: l.id, nom: l.nom.split(' ')[1] } }))

export default {
  url: '/stock/mouvements?geste=charger&chantier=41',
  qui: 'reda',
  reponse(chemin, query) {
    if (chemin === '/stock/journal/') {
      if (query.get('page_size') === '1') return { ...page(JOURNAL.slice(0, 1)), count: 8 }
      return page(JOURNAL)
    }
    if (chemin === '/stock/gestes/a-charger/') return A_CHARGER
    if (chemin === '/stock/aujourdhui/') return AUJ
    if (chemin === '/stock/lieux/') return { lieux: LIEUX }
    return undefined
  },
}
