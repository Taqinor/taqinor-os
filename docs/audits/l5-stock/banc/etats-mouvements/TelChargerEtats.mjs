// ASTK333 — les états de « Charger » : déjà chargé par un collègue, et article qui manque.
import base from '../ecrans/TelCharger.mjs'

const geste = { cle: 'geste-12', genre: 'chargement', date: '2026-12-28T08:12:00+01:00', par: { id: 99, nom: 'Youssef' }, annulee_par: null }
const liste = () => base.reponse('/stock/gestes/a-charger/')

export const collegue = {
  ...base,
  planche: null,
  reponse(p) {
    if (p === '/stock/gestes/a-charger/') return { ...liste(), lignes: liste().lignes.map((l) => ({ ...l, quantite: 0 })) }
    if (p === '/stock/journal/') return { count: 1, next: null, previous: null, results: [geste] }
    return base.reponse(p)
  },
}
export const manque = {
  ...base,
  planche: null,
  reponse(p) {
    const lignes = () => liste().lignes.map((l, i) => (i ? l : { ...l, manque: 1, au_depot: 0, reste_au_depot_apres: 0 }))
    if (p === '/stock/gestes/a-charger/') return { ...liste(), lignes: lignes() }
    if (p === '/stock/aujourdhui/') {
      const l = lignes()[0]
      return { ...base.reponse(p), a_charger: [{ installation: liste().installation, manque: [{ produit_id: l.produit_id, nom_court: l.nom_court, quantite: 1, commande: 'non', arrivee_prevue: null, au_plus_tot: '2026-12-30' }] }] }
    }
    return base.reponse(p)
  },
}
