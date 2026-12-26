// ASTK331 — Numéro que personne ne connaît.
import Numero from './Numero.mjs'
import { page } from '../base.mjs'

export default {
  ...Numero,
  url: '/stock/numero?n=HW6K-0000-9999',
  reponse(chemin, q) {
    if (chemin === '/stock/series/frise/') return { numero: q.get('numero'), trouves: 0, appareils: [], appareil: null }
    if (chemin === '/sav/equipements/' || chemin === '/installations/series-entrepot/') return page([])
    if (/^\/stock\/produits\/tracabilite\//.test(chemin)) return { lot: '', serie: q.get('serie'), produit: null, amont: [], stock: null, aval: [] }
    return Numero.reponse(chemin, q)
  },
}
