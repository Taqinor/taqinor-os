// ASTK331 — Produits sans le droit d'exporter : « Exporter » grisé, sa raison au survol.
import { PERSONNES } from '../base.mjs'
import Produits from './Produits.mjs'

export default {
  ...Produits,
  qui: 'omar',
  reponse(chemin, query) {
    if (/^\/auth\/me\/?$/.test(chemin)) return { ...PERSONNES.omar, permissions: ['stock_voir', 'stock_mouvement'] }
    return Produits.reponse(chemin, query)
  },
}
