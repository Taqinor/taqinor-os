// ASTK330 : « Aujourd'hui » quand plusieurs sections ne se chargent pas.
import Main, { AUJOURDHUI } from './Main.mjs'

const PANNES = ['livraisons', 'a_rendre', 'a_verifier', 'demandes']
export default {
  ...Main,
  planche: 'Main',
  reponse: (chemin) => (chemin === '/stock/aujourdhui/'
    ? { ...AUJOURDHUI, ...Object.fromEntries(PANNES.map((n) => [n, null])), sections_en_erreur: PANNES } : undefined),
}
