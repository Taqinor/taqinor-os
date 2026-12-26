// ASTK330 : « Aujourd'hui » quand « À commander » ne se charge pas.
import Main, { AUJOURDHUI } from './Main.mjs'

export default {
  ...Main,
  planche: 'Main',
  reponse: (chemin) => (chemin === '/stock/aujourdhui/'
    ? { ...AUJOURDHUI, a_commander: null, sections_en_erreur: ['a_commander'] } : undefined),
}
