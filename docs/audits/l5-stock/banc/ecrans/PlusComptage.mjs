// ASTK330 : « Plus » tant que le premier comptage n'est pas fini.
import { AUJOURDHUI } from './Main.mjs'

export default {
  url: '/stock/plus',
  qui: 'reda',
  planche: 'Plus',
  reponse: (chemin) => (chemin === '/stock/aujourdhui/'
    ? { ...AUJOURDHUI, comptage_initial: { comptes: 12, total: 64, fini: false } } : undefined),
}
